import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ClipboardCopy,
  ClipboardPaste,
  Columns2,
  Copy,
  Crosshair,
  Diamond,
  Eye,
  EyeOff,
  HelpCircle,
  Power,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import { BEAT_ANIMATION_PRESETS } from '../engine/beatEngine';
import { getEffectDefinition } from '../effects/effectRegistry';
import { getVideoElement } from '../engine/mediaLoader';
import { trackVideoPoint } from '../engine/motionTracker';
import {
  analyzeClipVisionTracks,
  getVisionDetectionStatus,
  subscribeVisionStatus,
} from '../engine/visionSegmentation';
import { useVexora } from '../state/useVexoraStore';
import { TRANSITION_CATALOG } from '../transitions/transitionRegistry';
import {
  BeatAnimationPresetId,
  BlendMode,
  Clip,
  EasingType,
  EffectTargetScope,
  MaskShapeType,
  Object3DModelType,
  ShapeType,
  TextAnimationPreset,
} from '../types/vexora';
import { BLEND_MODE_CATALOG, getBlendModeDescription } from '../utils/blendModes';
import { createDefaultAdjust, createDefaultBeatSyncConfig, createDefaultBorderShadow } from '../utils/defaults';
import { KEYFRAME_PRESETS } from '../utils/keyframes';
import { clamp, generateId } from '../utils/math';
import { ColorScopesPanel, ColorWheelsControl } from './ColorScopesPanel';

type InspectorTab = 'transform' | 'effects' | 'style' | 'mask' | 'audio' | 'layer';

const FONT_CHOICES = [
  'Plus Jakarta Sans',
  'Manrope',
  'JetBrains Mono',
  'Georgia',
  'Impact',
  'Arial',
  'Courier New',
];

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  tooltip?: string;
  kfActive?: boolean;
  kfAny?: boolean;
  onToggleKf?: () => void;
  kfTutorialTarget?: string;
  touchFriendly?: boolean;
  showTooltips?: boolean;
  onChange: (v: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  tooltip,
  kfActive,
  kfAny,
  onToggleKf,
  kfTutorialTarget,
  touchFriendly,
  showTooltips,
  onChange,
}) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between gap-2 text-xs">
      <div className="flex items-center gap-1 min-w-0">
        <span className="font-medium truncate">{label}</span>
        {tooltip && showTooltips && (
          <span title={tooltip} className="text-[var(--vx-text-muted)] cursor-help shrink-0">
            <HelpCircle className="w-3 h-3" />
          </span>
        )}
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <input
          type="number"
          value={Number((value || 0).toFixed(2))}
          min={min}
          max={max}
          step={step}
          onChange={(e) => onChange(Number(e.target.value))}
          className="w-16 px-1.5 py-0.5 rounded border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-[11px] font-mono-num text-right"
        />
        {unit && <span className="text-[10px] text-[var(--vx-text-muted)]">{unit}</span>}
        {onToggleKf && (
          <button
            data-tutorial-target={kfTutorialTarget}
            onClick={onToggleKf}
            title={kfActive ? 'Remove Keyframe at Playhead' : 'Add Keyframe at Playhead'}
            className={`p-1 rounded ${
              kfActive
                ? 'text-amber-400 bg-amber-500/20'
                : kfAny
                  ? 'text-violet-400'
                  : 'text-[var(--vx-text-muted)] hover:text-[var(--vx-text)]'
            }`}
          >
            <Diamond className="w-3 h-3" fill={kfActive ? 'currentColor' : 'none'} />
          </button>
        )}
      </div>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className={touchFriendly ? 'vx-slider-touch w-full' : 'vx-slider w-full'}
    />
  </div>
);

type CurvePoint = [number, number];

const DEFAULT_CURVES_MAP: Record<string, CurvePoint[]> = {
  rgb: [[0, 0], [0.25, 0.21], [0.75, 0.81], [1, 1]],
  red: [[0, 0], [0.5, 0.5], [1, 1]],
  green: [[0, 0], [0.5, 0.5], [1, 1]],
  blue: [[0, 0], [0.5, 0.5], [1, 1]],
};

const CURVE_COLORS: Record<string, string> = {
  rgb: '#a78bfa',
  red: '#ef4444',
  green: '#22c55e',
  blue: '#38bdf8',
};

const CurvesSplineEditor: React.FC<{
  channel: string;
  curvePointsJson: string;
  onChangeJson: (nextJson: string) => void;
}> = ({ channel, curvePointsJson, onChangeJson }) => {
  const svgRef = React.useRef<SVGSVGElement | null>(null);
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  const parsedMap = useMemo(() => {
    try {
      const obj = JSON.parse(curvePointsJson || '{}');
      return {
        rgb: Array.isArray(obj.rgb) && obj.rgb.length >= 2 ? obj.rgb : DEFAULT_CURVES_MAP.rgb,
        red: Array.isArray(obj.red) && obj.red.length >= 2 ? obj.red : DEFAULT_CURVES_MAP.red,
        green: Array.isArray(obj.green) && obj.green.length >= 2 ? obj.green : DEFAULT_CURVES_MAP.green,
        blue: Array.isArray(obj.blue) && obj.blue.length >= 2 ? obj.blue : DEFAULT_CURVES_MAP.blue,
      } as Record<string, CurvePoint[]>;
    } catch {
      return { ...DEFAULT_CURVES_MAP };
    }
  }, [curvePointsJson]);

  const activeKey = channel in parsedMap ? channel : 'rgb';
  const points = useMemo(
    () => [...parsedMap[activeKey]].sort((a, b) => a[0] - b[0]),
    [parsedMap, activeKey]
  );

  const commitPoints = (nextPts: CurvePoint[]) => {
    const sorted = [...nextPts].sort((a, b) => a[0] - b[0]);
    onChangeJson(JSON.stringify({ ...parsedMap, [activeKey]: sorted }));
  };

  const toNorm = (clientX: number, clientY: number): CurvePoint => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return [0.5, 0.5];
    const nx = clamp((clientX - rect.left) / rect.width, 0, 1);
    const ny = clamp(1 - (clientY - rect.top) / rect.height, 0, 1);
    return [Number(nx.toFixed(3)), Number(ny.toFixed(3))];
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (dragIdx === null) return;
    const [nx, ny] = toNorm(e.clientX, e.clientY);
    const next = [...points];
    const minX = dragIdx === 0 ? 0 : next[dragIdx - 1][0] + 0.02;
    const maxX = dragIdx === next.length - 1 ? 1 : next[dragIdx + 1][0] - 0.02;
    const clampedX = dragIdx === 0 ? 0 : dragIdx === next.length - 1 ? 1 : clamp(nx, minX, maxX);
    next[dragIdx] = [Number(clampedX.toFixed(3)), ny];
    commitPoints(next);
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (dragIdx !== null || e.button !== 0) return;
    const [nx, ny] = toNorm(e.clientX, e.clientY);
    if (points.some((pt) => Math.hypot(pt[0] - nx, pt[1] - ny) < 0.06)) return;
    commitPoints([...points, [nx, ny]]);
  };

  const W = 180;
  const H = 150;
  const polyPoints = points.map(([x, y]) => `${(x * W).toFixed(1)},${((1 - y) * H).toFixed(1)}`).join(' ');

  return (
    <div className="p-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface)] space-y-2">
      <div className="flex items-center justify-between text-[10px]">
        <span className="font-semibold text-[var(--vx-text-muted)] uppercase">
          {activeKey} Spline ({points.length} pts)
        </span>
        <button
          type="button"
          onClick={() => commitPoints([[0, 0], [0.5, 0.5], [1, 1]])}
          className="text-violet-400 hover:underline font-semibold"
        >
          Reset Channel
        </button>
      </div>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={() => setDragIdx(null)}
        onPointerLeave={() => setDragIdx(null)}
        className="w-full h-36 rounded bg-[#09090f] border border-[var(--vx-border)] touch-none cursor-crosshair select-none"
      >
        {[0.25, 0.5, 0.75].map((g) => (
          <g key={g}>
            <line x1={g * W} y1={0} x2={g * W} y2={H} stroke="rgba(255,255,255,0.08)" strokeWidth={1} />
            <line x1={0} y1={g * H} x2={W} y2={g * H} stroke="rgba(255,255,255,0.08)" strokeWidth={1} />
          </g>
        ))}
        <line x1={0} y1={H} x2={W} y2={0} stroke="rgba(255,255,255,0.16)" strokeDasharray="3 3" strokeWidth={1} />
        <polyline fill="none" stroke={CURVE_COLORS[activeKey]} strokeWidth={2.2} points={polyPoints} />
        {points.map(([px, py], i) => (
          <circle
            key={i}
            cx={px * W}
            cy={(1 - py) * H}
            r={5}
            fill={CURVE_COLORS[activeKey]}
            stroke="#ffffff"
            strokeWidth={1.5}
            className="cursor-grab active:cursor-grabbing"
            onPointerDown={(e) => {
              e.stopPropagation();
              setDragIdx(i);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              if (i > 0 && i < points.length - 1) {
                commitPoints(points.filter((_, idx) => idx !== i));
              }
            }}
          />
        ))}
      </svg>
    </div>
  );
};

interface LiquifyStrokeItem {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  size: number;
  strength: number;
  mode: 'push' | 'pull' | 'swirl';
}

