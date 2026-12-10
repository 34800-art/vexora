import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardCopy,
  ClipboardPaste,
  Copy,
  Diamond,
  Edit3,
  Eye,
  EyeOff,
  FolderTree,
  Layers,
  Lock,
  Magnet,
  Maximize2,
  Plus,
  Redo2,
  Repeat,
  Scissors,
  Sparkles,
  Trash2,
  Undo2,
  Unlock,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { getMusicalBeatGridLines } from '../engine/beatEngine';
import { getProjectDuration } from '../engine/exporter';
import { useVexora } from '../state/useVexoraStore';
import { BeatMarker, Clip, ClipKind, EasingType, Keyframe, MediaAsset, Track, TrackType } from '../types/vexora';
import { EASING_DEFINITIONS, evaluateKeyframes, getKeyframePropertyLabel } from '../utils/keyframes';
import { clamp, formatTimecode, generateId } from '../utils/math';
import { GraphEditor } from './GraphEditor';

const TRACK_COLORS: Record<string, string> = {
  video: 'from-violet-600/85 to-indigo-600/85 border-violet-400/40',
  image: 'from-blue-600/85 to-cyan-600/85 border-blue-400/40',
  overlay: 'from-teal-600/85 to-emerald-600/85 border-teal-400/40',
  text: 'from-fuchsia-600/85 to-pink-600/85 border-fuchsia-400/40',
  shape: 'from-emerald-600/85 to-teal-600/85 border-emerald-400/40',
  audio: 'from-sky-600/85 to-blue-700/85 border-sky-400/40',
  'effect-layer': 'from-purple-600/90 to-fuchsia-700/90 border-purple-300/50',
  'filter-layer': 'from-rose-600/85 to-orange-600/85 border-rose-300/50',
  'transition-clip': 'from-cyan-600/90 to-blue-600/90 border-cyan-300/50',
  adjustment: 'from-amber-600/85 to-orange-600/85 border-amber-400/40',
  'mask-layer': 'from-indigo-600/90 to-slate-700/90 border-indigo-300/50',
  '3d-object': 'from-violet-700/90 to-sky-600/90 border-sky-300/50',
  generator: 'from-purple-600/85 to-violet-700/85 border-purple-400/40',
  compound: 'from-emerald-600/90 to-teal-700/90 border-emerald-300/60',
};

const ALL_TRACK_TYPES: { type: TrackType; label: string }[] = [
  { type: 'video', label: '+ Video Track' },
  { type: 'image', label: '+ Image Track' },
  { type: 'overlay', label: '+ Overlay Track' },
  { type: 'text', label: '+ Text Track' },
  { type: 'audio', label: '+ Audio Track' },
  { type: 'effect', label: '+ Effect Track' },
  { type: 'filter', label: '+ Filter Track' },
  { type: 'transition', label: '+ Transition Track' },
  { type: 'adjustment', label: '+ Adjustment Track' },
  { type: 'mask', label: '+ Mask Track' },
  { type: '3d', label: '+ 3D Track' },
];

function isClipCompatibleWithTrack(clipKind: ClipKind, trackType: TrackType): boolean {
  if (clipKind === 'audio') return trackType === 'audio';
  if (clipKind === 'transition-clip') return trackType === 'transition';
  return trackType !== 'audio' && trackType !== 'transition';
}

// Memoized Canvas Waveform renderer — eliminates hundreds of DOM divs per clip
const WaveformCanvas: React.FC<{ peaks: number[]; widthPx: number; heightPx?: number }> = React.memo(
  ({ peaks, widthPx, heightPx = 14 }) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const drawWidth = clamp(Math.round(widthPx - 8), 16, 2000);

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas || peaks.length === 0) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = Math.max(16, Math.round(drawWidth * dpr));
      const ch = Math.max(8, Math.round(heightPx * dpr));
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, cw, ch);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      const stepPx = 3 * dpr;
      const barW = Math.max(1, 2 * dpr);
      const count = Math.max(1, Math.floor(cw / stepPx));
      for (let i = 0; i < count; i++) {
        const srcIdx = Math.min(peaks.length - 1, Math.floor((i / count) * peaks.length));
        const amp = clamp(peaks[srcIdx] ?? 0.2, 0.12, 1);
        const bh = Math.max(2 * dpr, amp * ch);
        ctx.fillRect(i * stepPx, ch - bh, barW, bh);
      }
    }, [peaks, drawWidth, heightPx]);

    return (
      <canvas
        ref={canvasRef}
        style={{ width: drawWidth, height: heightPx }}
        className="pointer-events-none block opacity-85"
      />
    );
  }
);

// GPU-composited Playhead Needle driven via ref subscription (zero TimelinePanel re-renders during playback)
const TimelinePlayheadNeedle: React.FC<{
  pxPerSec: number;
  initialTime: number;
  subscribePlayhead: (cb: (t: number) => void) => () => void;
  getPlayheadTime: () => number;
}> = React.memo(({ pxPerSec, initialTime, subscribePlayhead, getPlayheadTime }) => {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const applyPos = (t: number) => {
      if (ref.current) {
        ref.current.style.transform = `translate3d(${(t * pxPerSec).toFixed(2)}px, 0, 0)`;
      }
    };
    applyPos(getPlayheadTime() || initialTime);
    return subscribePlayhead(applyPos);
  }, [pxPerSec, initialTime, subscribePlayhead, getPlayheadTime]);

  return (
    <div
      ref={ref}
      style={{ transform: `translate3d(${(initialTime * pxPerSec).toFixed(2)}px, 0, 0)` }}
      className="absolute top-0 bottom-0 left-0 w-0.5 bg-violet-400 pointer-events-none z-30 will-change-transform"
    >
      <div className="w-3 h-3 -ml-[5px] bg-violet-400 rotate-45 rounded-[1px]" />
    </div>
  );
});

const TimelineBeatMarkersOverlay: React.FC<{
  markers: BeatMarker[];
  selectedBeatIds: string[];
  pxPerSec: number;
  visStartSec: number;
  visEndSec: number;
  markerColor: string;
  markerSize: number;
  onSeek: (time: number) => void;
  onToggleSelectBeat: (markerId: string, multi: boolean) => void;
  onMarkerPointerDown: (e: React.PointerEvent, marker: BeatMarker) => void;
  onDeleteMarker: (markerId: string) => void;
}> = React.memo(
  ({
    markers,
    selectedBeatIds,
    pxPerSec,
    visStartSec,
    visEndSec,
    markerColor,
    markerSize,
    onSeek,
    onToggleSelectBeat,
    onMarkerPointerDown,
    onDeleteMarker,
  }) => {
    const visible = useMemo(
      () => markers.filter((m) => m.time >= visStartSec - 0.5 && m.time <= visEndSec + 0.5),
      [markers, visStartSec, visEndSec]
    );
    const selectedSet = useMemo(() => new Set(selectedBeatIds), [selectedBeatIds]);
    if (visible.length === 0) return null;

    const diamondPx = clamp(markerSize, 6, 14);
    return (
      <>
        {visible.map((m) => {
          const x = m.time * pxPerSec;
          const isSel = selectedSet.has(m.id);
          const color = isSel ? '#38bdf8' : (m.color || markerColor || '#f43f5e');
          return (
            <React.Fragment key={m.id}>
              {/* Vertical beat guide across all tracks */}
              <div
                style={{
                  transform: `translate3d(${x.toFixed(1)}px, 28px, 0)`,
                  backgroundColor: color,
                  opacity: isSel ? 0.55 : m.isStrong ? 0.34 : 0.16,
                  width: isSel ? 2 : m.isStrong ? 1.5 : 1,
                }}
                className="absolute top-0 bottom-0 left-0 pointer-events-none z-[12]"
              />
              {/* Interactive diamond handle on ruler */}
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  if (e.altKey) {
                    onDeleteMarker(m.id);
                    return;
                  }
                  onToggleSelectBeat(m.id, e.shiftKey || e.ctrlKey || e.metaKey);
                  if (!m.locked) {
                    onMarkerPointerDown(e, m);
                  }
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  onSeek(m.time);
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  onDeleteMarker(m.id);
                }}
                title={`${m.locked ? 'Locked ' : ''}${m.isStrong ? 'Strong Beat' : 'Beat'} @ ${m.time.toFixed(2)}s (Drag to align · Shift+Click multi · Alt/Double-Click delete)`}
                style={{
                  left: x - diamondPx / 2,
                  top: m.isStrong ? 13 : 15,
                  width: diamondPx,
                  height: diamondPx,
                  backgroundColor: color,
                }}
                className={`absolute z-20 rotate-45 ${m.locked ? 'cursor-not-allowed' : 'cursor-ew-resize'} border transition-transform hover:scale-125 ${
                  isSel
                    ? 'border-white ring-2 ring-sky-400 scale-125'
                    : m.isStrong
                      ? 'border-white shadow-[0_0_6px_rgba(244,63,94,0.85)]'
                      : 'border-black/70 opacity-90'
                }`}
              />
            </React.Fragment>
          );
        })}
      </>
    );
  }
);

interface TimelineClipCardProps {
  clip: Clip;
  asset?: MediaAsset;
  pxPerSec: number;
  isSelected: boolean;
  isTutorialTarget: boolean;
  showWaveforms: boolean;
  selectedKeyframeIds: string[];
  onDragStart: (e: React.PointerEvent, clip: Clip, mode: 'move' | 'trim-left' | 'trim-right') => void;
  onDoubleClick?: (e: React.MouseEvent, clip: Clip) => void;
  onContextMenu?: (e: React.MouseEvent, clip: Clip) => void;
  onKeyframeDragStart: (e: React.PointerEvent, clip: Clip, propKey: string, kf: Keyframe) => void;
  onOpenInspectorTab: (clipId: string, tab: 'effects' | 'layer') => void;
}

