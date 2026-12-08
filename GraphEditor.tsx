import React, { useMemo, useRef, useState } from 'react';
import {
  Activity,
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
import { Clip, EasingType, Keyframe } from '../types/vexora';
import {
  EASING_DEFINITIONS,
  KEYFRAME_PRESETS,
  evaluateKeyframes,
  getKeyframePropertyLabel,
} from '../utils/keyframes';
import { clamp } from '../utils/math';

const CURVE_COLORS = ['#8b5cf6', '#38bdf8', '#10b981', '#f59e0b', '#f43f5e', '#ec4899'];

export const GraphEditor: React.FC<{ clip: Clip }> = ({ clip }) => {
  const { updateClip, deleteKeyframeFromClip, setCurrentTime, applyAnimationPreset, notify } = useVexora();
  const propKeys = useMemo(
    () => Object.keys(clip.keyframes).filter((k) => (clip.keyframes[k] || []).length > 0),
    [clip.keyframes]
  );

  const [activeProp, setActiveProp] = useState<string>(propKeys[0] || '');
  const [selectedKfId, setSelectedKfId] = useState<string | null>(null);
  const [graphMode, setGraphMode] = useState<'value' | 'speed'>('value');
  const [showAllCurves, setShowAllCurves] = useState(false);
  const [zoomX, setZoomX] = useState(1);
  const [panSec, setPanSec] = useState(0);
  const [showBeginnerGuide, setShowBeginnerGuide] = useState(false);

  const svgRef = useRef<SVGSVGElement | null>(null);

  const effectiveProp = propKeys.includes(activeProp) ? activeProp : propKeys[0] || '';
  const keyframes = useMemo(
    () => [...(clip.keyframes[effectiveProp] || [])].sort((a, b) => a.time - b.time),
    [clip.keyframes, effectiveProp]
  );

  const selectedKf: Keyframe | undefined =
    keyframes.find((k) => k.id === selectedKfId) || keyframes[0];

  const selectedKfIdx = selectedKf ? keyframes.findIndex((k) => k.id === selectedKf.id) : -1;
  const nextKfAfterSelected = selectedKfIdx >= 0 && selectedKfIdx < keyframes.length - 1 ? keyframes[selectedKfIdx + 1] : undefined;

  if (propKeys.length === 0) {
    return (
      <div className="p-4 text-center space-y-2.5 bg-[var(--vx-surface)] border-t border-[var(--vx-border)]">
        <div className="text-xs text-[var(--vx-text-muted)]">
          No keyframes on <strong>"{clip.name}"</strong> yet. Click any diamond keyframe toggle or apply an animation preset below to inspect curves.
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

  const totalDur = Math.max(0.2, clip.duration);
  const viewSpanSec = totalDur / Math.max(0.5, zoomX);
  const viewStartSec = clamp(panSec, 0, Math.max(0, totalDur - viewSpanSec));
  const viewEndSec = viewStartSec + viewSpanSec;

  const w = 580;
  const h = 164;
  const pad = 20;

  const curvesToRender = showAllCurves ? propKeys : [effectiveProp];

  // Sample values or speeds across curves to calculate clean Y bounds
  const sampledCurves = useMemo(() => {
    const out: {
      prop: string;
      color: string;
      kfs: Keyframe[];
      samples: { t: number; v: number }[];
    }[] = [];

    const steps = 80;
    curvesToRender.forEach((prop, idx) => {
      const kfs = [...(clip.keyframes[prop] || [])].sort((a, b) => a.time - b.time);
      if (kfs.length === 0) return;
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

  const allY = sampledCurves.flatMap((c) => c.samples.map((s) => s.v));
  const rawMin = allY.length ? Math.min(...allY) : 0;
  const rawMax = allY.length ? Math.max(...allY) : 1;
  const margin = Math.max(0.1, (rawMax - rawMin) * 0.14);
  const minY = graphMode === 'speed' ? 0 : rawMin - margin;
  const maxY = rawMax + margin;
  const spanY = Math.max(0.001, maxY - minY);

  const toX = (t: number) => pad + ((t - viewStartSec) / Math.max(0.001, viewSpanSec)) * (w - pad * 2);
  const toY = (v: number) => h - pad - ((v - minY) / spanY) * (h - pad * 2);
  const fromSvgClient = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { t: viewStartSec, v: 0, nx: 0, ny: 0 };
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / Math.max(1, rect.width)) * w;
    const sy = ((clientY - rect.top) / Math.max(1, rect.height)) * h;
    const t = clamp(viewStartSec + ((sx - pad) / (w - pad * 2)) * viewSpanSec, 0, totalDur);
    const v = minY + ((h - pad - sy) / (h - pad * 2)) * spanY;
    return { t, v, sx, sy };
  };

  const startDragKeyframe = (e: React.PointerEvent, kf: Keyframe) => {
    e.stopPropagation();
    setSelectedKfId(kf.id);
    setCurrentTime(clip.startTime + kf.time);

    const onMove = (ev: PointerEvent) => {
      const { t, v } = fromSvgClient(ev.clientX, ev.clientY);
      updateClip(
        clip.id,
        (c) => ({
          ...c,
          keyframes: {
            ...c.keyframes,
            [effectiveProp]: (c.keyframes[effectiveProp] || [])
              .map((item) =>
                item.id === kf.id
                  ? {
                      ...item,
                      time: clamp(t, 0, c.duration),
                      value: graphMode === 'value' ? Number(v.toFixed(2)) : item.value,
                    }
                  : item
              )
              .sort((a, b) => a.time - b.time),
          },
        }),
        false
      );
      setCurrentTime(clip.startTime + clamp(t, 0, clip.duration));
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startDragBezierHandle = (e: React.PointerEvent, handle: 'p1' | 'p2') => {
    e.stopPropagation();
    if (!selectedKf || !nextKfAfterSelected) return;
    const k0 = selectedKf;
    const k1 = nextKfAfterSelected;

    const onMove = (ev: PointerEvent) => {
      const { t, v } = fromSvgClient(ev.clientX, ev.clientY);
      const dt = Math.max(0.01, k1.time - k0.time);
      const dv = k1.value - k0.value;
      const nx = clamp((t - k0.time) / dt, 0.01, 0.99);
      const ny = Math.abs(dv) > 0.001 ? clamp((v - k0.value) / dv, -0.6, 1.6) : 0.5;
      const prevBez = k0.bezier || { x1: 0.42, y1: 0, x2: 0.58, y2: 1 };
      const nextBez =
        handle === 'p1'
          ? { ...prevBez, x1: Number(nx.toFixed(2)), y1: Number(ny.toFixed(2)) }
          : { ...prevBez, x2: Number(nx.toFixed(2)), y2: Number(ny.toFixed(2)) };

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
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const updateSelectedEasing = (easing: EasingType) => {
    if (!selectedKf) return;
    updateClip(clip.id, (c) => ({
      ...c,
      keyframes: {
        ...c.keyframes,
        [effectiveProp]: (c.keyframes[effectiveProp] || []).map((k) =>
          k.id === selectedKf.id
            ? { ...k, easing, bezier: k.bezier || { x1: 0.42, y1: 0, x2: 0.58, y2: 1 } }
            : k
        ),
      },
    }));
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

  const currentBezier = selectedKf?.bezier || { x1: 0.42, y1: 0, x2: 0.58, y2: 1 };
  const p1Svg =
    selectedKf && nextKfAfterSelected && graphMode === 'value'
      ? {
          x: toX(selectedKf.time + currentBezier.x1 * (nextKfAfterSelected.time - selectedKf.time)),
          y: toY(selectedKf.value + currentBezier.y1 * (nextKfAfterSelected.value - selectedKf.value)),
        }
      : null;
  const p2Svg =
    selectedKf && nextKfAfterSelected && graphMode === 'value'
      ? {
          x: toX(selectedKf.time + currentBezier.x2 * (nextKfAfterSelected.time - selectedKf.time)),
          y: toY(selectedKf.value + currentBezier.y2 * (nextKfAfterSelected.value - selectedKf.value)),
        }
      : null;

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
                    : 'bg-[var(--vx-surface-2)] text-[var(--vx-text-muted)]'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: CURVE_COLORS[idx % CURVE_COLORS.length] }}
                />
                <span>{getKeyframePropertyLabel(pk)}</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1 shrink-0">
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
              onClick={() => setZoomX((z) => clamp(z * 1.35, 1, 6))}
              title="Zoom In Graph"
              className="p-1 rounded bg-[var(--vx-surface-2)] hover:text-white text-[var(--vx-text-muted)]"
            >
              <ZoomIn className="w-3 h-3" />
            </button>
            <button
              onClick={() => setZoomX((z) => clamp(z / 1.35, 1, 6))}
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
            <div><strong>Value Graph:</strong> Shows exact property numbers over time. Drag diamonds up/down to change value, left/right to retime.</div>
            <div><strong>Speed Graph & Handles:</strong> Speed shows velocity (spikes = fast motion). Drag cyan Bezier handles to sculpt custom easing!</div>
          </div>
        )}

        {/* Interactive Graph SVG */}
        <svg
          ref={svgRef}
          viewBox={`0 0 ${w} ${h}`}
          className="w-full h-40 rounded-lg border border-[var(--vx-border)] bg-[#07070c] touch-none select-none"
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
                opacity={isPrimary ? 1 : 0.48}
              />
            );
          })}

          {/* Bezier Control Handles for Selected Segment (Value Mode) */}
          {selectedKf && nextKfAfterSelected && p1Svg && p2Svg && (selectedKf.easing === 'bezier' || selectedKf.easing === 'ease-in-out') && (
            <g>
              <line
                x1={toX(selectedKf.time)}
                y1={toY(selectedKf.value)}
                x2={p1Svg.x}
                y2={p1Svg.y}
                stroke="#38bdf8"
                strokeWidth="1.2"
                strokeDasharray="3 2"
              />
              <line
                x1={toX(nextKfAfterSelected.time)}
                y1={toY(nextKfAfterSelected.value)}
                x2={p2Svg.x}
                y2={p2Svg.y}
                stroke="#38bdf8"
                strokeWidth="1.2"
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

          {/* Keyframe Nodes (Draggable) */}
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
            const active = kf.id === selectedKf?.id;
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
                  fill={active ? '#38bdf8' : '#a855f7'}
                  stroke="#ffffff"
                  strokeWidth={1.5}
                />
              </g>
            );
          })}
        </svg>
      </div>

      {/* Right Selected Keyframe + Interpolation + Presets Sidebar */}
      {selectedKf && (
        <div className="lg:w-72 shrink-0 space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold">
              Keyframe @ <span className="font-mono-num text-violet-300">{selectedKf.time.toFixed(2)}s</span> ·{' '}
              <span className="font-mono-num text-sky-300">{selectedKf.value.toFixed(2)}</span>
            </span>
            <button
              onClick={() => deleteKeyframeFromClip(clip.id, effectiveProp, selectedKf.id)}
              className="p-1.5 rounded hover:bg-rose-500/15 text-rose-400"
              title="Delete Keyframe"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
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
                step={1}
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

