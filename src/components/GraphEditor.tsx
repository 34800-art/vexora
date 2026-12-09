import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  ClipboardCopy,
  ClipboardPaste,
  Copy,
  Diamond,
  Gauge,
  HelpCircle,
  Maximize2,
  MoveHorizontal,
  RotateCcw,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useVexora } from '../state/useVexoraStore';
import { BezierControlPoints, Clip, EasingType, Keyframe } from '../types/vexora';
import {
  EASING_DEFINITIONS,
  KEYFRAME_PRESETS,
  defaultBezierForEasing,
  evaluateKeyframes,
  getKeyframePropertyLabel,
} from '../utils/keyframes';
import { clamp, generateId } from '../utils/math';

const CURVE_COLORS = ['#8b5cf6', '#38bdf8', '#10b981', '#f59e0b', '#f43f5e', '#ec4899'];

const QUICK_BEZIER_PRESETS: { label: string; easing: EasingType; bezier: BezierControlPoints }[] = [
  { label: 'Linear', easing: 'linear', bezier: { x1: 0, y1: 0, x2: 1, y2: 1 } },
  { label: 'Ease In', easing: 'ease-in', bezier: { x1: 0.42, y1: 0, x2: 1, y2: 1 } },
  { label: 'Ease Out', easing: 'ease-out', bezier: { x1: 0, y1: 0, x2: 0.58, y2: 1 } },
  { label: 'Smooth S', easing: 'ease-in-out', bezier: { x1: 0.42, y1: 0, x2: 0.58, y2: 1 } },
  { label: 'Snappy', easing: 'bezier', bezier: { x1: 0.16, y1: 1, x2: 0.3, y2: 1 } },
  { label: 'Overshoot', easing: 'bezier', bezier: { x1: 0.22, y1: 1.35, x2: 0.36, y2: 1 } },
];