const TimelineClipCard: React.FC<TimelineClipCardProps> = React.memo(
  ({
    clip,
    asset,
    pxPerSec,
    isSelected,
    isTutorialTarget,
    showWaveforms,
    selectedKeyframeIds,
    onDragStart,
    onDoubleClick,
    onContextMenu,
    onKeyframeDragStart,
    onOpenInspectorTab,
  }) => {
    const leftPx = clip.startTime * pxPerSec;
    const widthPx = Math.max(24, clip.duration * pxPerSec);
    const kfEntries = Object.entries(clip.keyframes);
    const hasKfs = kfEntries.some(([, arr]) => arr.length > 0);
    const trInWidth = clip.transitionIn ? clamp(clip.transitionIn.duration * pxPerSec, 8, widthPx * 0.45) : 0;
    const trOutWidth = clip.transitionOut ? clamp(clip.transitionOut.duration * pxPerSec, 8, widthPx * 0.45) : 0;

    return (
      <div
        data-tutorial-target={isTutorialTarget ? 'timeline-clip-item' : undefined}
        onPointerDown={(e) => onDragStart(e, clip, 'move')}
        onDoubleClick={(e) => onDoubleClick?.(e, clip)}
        onContextMenu={(e) => onContextMenu?.(e, clip)}
        style={{ left: leftPx, width: widthPx }}
        className={`absolute top-1 bottom-1 rounded-lg bg-gradient-to-r ${
          TRACK_COLORS[clip.kind] || TRACK_COLORS.video
        } border ${
          isSelected ? 'ring-2 ring-white border-white shadow-lg z-10' : 'border-white/20'
        } ${clip.locked ? 'opacity-80' : ''} overflow-hidden cursor-grab active:cursor-grabbing flex flex-col justify-between px-2 py-1 text-white`}
      >
        {/* Visual Transition In / Out Wedges */}
        {trInWidth > 0 && (
          <div
            style={{ width: trInWidth }}
            className="pointer-events-none absolute left-0 top-0 bottom-0 bg-cyan-400/25 border-r border-cyan-300/60"
            title={`Transition In: ${clip.transitionIn?.transitionId} (${clip.transitionIn?.duration}s)`}
          />
        )}
        {trOutWidth > 0 && (
          <div
            style={{ width: trOutWidth }}
            className="pointer-events-none absolute right-0 top-0 bottom-0 bg-cyan-400/25 border-l border-cyan-300/60"
            title={`Transition Out: ${clip.transitionOut?.transitionId} (${clip.transitionOut?.duration}s)`}
          />
        )}

        {/* Left Trim Handle */}
        <div
          onPointerDown={(e) => onDragStart(e, clip, 'trim-left')}
          className="absolute left-0 top-0 bottom-0 w-2.5 cursor-ew-resize bg-black/25 hover:bg-white/45 z-10"
          title="Trim In"
        />
        {/* Right Trim Handle */}
        <div
          onPointerDown={(e) => onDragStart(e, clip, 'trim-right')}
          className="absolute right-0 top-0 bottom-0 w-2.5 cursor-ew-resize bg-black/25 hover:bg-white/45 z-10"
          title="Trim Out"
        />

        <div className="relative z-[5] flex items-center justify-between gap-1 pl-1.5 pr-1.5 min-w-0">
          <span className="text-[11px] font-semibold truncate">
            {clip.locked ? '🔒 ' : ''}
            {clip.name}
          </span>
          <div className="flex items-center gap-0.5 shrink-0">
            {clip.kind === 'compound' && (
              <span className="text-[9px] font-mono-num bg-emerald-950/80 border border-emerald-300/40 px-1 rounded">
                {clip.compoundData?.clips.length || 0} CLIPS
              </span>
            )}
            {clip.effects.length > 0 && (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenInspectorTab(clip.id, 'effects');
                }}
                title="Edit Clip Effects"
                className="text-[9px] font-mono-num bg-black/45 hover:bg-violet-600 px-1 rounded cursor-pointer"
              >
                {clip.effects.length} FX
              </button>
            )}
            {(clip.filters?.length || 0) > 0 && (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenInspectorTab(clip.id, 'effects');
                }}
                title="Edit Clip Filters"
                className="text-[9px] font-mono-num bg-rose-950/70 hover:bg-rose-600 px-1 rounded cursor-pointer"
              >
                {clip.filters.length} FLT
              </button>
            )}
            {(clip.transitionIn || clip.transitionOut || clip.kind === 'transition-clip') && (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenInspectorTab(clip.id, 'layer');
                }}
                title="Edit Clip Transitions"
                className="text-[9px] font-mono-num bg-cyan-950/70 hover:bg-cyan-600 px-1 rounded cursor-pointer"
              >
                TR
              </button>
            )}
          </div>
        </div>

        {clip.kind === 'compound' && (
          <div className="text-[9px] text-emerald-100/85 truncate px-1.5">
            Compound · Double-click to open nested timeline
          </div>
        )}

        {clip.effectTarget?.scope && (clip.kind === 'effect-layer' || clip.kind === 'filter-layer') && (
          <div className="text-[9px] text-white/80 truncate px-1.5">
            Target: {clip.effectTarget.scope.replace('selected-', '')}
          </div>
        )}

        {/* Cached Canvas Waveform for audio/video */}
        {showWaveforms && asset?.waveform && asset.waveform.length > 0 && (
          <div className="px-1 pointer-events-none">
            <WaveformCanvas peaks={asset.waveform} widthPx={widthPx} />
          </div>
        )}

        {/* Draggable Keyframe diamonds */}
        {hasKfs && (
          <div className="absolute bottom-0.5 left-0 right-0 h-3">
            {kfEntries.map(([propKey, arr]) =>
              arr.map((kf) => {
                const isKfSel = selectedKeyframeIds.includes(kf.id);
                return (
                  <div
                    key={kf.id}
                    onPointerDown={(e) => onKeyframeDragStart(e, clip, propKey, kf)}
                    title={`Keyframe ${getKeyframePropertyLabel(propKey)} @ ${kf.time.toFixed(2)}s (drag to move, Shift+Click multi)`}
                    style={{ left: clamp(kf.time * pxPerSec, 4, widthPx - 8) }}
                    className={`absolute bottom-0.5 w-2 h-2 rotate-45 cursor-ew-resize transition-transform hover:scale-125 ${
                      isKfSel ? 'bg-sky-300 border border-white scale-125 z-20' : 'bg-amber-300 border border-black/50'
                    }`}
                  />
                );
              })
            )}
          </div>
        )}
      </div>
    );
  }
);