const LiquifyBrushPad: React.FC<{
  strokesJson: string;
  brushSize: number;
  strength: number;
  mode: 'push' | 'pull' | 'swirl';
  onChangeJson: (nextJson: string) => void;
}> = ({ strokesJson, brushSize, strength, mode, onChangeJson }) => {
  const padRef = React.useRef<SVGSVGElement | null>(null);
  const lastPtRef = React.useRef<{ x: number; y: number } | null>(null);

  const strokes = useMemo<LiquifyStrokeItem[]>(() => {
    try {
      const parsed = JSON.parse(strokesJson || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, [strokesJson]);

  const toNorm = (clientX: number, clientY: number) => {
    const rect = padRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return { x: 0.5, y: 0.5 };
    return {
      x: clamp((clientX - rect.left) / rect.width, 0, 1),
      y: clamp((clientY - rect.top) / rect.height, 0, 1),
    };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!lastPtRef.current) return;
    const pt = toNorm(e.clientX, e.clientY);
    if (Math.hypot(pt.x - lastPtRef.current.x, pt.y - lastPtRef.current.y) < 0.03) return;
    const nextStroke: LiquifyStrokeItem = {
      x1: Number(lastPtRef.current.x.toFixed(3)),
      y1: Number(lastPtRef.current.y.toFixed(3)),
      x2: Number(pt.x.toFixed(3)),
      y2: Number(pt.y.toFixed(3)),
      size: clamp((brushSize || 28) / 100, 0.05, 0.8),
      strength: clamp((strength || 55) / 100, 0.05, 1),
      mode,
    };
    lastPtRef.current = pt;
    onChangeJson(JSON.stringify([...strokes.slice(-39), nextStroke]));
  };

  return (
    <div className="p-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface)] space-y-1.5">
      <div className="flex items-center justify-between text-[10px]">
        <span className="font-semibold text-[var(--vx-text-muted)]">
          Drag to warp ({strokes.length} strokes)
        </span>
        <div className="flex items-center gap-2">
          {strokes.length > 0 && (
            <button
              type="button"
              onClick={() => onChangeJson(JSON.stringify(strokes.slice(0, -1)))}
              className="text-sky-400 hover:underline font-semibold"
            >
              Undo
            </button>
          )}
          <button
            type="button"
            onClick={() => onChangeJson('[]')}
            className="text-rose-400 hover:underline font-semibold"
          >
            Reset Strokes
          </button>
        </div>
      </div>
      <svg
        ref={padRef}
        viewBox="0 0 180 100"
        onPointerDown={(e) => {
          lastPtRef.current = toNorm(e.clientX, e.clientY);
        }}
        onPointerMove={handlePointerMove}
        onPointerUp={() => {
          lastPtRef.current = null;
        }}
        onPointerLeave={() => {
          lastPtRef.current = null;
        }}
        className="w-full h-24 rounded bg-[#09090f] border border-[var(--vx-border)] touch-none cursor-crosshair select-none"
      >
        <rect x={18} y={12} width={144} height={76} fill="none" stroke="rgba(255,255,255,0.1)" strokeDasharray="3 3" />
        {strokes.map((s, idx) => (
          <g key={idx}>
            <line
              x1={s.x1 * 180}
              y1={s.y1 * 100}
              x2={s.x2 * 180}
              y2={s.y2 * 100}
              stroke={s.mode === 'swirl' ? '#38bdf8' : s.mode === 'pull' ? '#f472b6' : '#a78bfa'}
              strokeWidth={2}
              strokeLinecap="round"
            />
            <circle cx={s.x2 * 180} cy={s.y2 * 100} r={2.5} fill="#ffffff" />
          </g>
        ))}
      </svg>
    </div>
  );
};

const CornerPinPad: React.FC<{
  params: Record<string, number | boolean | string>;
  onUpdateCorner: (keyX: string, xVal: number, keyY: string, yVal: number) => void;
  onResetQuad: () => void;
}> = ({ params, onUpdateCorner, onResetQuad }) => {
  const svgRef = React.useRef<SVGSVGElement | null>(null);
  const [dragging, setDragging] = useState<'tl' | 'tr' | 'br' | 'bl' | null>(null);

  const tl = { x: Number(params.topLeftX ?? 6), y: Number(params.topLeftY ?? 8) };
  const tr = { x: Number(params.topRightX ?? 94), y: Number(params.topRightY ?? 8) };
  const br = { x: Number(params.bottomRightX ?? 100), y: Number(params.bottomRightY ?? 100) };
  const bl = { x: Number(params.bottomLeftX ?? 0), y: Number(params.bottomLeftY ?? 100) };

  const W = 180;
  const H = 108;
  const pad = 16;
  const innerW = W - pad * 2;
  const innerH = H - pad * 2;
  const toSvg = (pt: { x: number; y: number }) => ({
    x: pad + (pt.x / 100) * innerW,
    y: pad + (pt.y / 100) * innerH,
  });

  const handleMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * W;
    const sy = ((e.clientY - rect.top) / rect.height) * H;
    const pctX = Number(clamp(((sx - pad) / innerW) * 100, -30, 130).toFixed(1));
    const pctY = Number(clamp(((sy - pad) / innerH) * 100, -30, 130).toFixed(1));
    if (dragging === 'tl') onUpdateCorner('topLeftX', pctX, 'topLeftY', pctY);
    if (dragging === 'tr') onUpdateCorner('topRightX', pctX, 'topRightY', pctY);
    if (dragging === 'br') onUpdateCorner('bottomRightX', pctX, 'bottomRightY', pctY);
    if (dragging === 'bl') onUpdateCorner('bottomLeftX', pctX, 'bottomLeftY', pctY);
  };

  const ptsSvg = [toSvg(tl), toSvg(tr), toSvg(br), toSvg(bl)];
  const polyStr = ptsSvg.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const corners: { id: 'tl' | 'tr' | 'br' | 'bl'; label: string; pt: { x: number; y: number } }[] = [
    { id: 'tl', label: 'TL', pt: ptsSvg[0] },
    { id: 'tr', label: 'TR', pt: ptsSvg[1] },
    { id: 'br', label: 'BR', pt: ptsSvg[2] },
    { id: 'bl', label: 'BL', pt: ptsSvg[3] },
  ];

  return (
    <div className="p-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface)] space-y-1.5">
      <div className="flex items-center justify-between text-[10px]">
        <span className="font-semibold text-[var(--vx-text-muted)]">Drag 4 Corner Pins</span>
        <button type="button" onClick={onResetQuad} className="text-violet-400 hover:underline font-semibold">
          Reset Quad
        </button>
      </div>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        onPointerMove={handleMove}
        onPointerUp={() => setDragging(null)}
        onPointerLeave={() => setDragging(null)}
        className="w-full h-28 rounded bg-[#09090f] border border-[var(--vx-border)] touch-none select-none"
      >
        <rect x={pad} y={pad} width={innerW} height={innerH} fill="none" stroke="rgba(255,255,255,0.12)" strokeDasharray="3 3" />
        <polygon points={polyStr} fill="rgba(139,92,246,0.18)" stroke="#a78bfa" strokeWidth={1.6} />
        {corners.map((c) => (
          <g
            key={c.id}
            onPointerDown={(e) => {
              e.stopPropagation();
              setDragging(c.id);
            }}
            className="cursor-grab active:cursor-grabbing"
          >
            <circle cx={c.pt.x} cy={c.pt.y} r={6} fill="#8b5cf6" stroke="#ffffff" strokeWidth={1.5} />
          </g>
        ))}
      </svg>
    </div>
  );
};

export const RightInspectorPanel: React.FC<{
  touchFriendly?: boolean;
  onStartPickTracking?: () => void;
  onStartPickVisionPoint?: (
    clipId: string,
    effectId: string,
    paramX: string,
    paramY: string,
    label: string
  ) => void;
  trackingPickMode?: boolean;
}> = ({ touchFriendly = false, onStartPickTracking, onStartPickVisionPoint, trackingPickMode = false }) => {
  const {
    activeProject: project,
    selectedClipId,
    currentTime,
    importedAssets,
    importedFonts,
    openCompoundClip,
    duplicateCompoundClip,
    uncompoundClip,
    applyBeatPresetToClip,
    updateClip,
    updateEffectParam,
    toggleEffectEnabled,
    reorderEffect,
    removeEffectFromClip,
    duplicateEffectOnClip,
    resetSingleEffect,
    resetAllEffectsOnClip,
    copyEffectsFromClip,
    pasteEffectsToClip,
    saveClipEffectsAsPreset,
    updateFilterOnClip,
    removeFilterFromClip,
    reorderFilterOnClip,
    setAnimatedClipProp,
    applyAnimationPreset,
    addOrUpdateKeyframe,
    deleteKeyframeFromClip,
    beforeAfterCompare,
    setBeforeAfterCompare,
    requestedRightTab,
    openEditorLeftTab,
    settings,
    updateSettings,
    notify,
  } = useVexora();

  const [tab, setTab] = useState<InspectorTab>('transform');
  const [presetName, setPresetName] = useState('');
  const [presetCat, setPresetCat] = useState('Custom');
  const [showPresetForm, setShowPresetForm] = useState(false);
  const [trackingPct, setTrackingPct] = useState<number | null>(null);
  const [visionTrackPct, setVisionTrackPct] = useState<number | null>(null);
  const [, setVisionTick] = useState(0);

  useEffect(() => {
    return subscribeVisionStatus(() => setVisionTick((v) => v + 1));
  }, []);

  useEffect(() => {
    if (requestedRightTab?.tab) {
      setTab(requestedRightTab.tab as InspectorTab);
    }
  }, [requestedRightTab]);

  const clip: Clip | undefined = useMemo(
    () => project?.clips.find((c) => c.id === selectedClipId),
    [project, selectedClipId]
  );

  const importedLuts = useMemo(
    () => importedAssets.filter((a) => a.assetKind === 'lut' && a.lutData),
    [importedAssets]
  );

  const customFonts = useMemo(() => {
    const names = new Set(FONT_CHOICES);
    if (project) {
      project.media
        .filter((m) => m.kind === 'font')
        .forEach((m) => names.add(m.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9 _-]/g, '')));
    }
    importedFonts.forEach((f) => {
      const fam = f.fontFamily || f.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9 _-]/g, '');
      if (fam) names.add(fam);
    });
    return Array.from(names);
  }, [project, importedFonts]);

  if (!project || !clip) {
    return (
      <div
        data-tutorial-target="inspector-panel"
        className="h-full flex flex-col items-center justify-center p-6 text-center bg-[var(--vx-surface)] text-[var(--vx-text-muted)]"
      >
        <div className="text-sm font-semibold text-[var(--vx-text)]">No Layer Selected</div>
        <p className="text-xs mt-1 max-w-xs leading-relaxed">
          Click any video, image, overlay, text, shape, effect, filter, 3D, audio, or adjustment clip on the timeline to inspect and animate it.
        </p>
      </div>
    );
  }

  const editorMode = settings.interfacePrefs.editorMode || 'advanced';
  const localTime = clamp(currentTime - clip.startTime, 0, clip.duration);

  const hasKeyframeNear = (propKey: string) =>
    (clip.keyframes[propKey] || []).find((k) => Math.abs(k.time - localTime) < 0.05);

  const toggleKeyframe = (propKey: string, currentValue: number) => {
    const existing = hasKeyframeNear(propKey);
    if (existing) {
      deleteKeyframeFromClip(clip.id, propKey, existing.id);
    } else {
      addOrUpdateKeyframe(clip.id, propKey, {
        id: generateId('kf'),
        time: localTime,
        value: currentValue,
        easing: 'ease-in-out',
      });
    }
  };

  const renderSlider = (
    label: string,
    value: number,
    min: number,
    max: number,
    onChange: (v: number) => void,
    opts?: { step?: number; unit?: string; tooltip?: string; kfKey?: string; kfValue?: number; kfTutorialTarget?: string }
  ) => (
    <SliderRow
      label={label}
      value={value}
      min={min}
      max={max}
      step={opts?.step}
      unit={opts?.unit}
      tooltip={opts?.tooltip}
      touchFriendly={touchFriendly}
      showTooltips={settings.interfacePrefs.showTooltips}
      kfActive={opts?.kfKey ? Boolean(hasKeyframeNear(opts.kfKey)) : undefined}
      kfAny={opts?.kfKey ? (clip.keyframes[opts.kfKey]?.length || 0) > 0 : undefined}
      kfTutorialTarget={opts?.kfTutorialTarget}
      onToggleKf={opts?.kfKey ? () => toggleKeyframe(opts.kfKey!, opts.kfValue ?? value) : undefined}
      onChange={onChange}
    />
  );

  const handleRunTracker = async () => {
    if (clip.kind !== 'video' || !clip.mediaId) {
      notify('Motion tracking requires a Video clip with moving frames.', 'info');
      return;
    }
    const vid = getVideoElement(clip.mediaId);
    if (!vid) {
      notify('Video element is still loading. Wait a moment and retry.', 'error');
      return;
    }
    const point = clip.motionTrack?.point || {
      id: 'pt1',
      label: 'Track Point 1',
      x: 0.5,
      y: 0.5,
      searchRadius: 20,
      patchSize: 12,
    };

    setTrackingPct(0);
    updateClip(
      clip.id,
      (c) => ({
        ...c,
        motionTrack: {
          status: 'tracking',
          point,
          samples: [],
          appliedToPosition: c.motionTrack?.appliedToPosition || false,
        },
      }),
      false
    );

    const res = await trackVideoPoint(
      vid,
      clip,
      point,
      project.settings.width,
      project.settings.height,
      (pct) => setTrackingPct(pct)
    );
    setTrackingPct(null);

    updateClip(clip.id, (c) => ({
      ...c,
      motionTrack: {
        status: res.status,
        message: res.message,
        point,
        samples: res.samples,
        appliedToPosition: res.status === 'completed',
      },
    }));
    notify(res.message, res.status === 'completed' ? 'success' : 'error');
  };

  const isTargetableModifier =
    clip.kind === 'effect-layer' ||
    clip.kind === 'effect' ||
    clip.kind === 'filter-layer' ||
    clip.kind === 'filter' ||
    clip.kind === 'adjustment';

  const availableTabs: { id: InspectorTab; label: string }[] = [
    { id: 'transform', label: 'Transform' },
    { id: 'effects', label: `FX (${clip.effects.length + (clip.filters?.length || 0)})` },
    ...(clip.kind === 'text' || clip.kind === 'shape' || (clip.kind === 'overlay' && (clip.textStyle || clip.shapeStyle))
      ? [{ id: 'style' as const, label: clip.textStyle ? 'Text' : 'Shape' }]
      : []),
    ...(editorMode === 'advanced' ? [{ id: 'mask' as const, label: 'Mask / Track' }] : []),
    ...(clip.kind === 'audio' || clip.kind === 'video' || clip.kind === 'overlay'
      ? [{ id: 'audio' as const, label: 'Audio' }]
      : []),
    { id: 'layer', label: 'Blend & Time' },
  ];

  const effectiveTab = availableTabs.some((t) => t.id === tab) ? tab : 'transform';

  return (
    <div data-tutorial-target="inspector-panel" className="flex flex-col h-full bg-[var(--vx-surface)] text-[var(--vx-text)]">
      {/* Clip Header + Mode Switcher */}
      <div className="px-3 py-2 border-b border-[var(--vx-border)] flex items-center justify-between gap-2">
        <input
          type="text"
          value={clip.name}
          onChange={(e) => updateClip(clip.id, (c) => ({ ...c, name: e.target.value }), false)}
          className="font-semibold text-xs bg-transparent border-b border-transparent focus:border-violet-500 focus:outline-none truncate flex-1"
        />
        <span className="text-[10px] font-mono-num text-violet-300 uppercase shrink-0">{clip.kind}</span>
        <button
          onClick={() =>
            updateSettings((s) => ({
              ...s,
              interfacePrefs: { ...s.interfacePrefs, editorMode: editorMode === 'basic' ? 'advanced' : 'basic' },
            }))
          }
          className="px-2 py-0.5 rounded border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-[10px] font-semibold"
        >
          {editorMode === 'basic' ? 'Basic' : 'Pro'}
        </button>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1.5 border-b border-[var(--vx-border)] overflow-x-auto">
        {availableTabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 ${
              effectiveTab === t.id
                ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white'
                : 'text-[var(--vx-text-muted)] hover:bg-[var(--vx-surface-2)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-4">
        {/* Compound Clip Nested Controls */}
        {clip.kind === 'compound' && (
          <div className="p-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-emerald-300">Compound Clip Container</span>
              <span className="text-[10px] font-mono-num text-emerald-200">
                {clip.compoundData?.clips.length || 0} inner clips
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                onClick={() => openCompoundClip(clip.id)}
                className="py-1.5 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold"
              >
                Edit Inside
              </button>
              <button
                onClick={() => duplicateCompoundClip(clip.id)}
                className="py-1.5 px-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface)] text-[11px] font-semibold"
              >
                Duplicate
              </button>
              <button
                onClick={() => uncompoundClip(clip.id)}
                className="py-1.5 px-2 rounded-lg border border-amber-500/40 bg-amber-500/15 text-amber-200 text-[11px] font-semibold"
              >
                Uncompound
              </button>
            </div>
          </div>
        )}

        {/* Effect / Filter Track Target Selector Card */}
        {isTargetableModifier && (
          <div className="p-3 rounded-xl border border-violet-500/35 bg-violet-500/10 space-y-2 text-xs">
            <div className="flex items-center justify-between font-bold text-violet-300">
              <span>Effect / Filter Target Scope</span>
              <button
                onClick={() =>
                  updateClip(clip.id, (c) => ({
                    ...c,
                    effectTarget: { scope: 'adjustment-layer', targetClipId: null, targetClipIds: [] },
                  }))
                }
                className="text-[10px] hover:underline"
              >
                Reset
              </button>
            </div>
            <select
              value={clip.effectTarget?.scope || 'adjustment-layer'}
              onChange={(e) =>
                updateClip(clip.id, (c) => ({
                  ...c,
                  effectTarget: {
                    ...(c.effectTarget || { targetClipIds: [] }),
                    scope: e.target.value as EffectTargetScope,
                  },
                }))
              }
              className="w-full px-2 py-1.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface)] text-xs"
            >
              <option value="selected-clip">Single Target Clip</option>
              <option value="selected-video">Selected Video Track</option>
              <option value="selected-image">Selected Image Layer</option>
              <option value="selected-overlay">Selected Overlay</option>
              <option value="selected-text">Selected Text Layer</option>
              <option value="selected-multi">Multiple Selected Clips</option>
              <option value="adjustment-layer">Adjustment Layer (Layers Below)</option>
              <option value="all-layers">All Layers</option>
            </select>

            {(clip.effectTarget?.scope === 'selected-clip' || clip.effectTarget?.scope === 'selected-layer') && (
              <select
                value={clip.effectTarget?.targetClipId || ''}
                onChange={(e) =>
                  updateClip(clip.id, (c) => ({
                    ...c,
                    effectTarget: {
                      ...(c.effectTarget || { scope: 'selected-clip', targetClipIds: [] }),
                      targetClipId: e.target.value || null,
                    },
                  }))
                }
                className="w-full px-2 py-1.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface)] text-xs"
              >
                <option value="">Follow Currently Selected Clip</option>
                {project.clips
                  .filter(
                    (other) =>
                      other.id !== clip.id &&
                      other.kind !== 'effect-layer' &&
                      other.kind !== 'filter-layer' &&
                      other.kind !== 'audio'
                  )
                  .map((other) => (
                    <option key={other.id} value={other.id}>
                      {other.name} ({other.kind})
                    </option>
                  ))}
              </select>
            )}
          </div>
        )}

        {/* TRANSFORM TAB */}
        {effectiveTab === 'transform' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold">Transform & Alignment</span>
              <button
                onClick={() =>
                  updateClip(clip.id, (c) => ({
                    ...c,
                    transform: {
                      ...c.transform,
                      x: 0,
                      y: 0,
                      scaleX: 1,
                      scaleY: 1,
                      rotation: 0,
                      opacity: 1,
                      skewX: 0,
                      skewY: 0,
                      perspectiveSkewX: 0,
                      perspectiveSkewY: 0,
                      anchorX: 0,
                      anchorY: 0,
                    },
                  }))
                }
                className="text-[11px] text-violet-400 hover:underline inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" /> Reset All
              </button>
            </div>

            {/* Quick Transform Presets */}
            <div data-tutorial-target="inspector-transform-presets" className="grid grid-cols-3 gap-1.5 text-[10px] font-semibold">
              <button
                onClick={() => updateClip(clip.id, (c) => ({ ...c, transform: { ...c.transform, x: 0, y: 0 } }))}
                className="py-1.5 rounded-lg bg-[var(--vx-surface-2)] hover:border-violet-500 border border-[var(--vx-border)]"
              >
                Center
              </button>
              <button
                onClick={() =>
                  updateClip(clip.id, (c) => ({ ...c, transform: { ...c.transform, fitMode: 'fit', scaleX: 1, scaleY: 1 } }))
                }
                className="py-1.5 rounded-lg bg-[var(--vx-surface-2)] hover:border-violet-500 border border-[var(--vx-border)]"
              >
                Fit Screen
              </button>
              <button
                onClick={() =>
                  updateClip(clip.id, (c) => ({ ...c, transform: { ...c.transform, fitMode: 'fill', scaleX: 1, scaleY: 1 } }))
                }
                className="py-1.5 rounded-lg bg-[var(--vx-surface-2)] hover:border-violet-500 border border-[var(--vx-border)]"
              >
                Fill Screen
              </button>
              <button
                onClick={() => updateClip(clip.id, (c) => ({ ...c, transform: { ...c.transform, scaleX: 1, scaleY: 1 } }))}
                className="py-1.5 rounded-lg bg-[var(--vx-surface-2)] hover:border-violet-500 border border-[var(--vx-border)]"
              >
                100% Size
              </button>
              <button
                onClick={() =>
                  updateClip(clip.id, (c) => ({ ...c, transform: { ...c.transform, rotation: (c.transform.rotation + 90) % 360 } }))
                }
                className="py-1.5 rounded-lg bg-[var(--vx-surface-2)] hover:border-violet-500 border border-[var(--vx-border)]"
              >
                Rotate +90°
              </button>
              <button
                onClick={() => updateClip(clip.id, (c) => ({ ...c, transform: { ...c.transform, scaleX: 0.65, scaleY: 0.65 } }))}
                className="py-1.5 rounded-lg bg-[var(--vx-surface-2)] hover:border-violet-500 border border-[var(--vx-border)]"
              >
                PiP Overlay
              </button>
            </div>

            {/* Animation Presets & Auto-Keyframe Info */}
            <div className="p-2.5 rounded-xl border border-violet-500/30 bg-violet-500/10 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-violet-300">Animation Presets</span>
                <span className="text-[10px] text-[var(--vx-text-muted)]">Auto-Keyframe ON</span>
              </div>
              <div className="flex items-center gap-1.5">
                <select
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) {
                      applyAnimationPreset(clip.id, e.target.value);
                      e.target.value = '';
                    }
                  }}
                  className="flex-1 px-2 py-1.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface)] text-xs"
                >
                  <option value="">Apply Editable Animation Preset...</option>
                  {KEYFRAME_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.category})
                    </option>
                  ))}
                </select>
                {Object.keys(clip.keyframes || {}).length > 0 && (
                  <button
                    onClick={() => updateClip(clip.id, (c) => ({ ...c, keyframes: {} }))}
                    className="px-2 py-1.5 rounded-lg bg-rose-500/15 text-rose-300 text-[10px] font-semibold"
                  >
                    Clear KF
                  </button>
                )}
              </div>
            </div>

            {renderSlider('Position X', clip.transform.x, -1920, 1920, (v) =>
              setAnimatedClipProp(clip.id, 'transform.x', v, (c) => ({ ...c, transform: { ...c.transform, x: v } })),
              { unit: 'px', kfKey: 'transform.x', kfTutorialTarget: 'inspector-keyframe-btn', tooltip: 'Horizontal offset from canvas center.' }
            )}
            {renderSlider('Position Y', clip.transform.y, -1920, 1920, (v) =>
              setAnimatedClipProp(clip.id, 'transform.y', v, (c) => ({ ...c, transform: { ...c.transform, y: v } })),
              { unit: 'px', kfKey: 'transform.y', tooltip: 'Vertical offset from canvas center.' }
            )}

            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={clip.transform.uniformScale}
                onChange={(e) =>
                  updateClip(clip.id, (c) => ({ ...c, transform: { ...c.transform, uniformScale: e.target.checked } }))
                }
                className="accent-violet-600"
              />
              <span>Uniform Scale</span>
            </label>

            {renderSlider(clip.transform.uniformScale ? 'Scale' : 'Scale X', clip.transform.scaleX * 100, 5, 400, (v) =>
              setAnimatedClipProp(
                clip.id,
                'transform.scaleX',
                v / 100,
                (c) => ({
                  ...c,
                  transform: {
                    ...c.transform,
                    scaleX: v / 100,
                    scaleY: c.transform.uniformScale ? v / 100 : c.transform.scaleY,
                  },
                })
              ),
              { unit: '%', kfKey: 'transform.scaleX', kfValue: clip.transform.scaleX, tooltip: 'Horizontal or proportional layer scaling.' }
            )}

            {!clip.transform.uniformScale &&
              renderSlider('Scale Y', clip.transform.scaleY * 100, 5, 400, (v) =>
                setAnimatedClipProp(clip.id, 'transform.scaleY', v / 100, (c) => ({ ...c, transform: { ...c.transform, scaleY: v / 100 } })),
                { unit: '%', kfKey: 'transform.scaleY', kfValue: clip.transform.scaleY, tooltip: 'Independent vertical scale.' }
              )}

            {renderSlider('Rotation', clip.transform.rotation, -360, 360, (v) =>
              setAnimatedClipProp(clip.id, 'transform.rotation', v, (c) => ({ ...c, transform: { ...c.transform, rotation: v } })),
              { step: 0.5, unit: '°', kfKey: 'transform.rotation', tooltip: 'Rotate clockwise around the anchor point.' }
            )}

            <div data-tutorial-target="inspector-effect-opacity">
              {renderSlider('Opacity', clip.transform.opacity * 100, 0, 100, (v) =>
                setAnimatedClipProp(clip.id, 'transform.opacity', v / 100, (c) => ({ ...c, transform: { ...c.transform, opacity: v / 100 } })),
                { unit: '%', kfKey: 'transform.opacity', kfValue: clip.transform.opacity, tooltip: 'Layer transparency from 0% hidden to 100% solid.' }
              )}
            </div>

            {/* Color Adjustments, Color Wheels, LUTs & Live Video Scopes */}
            <div className="pt-3 border-t border-[var(--vx-border)] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold">Color Grading, Wheels & Scopes</span>
                <button
                  onClick={() => updateClip(clip.id, (c) => ({ ...c, adjust: createDefaultAdjust(), lutData: null }))}
                  className="text-[11px] text-violet-400 hover:underline"
                >
                  Reset Color
                </button>
              </div>

              <ColorScopesPanel renderRevision={Math.round(currentTime * 30) + clip.effects.length + (clip.filters?.length || 0)} />

              <ColorWheelsControl
                adjust={clip.adjust || createDefaultAdjust()}
                onUpdateAdjust={(patch) =>
                  updateClip(clip.id, (c) => ({
                    ...c,
                    adjust: { ...(c.adjust || createDefaultAdjust()), ...patch },
                  }))
                }
              />

              {importedLuts.length > 0 && (
                <div className="p-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-violet-300">Imported 3D LUT (.cube)</span>
                    {clip.lutData && (
                      <button
                        onClick={() => updateClip(clip.id, (c) => ({ ...c, lutData: null }))}
                        className="text-[10px] text-rose-400 hover:underline"
                      >
                        Remove LUT
                      </button>
                    )}
                  </div>
                  <select
                    value={clip.lutData?.title || ''}
                    onChange={(e) => {
                      const found = importedLuts.find((l) => (l.lutData?.title || l.name) === e.target.value);
                      updateClip(clip.id, (c) => ({ ...c, lutData: found?.lutData || null }));
                    }}
                    className="w-full px-2 py-1 rounded border border-[var(--vx-border)] bg-[var(--vx-surface)] text-xs"
                  >
                    <option value="">None (No LUT Applied)</option>
                    {importedLuts.map((l) => (
                      <option key={l.id} value={l.lutData?.title || l.name}>
                        {l.name} ({l.lutData?.size}³)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {([
                ['exposure', 'Exposure'],
                ['brightness', 'Brightness'],
                ['contrast', 'Contrast'],
                ['saturation', 'Saturation'],
                ['temperature', 'Temperature'],
                ['tint', 'Tint'],
                ['highlights', 'Highlights'],
                ['shadows', 'Shadows'],
              ] as const).map(([key, label]) => {
                const adjVal = (clip.adjust || createDefaultAdjust())[key];
                return (
                  <div key={key}>
                    {renderSlider(
                      label,
                      adjVal,
                      -100,
                      100,
                      (v) =>
                        setAnimatedClipProp(clip.id, `adjust.${key}`, v, (c) => ({
                          ...c,
                          adjust: { ...(c.adjust || createDefaultAdjust()), [key]: v },
                        })),
                      { kfKey: `adjust.${key}` }
                    )}
                  </div>
                );
              })}
            </div>

            {/* Border, Shadow, Corner Radius & Stabilize */}
            <div className="pt-3 border-t border-[var(--vx-border)] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold">Border, Shadow, Radius & Stabilize</span>
                <button
                  onClick={() => updateClip(clip.id, (c) => ({ ...c, borderShadow: createDefaultBorderShadow(), stabilizeAmount: 0 }))}
                  className="text-[11px] text-violet-400 hover:underline"
                >
                  Reset Style
                </button>
              </div>
              {renderSlider('Corner Radius', clip.borderShadow?.cornerRadius || 0, 0, 240, (v) =>
                updateClip(clip.id, (c) => ({ ...c, borderShadow: { ...(c.borderShadow || createDefaultBorderShadow()), cornerRadius: v } }), false),
                { unit: 'px' }
              )}
              {renderSlider('Border Width', clip.borderShadow?.borderWidth || 0, 0, 40, (v) =>
                updateClip(clip.id, (c) => ({ ...c, borderShadow: { ...(c.borderShadow || createDefaultBorderShadow()), borderWidth: v } }), false),
                { unit: 'px' }
              )}
              <div className="flex items-center justify-between text-xs">
                <span>Border Color</span>
                <input
                  type="color"
                  value={clip.borderShadow?.borderColor || '#ffffff'}
                  onChange={(e) =>
                    updateClip(clip.id, (c) => ({
                      ...c,
                      borderShadow: { ...(c.borderShadow || createDefaultBorderShadow()), borderColor: e.target.value },
                    }))
                  }
                  className="w-8 h-6 rounded border border-[var(--vx-border)] bg-transparent cursor-pointer"
                />
              </div>
              {renderSlider('Drop Shadow Blur', clip.borderShadow?.shadowBlur || 0, 0, 80, (v) =>
                updateClip(clip.id, (c) => ({ ...c, borderShadow: { ...(c.borderShadow || createDefaultBorderShadow()), shadowBlur: v } }), false),
                { unit: 'px' }
              )}
              {clip.kind === 'video' &&
                renderSlider('Video Stabilize', clip.stabilizeAmount || 0, 0, 100, (v) =>
                  updateClip(clip.id, (c) => ({ ...c, stabilizeAmount: v }), false),
                  { unit: '%', tooltip: 'Reduces handheld camera jitter with smooth crop compensation.' }
                )}
            </div>

            {editorMode === 'advanced' && (
              <div className="pt-3 border-t border-[var(--vx-border)] space-y-3">
                <div className="text-xs font-bold">Anchor, Skew & Perspective Slant</div>
                <div className="grid grid-cols-2 gap-3">
                  {renderSlider('Anchor X', (clip.transform.anchorX || 0) * 100, -50, 50, (v) =>
                    setAnimatedClipProp(clip.id, 'transform.anchorX', v / 100, (c) => ({ ...c, transform: { ...c.transform, anchorX: v / 100 } })),
                    { unit: '%', kfKey: 'transform.anchorX', kfValue: clip.transform.anchorX || 0 }
                  )}
                  {renderSlider('Anchor Y', (clip.transform.anchorY || 0) * 100, -50, 50, (v) =>
                    setAnimatedClipProp(clip.id, 'transform.anchorY', v / 100, (c) => ({ ...c, transform: { ...c.transform, anchorY: v / 100 } })),
                    { unit: '%', kfKey: 'transform.anchorY', kfValue: clip.transform.anchorY || 0 }
                  )}
                  {renderSlider('Skew X', clip.transform.skewX || 0, -60, 60, (v) =>
                    setAnimatedClipProp(clip.id, 'transform.skewX', v, (c) => ({ ...c, transform: { ...c.transform, skewX: v } })),
                    { unit: '°', kfKey: 'transform.skewX' }
                  )}
                  {renderSlider('Skew Y', clip.transform.skewY || 0, -60, 60, (v) =>
                    setAnimatedClipProp(clip.id, 'transform.skewY', v, (c) => ({ ...c, transform: { ...c.transform, skewY: v } })),
                    { unit: '°', kfKey: 'transform.skewY' }
                  )}
                  {renderSlider('Persp X', clip.transform.perspectiveSkewX || 0, -45, 45, (v) =>
                    updateClip(clip.id, (c) => ({ ...c, transform: { ...c.transform, perspectiveSkewX: v } }), false),
                    { unit: '°' }
                  )}
                  {renderSlider('Persp Y', clip.transform.perspectiveSkewY || 0, -45, 45, (v) =>
                    updateClip(clip.id, (c) => ({ ...c, transform: { ...c.transform, perspectiveSkewY: v } }), false),
                    { unit: '°' }
                  )}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <label className="block text-[11px] text-[var(--vx-text-muted)] mb-1">Fit Mode</label>
                <select
                  value={clip.transform.fitMode}
                  onChange={(e) =>
                    updateClip(clip.id, (c) => ({
                      ...c,
                      transform: { ...c.transform, fitMode: e.target.value as 'fit' | 'fill' | 'stretch' },
                    }))
                  }
                  className="w-full px-2 py-1.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)]"
                >
                  <option value="fit">Fit (Letterbox)</option>
                  <option value="fill">Fill (Crop Edges)</option>
                  <option value="stretch">Stretch</option>
                </select>
              </div>
              <div className="flex flex-col justify-end gap-1.5">
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={clip.transform.flipH}
                    onChange={(e) => updateClip(clip.id, (c) => ({ ...c, transform: { ...c.transform, flipH: e.target.checked } }))}
                    className="accent-violet-600"
                  />
                  <span>Flip Horizontal</span>
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={clip.transform.flipV}
                    onChange={(e) => updateClip(clip.id, (c) => ({ ...c, transform: { ...c.transform, flipV: e.target.checked } }))}
                    className="accent-violet-600"
                  />
                  <span>Flip Vertical</span>
                </label>
              </div>
            </div>

            {editorMode === 'advanced' && (
              <>
                <div className="pt-3 border-t border-[var(--vx-border)] space-y-3">
                  <div className="text-xs font-bold">Crop Edges</div>
                  <div className="grid grid-cols-2 gap-3">
                    {renderSlider('Top', clip.transform.cropTop * 100, 0, 45, (v) =>
                      updateClip(clip.id, (c) => ({ ...c, transform: { ...c.transform, cropTop: v / 100 } }), false),
                      { unit: '%' }
                    )}
                    {renderSlider('Bottom', clip.transform.cropBottom * 100, 0, 45, (v) =>
                      updateClip(clip.id, (c) => ({ ...c, transform: { ...c.transform, cropBottom: v / 100 } }), false),
                      { unit: '%' }
                    )}
                    {renderSlider('Left', clip.transform.cropLeft * 100, 0, 45, (v) =>
                      updateClip(clip.id, (c) => ({ ...c, transform: { ...c.transform, cropLeft: v / 100 } }), false),
                      { unit: '%' }
                    )}
                    {renderSlider('Right', clip.transform.cropRight * 100, 0, 45, (v) =>
                      updateClip(clip.id, (c) => ({ ...c, transform: { ...c.transform, cropRight: v / 100 } }), false),
                      { unit: '%' }
                    )}
                  </div>
                </div>

                {/* 3D Perspective & Spatial Rig Section */}
                <div data-tutorial-target="inspector-3d-section" className="pt-3 border-t border-[var(--vx-border)] space-y-3">
                  <label className="flex items-center justify-between text-xs font-bold">
                    <span>3D Space, Camera & Lighting</span>
                    <input
                      type="checkbox"
                      checked={clip.transform3d.enabled}
                      onChange={(e) =>
                        updateClip(clip.id, (c) => ({ ...c, transform3d: { ...c.transform3d, enabled: e.target.checked } }))
                      }
                      className="w-4 h-4 accent-violet-600"
                    />
                  </label>

                  {clip.transform3d.enabled && (
                    <div className="space-y-3">
                      {(clip.kind === '3d' || clip.kind === '3d-object') && (
                        <div className="grid grid-cols-2 gap-2 text-xs">
                          <select
                            value={clip.transform3d.modelType}
                            onChange={(e) =>
                              updateClip(clip.id, (c) => ({
                                ...c,
                                transform3d: { ...c.transform3d, modelType: e.target.value as Object3DModelType },
                              }))
                            }
                            className="px-2 py-1.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)]"
                          >
                            <option value="cube">3D Cube</option>
                            <option value="prism">3D Prism</option>
                            <option value="orb-rig">3D Orb Rig</option>
                            <option value="rings">3D Orbit Rings</option>
                          </select>
                          <div className="flex items-center justify-between px-2 py-1 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)]">
                            <span>Tint</span>
                            <input
                              type="color"
                              value={clip.transform3d.modelColor || '#7c3aed'}
                              onChange={(e) =>
                                updateClip(clip.id, (c) => ({
                                  ...c,
                                  transform3d: { ...c.transform3d, modelColor: e.target.value },
                                }))
                              }
                              className="w-7 h-5 bg-transparent cursor-pointer"
                            />
                          </div>
                        </div>
                      )}

                      {renderSlider('3D Pos X', clip.transform3d.positionX || 0, -400, 400, (v) =>
                        updateClip(clip.id, (c) => ({ ...c, transform3d: { ...c.transform3d, positionX: v } }), false)
                      )}
                      {renderSlider('3D Pos Y', clip.transform3d.positionY || 0, -400, 400, (v) =>
                        updateClip(clip.id, (c) => ({ ...c, transform3d: { ...c.transform3d, positionY: v } }), false)
                      )}
                      {renderSlider('Depth Z', clip.transform3d.positionZ || 0, -400, 400, (v) =>
                        updateClip(clip.id, (c) => ({ ...c, transform3d: { ...c.transform3d, positionZ: v } }), false),
                        { kfKey: 'transform3d.positionZ' }
                      )}
                      {renderSlider('3D Rotate X', clip.transform3d.rotateX, -180, 180, (v) =>
                        updateClip(clip.id, (c) => ({ ...c, transform3d: { ...c.transform3d, rotateX: v } }), false),
                        { unit: '°', kfKey: 'transform3d.rotateX' }
                      )}
                      {renderSlider('3D Rotate Y', clip.transform3d.rotateY, -180, 180, (v) =>
                        updateClip(clip.id, (c) => ({ ...c, transform3d: { ...c.transform3d, rotateY: v } }), false),
                        { unit: '°', kfKey: 'transform3d.rotateY' }
                      )}
                      {renderSlider('3D Rotate Z', clip.transform3d.rotateZ, -180, 180, (v) =>
                        updateClip(clip.id, (c) => ({ ...c, transform3d: { ...c.transform3d, rotateZ: v } }), false),
                        { unit: '°', kfKey: 'transform3d.rotateZ' }
                      )}
                      {renderSlider('3D Scale Uniform', (clip.transform3d.scaleX || 1) * 100, 20, 300, (v) =>
                        updateClip(
                          clip.id,
                          (c) => ({ ...c, transform3d: { ...c.transform3d, scaleX: v / 100, scaleY: v / 100, scaleZ: v / 100 } }),
                          false
                        ),
                        { unit: '%' }
                      )}
                      {renderSlider('Light Intensity', clip.transform3d.lightIntensity ?? 1.4, 0, 3, (v) =>
                        updateClip(clip.id, (c) => ({ ...c, transform3d: { ...c.transform3d, lightIntensity: v } }), false),
                        { step: 0.1 }
                      )}
                      {renderSlider('Perspective FOV', clip.transform3d.perspective, 15, 110, (v) =>
                        updateClip(clip.id, (c) => ({ ...c, transform3d: { ...c.transform3d, perspective: v } }), false),
                        { unit: '°' }
                      )}
                      {renderSlider('Extrude Depth', clip.transform3d.extrudeDepth, 0, 60, (v) =>
                        updateClip(clip.id, (c) => ({ ...c, transform3d: { ...c.transform3d, extrudeDepth: v } }), false)
                      )}
                      <label className="flex items-center justify-between text-xs pt-1">
                        <span>Depth of Field Blur</span>
                        <input
                          type="checkbox"
                          checked={Boolean(clip.transform3d.dofEnabled)}
                          onChange={(e) =>
                            updateClip(clip.id, (c) => ({ ...c, transform3d: { ...c.transform3d, dofEnabled: e.target.checked } }))
                          }
                          className="accent-violet-600"
                        />
                      </label>
                      {clip.transform3d.dofEnabled && (
                        <div className="grid grid-cols-2 gap-2">
                          {renderSlider('Focus Z', clip.transform3d.dofFocusZ ?? 0, -200, 200, (v) =>
                            updateClip(clip.id, (c) => ({ ...c, transform3d: { ...c.transform3d, dofFocusZ: v } }), false)
                          )}
                          {renderSlider('DOF Blur', clip.transform3d.dofBlur ?? 8, 0, 24, (v) =>
                            updateClip(clip.id, (c) => ({ ...c, transform3d: { ...c.transform3d, dofBlur: v } }), false),
                            { unit: 'px' }
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* EFFECTS & FILTERS TAB */}
        {effectiveTab === 'effects' && (
          <div data-tutorial-target="inspector-effect-settings" className="space-y-3">
            {/* Quick Blending & Opacity Card right inside Effect Settings for intuitive workflow */}
            <div data-tutorial-target="inspector-effect-blend" className="p-2.5 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)] space-y-2 text-xs">
              <div className="flex items-center justify-between gap-1">
                <span className="font-bold">Layer Blending & Compare</span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => updateClip(clip.id, (c) => ({ ...c, blendEnabled: !(c.blendEnabled ?? true) }))}
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold inline-flex items-center gap-1 ${
                      clip.blendEnabled !== false ? 'bg-emerald-600/25 text-emerald-300' : 'bg-[var(--vx-surface)] text-slate-400'
                    }`}
                  >
                    <Power className="w-2.5 h-2.5" />
                    <span>{clip.blendEnabled !== false ? 'ON' : 'OFF'}</span>
                  </button>
                  <button
                    onClick={() => setBeforeAfterCompare((v) => !v)}
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold inline-flex items-center gap-1 ${
                      beforeAfterCompare ? 'bg-violet-600 text-white' : 'bg-[var(--vx-surface)] text-slate-300'
                    }`}
                  >
                    <Columns2 className="w-3 h-3" />
                    <span>{beforeAfterCompare ? 'Compare ON' : 'Before/After'}</span>
                  </button>
                </div>
              </div>
              <select
                value={clip.blendMode}
                onChange={(e) => updateClip(clip.id, (c) => ({ ...c, blendMode: e.target.value as BlendMode, blendEnabled: true }))}
                className="w-full px-2 py-1.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface)] text-xs"
              >
                {BLEND_MODE_CATALOG.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label} ({m.group})
                  </option>
                ))}
              </select>
              <p className="text-[10px] text-[var(--vx-text-muted)]">{getBlendModeDescription(clip.blendMode)}</p>
              {renderSlider('Blend Strength', (clip.blendStrength ?? 1) * 100, 0, 100, (v) =>
                setAnimatedClipProp(clip.id, 'blendStrength', v / 100, (c) => ({ ...c, blendStrength: v / 100 })),
                { unit: '%', kfKey: 'blendStrength' }
              )}
              {renderSlider('Layer Opacity', clip.transform.opacity * 100, 0, 100, (v) =>
                setAnimatedClipProp(clip.id, 'transform.opacity', v / 100, (c) => ({ ...c, transform: { ...c.transform, opacity: v / 100 } })),
                { unit: '%', kfKey: 'transform.opacity' }
              )}
            </div>

            {/* Effect Stack Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-1.5 pb-2 border-b border-[var(--vx-border)]">
              <div className="flex items-center gap-1">
                <button onClick={() => copyEffectsFromClip(clip.id)} disabled={clip.effects.length === 0} title="Copy Effect Stack" className="p-1.5 rounded bg-[var(--vx-surface-2)] disabled:opacity-40">
                  <ClipboardCopy className="w-3.5 h-3.5" />
                </button>
                <button onClick={() => pasteEffectsToClip(clip.id)} title="Paste Effect Stack" className="p-1.5 rounded bg-[var(--vx-surface-2)]">
                  <ClipboardPaste className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setShowPresetForm((s) => !s)}
                  disabled={clip.effects.length === 0}
                  className="px-2 py-1 rounded bg-violet-600/20 text-violet-300 text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-40"
                >
                  <Save className="w-3 h-3" /> Save Preset
                </button>
              </div>
              {clip.effects.length > 0 && (
                <button onClick={() => resetAllEffectsOnClip(clip.id)} className="text-[11px] text-rose-400 hover:underline">
                  Clear All
                </button>
              )}
            </div>

            {showPresetForm && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await saveClipEffectsAsPreset(clip.id, presetName, presetCat);
                  setPresetName('');
                  setShowPresetForm(false);
                }}
                className="p-2.5 rounded-xl border border-violet-500/40 bg-violet-500/10 space-y-2 text-xs"
              >
                <input
                  type="text"
                  value={presetName}
                  onChange={(e) => setPresetName(e.target.value)}
                  placeholder="Preset name..."
                  required
                  className="w-full px-2.5 py-1.5 rounded border border-[var(--vx-border)] bg-[var(--vx-surface)]"
                />
                <div className="flex gap-2">
                  <select value={presetCat} onChange={(e) => setPresetCat(e.target.value)} className="flex-1 px-2 py-1 rounded border border-[var(--vx-border)] bg-[var(--vx-surface)]">
                    <option value="Custom">Custom</option>
                    <option value="Cinematic">Cinematic</option>
                    <option value="Viral">Viral</option>
                    <option value="Glitch">Glitch</option>
                    <option value="Retro">Retro</option>
                    <option value="Shake">Shake</option>
                  </select>
                  <button type="submit" className="px-3 py-1 rounded bg-violet-600 text-white font-semibold">Save</button>
                </div>
              </form>
            )}

            {/* Effects Stack List */}
            {clip.effects.length === 0 && (clip.filters?.length || 0) === 0 ? (
              <div className="p-6 text-center text-xs text-[var(--vx-text-muted)] border border-dashed border-[var(--vx-border)] rounded-xl">
                No effects or filters applied yet. Open Effects or Filters on the left toolbar and click To Clip or + Track.
              </div>
            ) : (
              <div className="space-y-3">
                {clip.effects.map((eff, idx) => {
                  const def = getEffectDefinition(eff.effectId);
                  return (
                    <div key={eff.id} className="rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)] p-3 space-y-3">
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <button
                            onClick={() => toggleEffectEnabled(clip.id, eff.id)}
                            title={eff.enabled ? 'Disable Effect' : 'Enable Effect'}
                            className={`p-1 rounded ${eff.enabled ? 'text-violet-400' : 'text-[var(--vx-text-muted)]'}`}
                          >
                            {eff.enabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                          </button>
                          <span className={`text-xs font-bold truncate ${!eff.enabled ? 'opacity-50 line-through' : ''}`}>
                            {eff.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button onClick={() => reorderEffect(clip.id, eff.id, -1)} disabled={idx === 0} className="p-1 rounded hover:bg-[var(--vx-surface)] disabled:opacity-30"><ArrowUp className="w-3 h-3" /></button>
                          <button onClick={() => reorderEffect(clip.id, eff.id, 1)} disabled={idx === clip.effects.length - 1} className="p-1 rounded hover:bg-[var(--vx-surface)] disabled:opacity-30"><ArrowDown className="w-3 h-3" /></button>
                          <button onClick={() => duplicateEffectOnClip(clip.id, eff.id)} className="p-1 rounded hover:bg-[var(--vx-surface)]"><Copy className="w-3 h-3" /></button>
                          <button onClick={() => resetSingleEffect(clip.id, eff.id)} className="p-1 rounded hover:bg-[var(--vx-surface)]"><RotateCcw className="w-3 h-3" /></button>
                          <button onClick={() => removeEffectFromClip(clip.id, eff.id)} className="p-1 rounded hover:bg-rose-500/20 text-rose-400"><Trash2 className="w-3 h-3" /></button>
                        </div>
                      </div>

                      {def && <p className="text-[10px] text-[var(--vx-text-muted)] leading-snug">{def.description}</p>}

                      {eff.enabled && (eff.effectId === 'eye-glow' || eff.effectId === 'hair-glow') && (() => {
                        const isEye = eff.effectId === 'eye-glow';
                        const vStatus =
                          getVisionDetectionStatus(`${clip.id}:${eff.id}`) ||
                          getVisionDetectionStatus(eff.effectId);
                        const manualOn = Boolean(eff.params.manualCorrection);
                        const trackingOn = eff.params.trackingEnabled !== false;
                        const canTrackVideo = Boolean(clip.mediaId && getVideoElement(clip.mediaId));

                        const handleTrackVisionClip = async () => {
                          if (!clip.mediaId) {
                            notify('Import or select a Video clip to run frame-by-frame tracking.', 'info');
                            return;
                          }
                          const vid = getVideoElement(clip.mediaId);
                          if (!vid) {
                            notify('Frame-by-frame tracking applies to Video clips; still images update automatically.', 'info');
                            return;
                          }
                          setVisionTrackPct(0);
                          const res = await analyzeClipVisionTracks(
                            vid,
                            clip,
                            isEye ? 'eye-glow' : 'hair-glow',
                            eff.params,
                            (pct) => setVisionTrackPct(pct)
                          );
                          setVisionTrackPct(null);

                          if (res.detectedFrames > 0) {
                            updateClip(clip.id, (c) => {
                              const nextKfs = { ...c.keyframes };
                              for (const [paramKey, points] of Object.entries(res.keyframeSeries)) {
                                if (points.length > 0) {
                                  nextKfs[`effect.${eff.id}.${paramKey}`] = points.map((pt) => ({
                                    id: generateId('kf'),
                                    time: pt.time,
                                    value: pt.value,
                                    easing: 'linear' as const,
                                  }));
                                }
                              }
                              return {
                                ...c,
                                keyframes: nextKfs,
                                effects: c.effects.map((e) =>
                                  e.id === eff.id
                                    ? {
                                        ...e,
                                        params: {
                                          ...e.params,
                                          trackingEnabled: true,
                                          glowColor:
                                            e.params.autoColor !== false ? res.glowHex : e.params.glowColor,
                                        },
                                      }
                                    : e
                                ),
                              };
                            });
                            notify(res.message, 'success');
                          } else {
                            notify(res.message, 'info');
                          }
                        };

                        return (
                          <div className="rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface)] p-2 space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className="w-3 h-3 rounded-sm shrink-0 border border-white/25"
                                  style={{ backgroundColor: vStatus?.glowHex || String(eff.params.glowColor || '#38bdf8') }}
                                />
                                <div className="min-w-0">
                                  <div className="text-[11px] font-semibold truncate">
                                    {vStatus
                                      ? vStatus.detected
                                        ? `Detected: ${vStatus.colorName} ${isEye ? 'eyes' : 'hair'} (${Math.round(vStatus.confidence * 100)}%)`
                                        : 'Needs Manual Correction'
                                      : 'Waiting for frame render...'}
                                  </div>
                                  <div className="text-[10px] text-[var(--vx-text-muted)] leading-tight">
                                    {vStatus?.reason || 'Automatic detection runs live per frame.'}
                                  </div>
                                </div>
                              </div>
                            </div>

                            {vStatus && !vStatus.detected && !manualOn && (
                              <div className="rounded border border-amber-500/40 bg-amber-500/10 px-2 py-1.5 flex items-center justify-between gap-2">
                                <span className="text-[10px] text-amber-200 leading-tight">
                                  Glow paused safely to avoid wrong pixels.
                                </span>
                                <button
                                  type="button"
                                  onClick={() => updateEffectParam(clip.id, eff.id, 'manualCorrection', true)}
                                  className="px-2 py-1 rounded bg-amber-500 text-slate-950 text-[10px] font-bold shrink-0"
                                >
                                  Manual Fix
                                </button>
                              </div>
                            )}

                            <div className="flex flex-wrap gap-1.5">
                              {onStartPickVisionPoint && isEye && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onStartPickVisionPoint(clip.id, eff.id, 'leftEyeX', 'leftEyeY', 'Left Eye')
                                    }
                                    className="px-2 py-1 rounded border border-[var(--vx-border)] bg-[var(--vx-surface-2)] hover:border-sky-500 text-[10px] font-semibold inline-flex items-center gap-1"
                                  >
                                    <Crosshair className="w-3 h-3 text-sky-400" />
                                    <span>Pick Left Eye</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onStartPickVisionPoint(clip.id, eff.id, 'rightEyeX', 'rightEyeY', 'Right Eye')
                                    }
                                    className="px-2 py-1 rounded border border-[var(--vx-border)] bg-[var(--vx-surface-2)] hover:border-sky-500 text-[10px] font-semibold inline-flex items-center gap-1"
                                  >
                                    <Crosshair className="w-3 h-3 text-sky-400" />
                                    <span>Pick Right Eye</span>
                                  </button>
                                </>
                              )}
                              {onStartPickVisionPoint && !isEye && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onStartPickVisionPoint(clip.id, eff.id, 'hairCenterX', 'hairCenterY', 'Hair Region')
                                  }
                                  className="px-2 py-1 rounded border border-[var(--vx-border)] bg-[var(--vx-surface-2)] hover:border-amber-500 text-[10px] font-semibold inline-flex items-center gap-1"
                                >
                                  <Crosshair className="w-3 h-3 text-amber-400" />
                                  <span>Pick Hair Region</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => updateEffectParam(clip.id, eff.id, 'trackingEnabled', !trackingOn)}
                                className={`px-2 py-1 rounded border text-[10px] font-semibold ${
                                  trackingOn
                                    ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                                    : 'border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-[var(--vx-text-muted)]'
                                }`}
                              >
                                {trackingOn ? 'Tracking: On' : 'Tracking: Off'}
                              </button>
                              {canTrackVideo && (
                                <button
                                  type="button"
                                  disabled={visionTrackPct !== null}
                                  onClick={handleTrackVisionClip}
                                  className="px-2 py-1 rounded bg-violet-600 hover:bg-violet-500 disabled:opacity-60 text-white text-[10px] font-semibold"
                                >
                                  {visionTrackPct !== null ? `Tracking ${visionTrackPct}%` : 'Track Video'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => resetSingleEffect(clip.id, eff.id)}
                                className="px-2 py-1 rounded border border-[var(--vx-border)] bg-[var(--vx-surface-2)] hover:border-rose-400 text-[10px] font-semibold inline-flex items-center gap-1"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Reset</span>
                              </button>
                            </div>
                          </div>
                        );
                      })()}

                      {eff.enabled && def && (
                        <div className="space-y-2.5 pt-1 border-t border-[var(--vx-border)]">
                          {def.params.map((schema) => {
                            const curVal = eff.params[schema.key] ?? schema.defaultValue;
                            if (schema.type === 'curves') {
                              return (
                                <div key={schema.key} className="space-y-1">
                                  <div className="text-xs font-medium">{schema.label}</div>
                                  <CurvesSplineEditor
                                    channel={String(eff.params.channelMode || 'rgb')}
                                    curvePointsJson={String(curVal)}
                                    onChangeJson={(nextJson) => updateEffectParam(clip.id, eff.id, schema.key, nextJson)}
                                  />
                                  {schema.tooltip && (
                                    <p className="text-[10px] text-[var(--vx-text-muted)] leading-tight">{schema.tooltip}</p>
                                  )}
                                </div>
                              );
                            }
                            if (schema.type === 'liquify-pad') {
                              const brushMode = String(eff.params.direction || 'push');
                              return (
                                <div key={schema.key} className="space-y-1">
                                  <div className="text-xs font-medium">{schema.label}</div>
                                  <LiquifyBrushPad
                                    strokesJson={String(curVal)}
                                    brushSize={Number(eff.params.brushSize ?? 28)}
                                    strength={Number(eff.params.strength ?? 55)}
                                    mode={brushMode === 'pull' || brushMode === 'swirl' ? brushMode : 'push'}
                                    onChangeJson={(nextJson) => updateEffectParam(clip.id, eff.id, schema.key, nextJson)}
                                  />
                                  {schema.tooltip && (
                                    <p className="text-[10px] text-[var(--vx-text-muted)] leading-tight">{schema.tooltip}</p>
                                  )}
                                </div>
                              );
                            }
                            if (schema.type === 'corner-pin-pad') {
                              return (
                                <div key={schema.key} className="space-y-1">
                                  <div className="text-xs font-medium">{schema.label}</div>
                                  <CornerPinPad
                                    params={eff.params}
                                    onUpdateCorner={(kx, vx, ky, vy) => {
                                      updateClip(clip.id, (c) => ({
                                        ...c,
                                        effects: c.effects.map((e) =>
                                          e.id === eff.id ? { ...e, params: { ...e.params, [kx]: vx, [ky]: vy } } : e
                                        ),
                                      }), false);
                                    }}
                                    onResetQuad={() => {
                                      updateClip(clip.id, (c) => ({
                                        ...c,
                                        effects: c.effects.map((e) =>
                                          e.id === eff.id
                                            ? {
                                                ...e,
                                                params: {
                                                  ...e.params,
                                                  topLeftX: 0,
                                                  topLeftY: 0,
                                                  topRightX: 100,
                                                  topRightY: 0,
                                                  bottomRightX: 100,
                                                  bottomRightY: 100,
                                                  bottomLeftX: 0,
                                                  bottomLeftY: 100,
                                                },
                                              }
                                            : e
                                        ),
                                      }));
                                    }}
                                  />
                                  {schema.tooltip && (
                                    <p className="text-[10px] text-[var(--vx-text-muted)] leading-tight">{schema.tooltip}</p>
                                  )}
                                </div>
                              );
                            }
                            if (schema.type === 'number') {
                              return (
                                <div key={schema.key} className="space-y-0.5">
                                  {renderSlider(
                                    schema.label,
                                    Number(curVal),
                                    schema.min ?? 0,
                                    schema.max ?? 100,
                                    (v) => updateEffectParam(clip.id, eff.id, schema.key, v),
                                    {
                                      step: schema.step ?? 1,
                                      unit: schema.unit,
                                      tooltip: schema.tooltip,
                                      kfKey: schema.keyframable ? `effect.${eff.id}.${schema.key}` : undefined,
                                    }
                                  )}
                                  {schema.tooltip && (
                                    <p className="text-[10px] text-[var(--vx-text-muted)] leading-tight">{schema.tooltip}</p>
                                  )}
                                </div>
                              );
                            }
                            if (schema.type === 'boolean') {
                              return (
                                <div key={schema.key} className="space-y-0.5">
                                  <label title={schema.tooltip} className="flex items-center justify-between text-xs py-0.5">
                                    <span>{schema.label}</span>
                                    <input
                                      type="checkbox"
                                      checked={Boolean(curVal)}
                                      onChange={(e) => updateEffectParam(clip.id, eff.id, schema.key, e.target.checked)}
                                      className="w-4 h-4 accent-violet-600"
                                    />
                                  </label>
                                  {schema.tooltip && (
                                    <p className="text-[10px] text-[var(--vx-text-muted)] leading-tight">{schema.tooltip}</p>
                                  )}
                                </div>
                              );
                            }
                            if (schema.type === 'color') {
                              return (
                                <div key={schema.key} className="space-y-0.5">
                                  <div title={schema.tooltip} className="flex items-center justify-between text-xs">
                                    <span>{schema.label}</span>
                                    <input
                                      type="color"
                                      value={String(curVal)}
                                      onChange={(e) => updateEffectParam(clip.id, eff.id, schema.key, e.target.value)}
                                      className="w-9 h-7 rounded border border-[var(--vx-border)] bg-transparent cursor-pointer"
                                    />
                                  </div>
                                  {schema.tooltip && (
                                    <p className="text-[10px] text-[var(--vx-text-muted)] leading-tight">{schema.tooltip}</p>
                                  )}
                                </div>
                              );
                            }
                            if (schema.type === 'select' && schema.options) {
                              return (
                                <div key={schema.key} title={schema.tooltip} className="space-y-1 text-xs">
                                  <label className="block font-medium">{schema.label}</label>
                                  <select
                                    value={String(curVal)}
                                    onChange={(e) => updateEffectParam(clip.id, eff.id, schema.key, e.target.value)}
                                    className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface)] text-xs"
                                  >
                                    {schema.options.map((opt) => (
                                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                                    ))}
                                  </select>
                                  {schema.tooltip && (
                                    <p className="text-[10px] text-[var(--vx-text-muted)] leading-tight">{schema.tooltip}</p>
                                  )}
                                </div>
                              );
                            }
                            if (schema.type === 'layer-select') {
                              const layerCandidates = project.clips.filter(
                                (other) =>
                                  other.id !== clip.id &&
                                  other.kind !== 'audio' &&
                                  other.kind !== 'transition-clip' &&
                                  other.kind !== 'effect-layer' &&
                                  other.kind !== 'filter-layer'
                              );
                              return (
                                <div key={schema.key} title={schema.tooltip} className="space-y-1 text-xs">
                                  <label className="block font-medium">{schema.label}</label>
                                  <select
                                    value={String(curVal || '')}
                                    onChange={(e) => updateEffectParam(clip.id, eff.id, schema.key, e.target.value)}
                                    className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface)] text-xs"
                                  >
                                    <option value="">Auto / None</option>
                                    {layerCandidates.map((other) => (
                                      <option key={other.id} value={other.id}>
                                        {other.name} ({other.kind})
                                      </option>
                                    ))}
                                  </select>
                                  {schema.tooltip && (
                                    <p className="text-[10px] text-[var(--vx-text-muted)] leading-tight">{schema.tooltip}</p>
                                  )}
                                </div>
                              );
                            }
                            return null;
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Filters Stack */}
                {(clip.filters || []).map((flt, fIdx) => (
                  <div key={flt.id} className="rounded-xl border border-rose-500/35 bg-[var(--vx-surface-2)] p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <button
                          onClick={() => updateFilterOnClip(clip.id, flt.id, { enabled: !flt.enabled })}
                          className={`p-1 rounded ${flt.enabled ? 'text-rose-400' : 'text-[var(--vx-text-muted)]'}`}
                        >
                          {flt.enabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        </button>
                        <span className="text-xs font-bold truncate">Filter: {flt.name}</span>
                      </div>
                      <div className="flex items-center gap-0.5">
                        <button onClick={() => reorderFilterOnClip(clip.id, flt.id, -1)} disabled={fIdx === 0} className="p-1 rounded disabled:opacity-30"><ArrowUp className="w-3 h-3" /></button>
                        <button onClick={() => reorderFilterOnClip(clip.id, flt.id, 1)} disabled={fIdx === clip.filters.length - 1} className="p-1 rounded disabled:opacity-30"><ArrowDown className="w-3 h-3" /></button>
                        <button onClick={() => removeFilterFromClip(clip.id, flt.id)} className="p-1 rounded text-rose-400"><Trash2 className="w-3 h-3" /></button>
                      </div>
                    </div>

                    {flt.enabled && (
                      <div className="space-y-2 pt-1 border-t border-[var(--vx-border)]">
                        {renderSlider('Intensity', flt.intensity, 0, 100, (v) => updateFilterOnClip(clip.id, flt.id, { intensity: v }), { unit: '%' })}
                        {renderSlider('Opacity', flt.opacity * 100, 0, 100, (v) => updateFilterOnClip(clip.id, flt.id, { opacity: v / 100 }), { unit: '%' })}
                        {renderSlider('Brightness', flt.brightness, -50, 50, (v) => updateFilterOnClip(clip.id, flt.id, { brightness: v }))}
                        {renderSlider('Contrast', flt.contrast, -50, 50, (v) => updateFilterOnClip(clip.id, flt.id, { contrast: v }))}
                        {renderSlider('Saturation', flt.saturation, -100, 100, (v) => updateFilterOnClip(clip.id, flt.id, { saturation: v }))}
                        {renderSlider('Warmth', flt.warmth, -60, 60, (v) => updateFilterOnClip(clip.id, flt.id, { warmth: v }))}
                        {renderSlider('Tint', flt.tint, -60, 60, (v) => updateFilterOnClip(clip.id, flt.id, { tint: v }))}
                        <select
                          value={flt.blendMode}
                          onChange={(e) => updateFilterOnClip(clip.id, flt.id, { blendMode: e.target.value as BlendMode })}
                          className="w-full px-2 py-1 rounded border border-[var(--vx-border)] bg-[var(--vx-surface)] text-xs"
                        >
                          {BLEND_MODE_CATALOG.map((m) => (
                            <option key={m.value} value={m.value}>{m.label}</option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TEXT OR SHAPE STYLE TAB */}
        {effectiveTab === 'style' && clip.textStyle && (
          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-semibold mb-1">Text Content</label>
              <textarea
                rows={3}
                value={clip.textStyle.content}
                onChange={(e) => updateClip(clip.id, (c) => ({ ...c, textStyle: { ...c.textStyle!, content: e.target.value } }), false)}
                className="w-full p-2.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold mb-1">Font Family</label>
                <select
                  value={clip.textStyle.fontFamily}
                  onChange={(e) => updateClip(clip.id, (c) => ({ ...c, textStyle: { ...c.textStyle!, fontFamily: e.target.value } }))}
                  className="w-full px-2 py-1.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)]"
                >
                  {customFonts.map((f) => (<option key={f} value={f}>{f}</option>))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Text Animation</label>
                <select
                  value={clip.textStyle.animation}
                  onChange={(e) =>
                    updateClip(clip.id, (c) => ({
                      ...c,
                      textStyle: { ...c.textStyle!, animation: e.target.value as TextAnimationPreset },
                    }))
                  }
                  className="w-full px-2 py-1.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)]"
                >
                  {[
                    'none', 'fade', 'pop', 'bounce', 'slide-up', 'slide-left',
                    'typewriter', 'scale', 'rotate', 'glitch', 'wave', 'tracking', 'reveal', 'mask-reveal',
                  ].map((a) => (<option key={a} value={a}>{a}</option>))}
                </select>
              </div>
            </div>

            {renderSlider('Font Size', clip.textStyle.fontSize, 16, 240, (v) =>
              updateClip(clip.id, (c) => ({ ...c, textStyle: { ...c.textStyle!, fontSize: v } }), false),
              { unit: 'px' }
            )}
            {renderSlider('Letter Spacing', clip.textStyle.letterSpacing, -10, 60, (v) =>
              updateClip(clip.id, (c) => ({ ...c, textStyle: { ...c.textStyle!, letterSpacing: v } }), false),
              { unit: 'px' }
            )}
            {renderSlider('Outline Width', clip.textStyle.outlineWidth, 0, 24, (v) =>
              updateClip(clip.id, (c) => ({ ...c, textStyle: { ...c.textStyle!, outlineWidth: v } }), false),
              { unit: 'px' }
            )}

            <div className="flex items-center justify-between">
              <span>Fill Color</span>
              <input
                type="color"
                value={clip.textStyle.color}
                onChange={(e) => updateClip(clip.id, (c) => ({ ...c, textStyle: { ...c.textStyle!, color: e.target.value } }))}
                className="w-9 h-7 rounded border border-[var(--vx-border)] bg-transparent"
              />
            </div>

            <label className="flex items-center justify-between">
              <span>Use Gradient Fill</span>
              <input
                type="checkbox"
                checked={clip.textStyle.useGradient}
                onChange={(e) => updateClip(clip.id, (c) => ({ ...c, textStyle: { ...c.textStyle!, useGradient: e.target.checked } }))}
                className="accent-violet-600"
              />
            </label>

            {(clip.textStyle.useGradient || clip.textStyle.animatedGradient) && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <input type="color" value={clip.textStyle.gradientStart} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, textStyle: { ...c.textStyle!, gradientStart: e.target.value } }))} />
                  <span className="text-[var(--vx-text-muted)]">to</span>
                  <input type="color" value={clip.textStyle.gradientEnd} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, textStyle: { ...c.textStyle!, gradientEnd: e.target.value } }))} />
                </div>
                <label className="flex items-center justify-between">
                  <span>Animated Gradient</span>
                  <input
                    type="checkbox"
                    checked={Boolean(clip.textStyle.animatedGradient)}
                    onChange={(e) => updateClip(clip.id, (c) => ({ ...c, textStyle: { ...c.textStyle!, animatedGradient: e.target.checked, useGradient: true } }))}
                    className="accent-violet-600"
                  />
                </label>
                {clip.textStyle.animatedGradient &&
                  renderSlider('Gradient Speed', clip.textStyle.gradientSpeed ?? 1, 0.1, 4, (v) =>
                    updateClip(clip.id, (c) => ({ ...c, textStyle: { ...c.textStyle!, gradientSpeed: v } }), false),
                    { step: 0.1, unit: 'x' }
                  )}
              </div>
            )}

            {renderSlider('Box Background Opacity', clip.textStyle.backgroundOpacity * 100, 0, 100, (v) =>
              updateClip(clip.id, (c) => ({ ...c, textStyle: { ...c.textStyle!, backgroundOpacity: v / 100 } }), false),
              { unit: '%' }
            )}
          </div>
        )}

        {effectiveTab === 'style' && !clip.textStyle && clip.shapeStyle && (
          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-semibold mb-1">Shape Type</label>
              <select
                value={clip.shapeStyle.shapeType}
                onChange={(e) =>
                  updateClip(clip.id, (c) => ({ ...c, shapeStyle: { ...c.shapeStyle!, shapeType: e.target.value as ShapeType } }))
                }
                className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)]"
              >
                {['rectangle', 'circle', 'ellipse', 'line', 'polygon', 'star', 'custom-path'].map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </div>
            {renderSlider('Width', clip.shapeStyle.width, 20, 1800, (v) =>
              updateClip(clip.id, (c) => ({ ...c, shapeStyle: { ...c.shapeStyle!, width: v } }), false),
              { unit: 'px' }
            )}
            {renderSlider('Height', clip.shapeStyle.height, 20, 1800, (v) =>
              updateClip(clip.id, (c) => ({ ...c, shapeStyle: { ...c.shapeStyle!, height: v } }), false),
              { unit: 'px' }
            )}
            {renderSlider('Corner Radius', clip.shapeStyle.cornerRadius, 0, 300, (v) =>
              updateClip(clip.id, (c) => ({ ...c, shapeStyle: { ...c.shapeStyle!, cornerRadius: v } }), false),
              { unit: 'px' }
            )}
            {renderSlider('Stroke Width', clip.shapeStyle.strokeWidth, 0, 40, (v) =>
              updateClip(clip.id, (c) => ({ ...c, shapeStyle: { ...c.shapeStyle!, strokeWidth: v } }), false),
              { unit: 'px' }
            )}
            <div className="flex items-center justify-between">
              <span>Fill Color</span>
              <input type="color" value={clip.shapeStyle.fillColor} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, shapeStyle: { ...c.shapeStyle!, fillColor: e.target.value, useGradient: false } }))} className="w-9 h-7 rounded border border-[var(--vx-border)] bg-transparent cursor-pointer" />
            </div>
            <div className="flex items-center justify-between">
              <span>Stroke Color</span>
              <input type="color" value={clip.shapeStyle.strokeColor} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, shapeStyle: { ...c.shapeStyle!, strokeColor: e.target.value } }))} className="w-9 h-7 rounded border border-[var(--vx-border)] bg-transparent cursor-pointer" />
            </div>
          </div>
        )}

        {/* MASK & MOTION TRACKING TAB */}
        {effectiveTab === 'mask' && (
          <div data-tutorial-target="inspector-mask-section" className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold mb-1">Mask Shape</label>
              <select
                value={clip.mask.type}
                onChange={(e) => updateClip(clip.id, (c) => ({ ...c, mask: { ...c.mask, type: e.target.value as MaskShapeType } }))}
                className="w-full px-2.5 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)]"
              >
                <option value="none">No Mask</option>
                <option value="rectangle">Rectangle Mask</option>
                <option value="ellipse">Ellipse / Circle Mask</option>
                <option value="polygon">Polygon Mask</option>
                <option value="pen">Pen Path Mask (Shift+Click Preview)</option>
                <option value="freehand">Freehand Mask</option>
              </select>
            </div>

            {clip.mask.type !== 'none' && (
              <div className="space-y-3">
                {(clip.mask.type === 'pen' || clip.mask.type === 'freehand') && (
                  <div className="p-2.5 rounded-lg bg-[var(--vx-surface-2)] border border-[var(--vx-border)] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">Pen Points: {clip.mask.points.length}</span>
                      <button
                        onClick={() => updateClip(clip.id, (c) => ({ ...c, mask: { ...c.mask, points: [] } }))}
                        className="text-rose-400 text-[11px] hover:underline"
                      >
                        Clear Points
                      </button>
                    </div>
                    <p className="text-[10px] text-[var(--vx-text-muted)]">
                      Hold Shift + Click anywhere on the preview canvas to add custom Pen mask vertices.
                    </p>
                  </div>
                )}
                {renderSlider('Mask Feather', clip.mask.feather, 0, 100, (v) =>
                  updateClip(clip.id, (c) => ({ ...c, mask: { ...c.mask, feather: v } }), false),
                  { unit: 'px', kfKey: 'mask.feather' }
                )}
                {renderSlider('Mask Expansion', clip.mask.expansion, -200, 200, (v) =>
                  updateClip(clip.id, (c) => ({ ...c, mask: { ...c.mask, expansion: v } }), false),
                  { unit: 'px', kfKey: 'mask.expansion' }
                )}
                {renderSlider('Mask Opacity', clip.mask.opacity * 100, 0, 100, (v) =>
                  updateClip(clip.id, (c) => ({ ...c, mask: { ...c.mask, opacity: v / 100 } }), false),
                  { unit: '%', kfKey: 'mask.opacity' }
                )}
                {renderSlider('Mask Position X', clip.mask.x, -960, 960, (v) =>
                  updateClip(clip.id, (c) => ({ ...c, mask: { ...c.mask, x: v } }), false),
                  { unit: 'px', kfKey: 'mask.x' }
                )}
                {renderSlider('Mask Position Y', clip.mask.y, -540, 540, (v) =>
                  updateClip(clip.id, (c) => ({ ...c, mask: { ...c.mask, y: v } }), false),
                  { unit: 'px', kfKey: 'mask.y' }
                )}
                {renderSlider('Mask Scale X', clip.mask.scaleX * 100, 5, 200, (v) =>
                  updateClip(clip.id, (c) => ({ ...c, mask: { ...c.mask, scaleX: v / 100 } }), false),
                  { unit: '%', kfKey: 'mask.scaleX' }
                )}
                {renderSlider('Mask Scale Y', clip.mask.scaleY * 100, 5, 200, (v) =>
                  updateClip(clip.id, (c) => ({ ...c, mask: { ...c.mask, scaleY: v / 100 } }), false),
                  { unit: '%', kfKey: 'mask.scaleY' }
                )}
                {renderSlider('Mask Rotation', clip.mask.rotation, -180, 180, (v) =>
                  updateClip(clip.id, (c) => ({ ...c, mask: { ...c.mask, rotation: v } }), false),
                  { unit: '°', kfKey: 'mask.rotation' }
                )}
                <label className="flex items-center justify-between">
                  <span>Invert Mask</span>
                  <input type="checkbox" checked={clip.mask.invert} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, mask: { ...c.mask, invert: e.target.checked } }))} className="accent-violet-600" />
                </label>
              </div>
            )}

            <div className="pt-3 border-t border-[var(--vx-border)] space-y-2.5">
              <div className="font-bold">Motion Tracking (SAD Optical Patch)</div>
              <p className="text-[11px] text-[var(--vx-text-muted)] leading-snug">
                Tracks a feature point across video frames using block-matching sum-of-absolute-differences.
              </p>
              <div className="flex gap-2">
                {onStartPickTracking && (
                  <button
                    onClick={onStartPickTracking}
                    className={`flex-1 py-2 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 ${
                      trackingPickMode ? 'border-sky-500 bg-sky-500/20 text-sky-300' : 'border-[var(--vx-border)] bg-[var(--vx-surface-2)]'
                    }`}
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                    <span>{trackingPickMode ? 'Click Preview...' : 'Set Point'}</span>
                  </button>
                )}
                <button
                  onClick={handleRunTracker}
                  disabled={clip.kind !== 'video' || trackingPct !== null}
                  className="flex-1 py-2 px-2.5 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 text-white text-[11px] font-semibold disabled:opacity-40"
                >
                  {trackingPct !== null ? `Tracking ${trackingPct}%` : 'Track Motion'}
                </button>
              </div>
              {clip.motionTrack?.message && (
                <div className="text-[11px] text-[var(--vx-text-muted)] bg-[var(--vx-surface-2)] p-2 rounded-lg">
                  <div>Status: <strong className="text-[var(--vx-text)] uppercase">{clip.motionTrack.status}</strong></div>
                  <div>{clip.motionTrack.message}</div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* AUDIO TAB */}
        {effectiveTab === 'audio' && (
          <div data-tutorial-target="inspector-audio-section" className="space-y-3 text-xs">
            <label className="flex items-center justify-between font-semibold">
              <span>Mute Clip Audio</span>
              <input type="checkbox" checked={clip.audio.muted} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, muted: e.target.checked } }))} className="accent-violet-600" />
            </label>
            {renderSlider('Volume', clip.audio.volume * 100, 0, 200, (v) =>
              setAnimatedClipProp(clip.id, 'audio.volume', v / 100, (c) => ({ ...c, audio: { ...c.audio, volume: v / 100 } })),
              { unit: '%', kfKey: 'audio.volume' }
            )}
            {renderSlider('Gain', clip.audio.gainDb, -24, 24, (v) =>
              updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, gainDb: v } }), false),
              { step: 0.5, unit: 'dB' }
            )}
            {renderSlider('Fade In', clip.audio.fadeIn, 0, 5, (v) =>
              updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, fadeIn: v } }), false),
              { step: 0.1, unit: 's' }
            )}
            {renderSlider('Fade Out', clip.audio.fadeOut, 0, 5, (v) =>
              updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, fadeOut: v } }), false),
              { step: 0.1, unit: 's' }
            )}
            <div>
              <label className="block text-[11px] text-[var(--vx-text-muted)] mb-1">Audio Fade Curve (FREE)</label>
              <select
                value={clip.audio.fadeCurve || 'linear'}
                onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, fadeCurve: e.target.value as 'linear' | 'exponential' | 's-curve' } }))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs"
              >
                <option value="linear">Linear Ramp</option>
                <option value="exponential">Exponential Curve</option>
                <option value="s-curve">Smooth S-Curve</option>
              </select>
            </div>
            {(clip.audio.fadeIn > 0 || clip.audio.fadeOut > 0) && (
              <div className="grid grid-cols-2 gap-2">
                {renderSlider('Start Vol', Math.round((clip.audio.fadeStartVol ?? 0) * 100), 0, 100, (v) =>
                  updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, fadeStartVol: v / 100 } }), false),
                  { unit: '%' }
                )}
                {renderSlider('End Vol', Math.round((clip.audio.fadeEndVol ?? 0) * 100), 0, 100, (v) =>
                  updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, fadeEndVol: v / 100 } }), false),
                  { unit: '%' }
                )}
              </div>
            )}

            {renderSlider('Stereo Pan', clip.audio.pan * 100, -100, 100, (v) =>
              setAnimatedClipProp(clip.id, 'audio.pan', v / 100, (c) => ({ ...c, audio: { ...c.audio, pan: v / 100 } })),
              { unit: '%', kfKey: 'audio.pan' }
            )}
            {renderSlider('Pitch Shift', clip.audio.pitchSemitones, -12, 12, (v) =>
              updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, pitchSemitones: v } }), false),
              { step: 0.5, unit: 'st' }
            )}
            {renderSlider('Pitch Fine Cents', clip.audio.pitchCents ?? 0, -100, 100, (v) =>
              updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, pitchCents: v } }), false),
              { step: 1, unit: 'ct' }
            )}

            {/* Free Studio Audio DSP Tools */}
            <div className="pt-2 border-t border-[var(--vx-border)] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-emerald-300">Stereo Width & Auto-Pan</span>
                <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[9px] font-bold">FREE</span>
              </div>
              {renderSlider('Stereo Width', clip.audio.stereoWidth ?? 100, 0, 200, (v) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, stereoWidth: v } }), false), { unit: '%' })}
              {renderSlider('Balance Bias', clip.audio.stereoBalance ?? 0, -100, 100, (v) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, stereoBalance: v } }), false), { unit: '%' })}
              {renderSlider('Mono Blend', clip.audio.monoBlend ?? 0, 0, 100, (v) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, monoBlend: v } }), false), { unit: '%' })}

              <label className="flex items-center justify-between pt-1">
                <span>Pan Automation</span>
                <input type="checkbox" checked={Boolean(clip.audio.panAutoEnabled)} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, panAutoEnabled: e.target.checked } }))} className="accent-violet-600" />
              </label>
              {clip.audio.panAutoEnabled && (
                <div className="p-2 rounded-lg bg-[var(--vx-surface-2)] border border-[var(--vx-border)] space-y-2">
                  {renderSlider('Start Pan', Math.round((clip.audio.panStart ?? -0.8) * 100), -100, 100, (v) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, panStart: v / 100 } }), false), { unit: '%' })}
                  {renderSlider('End Pan', Math.round((clip.audio.panEnd ?? 0.8) * 100), -100, 100, (v) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, panEnd: v / 100 } }), false), { unit: '%' })}
                  <select
                    value={clip.audio.panCurve || 'linear'}
                    onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, panCurve: e.target.value as 'linear' | 'sine' | 'ease-in-out' } }))}
                    className="w-full px-2 py-1 rounded border border-[var(--vx-border)] bg-[var(--vx-surface)]"
                  >
                    <option value="linear">Linear Sweep</option>
                    <option value="sine">Sine LFO Ping-Pong</option>
                    <option value="ease-in-out">Smooth Ease In-Out</option>
                  </select>
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-[var(--vx-border)] space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-cyan-300">Volume Envelope</span>
                <button
                  onClick={() => {
                    const pt = { time: Number(localTime.toFixed(2)), value: 1 };
                    const existing = [...(clip.audio.volumeEnvelope || [])];
                    existing.push(pt);
                    existing.sort((a, b) => a.time - b.time);
                    updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, volumeEnvelope: existing } }));
                  }}
                  className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 font-semibold text-[10px]"
                >
                  + Add Point @ Playhead
                </button>
              </div>
              {(clip.audio.volumeEnvelope || []).length === 0 ? (
                <p className="text-[10px] text-[var(--vx-text-muted)]">Add envelope points to sculpt custom gain automation along this clip.</p>
              ) : (
                <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                  {(clip.audio.volumeEnvelope || []).map((pt, idx) => (
                    <div key={`${pt.time}-${idx}`} className="flex items-center gap-2 bg-[var(--vx-surface-2)] px-2 py-1 rounded">
                      <span className="font-mono-num text-[10px] text-cyan-300 w-10">{pt.time.toFixed(1)}s</span>
                      <input
                        type="range"
                        min={0}
                        max={200}
                        value={Math.round(pt.value * 100)}
                        onChange={(e) => {
                          const v = Number(e.target.value) / 100;
                          const next = (clip.audio.volumeEnvelope || []).map((p, i) => (i === idx ? { ...p, value: v } : p));
                          updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, volumeEnvelope: next } }), false);
                        }}
                        className="vx-slider flex-1"
                      />
                      <span className="font-mono-num text-[10px] w-9 text-right">{Math.round(pt.value * 100)}%</span>
                      <button
                        onClick={() => {
                          const next = (clip.audio.volumeEnvelope || []).filter((_, i) => i !== idx);
                          updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, volumeEnvelope: next } }));
                        }}
                        className="text-rose-400 text-[10px]"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-[var(--vx-border)] space-y-2">
              <label className="flex items-center justify-between font-bold text-amber-300">
                <span>Audio Ducking (Sidechain)</span>
                <input type="checkbox" checked={Boolean(clip.audio.duckingEnabled)} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, duckingEnabled: e.target.checked } }))} className="accent-violet-600" />
              </label>
              {clip.audio.duckingEnabled && (
                <div className="p-2 rounded-lg bg-[var(--vx-surface-2)] border border-[var(--vx-border)] space-y-2">
                  <div>
                    <label className="block text-[10px] text-[var(--vx-text-muted)] mb-1">Trigger Source Track</label>
                    <select
                      value={clip.audio.duckingSourceTrackId || 'all'}
                      onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, duckingSourceTrackId: e.target.value } }))}
                      className="w-full px-2 py-1 rounded border border-[var(--vx-border)] bg-[var(--vx-surface)]"
                    >
                      <option value="all">All Other Tracks (Auto)</option>
                      {project.tracks.filter((t) => t.id !== clip.trackId).map((t) => (
                        <option key={t.id} value={t.id}>{t.name}</option>
                      ))}
                    </select>
                  </div>
                  {renderSlider('Duck Reduction', clip.audio.duckingAmount ?? 55, 5, 95, (v) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, duckingAmount: v } }), false), { unit: '%' })}
                  {renderSlider('Threshold', clip.audio.duckingThreshold ?? -24, -40, -3, (v) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, duckingThreshold: v } }), false), { unit: 'dB' })}
                  {renderSlider('Attack', clip.audio.duckingAttackMs ?? 40, 10, 300, (v) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, duckingAttackMs: v } }), false), { unit: 'ms' })}
                  {renderSlider('Release', clip.audio.duckingReleaseMs ?? 240, 50, 1200, (v) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, duckingReleaseMs: v } }), false), { unit: 'ms' })}
                </div>
              )}

              <label className="flex items-center justify-between font-bold text-indigo-300">
                <span>Audio Noise Gate</span>
                <input type="checkbox" checked={Boolean(clip.audio.gateEnabled)} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, gateEnabled: e.target.checked } }))} className="accent-violet-600" />
              </label>
              {clip.audio.gateEnabled && (
                <div className="p-2 rounded-lg bg-[var(--vx-surface-2)] border border-[var(--vx-border)] space-y-2">
                  {renderSlider('Gate Threshold', clip.audio.gateThresholdDb ?? -42, -70, -10, (v) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, gateThresholdDb: v } }), false), { unit: 'dB' })}
                  {renderSlider('Gate Floor Range', clip.audio.gateRangeDb ?? -48, -60, 0, (v) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, gateRangeDb: v } }), false), { unit: 'dB' })}
                  {renderSlider('Hold Time', clip.audio.gateHoldMs ?? 80, 10, 500, (v) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, gateHoldMs: v } }), false), { unit: 'ms' })}
                </div>
              )}

              <label className="flex items-center justify-between font-bold text-rose-300">
                <span>Peak Limiter Controls</span>
                <input type="checkbox" checked={Boolean(clip.audio.limiterEnabled)} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, limiterEnabled: e.target.checked } }))} className="accent-violet-600" />
              </label>
              {clip.audio.limiterEnabled && (
                <div className="p-2 rounded-lg bg-[var(--vx-surface-2)] border border-[var(--vx-border)] space-y-2">
                  {renderSlider('Ceiling', clip.audio.limiterCeilingDb ?? -1, -12, 0, (v) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, limiterCeilingDb: v } }), false), { step: 0.5, unit: 'dB' })}
                  {renderSlider('Input Drive', clip.audio.limiterInputGainDb ?? 0, 0, 18, (v) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, limiterInputGainDb: v } }), false), { step: 0.5, unit: 'dB' })}
                  {renderSlider('Release', clip.audio.limiterReleaseMs ?? 120, 20, 500, (v) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, limiterReleaseMs: v } }), false), { unit: 'ms' })}
                </div>
              )}
            </div>

            {editorMode === 'advanced' && (
              <div className="pt-2 border-t border-[var(--vx-border)] space-y-2.5">
                <div className="font-bold">EQ, Echo, Reverb & Noise Reduction</div>
                {renderSlider('EQ Low (180 Hz)', clip.audio.eqLow, -12, 12, (v) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, eqLow: v } }), false), { step: 0.5, unit: 'dB' })}
                {renderSlider('EQ Mid (1 kHz)', clip.audio.eqMid, -12, 12, (v) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, eqMid: v } }), false), { step: 0.5, unit: 'dB' })}
                {renderSlider('EQ High (4.5 kHz)', clip.audio.eqHigh, -12, 12, (v) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, eqHigh: v } }), false), { step: 0.5, unit: 'dB' })}
                {renderSlider('Noise Reduction', (clip.audio.noiseReduction || 0) * 100, 0, 100, (v) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, noiseReduction: v / 100 } }), false), { unit: '%' })}
                {renderSlider('Compressor Ratio', clip.audio.compressorRatio, 1, 16, (v) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, compressorRatio: v } }), false), { step: 0.5 })}
                {renderSlider('Reverb Mix', clip.audio.reverbMix * 100, 0, 100, (v) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, reverbMix: v / 100 } }), false), { unit: '%' })}
                {renderSlider('Echo Wet Mix', (clip.audio.echoMix || 0) * 100, 0, 100, (v) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, echoMix: v / 100 } }), false), { unit: '%' })}
                {renderSlider('Delay Time', clip.audio.delayTime, 0, 1, (v) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, delayTime: v } }), false), { step: 0.05, unit: 's' })}
                {renderSlider('Delay Feedback', clip.audio.delayFeedback * 100, 0, 85, (v) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, delayFeedback: v / 100 } }), false), { unit: '%' })}
                {renderSlider('Distortion Drive', clip.audio.distortion * 100, 0, 100, (v) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, distortion: v / 100 } }), false), { unit: '%' })}
              </div>
            )}

            <div className="pt-2 border-t border-[var(--vx-border)] space-y-2">
              <label className="flex items-center justify-between">
                <span>Reverse Audio Playback</span>
                <input type="checkbox" checked={clip.audio.reverse} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, reverse: e.target.checked } }))} className="accent-violet-600" />
              </label>
              {clip.audio.reverse && (
                <div className="grid grid-cols-2 gap-2">
                  {renderSlider('Reverse Start', Math.round((clip.audio.reverseStart ?? 0) * 100), 0, 95, (v) =>
                    updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, reverseStart: v / 100 } }), false),
                    { unit: '%' }
                  )}
                  {renderSlider('Reverse End', Math.round((clip.audio.reverseEnd ?? 1) * 100), 5, 100, (v) =>
                    updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, reverseEnd: v / 100 } }), false),
                    { unit: '%' }
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* LAYER BLENDING, TIME & TRANSITIONS TAB */}
        {effectiveTab === 'layer' && (
          <div className="space-y-4 text-xs">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between font-bold">
                <span>Layer Blending & Hierarchy</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => updateClip(clip.id, (c) => ({ ...c, blendEnabled: !(c.blendEnabled ?? true) }))}
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold inline-flex items-center gap-1 ${
                      clip.blendEnabled !== false ? 'bg-emerald-600/25 text-emerald-300' : 'bg-[var(--vx-surface-2)] text-slate-400'
                    }`}
                  >
                    <Power className="w-2.5 h-2.5" />
                    <span>{clip.blendEnabled !== false ? 'ON' : 'OFF'}</span>
                  </button>
                  <button
                    onClick={() => updateClip(clip.id, (c) => ({ ...c, blendMode: 'source-over', blendStrength: 1, blendEnabled: true }))}
                    className="text-[11px] text-violet-400 hover:underline"
                  >
                    Reset Blend
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-[11px] text-[var(--vx-text-muted)] mb-1">Blend Mode (26 Studio Modes)</label>
                <select
                  value={clip.blendMode}
                  onChange={(e) => updateClip(clip.id, (c) => ({ ...c, blendMode: e.target.value as BlendMode, blendEnabled: true }))}
                  className="w-full px-2.5 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)]"
                >
                  {BLEND_MODE_CATALOG.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label} · {m.group}
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-[var(--vx-text-muted)] mt-1">{getBlendModeDescription(clip.blendMode)}</p>
              </div>
              {renderSlider('Blend Strength', (clip.blendStrength ?? 1) * 100, 0, 100, (v) =>
                setAnimatedClipProp(clip.id, 'blendStrength', v / 100, (c) => ({ ...c, blendStrength: v / 100 })),
                { unit: '%', kfKey: 'blendStrength' }
              )}

              <div>
                <label className="block text-[11px] text-[var(--vx-text-muted)] mb-1">Parent Layer</label>
                <select
                  value={clip.parentClipId || ''}
                  onChange={(e) => updateClip(clip.id, (c) => ({ ...c, parentClipId: e.target.value || null }))}
                  className="w-full px-2.5 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)]"
                >
                  <option value="">None (Independent)</option>
                  {project.clips.filter((other) => other.id !== clip.id).map((other) => (
                    <option key={other.id} value={other.id}>{other.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="pt-3 border-t border-[var(--vx-border)] space-y-3">
              <div className="font-bold">Duration, Time & Speed</div>
              {renderSlider('Clip Duration', clip.duration, 0.2, 60, (v) =>
                updateClip(clip.id, (c) => ({ ...c, duration: Math.max(0.2, v) }), false),
                { step: 0.1, unit: 's' }
              )}
              {renderSlider('Playback Speed', clip.speed, 0.25, 4, (v) =>
                updateClip(clip.id, (c) => ({ ...c, speed: v }), false),
                { step: 0.05, unit: 'x' }
              )}
              <div>
                <label className="block text-[11px] text-[var(--vx-text-muted)] mb-1">Loop Behavior</label>
                <select
                  value={clip.loopMode}
                  onChange={(e) => updateClip(clip.id, (c) => ({ ...c, loopMode: e.target.value as 'none' | 'loop' | 'ping-pong' }))}
                  className="w-full px-2.5 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)]"
                >
                  <option value="none">Play Once</option>
                  <option value="loop">Loop Forward</option>
                  <option value="ping-pong">Ping-Pong Loop</option>
                </select>
              </div>
              <div className="flex items-center justify-between">
                <span>Reverse Video Playback</span>
                <input type="checkbox" checked={clip.reverse} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, reverse: e.target.checked }))} className="accent-violet-600" />
              </div>
              <div className="flex items-center justify-between">
                <span>Freeze Frame</span>
                <input type="checkbox" checked={clip.freezeFrame} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, freezeFrame: e.target.checked }))} className="accent-violet-600" />
              </div>
            </div>

            {clip.kind !== 'audio' && (
              <div className="pt-3 border-t border-[var(--vx-border)] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-rose-300">Beat-Synced Reactions (FREE)</span>
                  <input
                    type="checkbox"
                    checked={Boolean(clip.beatSync?.enabled)}
                    onChange={(e) =>
                      updateClip(clip.id, (c) => ({
                        ...c,
                        beatSync: { ...(c.beatSync || createDefaultBeatSyncConfig()), enabled: e.target.checked },
                      }))
                    }
                    className="accent-rose-500"
                  />
                </div>
                {clip.beatSync?.enabled && (
                  <div className="p-2.5 rounded-xl bg-[var(--vx-surface-2)] border border-rose-500/30 space-y-2">
                    <select
                      value={clip.beatSync.preset || ''}
                      onChange={(e) => {
                        if (e.target.value) {
                          applyBeatPresetToClip(clip.id, e.target.value as BeatAnimationPresetId);
                        }
                      }}
                      className="w-full px-2 py-1 rounded border border-[var(--vx-border)] bg-[var(--vx-surface)] text-xs font-semibold"
                    >
                      <option value="">Select 15 Beat Animation Presets...</option>
                      {BEAT_ANIMATION_PRESETS.map((bp) => (
                        <option key={bp.id} value={bp.id}>
                          {bp.name}
                        </option>
                      ))}
                    </select>
                    <div className="grid grid-cols-2 gap-1.5">
                      <select
                        value={clip.beatSync.beatFilter}
                        onChange={(e) =>
                          updateClip(clip.id, (c) => ({
                            ...c,
                            beatSync: { ...(c.beatSync || createDefaultBeatSyncConfig()), beatFilter: e.target.value as 'all' | 'strong' },
                          }))
                        }
                        className="px-2 py-1 rounded border border-[var(--vx-border)] bg-[var(--vx-surface)]"
                      >
                        <option value="all">React: All Beats</option>
                        <option value="strong">React: Strong Beats Only</option>
                      </select>
                      <button
                        onClick={() => openEditorLeftTab('beats')}
                        className="px-2 py-1 rounded bg-rose-500/20 text-rose-300 font-semibold text-[11px]"
                      >
                        Open Beat Editor
                      </button>
                    </div>
                    {renderSlider('Beat Intensity', clip.beatSync.intensity, 0, 200, (v) =>
                      updateClip(clip.id, (c) => ({ ...c, beatSync: { ...(c.beatSync || createDefaultBeatSyncConfig()), intensity: v } }), false),
                      { unit: '%' }
                    )}
                    {renderSlider('Scale Pulse', clip.beatSync.scalePulse, 0, 60, (v) =>
                      updateClip(clip.id, (c) => ({ ...c, beatSync: { ...(c.beatSync || createDefaultBeatSyncConfig()), scalePulse: v } }), false),
                      { unit: '%' }
                    )}
                    {renderSlider('Brightness Flash', clip.beatSync.brightnessFlash, 0, 100, (v) =>
                      updateClip(clip.id, (c) => ({ ...c, beatSync: { ...(c.beatSync || createDefaultBeatSyncConfig()), brightnessFlash: v } }), false),
                      { unit: '%' }
                    )}
                    {renderSlider('Beat Blur', clip.beatSync.blurAmount ?? 0, 0, 40, (v) =>
                      updateClip(clip.id, (c) => ({ ...c, beatSync: { ...(c.beatSync || createDefaultBeatSyncConfig()), blurAmount: v } }), false),
                      { unit: 'px' }
                    )}
                    {renderSlider('Beat RGB Split', clip.beatSync.rgbSplitAmount ?? 0, 0, 35, (v) =>
                      updateClip(clip.id, (c) => ({ ...c, beatSync: { ...(c.beatSync || createDefaultBeatSyncConfig()), rgbSplitAmount: v } }), false),
                      { unit: 'px' }
                    )}
                    {renderSlider('Beat Glitch', clip.beatSync.glitchAmount ?? 0, 0, 100, (v) =>
                      updateClip(clip.id, (c) => ({ ...c, beatSync: { ...(c.beatSync || createDefaultBeatSyncConfig()), glitchAmount: v } }), false),
                      { unit: '%' }
                    )}
                    {renderSlider('Shake Impact', clip.beatSync.impactForce ?? 0, 0, 100, (v) =>
                      updateClip(clip.id, (c) => ({ ...c, beatSync: { ...(c.beatSync || createDefaultBeatSyncConfig()), impactForce: v } }), false),
                      { unit: '%' }
                    )}
                    {renderSlider('Shape Bounce', clip.beatSync.shapeBounce, 0, 80, (v) =>
                      updateClip(clip.id, (c) => ({ ...c, beatSync: { ...(c.beatSync || createDefaultBeatSyncConfig()), shapeBounce: v } }), false),
                      { unit: 'px' }
                    )}
                    {renderSlider('Rotation Step', clip.beatSync.rotationStep, -45, 45, (v) =>
                      updateClip(clip.id, (c) => ({ ...c, beatSync: { ...(c.beatSync || createDefaultBeatSyncConfig()), rotationStep: v } }), false),
                      { unit: '°' }
                    )}
                    {renderSlider('Opacity Pulse', clip.beatSync.opacityPulse, 0, 60, (v) =>
                      updateClip(clip.id, (c) => ({ ...c, beatSync: { ...(c.beatSync || createDefaultBeatSyncConfig()), opacityPulse: v } }), false),
                      { unit: '%' }
                    )}
                    {renderSlider('Reaction Decay', clip.beatSync.decayMs, 80, 600, (v) =>
                      updateClip(clip.id, (c) => ({ ...c, beatSync: { ...(c.beatSync || createDefaultBeatSyncConfig()), decayMs: v } }), false),
                      { unit: 'ms' }
                    )}
                    {clip.textStyle && (
                      <label className="flex items-center justify-between">
                        <span>Text Words Appear on Beats</span>
                        <input
                          type="checkbox"
                          checked={clip.beatSync.textAppear}
                          onChange={(e) =>
                            updateClip(clip.id, (c) => ({ ...c, beatSync: { ...(c.beatSync || createDefaultBeatSyncConfig()), textAppear: e.target.checked } }))
                          }
                          className="accent-rose-500"
                        />
                      </label>
                    )}
                  </div>
                )}
              </div>
            )}

            {(clip.transitionIn || clip.transitionOut || clip.transitionConfig) && (
              <div className="pt-3 border-t border-[var(--vx-border)] space-y-3">
                <div className="font-bold">Transitions Inspector</div>
                {clip.transitionIn && (
                  <div className="p-2.5 rounded-xl bg-[var(--vx-surface-2)] space-y-2">
                    <div className="flex items-center justify-between font-semibold">
                      <span>In: {TRANSITION_CATALOG.find((t) => t.id === clip.transitionIn?.transitionId)?.name}</span>
                      <button onClick={() => updateClip(clip.id, (c) => ({ ...c, transitionIn: null }))} className="text-rose-400 text-[11px]">Remove</button>
                    </div>
                    {renderSlider('Duration', clip.transitionIn.duration, 0.1, 3, (v) =>
                      updateClip(clip.id, (c) => ({ ...c, transitionIn: { ...c.transitionIn!, duration: v } }), false),
                      { step: 0.05, unit: 's' }
                    )}
                    <select
                      value={clip.transitionIn.easing}
                      onChange={(e) => updateClip(clip.id, (c) => ({ ...c, transitionIn: { ...c.transitionIn!, easing: e.target.value as EasingType } }))}
                      className="w-full px-2 py-1 rounded border border-[var(--vx-border)] bg-[var(--vx-surface)]"
                    >
                      <option value="linear">Linear</option>
                      <option value="ease-in">Ease In</option>
                      <option value="ease-out">Ease Out</option>
                      <option value="ease-in-out">Ease In-Out</option>
                      <option value="bezier">Bezier Curve</option>
                      <option value="hold">Hold Step</option>
                    </select>
                  </div>
                )}
                {clip.transitionOut && (
                  <div className="p-2.5 rounded-xl bg-[var(--vx-surface-2)] space-y-2">
                    <div className="flex items-center justify-between font-semibold">
                      <span>Out: {TRANSITION_CATALOG.find((t) => t.id === clip.transitionOut?.transitionId)?.name}</span>
                      <button onClick={() => updateClip(clip.id, (c) => ({ ...c, transitionOut: null }))} className="text-rose-400 text-[11px]">Remove</button>
                    </div>
                    {renderSlider('Duration', clip.transitionOut.duration, 0.1, 3, (v) =>
                      updateClip(clip.id, (c) => ({ ...c, transitionOut: { ...c.transitionOut!, duration: v } }), false),
                      { step: 0.05, unit: 's' }
                    )}
                  </div>
                )}
                {clip.transitionConfig && (
                  <div className="p-2.5 rounded-xl bg-[var(--vx-surface-2)] space-y-2">
                    <div className="font-semibold">
                      Track Transition: {TRANSITION_CATALOG.find((t) => t.id === clip.transitionConfig?.transitionId)?.name}
                    </div>
                    {renderSlider('Intensity', (clip.transitionConfig.intensity ?? 1) * 100, 10, 100, (v) =>
                      updateClip(clip.id, (c) => ({ ...c, transitionConfig: { ...c.transitionConfig!, intensity: v / 100 } }), false),
                      { unit: '%' }
                    )}
                    <select
                      value={clip.transitionConfig.direction}
                      onChange={(e) =>
                        updateClip(clip.id, (c) => ({
                          ...c,
                          transitionConfig: { ...c.transitionConfig!, direction: e.target.value as 'left' | 'right' | 'up' | 'down' },
                        }))
                      }
                      className="w-full px-2 py-1 rounded border border-[var(--vx-border)] bg-[var(--vx-surface)]"
                    >
                      <option value="left">Left</option>
                      <option value="right">Right</option>
                      <option value="up">Up</option>
                      <option value="down">Down</option>
                    </select>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