export const GraphEditor: React.FC<{ clip: Clip }> = ({ clip }) => {
  const {
    project,
    currentTime,
    subscribePlayhead,
    getPlayheadTime,
    setCurrentTime,
    updateClip,
    pushUndoSnapshot,
    addOrUpdateKeyframe,
    deleteKeyframeFromClip,
    duplicateKeyframes,
    deleteKeyframesBatch,
    jumpToAdjacentKeyframe,
    applyAnimationPreset,
    selectedKeyframeIds,
    setSelectedKeyframeIds,
    toggleSelectKeyframe,
    copyPropertyKeyframes,
    pastePropertyKeyframes,
    hasCopiedPropertyKeyframes,
    notify,
  } = useVexora();

  const propKeys = useMemo(
    () => Object.keys(clip.keyframes).filter((k) => (clip.keyframes[k] || []).length > 0),
    [clip.keyframes]
  );

  const [activeProp, setActiveProp] = useState<string>(propKeys[0] || '');
  const [graphMode, setGraphMode] = useState<'value' | 'speed'>('value');
  const [showAllCurves, setShowAllCurves] = useState(false);
  const [zoomX, setZoomX] = useState(1);
  const [panSec, setPanSec] = useState(0);
  const [showBeginnerGuide, setShowBeginnerGuide] = useState(false);
  const [marqueeBox, setMarqueeBox] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const playheadLineRef = useRef<SVGLineElement | null>(null);
  const projectLatestRef = useRef(project);
  projectLatestRef.current = project;

  const effectiveProp = propKeys.includes(activeProp) ? activeProp : propKeys[0] || '';
  const keyframes = useMemo(() => {
    const arr = clip.keyframes[effectiveProp] || [];
    for (let i = 1; i < arr.length; i++) {
      if (arr[i].time < arr[i - 1].time) {
        return [...arr].sort((a, b) => a.time - b.time);
      }
    }
    return arr;
  }, [clip.keyframes, effectiveProp]);

  const selectedInProp = useMemo(
    () => keyframes.filter((k) => selectedKeyframeIds.includes(k.id)),
    [keyframes, selectedKeyframeIds]
  );

  const selectedKf: Keyframe | undefined = selectedInProp[0] || keyframes[0];
  const selectedKfIdx = selectedKf ? keyframes.findIndex((k) => k.id === selectedKf.id) : -1;
  const nextKfAfterSelected =
    selectedKfIdx >= 0 && selectedKfIdx < keyframes.length - 1 ? keyframes[selectedKfIdx + 1] : undefined;

  const totalDur = Math.max(0.2, clip.duration);
  const viewSpanSec = totalDur / Math.max(0.5, zoomX);
  const viewStartSec = clamp(panSec, 0, Math.max(0, totalDur - viewSpanSec));
  const viewEndSec = viewStartSec + viewSpanSec;

  const w = 580;
  const h = 168;
  const pad = 20;

  const curvesToRender = useMemo(
    () => (showAllCurves ? propKeys : effectiveProp ? [effectiveProp] : []),
    [showAllCurves, propKeys, effectiveProp]
  );

  const sampledCurves = useMemo(() => {
    const out: {
      prop: string;
      color: string;
      kfs: Keyframe[];
      samples: { t: number; v: number }[];
    }[] = [];

    const steps = 76;
    curvesToRender.forEach((prop, idx) => {
      const raw = clip.keyframes[prop] || [];
      if (raw.length === 0) return;
      const kfs = raw;
      const samples: { t: number; v: number }[] = [];
      for (let i = 0; i <= steps; i++) {
        const t = viewStartSec + (i / steps) * viewSpanSec;
        if (graphMode === 'value') {
          samples.push({ t, v: evaluateKeyframes(kfs, t, kfs[0].value) });
        } else {
          const dt = Math.max(0.004, viewSpanSec / 180);
          const v0 = evaluateKeyframes(kfs, clamp(t - dt, 0, totalDur), kfs[0].value);
          const v1 = evaluateKeyframes(kfs, clamp(t + dt, 0, totalDur), kfs[0].value);
          samples.push({ t, v: Math.abs((v1 - v0) / (2 * dt)) });
        }
      }
      out.push({ prop, color: CURVE_COLORS[idx % CURVE_COLORS.length], kfs, samples });
    });
    return out;
  }, [clip.keyframes, curvesToRender, graphMode, totalDur, viewStartSec, viewSpanSec]);

  const { minY, maxY, spanY } = useMemo(() => {
    let rawMin = Infinity;
    let rawMax = -Infinity;
    for (const c of sampledCurves) {
      for (const s of c.samples) {
        if (s.v < rawMin) rawMin = s.v;
        if (s.v > rawMax) rawMax = s.v;
      }
    }
    if (!Number.isFinite(rawMin) || !Number.isFinite(rawMax)) {
      rawMin = 0;
      rawMax = 1;
    }
    const margin = Math.max(0.1, (rawMax - rawMin) * 0.14);
    const min = graphMode === 'speed' ? 0 : rawMin - margin;
    const max = rawMax + margin;
    return { minY: min, maxY: max, spanY: Math.max(0.001, max - min) };
  }, [sampledCurves, graphMode]);

  const toX = (t: number) => pad + ((t - viewStartSec) / Math.max(0.001, viewSpanSec)) * (w - pad * 2);
  const toY = (v: number) => h - pad - ((v - minY) / spanY) * (h - pad * 2);

  // Sync Graph playhead cursor smoothly at 60fps without React re-renders
  useEffect(() => {
    const updateLine = (globalTime: number) => {
      const el = playheadLineRef.current;
      if (!el) return;
      const local = globalTime - clip.startTime;
      const x = pad + ((local - viewStartSec) / Math.max(0.001, viewSpanSec)) * (w - pad * 2);
      const visible = local >= viewStartSec && local <= viewEndSec;
      el.setAttribute('x1', x.toFixed(1));
      el.setAttribute('x2', x.toFixed(1));
      el.setAttribute('opacity', visible ? '0.85' : '0');
    };
    updateLine(getPlayheadTime());
    return subscribePlayhead(updateLine);
  }, [subscribePlayhead, getPlayheadTime, clip.startTime, viewStartSec, viewSpanSec, viewEndSec]);

  if (propKeys.length === 0) {
    return (
      <div className="p-4 text-center space-y-2.5 bg-[var(--vx-surface)] border-t border-[var(--vx-border)]">
        <div className="text-xs text-[var(--vx-text-muted)]">
          No keyframes on <strong>&ldquo;{clip.name}&rdquo;</strong> yet. Click any diamond keyframe toggle or apply an animation preset below to inspect curves.
        </div>
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          {KEYFRAME_PRESETS.slice(0, 6).map((p) => (
            <button
              key={p.id}
              onClick={() => applyAnimationPreset(clip.id, p.id)}
              className="px-2.5 py-1 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] hover:border-violet-500 text-[11px] font-semibold"
            >
              + {p.name}
            </button>
          ))}
        </div>
      </div>
    );
  }

  const fromSvgClient = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { t: viewStartSec, v: 0, sx: pad, sy: h / 2 };
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / Math.max(1, rect.width)) * w;
    const sy = ((clientY - rect.top) / Math.max(1, rect.height)) * h;
    const t = clamp(viewStartSec + ((sx - pad) / (w - pad * 2)) * viewSpanSec, 0, totalDur);
    const v = minY + ((h - pad - sy) / (h - pad * 2)) * spanY;
    return { t, v, sx, sy };
  };

  const startDragKeyframe = (e: React.PointerEvent, kf: Keyframe) => {
    e.stopPropagation();
    const multiKey = e.shiftKey || e.ctrlKey || e.metaKey;
    let activeSel = selectedKeyframeIds;
    if (multiKey) {
      toggleSelectKeyframe(kf.id, true);
      activeSel = selectedKeyframeIds.includes(kf.id)
        ? selectedKeyframeIds
        : [...selectedKeyframeIds, kf.id];
    } else if (!selectedKeyframeIds.includes(kf.id)) {
      setSelectedKeyframeIds([kf.id]);
      activeSel = [kf.id];
    }
    setCurrentTime(clip.startTime + kf.time);

    const beforeSnapshot = projectLatestRef.current;
    const startPt = fromSvgClient(e.clientX, e.clientY);
    const initialMap = new Map(
      keyframes.filter((k) => activeSel.includes(k.id)).map((k) => [k.id, { time: k.time, value: k.value }])
    );
    if (!initialMap.has(kf.id)) {
      initialMap.set(kf.id, { time: kf.time, value: kf.value });
    }

    let moved = false;
    let pendingEv: PointerEvent | null = null;
    let rafId = 0;

    const flush = () => {
      rafId = 0;
      if (!pendingEv) return;
      const curPt = fromSvgClient(pendingEv.clientX, pendingEv.clientY);
      const dt = curPt.t - startPt.t;
      const dv = graphMode === 'value' ? curPt.v - startPt.v : 0;
      if (Math.abs(dt) > 0.002 || Math.abs(dv) > 0.002) moved = true;

      updateClip(
        clip.id,
        (c) => ({
          ...c,
          keyframes: {
            ...c.keyframes,
            [effectiveProp]: (c.keyframes[effectiveProp] || [])
              .map((item) => {
                const init = initialMap.get(item.id);
                if (!init) return item;
                return {
                  ...item,
                  time: clamp(Number((init.time + dt).toFixed(3)), 0, c.duration),
                  value: graphMode === 'value' ? Number((init.value + dv).toFixed(2)) : item.value,
                };
              })
              .sort((a, b) => a.time - b.time),
          },
        }),
        false
      );
      const movedPrimary = initialMap.get(kf.id);
      if (movedPrimary) {
        setCurrentTime(clip.startTime + clamp(movedPrimary.time + dt, 0, clip.duration));
      }
      pendingEv = null;
    };

    const onMove = (ev: PointerEvent) => {
      pendingEv = ev;
      if (!rafId) rafId = requestAnimationFrame(flush);
    };

    const onUp = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        flush();
      }
      if (moved && beforeSnapshot) {
        pushUndoSnapshot(beforeSnapshot);
      }
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startDragBezierHandle = (e: React.PointerEvent, handle: 'p1' | 'p2') => {
    e.stopPropagation();
    if (!selectedKf || !nextKfAfterSelected) return;
    const beforeSnapshot = projectLatestRef.current;
    const k0 = selectedKf;
    const k1 = nextKfAfterSelected;
    const baseBez = k0.bezier || defaultBezierForEasing(k0.easing);
    let moved = false;
    let pendingEv: PointerEvent | null = null;
    let rafId = 0;

    const flush = () => {
      rafId = 0;
      if (!pendingEv) return;
      moved = true;
      const { t, v } = fromSvgClient(pendingEv.clientX, pendingEv.clientY);
      const dt = Math.max(0.01, k1.time - k0.time);
      const dv = k1.value - k0.value;
      const nx = clamp((t - k0.time) / dt, 0.01, 0.99);
      const ny = Math.abs(dv) > 0.001 ? clamp((v - k0.value) / dv, -0.75, 1.75) : 0.5;
      const nextBez =
        handle === 'p1'
          ? { ...baseBez, x1: Number(nx.toFixed(2)), y1: Number(ny.toFixed(2)) }
          : { ...baseBez, x2: Number(nx.toFixed(2)), y2: Number(ny.toFixed(2)) };

      updateClip(
        clip.id,
        (c) => ({
          ...c,
          keyframes: {
            ...c.keyframes,
            [effectiveProp]: (c.keyframes[effectiveProp] || []).map((item) =>
              item.id === k0.id ? { ...item, easing: 'bezier', bezier: nextBez } : item
            ),
          },
        }),
        false
      );
      pendingEv = null;
    };

    const onMove = (ev: PointerEvent) => {
      pendingEv = ev;
      if (!rafId) rafId = requestAnimationFrame(flush);
    };

    const onUp = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        flush();
      }
      if (moved && beforeSnapshot) {
        pushUndoSnapshot(beforeSnapshot);
      }
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleSvgMarqueeStart = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    const start = fromSvgClient(e.clientX, e.clientY);
    let current = start;
    let dragging = false;

    const onMove = (ev: PointerEvent) => {
      current = fromSvgClient(ev.clientX, ev.clientY);
      if (Math.hypot(current.sx - start.sx, current.sy - start.sy) > 4) {
        dragging = true;
        setMarqueeBox({
          x1: Math.min(start.sx, current.sx),
          y1: Math.min(start.sy, current.sy),
          x2: Math.max(start.sx, current.sx),
          y2: Math.max(start.sy, current.sy),
        });
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (dragging) {
        const minX = Math.min(start.sx, current.sx);
        const maxX = Math.max(start.sx, current.sx);
        const minBoxY = Math.min(start.sy, current.sy);
        const maxBoxY = Math.max(start.sy, current.sy);
        const hitIds = keyframes
          .filter((kf) => {
            const kx = toX(kf.time);
            const ky = toY(kf.value);
            return kx >= minX && kx <= maxX && ky >= minBoxY && ky <= maxBoxY;
          })
          .map((k) => k.id);
        setSelectedKeyframeIds(hitIds);
      } else {
        setSelectedKeyframeIds([]);
      }
      setMarqueeBox(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const updateSelectedEasing = (easing: EasingType, customBezier?: BezierControlPoints) => {
    if (!selectedKf) return;
    const targetIds = new Set(selectedInProp.length > 0 ? selectedInProp.map((k) => k.id) : [selectedKf.id]);
    updateClip(clip.id, (c) => ({
      ...c,
      keyframes: {
        ...c.keyframes,
        [effectiveProp]: (c.keyframes[effectiveProp] || []).map((k) =>
          targetIds.has(k.id)
            ? { ...k, easing, bezier: customBezier || k.bezier || defaultBezierForEasing(easing) }
            : k
        ),
      },
    }));
  };

  const handleAddKfAtPlayhead = () => {
    const localT = clamp(getPlayheadTime() - clip.startTime, 0, clip.duration);
    const val = evaluateKeyframes(keyframes, localT, keyframes[0]?.value ?? 0);
    const newId = generateId('kf');
    addOrUpdateKeyframe(clip.id, effectiveProp, {
      id: newId,
      time: Number(localT.toFixed(3)),
      value: Number(val.toFixed(3)),
      easing: 'ease-in-out',
      bezier: defaultBezierForEasing('ease-in-out'),
    });
    setSelectedKeyframeIds([newId]);
  };

  const resetCurveToSmooth = () => {
    updateClip(clip.id, (c) => ({
      ...c,
      keyframes: {
        ...c.keyframes,
        [effectiveProp]: (c.keyframes[effectiveProp] || []).map((k) => ({
          ...k,
          easing: 'ease-in-out',
          bezier: { x1: 0.42, y1: 0, x2: 0.58, y2: 1 },
        })),
      },
    }));
    setZoomX(1);
    setPanSec(0);
    notify(`Reset "${getKeyframePropertyLabel(effectiveProp)}" curve to smooth Ease In & Out.`, 'info');
  };

  const showBezierHandles =
    Boolean(selectedKf && nextKfAfterSelected && graphMode === 'value' && selectedKf.easing !== 'hold');
  const currentBezier = selectedKf ? (selectedKf.bezier || defaultBezierForEasing(selectedKf.easing)) : { x1: 0.42, y1: 0, x2: 0.58, y2: 1 };
  const p1Svg =
    showBezierHandles && selectedKf && nextKfAfterSelected
      ? {
          x: toX(selectedKf.time + currentBezier.x1 * (nextKfAfterSelected.time - selectedKf.time)),
          y: toY(selectedKf.value + currentBezier.y1 * (nextKfAfterSelected.value - selectedKf.value)),
        }
      : null;
  const p2Svg =
    showBezierHandles && selectedKf && nextKfAfterSelected
      ? {
          x: toX(selectedKf.time + currentBezier.x2 * (nextKfAfterSelected.time - selectedKf.time)),
          y: toY(selectedKf.value + currentBezier.y2 * (nextKfAfterSelected.value - selectedKf.value)),
        }
      : null;

  const selectedItemsInProp = (selectedInProp.length > 0 ? selectedInProp : selectedKf ? [selectedKf] : []).map((k) => ({
    propKey: effectiveProp,
    kfId: k.id,
  }));

  return (
    <div className="flex flex-col lg:flex-row gap-3 p-3 bg-[var(--vx-surface)] border-t border-[var(--vx-border)]">
      <div className="flex-1 min-w-0 space-y-2">
        {/* Top Graph Controls Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto max-w-full">
            {propKeys.map((pk, idx) => (
              <button
                key={pk}
                onClick={() => setActiveProp(pk)}
                className={`px-2 py-1 rounded text-[11px] font-semibold whitespace-nowrap inline-flex items-center gap-1 ${
                  pk === effectiveProp
                    ? 'bg-violet-600 text-white'
                    : 'bg-[var(--vx-surface-2)] text-[var(--vx-text-muted)] hover:text-[var(--vx-text)]'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: CURVE_COLORS[idx % CURVE_COLORS.length] }}
                />
                <span>{getKeyframePropertyLabel(pk)}</span>
                <span className="text-[9px] opacity-70">({clip.keyframes[pk]?.length || 0})</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1 shrink-0">
            <button
              onClick={() => jumpToAdjacentKeyframe(clip.id, 'prev')}
              title="Jump to Previous Keyframe"
              className="p-1 rounded bg-[var(--vx-surface-2)] hover:text-white text-[var(--vx-text-muted)]"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={handleAddKfAtPlayhead}
              title="Add Keyframe at Playhead"
              className="px-1.5 py-1 rounded bg-[var(--vx-surface-2)] hover:bg-amber-500/20 text-amber-300 text-[10px] font-semibold inline-flex items-center gap-1"
            >
              <Diamond className="w-3 h-3" />
              <span>+KF</span>
            </button>
            <button
              onClick={() => jumpToAdjacentKeyframe(clip.id, 'next')}
              title="Jump to Next Keyframe"
              className="p-1 rounded bg-[var(--vx-surface-2)] hover:text-white text-[var(--vx-text-muted)]"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={() => effectiveProp && copyPropertyKeyframes(clip.id, effectiveProp)}
              title="Copy this property's animation curve (paste onto any property or clip)"
              className="px-1.5 py-1 rounded bg-[var(--vx-surface-2)] hover:text-white text-[var(--vx-text-muted)] text-[10px] inline-flex items-center gap-1"
            >
              <ClipboardCopy className="w-3 h-3" />
              <span className="hidden sm:inline">Copy Curve</span>
            </button>
            <button
              onClick={() => effectiveProp && pastePropertyKeyframes(clip.id, effectiveProp)}
              disabled={!hasCopiedPropertyKeyframes}
              title="Paste copied curve onto this property"
              className="px-1.5 py-1 rounded bg-[var(--vx-surface-2)] hover:text-white disabled:opacity-40 text-[var(--vx-text-muted)] text-[10px] inline-flex items-center gap-1"
            >
              <ClipboardPaste className="w-3 h-3" />
              <span className="hidden sm:inline">Paste Curve</span>
            </button>

            {/* Value vs Speed Graph */}
            <button
              onClick={() => setGraphMode('value')}
              title="Value Graph: shows exact property values over time"
              className={`px-2 py-1 rounded text-[10px] font-semibold inline-flex items-center gap-1 ${
                graphMode === 'value' ? 'bg-violet-600 text-white' : 'bg-[var(--vx-surface-2)] text-[var(--vx-text-muted)]'
              }`}
            >
              <Activity className="w-3 h-3" />
              <span>Value</span>
            </button>
            <button
              onClick={() => setGraphMode('speed')}
              title="Speed Graph: shows how fast values change per second (acceleration)"
              className={`px-2 py-1 rounded text-[10px] font-semibold inline-flex items-center gap-1 ${
                graphMode === 'speed' ? 'bg-blue-600 text-white' : 'bg-[var(--vx-surface-2)] text-[var(--vx-text-muted)]'
              }`}
            >
              <Gauge className="w-3 h-3" />
              <span>Speed</span>
            </button>

            <button
              onClick={() => setShowAllCurves((v) => !v)}
              title="Show all animated property curves simultaneously"
              className={`px-2 py-1 rounded text-[10px] font-semibold ${
                showAllCurves ? 'bg-indigo-600 text-white' : 'bg-[var(--vx-surface-2)] text-[var(--vx-text-muted)]'
              }`}
            >
              All Curves
            </button>

            <button
              onClick={() => {
                setZoomX(1);
                setPanSec(0);
              }}
              title="Fit entire clip graph to view"
              className="p-1 rounded bg-[var(--vx-surface-2)] hover:text-white text-[var(--vx-text-muted)]"
            >
              <Maximize2 className="w-3 h-3" />
            </button>
            <button
              onClick={() => setZoomX((z) => clamp(z * 1.35, 1, 8))}
              title="Zoom In Graph"
              className="p-1 rounded bg-[var(--vx-surface-2)] hover:text-white text-[var(--vx-text-muted)]"
            >
              <ZoomIn className="w-3 h-3" />
            </button>
            <button
              onClick={() => setZoomX((z) => clamp(z / 1.35, 1, 8))}
              title="Zoom Out Graph"
              className="p-1 rounded bg-[var(--vx-surface-2)] hover:text-white text-[var(--vx-text-muted)]"
            >
              <ZoomOut className="w-3 h-3" />
            </button>
            {zoomX > 1.05 && (
              <button
                onClick={() => setPanSec((p) => (p + viewSpanSec * 0.4 >= totalDur - viewSpanSec * 0.5 ? 0 : p + viewSpanSec * 0.35))}
                title="Pan Graph Window"
                className="p-1 rounded bg-[var(--vx-surface-2)] hover:text-white text-[var(--vx-text-muted)]"
              >
                <MoveHorizontal className="w-3 h-3" />
              </button>
            )}
            <button
              onClick={resetCurveToSmooth}
              title="Reset selected property curve easings"
              className="p-1 rounded bg-[var(--vx-surface-2)] hover:text-white text-[var(--vx-text-muted)]"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
            <button
              onClick={() => setShowBeginnerGuide((v) => !v)}
              title="Beginner Guide to Keyframes & Graph Editor"
              className={`p-1 rounded ${showBeginnerGuide ? 'bg-violet-600 text-white' : 'bg-[var(--vx-surface-2)] text-[var(--vx-text-muted)]'}`}
            >
              <HelpCircle className="w-3 h-3" />
            </button>
          </div>
        </div>

        {showBeginnerGuide && (
          <div className="p-2 rounded-lg border border-violet-500/30 bg-violet-500/10 text-[10px] leading-snug text-slate-200 grid sm:grid-cols-2 gap-1.5">
            <div><strong>Multi-Select & Move:</strong> Shift+Click diamonds or drag a box across empty graph space to select multiple keyframes and move them together.</div>
            <div><strong>Bezier Handles:</strong> Drag the cyan &amp; pink tangent handles on any curve segment to sculpt custom acceleration or overshoot!</div>
          </div>
        )}

        {/* Interactive Graph SVG */}
        <svg
          ref={svgRef}
          viewBox={`0 0 ${w} ${h}`}
          onPointerDown={handleSvgMarqueeStart}
          className="w-full h-44 rounded-lg border border-[var(--vx-border)] bg-[#07070c] touch-none select-none"
        >
          {/* Horizontal grid lines */}
          {[0.2, 0.5, 0.8].map((r) => (
            <line
              key={r}
              x1={pad}
              y1={pad + r * (h - pad * 2)}
              x2={w - pad}
              y2={pad + r * (h - pad * 2)}
              stroke="rgba(255,255,255,0.06)"
            />
          ))}
          <text x={4} y={pad + 8} fill="#64748b" fontSize="9">{maxY.toFixed(1)}</text>
          <text x={4} y={h - pad + 2} fill="#64748b" fontSize="9">{minY.toFixed(1)}</text>

          {/* Live Playhead Cursor Line */}
          <line
            ref={playheadLineRef}
            x1={toX(clamp(currentTime - clip.startTime, 0, clip.duration))}
            y1={pad * 0.5}
            x2={toX(clamp(currentTime - clip.startTime, 0, clip.duration))}
            y2={h - pad * 0.5}
            stroke="#a78bfa"
            strokeWidth="1.2"
            strokeDasharray="3 2"
            opacity="0.85"
          />

          {/* Curves */}
          {sampledCurves.map((curve) => {
            const pathD = curve.samples
              .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${toX(pt.t).toFixed(1)} ${toY(pt.v).toFixed(1)}`)
              .join(' ');
            const isPrimary = curve.prop === effectiveProp;
            return (
              <path
                key={curve.prop}
                d={pathD}
                fill="none"
                stroke={curve.color}
                strokeWidth={isPrimary ? 2.5 : 1.5}
                opacity={isPrimary ? 1 : 0.45}
              />
            );
          })}

          {/* Bezier Control Handles for Selected Segment (Value Mode) */}
          {showBezierHandles && selectedKf && nextKfAfterSelected && p1Svg && p2Svg && (
            <g>
              <line
                x1={toX(selectedKf.time)}
                y1={toY(selectedKf.value)}
                x2={p1Svg.x}
                y2={p1Svg.y}
                stroke="#38bdf8"
                strokeWidth="1.3"
                strokeDasharray="3 2"
              />
              <line
                x1={toX(nextKfAfterSelected.time)}
                y1={toY(nextKfAfterSelected.value)}
                x2={p2Svg.x}
                y2={p2Svg.y}
                stroke="#f472b6"
                strokeWidth="1.3"
                strokeDasharray="3 2"
              />
              <circle
                cx={p1Svg.x}
                cy={p1Svg.y}
                r={5.5}
                fill="#38bdf8"
                stroke="#ffffff"
                strokeWidth={1.5}
                className="cursor-move"
                onPointerDown={(e) => startDragBezierHandle(e, 'p1')}
              />
              <circle
                cx={p2Svg.x}
                cy={p2Svg.y}
                r={5.5}
                fill="#f472b6"
                stroke="#ffffff"
                strokeWidth={1.5}
                className="cursor-move"
                onPointerDown={(e) => startDragBezierHandle(e, 'p2')}
              />
            </g>
          )}

          {/* Marquee Multi-Select Box */}
          {marqueeBox && (
            <rect
              x={marqueeBox.x1}
              y={marqueeBox.y1}
              width={Math.max(1, marqueeBox.x2 - marqueeBox.x1)}
              height={Math.max(1, marqueeBox.y2 - marqueeBox.y1)}
              fill="rgba(139, 92, 246, 0.18)"
              stroke="#a78bfa"
              strokeWidth="1"
              strokeDasharray="3 2"
            />
          )}

          {/* Keyframe Nodes (Draggable + Multi-Selectable) */}
          {keyframes.map((kf) => {
            if (kf.time < viewStartSec - 0.05 || kf.time > viewEndSec + 0.05) return null;
            const cx = toX(kf.time);
            const dt = Math.max(0.004, viewSpanSec / 180);
            const nodeY =
              graphMode === 'value'
                ? kf.value
                : Math.abs(
                    (evaluateKeyframes(keyframes, clamp(kf.time + dt, 0, totalDur), kf.value) -
                      evaluateKeyframes(keyframes, clamp(kf.time - dt, 0, totalDur), kf.value)) /
                      (2 * dt)
                  );
            const cy = toY(nodeY);
            const isSelected = selectedKeyframeIds.includes(kf.id) || kf.id === selectedKf?.id;
            return (
              <g
                key={kf.id}
                className="cursor-move"
                onPointerDown={(e) => startDragKeyframe(e, kf)}
              >
                <rect
                  x={cx - 5.5}
                  y={cy - 5.5}
                  width={11}
                  height={11}
                  transform={`rotate(45 ${cx} ${cy})`}
                  fill={isSelected ? '#38bdf8' : '#a855f7'}
                  stroke="#ffffff"
                  strokeWidth={isSelected ? 2 : 1.3}
                />
              </g>
            );
          })}
        </svg>
      </div>

      {/* Right Selected Keyframe + Interpolation + Presets Sidebar */}
      {selectedKf && (
        <div className="lg:w-72 shrink-0 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-1">
            <span className="font-semibold truncate">
              {selectedInProp.length > 1 ? (
                <span className="text-sky-300">{selectedInProp.length} Keyframes Selected</span>
              ) : (
                <>
                  KF @ <span className="font-mono-num text-violet-300">{selectedKf.time.toFixed(2)}s</span> ·{' '}
                  <span className="font-mono-num text-sky-300">{selectedKf.value.toFixed(2)}</span>
                </>
              )}
            </span>
            <div className="flex items-center gap-1 shrink-0">
              <button
                onClick={() => duplicateKeyframes(clip.id, selectedItemsInProp)}
                className="p-1.5 rounded hover:bg-violet-500/20 text-violet-300"
                title="Duplicate Selected Keyframe(s)"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() =>
                  selectedItemsInProp.length > 1
                    ? deleteKeyframesBatch(clip.id, selectedItemsInProp)
                    : deleteKeyframeFromClip(clip.id, effectiveProp, selectedKf.id)
                }
                className="p-1.5 rounded hover:bg-rose-500/15 text-rose-400"
                title="Delete Selected Keyframe(s)"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-[var(--vx-text-muted)] mb-1">
              Interpolation ({EASING_DEFINITIONS.find((d) => d.id === selectedKf.easing)?.shortDesc})
            </label>
            <select
              value={selectedKf.easing}
              onChange={(e) => updateSelectedEasing(e.target.value as EasingType)}
              title={EASING_DEFINITIONS.find((d) => d.id === selectedKf.easing)?.tooltip}
              className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs"
            >
              {EASING_DEFINITIONS.map((ed) => (
                <option key={ed.id} value={ed.id}>
                  {ed.label} — {ed.shortDesc}
                </option>
              ))}
            </select>
          </div>

          {/* Quick Bezier Curve Buttons */}
          <div className="flex flex-wrap gap-1">
            {QUICK_BEZIER_PRESETS.map((bp) => (
              <button
                key={bp.label}
                onClick={() => updateSelectedEasing(bp.easing, bp.bezier)}
                className="px-1.5 py-0.5 rounded border border-[var(--vx-border)] bg-[var(--vx-surface-2)] hover:border-violet-500 text-[10px] font-medium"
              >
                {bp.label}
              </button>
            ))}
          </div>

          {selectedKf.easing === 'bezier' && selectedKf.bezier && (
            <div className="text-[10px] font-mono-num text-slate-400 bg-[var(--vx-surface-2)] px-2 py-1 rounded border border-[var(--vx-border)]">
              Bezier P1({selectedKf.bezier.x1.toFixed(2)}, {selectedKf.bezier.y1.toFixed(2)}) · P2(
              {selectedKf.bezier.x2.toFixed(2)}, {selectedKf.bezier.y2.toFixed(2)})
            </div>
          )}

          <div className="grid grid-cols-2 gap-1.5">
            <div>
              <label className="block text-[10px] text-[var(--vx-text-muted)]">Time (s)</label>
              <input
                type="number"
                step={0.05}
                min={0}
                max={clip.duration}
                value={Number(selectedKf.time.toFixed(2))}
                onChange={(e) => {
                  const nextT = clamp(Number(e.target.value) || 0, 0, clip.duration);
                  updateClip(clip.id, (c) => ({
                    ...c,
                    keyframes: {
                      ...c.keyframes,
                      [effectiveProp]: (c.keyframes[effectiveProp] || [])
                        .map((k) => (k.id === selectedKf.id ? { ...k, time: nextT } : k))
                        .sort((a, b) => a.time - b.time),
                    },
                  }));
                }}
                className="w-full px-2 py-1 rounded border border-[var(--vx-border)] bg-[var(--vx-surface-2)] font-mono-num"
              />
            </div>
            <div>
              <label className="block text-[10px] text-[var(--vx-text-muted)]">Value</label>
              <input
                type="number"
                step={0.1}
                value={Number(selectedKf.value.toFixed(2))}
                onChange={(e) => {
                  const nextV = Number(e.target.value) || 0;
                  updateClip(clip.id, (c) => ({
                    ...c,
                    keyframes: {
                      ...c.keyframes,
                      [effectiveProp]: (c.keyframes[effectiveProp] || []).map((k) =>
                        k.id === selectedKf.id ? { ...k, value: nextV } : k
                      ),
                    },
                  }));
                }}
                className="w-full px-2 py-1 rounded border border-[var(--vx-border)] bg-[var(--vx-surface-2)] font-mono-num"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] text-[var(--vx-text-muted)] mb-1">Apply Editable Preset</label>
            <select
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) {
                  applyAnimationPreset(clip.id, e.target.value);
                  e.target.value = '';
                }
              }}
              className="w-full px-2 py-1 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-[11px]"
            >
              <option value="" disabled>+ Choose Animation Preset...</option>
              {KEYFRAME_PRESETS.map((pr) => (
                <option key={pr.id} value={pr.id}>
                  {pr.name} ({pr.category})
                </option>
              ))}
            </select>
          </div>
        </div>
      )}
    </div>
  );
};