export const TimelinePanel: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const {
    activeProject: project,
    compoundStack,
    createCompoundClip,
    openCompoundClip,
    exitCompoundClip,
    renameCompoundClip,
    duplicateCompoundClip,
    uncompoundClip,
    currentTime,
    setCurrentTime,
    subscribePlayhead,
    getPlayheadTime,
    setIsPlaying,
    timelineZoom,
    setTimelineZoom,
    snapping,
    setSnapping,
    selectedClipId,
    setSelectedClipId,
    selectedClipIds,
    toggleSelectClip,
    updateClip,
    batchMoveClips,
    addTrack,
    updateTrack,
    renameTrack,
    reorderTrack,
    deleteTrack,
    splitClipAtPlayhead,
    deleteClipById,
    duplicateClipById,
    copySelectedClip,
    cutSelectedClip,
    pasteCopiedClip,
    hasCopiedClips,
    addMediaToTimeline,
    addEffectLayer,
    addFilterLayer,
    addTransitionTrackClip,
    removeTimelineGaps,
    copyKeyframesFromClip,
    pasteKeyframesToClip,
    hasCopiedKeyframes,
    copyPropertyKeyframes,
    pastePropertyKeyframes,
    hasCopiedPropertyKeyframes,
    selectedKeyframeIds,
    toggleSelectKeyframe,
    setSelectedKeyframeIds,
    duplicateKeyframes,
    deleteKeyframesBatch,
    moveKeyframesBatch,
    jumpToAdjacentKeyframe,
    addOrUpdateKeyframe,
    canUndo,
    canRedo,
    undo,
    redo,
    pushUndoSnapshot,
    openEditorRightTab,
    openEditorLeftTab,
    selectedBeatIds,
    toggleSelectBeat,
    duplicateSelectedBeats,
    deleteSelectedBeats,
    toggleLockSelectedBeats,
    addBeatMarkerAtPlayhead,
    updateBeatMarker,
    deleteBeatMarker,
    toggleBeatSnapping,
    autoCutClipAtBeats,
    snapEffectsToBeats,
    setLoopRegion,
    settings,
  } = useVexora();

  const [showGraph, setShowGraph] = useState(false);
  const [showKeyframeRows, setShowKeyframeRows] = useState(false);
  const [renamingTrackId, setRenamingTrackId] = useState<string | null>(null);
  const [trackNameDraft, setTrackNameDraft] = useState('');
  const [snapGuideSec, setSnapGuideSec] = useState<number | null>(null);
  const [dropTargetTrackId, setDropTargetTrackId] = useState<string | null>(null);
  const [clipContextMenu, setClipContextMenu] = useState<{ x: number; y: number; clip: Clip } | null>(null);
  const [renamingCompoundId, setRenamingCompoundId] = useState<string | null>(null);
  const [compoundRenameDraft, setCompoundRenameDraft] = useState('');
  const [viewportMetrics, setViewportMetrics] = useState<{ scrollLeft: number; width: number }>({
    scrollLeft: 0,
    width: 1400,
  });

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const tracksAreaRef = useRef<HTMLDivElement | null>(null);
  const timecodeBadgeRef = useRef<HTMLSpanElement | null>(null);
  const pinchDistRef = useRef<number | null>(null);
  const scrollRafRef = useRef<number>(0);
  const projectRef = useRef(project);
  projectRef.current = project;

  const totalDuration = useMemo(() => (project ? Math.max(15, getProjectDuration(project) + 6) : 20), [project]);
  const musicalGridLines = useMemo(() => {
    if (!project || project.beatSettings?.showBeatGrid === false) return [];
    return getMusicalBeatGridLines(totalDuration, project.beatSettings);
  }, [project, totalDuration]);

  useEffect(() => {
    if (!clipContextMenu) return;
    const dismiss = () => setClipContextMenu(null);
    window.addEventListener('pointerdown', dismiss);
    return () => window.removeEventListener('pointerdown', dismiss);
  }, [clipContextMenu]);

  const selectedClip = useMemo(
    () => project?.clips.find((c) => c.id === selectedClipId) || null,
    [project, selectedClipId]
  );

  // Indexed Maps for O(1) lookup per render
  const mediaById = useMemo(() => {
    const map = new Map<string, MediaAsset>();
    if (project) {
      for (const m of project.media) map.set(m.id, m);
    }
    return map;
  }, [project]);

  const clipsByTrack = useMemo(() => {
    const map = new Map<string, Clip[]>();
    if (project) {
      for (const t of project.tracks) map.set(t.id, []);
      for (const c of project.clips) {
        const arr = map.get(c.trackId);
        if (arr) arr.push(c);
        else map.set(c.trackId, [c]);
      }
    }
    return map;
  }, [project]);

  const selectedClipSet = useMemo(() => new Set(selectedClipIds), [selectedClipIds]);

  const selectedClipKfItems = useMemo(() => {
    if (!selectedClip) return [] as { propKey: string; kfId: string; kf: Keyframe }[];
    const items: { propKey: string; kfId: string; kf: Keyframe }[] = [];
    for (const [propKey, arr] of Object.entries(selectedClip.keyframes)) {
      for (const kf of arr) {
        if (selectedKeyframeIds.includes(kf.id)) {
          items.push({ propKey, kfId: kf.id, kf });
        }
      }
    }
    return items;
  }, [selectedClip, selectedKeyframeIds]);

  // Keep toolbar timecode readout synced without React re-renders
  useEffect(() => {
    const fps = Math.max(1, project?.settings.fps || 30);
    const updateBadge = (t: number) => {
      if (timecodeBadgeRef.current) {
        timecodeBadgeRef.current.textContent = formatTimecode(t, fps);
      }
    };
    updateBadge(getPlayheadTime() || currentTime);
    return subscribePlayhead(updateBadge);
  }, [subscribePlayhead, getPlayheadTime, currentTime, project?.settings.fps]);

  // Measure timeline viewport for clip/tick culling
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const measure = () => {
      setViewportMetrics((prev) => ({
        scrollLeft: el.scrollLeft,
        width: el.clientWidth > 0 ? el.clientWidth : prev.width,
      }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Cursor-centered Ctrl+Wheel zoom & Shift+Wheel horizontal scroll
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const rect = el.getBoundingClientRect();
        const headerOffset = compact ? 112 : 208;
        const pointerOffsetPx = Math.max(0, e.clientX - rect.left - headerOffset);
        const curZoom = timelineZoom;
        const cursorTime = (el.scrollLeft + pointerOffsetPx) / curZoom;
        const factor = e.deltaY < 0 ? 1.12 : 0.89;
        const nextZoom = clamp(Math.round(curZoom * factor), 18, 220);
        if (nextZoom !== curZoom) {
          setTimelineZoom(nextZoom);
          requestAnimationFrame(() => {
            el.scrollLeft = Math.max(0, cursorTime * nextZoom - pointerOffsetPx);
          });
        }
      } else if (e.shiftKey && Math.abs(e.deltaY) > 0 && Math.abs(e.deltaX) === 0) {
        e.preventDefault();
        el.scrollLeft += e.deltaY;
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [timelineZoom, setTimelineZoom, compact]);

  const handleContainerScroll = useCallback(() => {
    if (scrollRafRef.current) return;
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = 0;
      const el = scrollContainerRef.current;
      if (!el) return;
      setViewportMetrics({
        scrollLeft: el.scrollLeft,
        width: el.clientWidth > 0 ? el.clientWidth : 1400,
      });
    });
  }, []);

  const handleOpenInspectorTab = useCallback(
    (clipId: string, tab: 'effects' | 'layer') => {
      setSelectedClipId(clipId);
      openEditorRightTab(tab);
    },
    [setSelectedClipId, openEditorRightTab]
  );

  // Snap single time edge and return snapped value + guide position
  const snapEdgeWithGuide = useCallback(
    (candidate: number, ignoreIds: Set<string>): { time: number; guide: number | null } => {
      const prj = projectRef.current;
      if (!snapping || !prj) return { time: Math.max(0, candidate), guide: null };
      const pxPerSec = timelineZoom;
      const thresholdSec = 10 / pxPerSec;
      const playT = getPlayheadTime();
      let best = candidate;
      let bestDist = thresholdSec;
      let guide: number | null = null;

      const checkPt = (pt: number) => {
        const d = Math.abs(pt - candidate);
        if (d < bestDist) {
          bestDist = d;
          best = pt;
          guide = pt;
        }
      };

      checkPt(0);
      checkPt(playT);
      if (prj.beatSnapping !== false && prj.beatMarkers && prj.beatMarkers.length > 0) {
        for (const bm of prj.beatMarkers) {
          checkPt(bm.time);
        }
      }
      for (const c of prj.clips) {
        if (ignoreIds.has(c.id)) continue;
        checkPt(c.startTime);
        checkPt(c.startTime + c.duration);
      }
      return { time: Math.max(0, best), guide };
    },
    [snapping, timelineZoom, getPlayheadTime]
  );

  // Snap both left and right edges of a moving clip/group
  const snapSpanWithGuide = useCallback(
    (rawStart: number, spanDur: number, ignoreIds: Set<string>): { startTime: number; guide: number | null } => {
      const leftSnap = snapEdgeWithGuide(rawStart, ignoreIds);
      const rightSnap = snapEdgeWithGuide(rawStart + spanDur, ignoreIds);
      if (leftSnap.guide !== null && rightSnap.guide !== null) {
        return Math.abs(leftSnap.time - rawStart) <= Math.abs(rightSnap.time - (rawStart + spanDur))
          ? { startTime: leftSnap.time, guide: leftSnap.guide }
          : { startTime: Math.max(0, rightSnap.time - spanDur), guide: rightSnap.guide };
      }
      if (leftSnap.guide !== null) return { startTime: leftSnap.time, guide: leftSnap.guide };
      if (rightSnap.guide !== null) return { startTime: Math.max(0, rightSnap.time - spanDur), guide: rightSnap.guide };
      return { startTime: Math.max(0, rawStart), guide: null };
    },
    [snapEdgeWithGuide]
  );

  const startClipDrag = useCallback(
    (e: React.PointerEvent, clip: Clip, mode: 'move' | 'trim-left' | 'trim-right') => {
      e.stopPropagation();
      const prj = projectRef.current;
      if (!prj) return;

      const isAlreadySelected = selectedClipIds.includes(clip.id);
      if (e.shiftKey || e.ctrlKey || e.metaKey) {
        toggleSelectClip(clip.id, true);
      } else if (!isAlreadySelected) {
        toggleSelectClip(clip.id, false);
      }

      if (clip.locked) return;
      const track = prj.tracks.find((t) => t.id === clip.trackId);
      if (track?.locked) return;

      const beforeDragSnapshot = prj;
      const pxPerSec = timelineZoom;
      const startX = e.clientX;
      const origStart = clip.startTime;
      const origDur = clip.duration;
      const origSrcStart = clip.sourceStart;

      // Determine group selection for multi-clip move
      const movingIds =
        mode === 'move' && isAlreadySelected && selectedClipIds.length > 1
          ? selectedClipIds
          : [clip.id];
      const movingClips = prj.clips.filter((c) => {
        if (!movingIds.includes(c.id) || c.locked) return false;
        const tr = prj.tracks.find((t) => t.id === c.trackId);
        return !tr?.locked;
      });
      const ignoreSet = new Set(movingClips.map((c) => c.id));
      const initialStarts = new Map(movingClips.map((c) => [c.id, c.startTime]));
      const minGroupStart = Math.min(...movingClips.map((c) => c.startTime), origStart);

      // Compute track vertical bounds relative to tracks container for cross-track drag-and-drop
      const trackTopOffset = 28; // ruler height h-7 (28px)
      const trackBounds: { track: Track; top: number; bottom: number }[] = [];
      let yCursor = trackTopOffset;
      for (const tr of prj.tracks) {
        const th = compact ? 48 : tr.height;
        trackBounds.push({ track: tr, top: yCursor, bottom: yCursor + th });
        yCursor += th;
      }

      let moved = false;
      let pendingEv: PointerEvent | null = null;
      let rafId = 0;

      const flush = () => {
        rafId = 0;
        if (!pendingEv) return;
        const dxSec = (pendingEv.clientX - startX) / pxPerSec;

        if (mode === 'move') {
          const clampedDx = Math.max(-minGroupStart, dxSec);
          const candidatePrimaryStart = origStart + clampedDx;
          const snapped = snapSpanWithGuide(candidatePrimaryStart, origDur, ignoreSet);
          const finalDx = snapped.startTime - origStart;
          setSnapGuideSec(snapped.guide);

          // Cross-track vertical detection (single-clip drag or preserving primary target)
          let nextTargetTrackId: string | undefined;
          if (movingClips.length === 1 && tracksAreaRef.current) {
            const areaRect = tracksAreaRef.current.getBoundingClientRect();
            const relY = pendingEv.clientY - areaRect.top;
            const hit = trackBounds.find((tb) => relY >= tb.top && relY <= tb.bottom);
            if (hit && !hit.track.locked && isClipCompatibleWithTrack(clip.kind, hit.track.type)) {
              nextTargetTrackId = hit.track.id;
              setDropTargetTrackId(hit.track.id !== clip.trackId ? hit.track.id : null);
            } else {
              setDropTargetTrackId(null);
            }
          }

          if (Math.abs(finalDx) > 0.001 || (nextTargetTrackId && nextTargetTrackId !== clip.trackId)) {
            moved = true;
          }

          batchMoveClips(
            movingClips.map((mc) => ({
              clipId: mc.id,
              startTime: Math.max(0, (initialStarts.get(mc.id) ?? mc.startTime) + finalDx),
              trackId: mc.id === clip.id && nextTargetTrackId ? nextTargetTrackId : undefined,
            })),
            false
          );
        } else if (mode === 'trim-left') {
          const maxDelta = origDur - 0.15;
          const delta = clamp(dxSec, -origStart, maxDelta);
          const snapped = snapEdgeWithGuide(origStart + delta, new Set([clip.id]));
          const newStart = Math.min(origStart + maxDelta, snapped.time);
          const actualDelta = newStart - origStart;
          setSnapGuideSec(snapped.guide);
          if (Math.abs(actualDelta) > 0.001) moved = true;
          updateClip(
            clip.id,
            (c) => ({
              ...c,
              startTime: newStart,
              duration: Math.max(0.15, origDur - actualDelta),
              sourceStart: Math.max(0, origSrcStart + actualDelta * (c.speed || 1)),
            }),
            false
          );
        } else if (mode === 'trim-right') {
          const rawEnd = Math.max(origStart + 0.15, origStart + origDur + dxSec);
          const snapped = snapEdgeWithGuide(rawEnd, new Set([clip.id]));
          const newEnd = Math.max(origStart + 0.15, snapped.time);
          setSnapGuideSec(snapped.guide);
          if (Math.abs(newEnd - (origStart + origDur)) > 0.001) moved = true;
          updateClip(
            clip.id,
            (c) => ({ ...c, duration: Math.max(0.15, newEnd - origStart) }),
            false
          );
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
        setSnapGuideSec(null);
        setDropTargetTrackId(null);
        if (moved) {
          pushUndoSnapshot(beforeDragSnapshot);
        }
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [
      selectedClipIds,
      toggleSelectClip,
      timelineZoom,
      compact,
      snapSpanWithGuide,
      snapEdgeWithGuide,
      batchMoveClips,
      updateClip,
      pushUndoSnapshot,
    ]
  );

  const startKeyframeDrag = useCallback(
    (e: React.PointerEvent, clip: Clip, propKey: string, kf: Keyframe) => {
      e.stopPropagation();
      const prj = projectRef.current;
      if (!prj) return;

      const multi = e.shiftKey || e.ctrlKey || e.metaKey;
      const alreadySel = selectedKeyframeIds.includes(kf.id);
      let activeSelIds = selectedKeyframeIds;
      if (multi) {
        toggleSelectKeyframe(kf.id, true);
        activeSelIds = alreadySel ? selectedKeyframeIds : [...selectedKeyframeIds, kf.id];
      } else if (!alreadySel) {
        setSelectedKeyframeIds([kf.id]);
        activeSelIds = [kf.id];
      }

      const itemsToMove: { propKey: string; kfId: string; origTime: number }[] = [];
      for (const [pk, arr] of Object.entries(clip.keyframes)) {
        for (const item of arr) {
          if (activeSelIds.includes(item.id)) {
            itemsToMove.push({ propKey: pk, kfId: item.id, origTime: item.time });
          }
        }
      }
      if (itemsToMove.length === 0) {
        itemsToMove.push({ propKey, kfId: kf.id, origTime: kf.time });
      }

      const beforeSnapshot = prj;
      const pxPerSec = timelineZoom;
      const startX = e.clientX;
      let prevAppliedDelta = 0;
      let moved = false;
      let pendingEv: PointerEvent | null = null;
      let rafId = 0;

      const flush = () => {
        rafId = 0;
        if (!pendingEv) return;
        const rawDelta = (pendingEv.clientX - startX) / pxPerSec;
        const snappedLocal = clamp(kf.time + rawDelta, 0, clip.duration);
        const totalDelta = snappedLocal - kf.time;
        const stepDelta = totalDelta - prevAppliedDelta;
        if (Math.abs(stepDelta) > 0.0005) {
          moved = true;
          prevAppliedDelta = totalDelta;
          moveKeyframesBatch(
            clip.id,
            itemsToMove.map(({ propKey: pk, kfId }) => ({ propKey: pk, kfId })),
            stepDelta,
            0,
            false
          );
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
        if (moved) {
          pushUndoSnapshot(beforeSnapshot);
        }
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [selectedKeyframeIds, toggleSelectKeyframe, setSelectedKeyframeIds, timelineZoom, moveKeyframesBatch, pushUndoSnapshot]
  );

  const startTrackHeightResize = (e: React.PointerEvent, track: Track) => {
    e.stopPropagation();
    e.preventDefault();
    const prj = projectRef.current;
    if (!prj) return;
    const beforeSnapshot = prj;
    const startY = e.clientY;
    const origH = track.height;
    let changed = false;
    let pendingEv: PointerEvent | null = null;
    let rafId = 0;

    const flush = () => {
      rafId = 0;
      if (!pendingEv) return;
      const nextH = clamp(Math.round(origH + (pendingEv.clientY - startY)), 38, 180);
      if (nextH !== origH) changed = true;
      updateTrack(track.id, { height: nextH });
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
      if (changed) {
        pushUndoSnapshot(beforeSnapshot);
      }
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startBeatMarkerDrag = useCallback(
    (e: React.PointerEvent, marker: BeatMarker) => {
      e.stopPropagation();
      if (marker.locked) return;
      const prj = projectRef.current;
      if (!prj) return;
      const beforeSnapshot = prj;
      const startX = e.clientX;
      const origTime = marker.time;
      const pxPerSecVal = timelineZoom;
      let moved = false;
      let pendingEv: PointerEvent | null = null;
      let rafId = 0;

      const flush = () => {
        rafId = 0;
        if (!pendingEv) return;
        const nextTime = Math.max(0, origTime + (pendingEv.clientX - startX) / pxPerSecVal);
        if (Math.abs(nextTime - origTime) > 0.002) {
          moved = true;
          updateBeatMarker(marker.id, { time: nextTime }, false);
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
        if (moved) {
          pushUndoSnapshot(beforeSnapshot);
        }
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [timelineZoom, updateBeatMarker, pushUndoSnapshot]
  );

  if (!project) return null;

  const pxPerSec = timelineZoom;
  const timelineWidth = Math.max(820, Math.ceil(totalDuration * pxPerSec));
  const fps = Math.max(1, project.settings.fps || 30);
  const frameStep = 1 / fps;

  const handleRulerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const updateFromClientX = (cx: number) => {
      const x = Math.max(0, cx - rect.left);
      setIsPlaying(false);
      setCurrentTime(clamp(x / pxPerSec, 0, totalDuration));
    };
    updateFromClientX(e.clientX);

    const onMove = (ev: PointerEvent) => updateFromClientX(ev.clientX);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleTouchMovePinch = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      if (pinchDistRef.current !== null) {
        const diff = dist - pinchDistRef.current;
        setTimelineZoom(clamp(timelineZoom + diff * 0.35, 18, 220));
      }
      pinchDistRef.current = dist;
    }
  };

  const handleTouchEndPinch = () => {
    pinchDistRef.current = null;
  };

  const handleFitTimeline = () => {
    const availW = Math.max(400, viewportMetrics.width - (compact ? 112 : 208) - 40);
    const dur = Math.max(4, getProjectDuration(project) + 2);
    setTimelineZoom(clamp(Math.round(availW / dur), 18, 220));
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollLeft = 0;
    }
  };

  // Virtualized horizontal viewport bounds (with 320px buffer each side)
  const visStartSec = Math.max(0, (viewportMetrics.scrollLeft - 320) / pxPerSec);
  const visEndSec = Math.min(totalDuration, (viewportMetrics.scrollLeft + viewportMetrics.width + 320) / pxPerSec);

  const rulerStep = pxPerSec < 35 ? 5 : pxPerSec < 80 ? 2 : 1;
  const firstTick = Math.max(0, Math.floor(visStartSec / rulerStep) * rulerStep);
  const ticks: number[] = [];
  for (let s = firstTick; s <= Math.min(totalDuration, visEndSec + rulerStep); s += rulerStep) {
    ticks.push(s);
  }

  const handleClipDoubleClick = useCallback(
    (e: React.MouseEvent, clip: Clip) => {
      e.stopPropagation();
      if (clip.kind === 'compound') {
        openCompoundClip(clip.id);
      }
    },
    [openCompoundClip]
  );

  const handleClipContextMenu = useCallback(
    (e: React.MouseEvent, clip: Clip) => {
      e.preventDefault();
      e.stopPropagation();
      if (!selectedClipIds.includes(clip.id)) {
        toggleSelectClip(clip.id, false);
      }
      setClipContextMenu({ x: e.clientX, y: e.clientY, clip });
    },
    [selectedClipIds, toggleSelectClip]
  );

  const loopStartSec = Math.max(0, project.loopStart ?? 0);
  const loopEndSec = project.loopEnd ?? 0;
  const loopActive = Boolean(project.loopEnabled && loopEndSec > loopStartSec + 0.05);

  return (
    <div
      data-tutorial-target="timeline-panel"
      className="flex flex-col h-full bg-[var(--vx-timeline-bg)] text-[var(--vx-text)] select-none relative"
    >
      {/* Compound Clip Nested Navigation Breadcrumb */}
      {compoundStack.length > 0 && (
        <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-emerald-500/40 bg-emerald-950/35 text-xs">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            <button
              onClick={() => exitCompoundClip(0)}
              className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>BACK TO MAIN TIMELINE</span>
            </button>
            {compoundStack.map((entry, idx) => (
              <React.Fragment key={entry.clipId}>
                <span className="text-emerald-400/70">/</span>
                <button
                  onClick={() => exitCompoundClip(idx + 1)}
                  className={`px-2 py-0.5 rounded text-[11px] font-semibold whitespace-nowrap ${
                    idx === compoundStack.length - 1
                      ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/40'
                      : 'text-emerald-300 hover:underline'
                  }`}
                >
                  {entry.name}
                </button>
              </React.Fragment>
            ))}
          </div>
          <span className="text-[10px] text-emerald-300 font-semibold whitespace-nowrap hidden sm:inline">
            Editing Nested Compound Timeline
          </span>
        </div>
      )}

      {/* Timeline Action Bar */}
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-[var(--vx-border)] bg-[var(--vx-surface)] overflow-x-auto">
        <div className="flex items-center gap-1 shrink-0">
          {!compact && (
            <>
              <button
                onClick={undo}
                disabled={!canUndo}
                title="Undo (Ctrl+Z)"
                className="min-h-[32px] px-2 py-1 rounded-lg bg-[var(--vx-surface-2)] disabled:opacity-35 hover:text-white text-xs"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={redo}
                disabled={!canRedo}
                title="Redo (Ctrl+Shift+Z)"
                className="min-h-[32px] px-2 py-1 rounded-lg bg-[var(--vx-surface-2)] disabled:opacity-35 hover:text-white text-xs"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
              <div className="h-4 w-px bg-[var(--vx-border)] mx-0.5" />
            </>
          )}

          <button
            data-tutorial-target="timeline-split-btn"
            onClick={() => splitClipAtPlayhead()}
            title="Split Clip at Playhead (S)"
            className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[var(--vx-surface-2)] hover:bg-violet-600 hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Scissors className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Split</span>
          </button>
          <button
            onClick={() => duplicateClipById()}
            disabled={!selectedClipId}
            title="Duplicate Selected Clip(s) (Ctrl+D)"
            className="min-h-[32px] px-2 py-1 rounded-lg bg-[var(--vx-surface-2)] disabled:opacity-35 text-xs font-semibold inline-flex items-center gap-1"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>

          {!compact && (
            <>
              <button
                onClick={cutSelectedClip}
                disabled={!selectedClipId}
                title="Cut Selected Clip(s) (Ctrl+X)"
                className="min-h-[32px] px-2 py-1 rounded-lg bg-[var(--vx-surface-2)] disabled:opacity-35 text-[11px] font-medium hover:text-white whitespace-nowrap"
              >
                Cut
              </button>
              <button
                onClick={copySelectedClip}
                disabled={!selectedClipId}
                title="Copy Selected Clip(s) (Ctrl+C)"
                className="min-h-[32px] px-2 py-1 rounded-lg bg-[var(--vx-surface-2)] disabled:opacity-35 text-[11px] font-medium hover:text-white whitespace-nowrap"
              >
                Copy
              </button>
              <button
                onClick={pasteCopiedClip}
                disabled={!hasCopiedClips}
                title="Paste Clip(s) at Playhead (Ctrl+V)"
                className="min-h-[32px] px-2 py-1 rounded-lg bg-[var(--vx-surface-2)] disabled:opacity-35 text-[11px] font-medium hover:text-white whitespace-nowrap"
              >
                Paste
              </button>
            </>
          )}

          <button
            onClick={() => deleteClipById(undefined, false)}
            disabled={!selectedClipId}
            title="Delete Selected Clip(s)"
            className="min-h-[32px] px-2 py-1 rounded-lg bg-[var(--vx-surface-2)] hover:bg-rose-600 hover:text-white disabled:opacity-35 text-xs font-semibold inline-flex items-center"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>

          {!compact && (
            <>
              <button
                onClick={() => deleteClipById(undefined, true)}
                disabled={!selectedClipId}
                title="Ripple Delete Clip (Closes gap on track)"
                className="min-h-[32px] px-2 py-1 rounded-lg bg-[var(--vx-surface-2)] hover:bg-rose-600/80 hover:text-white disabled:opacity-35 text-[11px] font-medium whitespace-nowrap"
              >
                Ripple Del
              </button>
              <button
                onClick={removeTimelineGaps}
                className="min-h-[32px] px-2 py-1 rounded-lg bg-[var(--vx-surface-2)] text-[11px] font-medium whitespace-nowrap hover:opacity-90"
              >
                Close Gaps
              </button>
              <button
                onClick={() => selectedClipId && copyKeyframesFromClip(selectedClipId)}
                disabled={!selectedClipId}
                title="Copy All Keyframes from Selected Clip"
                className="min-h-[32px] px-2 py-1 rounded-lg bg-[var(--vx-surface-2)] disabled:opacity-35 text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap"
              >
                <ClipboardCopy className="w-3 h-3" />
                <span>Copy KF</span>
              </button>
              <button
                onClick={() => selectedClipId && pasteKeyframesToClip(selectedClipId)}
                disabled={!selectedClipId || !hasCopiedKeyframes}
                title="Paste Keyframes onto Selected Clip"
                className="min-h-[32px] px-2 py-1 rounded-lg bg-[var(--vx-surface-2)] disabled:opacity-35 text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap"
              >
                <ClipboardPaste className="w-3 h-3" />
                <span>Paste KF</span>
              </button>
              <button
                onClick={() => setShowKeyframeRows((v) => !v)}
                disabled={!selectedClip}
                title="Expand Per-Property Keyframe Dope-Sheet"
                className={`min-h-[32px] px-2 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-35 ${
                  showKeyframeRows
                    ? 'bg-amber-500/25 border border-amber-400/50 text-amber-300'
                    : 'bg-[var(--vx-surface-2)]'
                }`}
              >
                <Diamond className="w-3 h-3" />
                <span>Keyframes</span>
              </button>
              <button
                data-tutorial-target="timeline-graph-btn"
                onClick={() => setShowGraph((g) => !g)}
                className={`min-h-[32px] px-2 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap ${
                  showGraph
                    ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white'
                    : 'bg-[var(--vx-surface-2)]'
                }`}
              >
                <Activity className="w-3 h-3" />
                <span>Graph</span>
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!compact && (
            <div className="flex items-center gap-0.5 bg-[var(--vx-surface-2)] px-1.5 py-0.5 rounded-lg border border-[var(--vx-border)]">
              <button
                onClick={() => {
                  setIsPlaying(false);
                  setCurrentTime((t) => Math.max(0, t - frameStep));
                }}
                title="Previous Frame"
                className="p-0.5 rounded hover:text-white text-[var(--vx-text-muted)]"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span ref={timecodeBadgeRef} className="font-mono-num text-[10px] text-violet-300 px-1 min-w-[74px] text-center">
                {formatTimecode(currentTime, fps)}
              </span>
              <button
                onClick={() => {
                  setIsPlaying(false);
                  setCurrentTime((t) => Math.min(totalDuration, t + frameStep));
                }}
                title="Next Frame"
                className="p-0.5 rounded hover:text-white text-[var(--vx-text-muted)]"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {selectedClipIds.length > 1 && (
            <span className="text-[10px] font-semibold text-violet-300 bg-violet-600/20 px-2 py-0.5 rounded whitespace-nowrap">
              {selectedClipIds.length} selected
            </span>
          )}
          {!compact && (
            <button
              data-tutorial-target="timeline-compound-btn"
              onClick={() => createCompoundClip()}
              disabled={selectedClipIds.length < 2}
              title="Group 2+ selected clips into a reusable nested Compound Clip"
              className="min-h-[32px] px-2 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/40 disabled:opacity-35 text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
            >
              <FolderTree className="w-3.5 h-3.5" />
              <span>Compound</span>
            </button>
          )}
          {!compact && (
            <button
              onClick={() =>
                setLoopRegion({
                  loopEnabled: !project.loopEnabled,
                  loopStart: project.loopStart ?? 0,
                  loopEnd: (project.loopEnd ?? 0) > (project.loopStart ?? 0) + 0.1 ? project.loopEnd : Math.max(4, currentTime + 2),
                })
              }
              title="Toggle Playback Loop Section (In / Out)"
              className={`min-h-[32px] px-2 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap ${
                project.loopEnabled
                  ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-500/45'
                  : 'bg-[var(--vx-surface-2)] text-[var(--vx-text-muted)]'
              }`}
            >
              <Repeat className="w-3.5 h-3.5" />
              <span>Loop</span>
            </button>
          )}
          <button
            onClick={() => setSnapping(!snapping)}
            title="Toggle Magnetic Snapping & Alignment Guides"
            className={`min-h-[32px] px-2 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${
              snapping ? 'bg-violet-600/20 text-violet-400 border border-violet-500/40' : 'bg-[var(--vx-surface-2)] text-[var(--vx-text-muted)]'
            }`}
          >
            <Magnet className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Snap</span>
          </button>

          <button
            onClick={() => addBeatMarkerAtPlayhead()}
            title="Add Beat Marker at Playhead (M · Shift+M for Strong Beat)"
            className="min-h-[32px] px-2 py-1 rounded-lg bg-[var(--vx-surface-2)] hover:bg-rose-600/25 hover:text-rose-300 border border-[var(--vx-border)] text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap"
          >
            <Plus className="w-3 h-3 text-rose-400" />
            <span className="hidden md:inline">Beat</span>
          </button>

          <button
            onClick={toggleBeatSnapping}
            title="Toggle Magnetic Snapping to Beat Markers (Free)"
            className={`min-h-[32px] px-2 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap ${
              project.beatSnapping !== false
                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                : 'bg-[var(--vx-surface-2)] text-[var(--vx-text-muted)]'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Beat Snap</span>
          </button>

          {!compact && selectedBeatIds.length > 0 && (
            <div className="flex items-center gap-1 px-1.5 py-0.5 rounded-lg bg-sky-500/15 border border-sky-400/40 text-[10px]">
              <span className="font-bold text-sky-300 whitespace-nowrap">{selectedBeatIds.length} beats</span>
              <button onClick={duplicateSelectedBeats} title="Duplicate Selected Beats" className="px-1 rounded hover:bg-sky-600 hover:text-white">Dup</button>
              <button onClick={toggleLockSelectedBeats} title="Lock/Unlock Selected Beats" className="px-1 rounded hover:bg-amber-600 hover:text-white">Lock</button>
              <button onClick={deleteSelectedBeats} title="Delete Selected Beats" className="px-1 rounded text-rose-300 hover:bg-rose-600 hover:text-white">Del</button>
            </div>
          )}

          {!compact && (project.beatMarkers?.length || 0) > 0 && selectedClipId && (
            <button
              onClick={() => autoCutClipAtBeats(selectedClipId, false)}
              title="Auto-Cut Selected Clip along Beat Markers (Free)"
              className="min-h-[32px] px-2 py-1 rounded-lg bg-rose-600/20 hover:bg-rose-600 text-rose-200 hover:text-white border border-rose-500/40 text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Scissors className="w-3 h-3" />
              <span>Cut @ Beats</span>
            </button>
          )}

          {!compact && (
            <button
              onClick={() => openEditorLeftTab('beats')}
              title="Open Free Auto Beat Detection & Beat Editor"
              className="min-h-[32px] px-2 py-1 rounded-lg bg-[var(--vx-surface-2)] hover:border-rose-500 border border-[var(--vx-border)] text-[11px] font-semibold text-rose-300 whitespace-nowrap"
            >
              Beats ({project.beatMarkers?.length || 0})
            </button>
          )}

          <select
            data-tutorial-target="timeline-add-track"
            onChange={(e) => {
              if (e.target.value) {
                addTrack(e.target.value as TrackType);
                e.target.value = '';
              }
            }}
            defaultValue=""
            aria-label="Add Track"
            className="min-h-[32px] px-2 py-1 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs font-semibold"
          >
            <option value="" disabled>+ Track</option>
            {ALL_TRACK_TYPES.map((t) => (
              <option key={t.type} value={t.type}>{t.label}</option>
            ))}
          </select>

          <div className="flex items-center gap-1">
            <button
              onClick={() => setTimelineZoom(clamp(timelineZoom - 15, 18, 220))}
              aria-label="Zoom Out Timeline"
              className="p-1.5 rounded hover:bg-[var(--vx-surface-2)]"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <input
              type="range"
              min={18}
              max={220}
              value={timelineZoom}
              onChange={(e) => setTimelineZoom(Number(e.target.value))}
              aria-label="Timeline Zoom"
              className="vx-slider w-16 sm:w-20"
            />
            <button
              onClick={() => setTimelineZoom(clamp(timelineZoom + 15, 18, 220))}
              aria-label="Zoom In Timeline"
              className="p-1.5 rounded hover:bg-[var(--vx-surface-2)]"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={handleFitTimeline}
              title="Fit Entire Timeline to View"
              className="p-1.5 rounded hover:bg-[var(--vx-surface-2)] text-[var(--vx-text-muted)] hover:text-[var(--vx-text)]"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Scrollable Multitrack Grid */}
      <div
        ref={scrollContainerRef}
        onScroll={handleContainerScroll}
        onTouchMove={handleTouchMovePinch}
        onTouchEnd={handleTouchEndPinch}
        className="flex-1 min-h-0 overflow-auto relative flex"
      >
        {/* Track Headers Column */}
        <div className={`${compact ? 'w-28' : 'w-52'} shrink-0 sticky left-0 z-20 bg-[var(--vx-surface)] border-r border-[var(--vx-border)]`}>
          <div className="h-7 border-b border-[var(--vx-border)] px-2 flex items-center justify-between text-[10px] font-semibold text-[var(--vx-text-muted)]">
            <span>TRACKS ({project.tracks.length})</span>
            {!compact && <span className="text-[9px] opacity-70">Shift+Click Multi</span>}
          </div>
          {project.tracks.map((track, tIdx) => (
            <div
              key={track.id}
              style={{ height: compact ? 48 : track.height }}
              className={`relative px-2 border-b border-[var(--vx-border)] flex flex-col justify-center gap-1 bg-[var(--vx-surface)] ${
                dropTargetTrackId === track.id ? 'bg-violet-600/15' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                {renamingTrackId === track.id ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      renameTrack(track.id, trackNameDraft);
                      setRenamingTrackId(null);
                    }}
                    className="flex items-center gap-1 flex-1 min-w-0"
                  >
                    <input
                      value={trackNameDraft}
                      onChange={(e) => setTrackNameDraft(e.target.value)}
                      autoFocus
                      className="flex-1 min-w-0 px-1 py-0.5 rounded border border-violet-500 bg-[var(--vx-surface-2)] text-[11px]"
                    />
                    <button type="submit" className="text-emerald-400 p-0.5">
                      <Check className="w-3 h-3" />
                    </button>
                  </form>
                ) : (
                  <span
                    onDoubleClick={() => {
                      setRenamingTrackId(track.id);
                      setTrackNameDraft(track.name);
                    }}
                    title="Double-click to rename track"
                    className="text-[11px] font-semibold truncate cursor-text flex-1"
                  >
                    {track.name}
                  </span>
                )}
                {!compact && (
                  <div className="flex items-center shrink-0">
                    <button
                      onClick={() => {
                        setRenamingTrackId(track.id);
                        setTrackNameDraft(track.name);
                      }}
                      title="Rename Track"
                      className="text-[var(--vx-text-muted)] hover:text-[var(--vx-text)] p-0.5"
                    >
                      <Edit3 className="w-2.5 h-2.5" />
                    </button>
                    <button
                      onClick={() => reorderTrack(track.id, -1)}
                      disabled={tIdx === 0}
                      title="Move Track Up"
                      className="text-[var(--vx-text-muted)] hover:text-[var(--vx-text)] disabled:opacity-25 p-0.5"
                    >
                      <ArrowUp className="w-2.5 h-2.5" />
                    </button>
                    <button
                      onClick={() => reorderTrack(track.id, 1)}
                      disabled={tIdx === project.tracks.length - 1}
                      title="Move Track Down"
                      className="text-[var(--vx-text-muted)] hover:text-[var(--vx-text)] disabled:opacity-25 p-0.5"
                    >
                      <ArrowDown className="w-2.5 h-2.5" />
                    </button>
                    {project.tracks.length > 1 && (
                      <button
                        onClick={() => deleteTrack(track.id)}
                        title="Delete Track"
                        className="text-[var(--vx-text-muted)] hover:text-rose-400 p-0.5"
                      >
                        <Plus className="w-3 h-3 rotate-45" />
                      </button>
                    )}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => updateTrack(track.id, { locked: !track.locked })}
                  title={track.locked ? 'Unlock Track' : 'Lock Track'}
                  className={`p-1 rounded ${track.locked ? 'text-amber-400 bg-amber-500/15' : 'text-[var(--vx-text-muted)] hover:text-[var(--vx-text)]'}`}
                >
                  {track.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                </button>
                {track.type !== 'audio' && (
                  <button
                    onClick={() => updateTrack(track.id, { hidden: !track.hidden })}
                    title={track.hidden ? 'Show Track' : 'Hide Track'}
                    className={`p-1 rounded ${track.hidden ? 'text-rose-400 bg-rose-500/15' : 'text-[var(--vx-text-muted)] hover:text-[var(--vx-text)]'}`}
                  >
                    {track.hidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                  </button>
                )}
                <button
                  onClick={() => updateTrack(track.id, { muted: !track.muted })}
                  title={track.muted ? 'Unmute Track' : 'Mute Track'}
                  className={`p-1 rounded ${track.muted ? 'text-rose-400 bg-rose-500/15' : 'text-[var(--vx-text-muted)] hover:text-[var(--vx-text)]'}`}
                >
                  {track.muted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                </button>
                <button
                  onClick={() => updateTrack(track.id, { solo: !track.solo })}
                  title="Solo Track"
                  className={`px-1 rounded text-[10px] font-bold ${track.solo ? 'text-violet-300 bg-violet-600/30' : 'text-[var(--vx-text-muted)]'}`}
                >
                  S
                </button>
                <span className="ml-auto text-[9px] uppercase text-[var(--vx-text-muted)] opacity-70">
                  {track.type}
                </span>
              </div>

              {/* Adjustable Track Height Resize Handle */}
              {!compact && (
                <div
                  onPointerDown={(e) => startTrackHeightResize(e, track)}
                  title="Drag to adjust track height"
                  className="absolute left-0 right-0 bottom-0 h-1.5 cursor-ns-resize hover:bg-violet-500/50 transition-colors"
                />
              )}
            </div>
          ))}
        </div>

        {/* Timeline Canvas & Clips */}
        <div ref={tracksAreaRef} className="relative" style={{ width: timelineWidth, minWidth: '100%' }}>
          {/* Time Ruler */}
          <div
            onPointerDown={handleRulerPointerDown}
            className="h-7 sticky top-0 z-10 border-b border-[var(--vx-border)] bg-[var(--vx-surface-2)] cursor-ew-resize relative"
          >
            {loopActive && (
              <div
                style={{
                  left: loopStartSec * pxPerSec,
                  width: Math.max(8, (loopEndSec - loopStartSec) * pxPerSec),
                }}
                className="absolute top-0 bottom-0 bg-emerald-500/20 border-x-2 border-emerald-400 pointer-events-none"
                title={`Loop Region: ${loopStartSec.toFixed(1)}s - ${loopEndSec.toFixed(1)}s`}
              />
            )}
            {ticks.map((sec) => (
              <div
                key={sec}
                style={{ left: sec * pxPerSec }}
                className="absolute top-0 bottom-0 border-l border-[var(--vx-border)] pl-1 text-[10px] font-mono-num text-[var(--vx-text-muted)] flex items-center"
              >
                {formatTimecode(sec, fps).slice(3, 8)}
              </div>
            ))}
            {musicalGridLines
              .filter((g) => g.isBarStart && g.time >= visStartSec && g.time <= visEndSec)
              .map((g) => (
                <span
                  key={`bar-${g.bar}`}
                  style={{ left: g.time * pxPerSec + 2 }}
                  className="absolute bottom-0 text-[8px] font-mono-num font-bold text-rose-300/75 pointer-events-none"
                >
                  B{g.bar}
                </span>
              ))}
          </div>

          {/* Tracks & Virtualized Clips */}
          {project.tracks.map((track) => {
            const trackClips = clipsByTrack.get(track.id) || [];
            return (
              <div
                key={track.id}
                style={{ height: compact ? 48 : track.height }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const rect = e.currentTarget.getBoundingClientRect();
                  const dropSec = snapEdgeWithGuide(Math.max(0, (e.clientX - rect.left) / pxPerSec), new Set()).time;

                  const mediaJson = e.dataTransfer.getData('application/vexora-media');
                  if (mediaJson) {
                    try {
                      const asset = JSON.parse(mediaJson) as MediaAsset;
                      addMediaToTimeline(asset, track.id, dropSec);
                    } catch {
                      // Ignore
                    }
                    return;
                  }
                  const trId = e.dataTransfer.getData('application/vexora-transition');
                  if (trId) {
                    addTransitionTrackClip(trId, dropSec);
                    return;
                  }
                  const efId = e.dataTransfer.getData('application/vexora-effect');
                  if (efId) {
                    addEffectLayer(efId);
                    return;
                  }
                  const fltId = e.dataTransfer.getData('application/vexora-filter');
                  if (fltId) {
                    addFilterLayer(fltId);
                  }
                }}
                className={`relative border-b border-[var(--vx-border)] ${
                  track.locked ? 'opacity-60 bg-[var(--vx-track-bg)]' : 'bg-[var(--vx-track-bg)]'
                } ${dropTargetTrackId === track.id ? 'ring-1 ring-inset ring-violet-400/70 bg-violet-500/10' : ''}`}
              >
                {trackClips.map((clip, cIdx) => {
                  // Viewport culling for lag-free multi-clip editing
                  if (clip.startTime + clip.duration < visStartSec || clip.startTime > visEndSec) {
                    return null;
                  }
                  const isSel = clip.id === selectedClipId || selectedClipSet.has(clip.id);
                  const asset = clip.mediaId ? mediaById.get(clip.mediaId) : undefined;
                  return (
                    <TimelineClipCard
                      key={clip.id}
                      clip={clip}
                      asset={asset}
                      pxPerSec={pxPerSec}
                      isSelected={isSel}
                      isTutorialTarget={cIdx === 0}
                      showWaveforms={settings.audio.showWaveforms}
                      selectedKeyframeIds={selectedKeyframeIds}
                      onDragStart={startClipDrag}
                      onDoubleClick={handleClipDoubleClick}
                      onContextMenu={handleClipContextMenu}
                      onKeyframeDragStart={startKeyframeDrag}
                      onOpenInspectorTab={handleOpenInspectorTab}
                    />
                  );
                })}
              </div>
            );
          })}

          {/* Musical Bars & Measures Beat Grid */}
          {musicalGridLines
            .filter((g) => g.time >= visStartSec && g.time <= visEndSec)
            .map((g, idx) => (
              <div
                key={`grid-${idx}`}
                style={{ transform: `translate3d(${(g.time * pxPerSec).toFixed(1)}px, 28px, 0)` }}
                className={`absolute top-0 bottom-0 left-0 w-px pointer-events-none z-[4] ${
                  g.isBarStart ? 'bg-rose-400/20' : 'bg-white/[0.04]'
                }`}
              />
            ))}

          {/* Loop In/Out Shaded Track Band */}
          {loopActive && (
            <div
              style={{
                left: loopStartSec * pxPerSec,
                width: Math.max(8, (loopEndSec - loopStartSec) * pxPerSec),
                top: 28,
              }}
              className="absolute bottom-0 bg-emerald-500/[0.06] border-x border-emerald-400/35 pointer-events-none z-[5]"
            />
          )}

          {/* Magnetic Alignment Snap Guide */}
          {snapGuideSec !== null && (
            <div
              style={{ transform: `translate3d(${(snapGuideSec * pxPerSec).toFixed(1)}px, 0, 0)` }}
              className="absolute top-0 bottom-0 left-0 w-px bg-cyan-400 shadow-[0_0_8px_rgba(56,189,248,0.85)] pointer-events-none z-25"
            />
          )}

          {/* Viewport-Culled Interactive Beat Markers & Guides */}
          <TimelineBeatMarkersOverlay
            markers={project.beatMarkers || []}
            selectedBeatIds={selectedBeatIds}
            pxPerSec={pxPerSec}
            visStartSec={visStartSec}
            visEndSec={visEndSec}
            markerColor={project.beatSettings?.markerColor || '#f43f5e'}
            markerSize={
              project.beatSettings?.markerSize === 'lg'
                ? 12
                : project.beatSettings?.markerSize === 'sm'
                  ? 6
                  : 8
            }
            onSeek={(t) => {
              setIsPlaying(false);
              setCurrentTime(t);
            }}
            onToggleSelectBeat={toggleSelectBeat}
            onMarkerPointerDown={startBeatMarkerDrag}
            onDeleteMarker={deleteBeatMarker}
          />

          {/* Zero-Re-Render GPU Playhead Needle */}
          <TimelinePlayheadNeedle
            pxPerSec={pxPerSec}
            initialTime={currentTime}
            subscribePlayhead={subscribePlayhead}
            getPlayheadTime={getPlayheadTime}
          />
        </div>
      </div>

      {/* Expandable Keyframe Timeline Dope-Sheet */}
      {showKeyframeRows && selectedClip && (
        <div className="border-t border-[var(--vx-border)] bg-[#0b0b12] max-h-48 overflow-y-auto">
          {/* Keyframe Dope-Sheet Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-[var(--vx-surface)] border-b border-[var(--vx-border)] text-[11px]">
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-amber-300 inline-flex items-center gap-1">
                <Diamond className="w-3 h-3" />
                <span>Keyframes: {selectedClip.name}</span>
              </span>
              <button
                onClick={() => jumpToAdjacentKeyframe(selectedClip.id, 'prev')}
                title="Jump to Previous Keyframe"
                className="px-1.5 py-0.5 rounded bg-[var(--vx-surface-2)] hover:text-white inline-flex items-center"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Prev
              </button>
              <button
                onClick={() => jumpToAdjacentKeyframe(selectedClip.id, 'next')}
                title="Jump to Next Keyframe"
                className="px-1.5 py-0.5 rounded bg-[var(--vx-surface-2)] hover:text-white inline-flex items-center"
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {selectedClipKfItems.length > 0 && (
                <>
                  {selectedClipKfItems.length === 1 && (
                    <>
                      <label className="inline-flex items-center gap-1 text-[10px] text-[var(--vx-text-muted)]">
                        <span>T:</span>
                        <input
                          type="number"
                          step={0.05}
                          min={0}
                          max={selectedClip.duration}
                          value={Number(selectedClipKfItems[0].kf.time.toFixed(2))}
                          onChange={(e) => {
                            const { propKey, kfId } = selectedClipKfItems[0];
                            const nextT = clamp(Number(e.target.value) || 0, 0, selectedClip.duration);
                            updateClip(selectedClip.id, (c) => ({
                              ...c,
                              keyframes: {
                                ...c.keyframes,
                                [propKey]: (c.keyframes[propKey] || [])
                                  .map((item) => (item.id === kfId ? { ...item, time: nextT } : item))
                                  .sort((a, b) => a.time - b.time),
                              },
                            }));
                          }}
                          className="w-14 px-1 py-0.5 rounded border border-[var(--vx-border)] bg-[var(--vx-surface-2)] font-mono-num text-[10px]"
                        />
                      </label>
                      <label className="inline-flex items-center gap-1 text-[10px] text-[var(--vx-text-muted)]">
                        <span>V:</span>
                        <input
                          type="number"
                          step={0.1}
                          value={Number(selectedClipKfItems[0].kf.value.toFixed(2))}
                          onChange={(e) => {
                            const { propKey, kfId } = selectedClipKfItems[0];
                            const nextV = Number(e.target.value) || 0;
                            updateClip(selectedClip.id, (c) => ({
                              ...c,
                              keyframes: {
                                ...c.keyframes,
                                [propKey]: (c.keyframes[propKey] || []).map((item) =>
                                  item.id === kfId ? { ...item, value: nextV } : item
                                ),
                              },
                            }));
                          }}
                          className="w-14 px-1 py-0.5 rounded border border-[var(--vx-border)] bg-[var(--vx-surface-2)] font-mono-num text-[10px]"
                        />
                      </label>
                    </>
                  )}
                  <select
                    value={selectedClipKfItems[0].kf.easing}
                    onChange={(e) => {
                      const nextEasing = e.target.value as EasingType;
                      const selSet = new Set(selectedKeyframeIds);
                      updateClip(selectedClip.id, (c) => {
                        const nextMap = { ...c.keyframes };
                        for (const pk of Object.keys(nextMap)) {
                          nextMap[pk] = nextMap[pk].map((item) =>
                            selSet.has(item.id) ? { ...item, easing: nextEasing } : item
                          );
                        }
                        return { ...c, keyframes: nextMap };
                      });
                    }}
                    className="px-2 py-0.5 rounded border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-[10px]"
                  >
                    {EASING_DEFINITIONS.map((ed) => (
                      <option key={ed.id} value={ed.id}>{ed.label}</option>
                    ))}
                  </select>
                  <button
                    onClick={() => duplicateKeyframes(selectedClip.id, selectedClipKfItems)}
                    className="px-2 py-0.5 rounded bg-[var(--vx-surface-2)] hover:bg-violet-600 text-[10px] font-semibold"
                  >
                    Duplicate ({selectedClipKfItems.length})
                  </button>
                  <button
                    onClick={() => deleteKeyframesBatch(selectedClip.id, selectedClipKfItems)}
                    className="px-2 py-0.5 rounded bg-rose-600/25 text-rose-300 hover:bg-rose-600 hover:text-white text-[10px] font-semibold"
                  >
                    Delete ({selectedClipKfItems.length})
                  </button>
                  <button
                    onClick={() => setSelectedKeyframeIds([])}
                    className="text-[10px] text-[var(--vx-text-muted)] hover:underline"
                  >
                    Clear Sel
                  </button>
                </>
              )}
              <button
                onClick={() => setShowGraph(true)}
                className="px-2 py-0.5 rounded bg-violet-600/25 text-violet-300 font-semibold text-[10px]"
              >
                Open Curve Graph
              </button>
            </div>
          </div>

          {Object.entries(selectedClip.keyframes).filter(([, list]) => list.length > 0).length === 0 ? (
            <div className="p-3 text-center text-[11px] text-[var(--vx-text-muted)]">
              No keyframed properties on &ldquo;{selectedClip.name}&rdquo; yet. Click any diamond button in the Inspector or Contextual Toolbar to start animating.
            </div>
          ) : (
            <div className="divide-y divide-[var(--vx-border)]">
              {Object.entries(selectedClip.keyframes)
                .filter(([, list]) => list.length > 0)
                .map(([propKey, list]) => {
                  const localTime = clamp((getPlayheadTime() || currentTime) - selectedClip.startTime, 0, selectedClip.duration);
                  const liveVal = evaluateKeyframes(list, localTime, list[0]?.value ?? 0);
                  return (
                    <div key={propKey} className="flex items-center h-7 text-[11px]">
                      <div className="w-52 shrink-0 px-2.5 flex items-center justify-between gap-1 bg-[var(--vx-surface)] border-r border-[var(--vx-border)] h-full">
                        <span className="truncate font-medium">{getKeyframePropertyLabel(propKey)}</span>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="font-mono-num text-[10px] text-sky-300">{liveVal.toFixed(1)}</span>
                          <button
                            onClick={() => copyPropertyKeyframes(selectedClip.id, propKey)}
                            title="Copy Property Keyframes"
                            className="text-[var(--vx-text-muted)] hover:text-white"
                          >
                            <ClipboardCopy className="w-2.5 h-2.5" />
                          </button>
                          <button
                            onClick={() => pastePropertyKeyframes(selectedClip.id, propKey)}
                            disabled={!hasCopiedPropertyKeyframes}
                            title="Paste Property Keyframes"
                            className="text-[var(--vx-text-muted)] hover:text-white disabled:opacity-30"
                          >
                            <ClipboardPaste className="w-2.5 h-2.5" />
                          </button>
                          <button
                            onClick={() =>
                              addOrUpdateKeyframe(selectedClip.id, propKey, {
                                id: generateId('kf'),
                                time: localTime,
                                value: liveVal,
                                easing: 'ease-in-out',
                              })
                            }
                            title="Add Keyframe at Playhead"
                            className="text-amber-300 hover:scale-110"
                          >
                            <Diamond className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      <div className="flex-1 relative h-full overflow-hidden">
                        <div
                          style={{
                            left: selectedClip.startTime * pxPerSec,
                            width: Math.max(24, selectedClip.duration * pxPerSec),
                          }}
                          className="absolute top-1 bottom-1 rounded bg-violet-500/10 border border-violet-500/25"
                        >
                          {list.map((kf) => {
                            const isSelKf = selectedKeyframeIds.includes(kf.id);
                            return (
                              <button
                                key={kf.id}
                                onPointerDown={(e) => startKeyframeDrag(e, selectedClip, propKey, kf)}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setCurrentTime(selectedClip.startTime + kf.time);
                                }}
                                title={`${getKeyframePropertyLabel(propKey)}: ${kf.value.toFixed(2)} @ ${kf.time.toFixed(2)}s (${kf.easing}) — Shift+Click multi-select`}
                                style={{
                                  left: clamp(kf.time * pxPerSec, 4, Math.max(12, selectedClip.duration * pxPerSec - 8)),
                                }}
                                className={`absolute top-1/2 -translate-y-1/2 w-2.5 h-2.5 rotate-45 border cursor-ew-resize ${
                                  isSelKf
                                    ? 'bg-sky-400 border-white scale-125 z-10'
                                    : 'bg-amber-300 border-black/70 hover:scale-125'
                                }`}
                              />
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* Collapsible Graph Editor */}
      {showGraph && selectedClip && <GraphEditor clip={selectedClip} />}

      {/* Clip Context Menu (Right-click for Compound Clip, Split, Snap FX, Uncompound) */}
      {clipContextMenu && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          style={{
            left: Math.min(clipContextMenu.x, typeof window !== 'undefined' ? window.innerWidth - 220 : clipContextMenu.x),
            top: Math.min(clipContextMenu.y, typeof window !== 'undefined' ? window.innerHeight - 260 : clipContextMenu.y),
          }}
          className="fixed z-[160] w-52 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface)] shadow-2xl p-1.5 text-xs space-y-0.5"
        >
          {selectedClipIds.length >= 2 && (
            <button
              onClick={() => {
                createCompoundClip();
                setClipContextMenu(null);
              }}
              className="w-full px-2.5 py-1.5 rounded-lg hover:bg-emerald-600 hover:text-white text-left font-bold text-emerald-300 flex items-center gap-2"
            >
              <FolderTree className="w-3.5 h-3.5" />
              <span>CREATE COMPOUND CLIP ({selectedClipIds.length})</span>
            </button>
          )}
          {clipContextMenu.clip.kind === 'compound' && (
            <>
              <button
                onClick={() => {
                  openCompoundClip(clipContextMenu.clip.id);
                  setClipContextMenu(null);
                }}
                className="w-full px-2.5 py-1.5 rounded-lg hover:bg-emerald-600 hover:text-white text-left font-bold text-emerald-300 flex items-center gap-2"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Open Compound Clip</span>
              </button>
              <button
                onClick={() => {
                  setRenamingCompoundId(clipContextMenu.clip.id);
                  setCompoundRenameDraft(clipContextMenu.clip.name);
                  setClipContextMenu(null);
                }}
                className="w-full px-2.5 py-1.5 rounded-lg hover:bg-[var(--vx-surface-2)] text-left flex items-center gap-2"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Rename Compound Clip</span>
              </button>
              <button
                onClick={() => {
                  duplicateCompoundClip(clipContextMenu.clip.id);
                  setClipContextMenu(null);
                }}
                className="w-full px-2.5 py-1.5 rounded-lg hover:bg-[var(--vx-surface-2)] text-left flex items-center gap-2"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Duplicate Compound Clip</span>
              </button>
              <button
                onClick={() => {
                  uncompoundClip(clipContextMenu.clip.id);
                  setClipContextMenu(null);
                }}
                className="w-full px-2.5 py-1.5 rounded-lg hover:bg-amber-600/30 text-amber-300 text-left flex items-center gap-2"
              >
                <FolderTree className="w-3.5 h-3.5" />
                <span>Uncompound Clip</span>
              </button>
              <div className="my-1 border-t border-[var(--vx-border)]" />
            </>
          )}
          <button
            onClick={() => {
              splitClipAtPlayhead(clipContextMenu.clip.id);
              setClipContextMenu(null);
            }}
            className="w-full px-2.5 py-1.5 rounded-lg hover:bg-[var(--vx-surface-2)] text-left flex items-center gap-2"
          >
            <Scissors className="w-3.5 h-3.5" />
            <span>Split at Playhead</span>
          </button>
          <button
            onClick={() => {
              duplicateClipById(clipContextMenu.clip.id);
              setClipContextMenu(null);
            }}
            className="w-full px-2.5 py-1.5 rounded-lg hover:bg-[var(--vx-surface-2)] text-left flex items-center gap-2"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Duplicate Clip</span>
          </button>
          <button
            onClick={() => {
              snapEffectsToBeats(clipContextMenu.clip.id);
              setClipContextMenu(null);
            }}
            className="w-full px-2.5 py-1.5 rounded-lg hover:bg-[var(--vx-surface-2)] text-left flex items-center gap-2"
          >
            <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
            <span>Snap FX to Beats</span>
          </button>
          <button
            onClick={() => {
              deleteClipById(clipContextMenu.clip.id, false);
              setClipContextMenu(null);
            }}
            className="w-full px-2.5 py-1.5 rounded-lg hover:bg-rose-600 hover:text-white text-rose-400 text-left flex items-center gap-2"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete Clip</span>
          </button>
        </div>
      )}

      {/* Inline Compound Clip Rename Modal */}
      {renamingCompoundId && (
        <div className="fixed inset-0 z-[170] bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (compoundRenameDraft.trim()) {
                renameCompoundClip(renamingCompoundId, compoundRenameDraft.trim());
              }
              setRenamingCompoundId(null);
            }}
            className="w-full max-w-xs rounded-2xl border border-[var(--vx-border)] bg-[var(--vx-surface)] p-4 space-y-3 shadow-2xl"
          >
            <div className="text-sm font-bold">Rename Compound Clip</div>
            <input
              type="text"
              value={compoundRenameDraft}
              onChange={(e) => setCompoundRenameDraft(e.target.value)}
              autoFocus
              className="w-full px-3 py-2 rounded-lg border border-emerald-500 bg-[var(--vx-surface-2)] text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenamingCompoundId(null)}
                className="px-3 py-1.5 rounded-lg border border-[var(--vx-border)] text-xs"
              >
                Cancel
              </button>
              <button type="submit" className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold">
                Rename
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
