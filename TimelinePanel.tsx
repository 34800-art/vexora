import React, { useMemo, useRef, useState } from 'react';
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
  Lock,
  Magnet,
  Plus,
  Scissors,
  Trash2,
  Unlock,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { getProjectDuration } from '../engine/exporter';
import { useVexora } from '../state/useVexoraStore';
import { Clip, EasingType, Keyframe, MediaAsset, TrackType } from '../types/vexora';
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

export const TimelinePanel: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const {
    project,
    currentTime,
    setCurrentTime,
    setIsPlaying,
    timelineZoom,
    setTimelineZoom,
    snapping,
    setSnapping,
    selectedClipId,
    selectedClipIds,
    toggleSelectClip,
    updateClip,
    addTrack,
    updateTrack,
    renameTrack,
    reorderTrack,
    deleteTrack,
    splitClipAtPlayhead,
    deleteClipById,
    duplicateClipById,
    addMediaToTimeline,
    addEffectLayer,
    addFilterLayer,
    addTransitionTrackClip,
    removeTimelineGaps,
    copyKeyframesFromClip,
    pasteKeyframesToClip,
    hasCopiedKeyframes,
    selectedKeyframeIds,
    toggleSelectKeyframe,
    setSelectedKeyframeIds,
    duplicateKeyframes,
    deleteKeyframesBatch,
    jumpToAdjacentKeyframe,
    addOrUpdateKeyframe,
    settings,
  } = useVexora();

  const [showGraph, setShowGraph] = useState(false);
  const [showKeyframeRows, setShowKeyframeRows] = useState(false);
  const [renamingTrackId, setRenamingTrackId] = useState<string | null>(null);
  const [trackNameDraft, setTrackNameDraft] = useState('');
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const pinchDistRef = useRef<number | null>(null);

  const totalDuration = useMemo(() => (project ? Math.max(15, getProjectDuration(project) + 6) : 20), [project]);
  const selectedClip = useMemo(
    () => project?.clips.find((c) => c.id === selectedClipId) || null,
    [project, selectedClipId]
  );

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

  if (!project) return null;

  const pxPerSec = timelineZoom;
  const timelineWidth = Math.max(820, Math.ceil(totalDuration * pxPerSec));

  const snapTime = (candidate: number, ignoreClipId?: string): number => {
    if (!snapping) return Math.max(0, candidate);
    const thresholdSec = 10 / pxPerSec;
    const points = [0, currentTime];
    for (const c of project.clips) {
      if (c.id === ignoreClipId) continue;
      points.push(c.startTime, c.startTime + c.duration);
    }
    let best = candidate;
    let bestDist = thresholdSec;
    for (const pt of points) {
      const d = Math.abs(pt - candidate);
      if (d < bestDist) {
        bestDist = d;
        best = pt;
      }
    }
    return Math.max(0, best);
  };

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

  const startClipDrag = (
    e: React.PointerEvent,
    clip: Clip,
    mode: 'move' | 'trim-left' | 'trim-right'
  ) => {
    e.stopPropagation();
    toggleSelectClip(clip.id, e.shiftKey);
    if (clip.locked) return;
    const track = project.tracks.find((t) => t.id === clip.trackId);
    if (track?.locked) return;

    const startX = e.clientX;
    const origStart = clip.startTime;
    const origDur = clip.duration;
    const origSrcStart = clip.sourceStart;

    const onMove = (ev: PointerEvent) => {
      const dxSec = (ev.clientX - startX) / pxPerSec;
      if (mode === 'move') {
        const rawStart = Math.max(0, origStart + dxSec);
        const snapped = snapTime(rawStart, clip.id);
        updateClip(clip.id, (c) => ({ ...c, startTime: snapped }), false);
      } else if (mode === 'trim-left') {
        const maxDelta = origDur - 0.15;
        const delta = clamp(dxSec, -origStart, maxDelta);
        const newStart = snapTime(origStart + delta, clip.id);
        const actualDelta = newStart - origStart;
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
        const snappedEnd = snapTime(rawEnd, clip.id);
        updateClip(
          clip.id,
          (c) => ({ ...c, duration: Math.max(0.15, snappedEnd - origStart) }),
          false
        );
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startKeyframeDrag = (e: React.PointerEvent, clip: Clip, propKey: string, kf: Keyframe) => {
    e.stopPropagation();
    toggleSelectKeyframe(kf.id, e.shiftKey || e.ctrlKey || e.metaKey);
    const startX = e.clientX;
    const origTime = kf.time;
    const onMove = (ev: PointerEvent) => {
      const nextTime = clamp(origTime + (ev.clientX - startX) / pxPerSec, 0, clip.duration);
      updateClip(
        clip.id,
        (c) => ({
          ...c,
          keyframes: {
            ...c.keyframes,
            [propKey]: (c.keyframes[propKey] || []).map((item) =>
              item.id === kf.id ? { ...item, time: nextTime } : item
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

  const rulerStep = pxPerSec < 35 ? 5 : pxPerSec < 80 ? 2 : 1;
  const ticks: number[] = [];
  for (let s = 0; s <= totalDuration; s += rulerStep) ticks.push(s);

  return (
    <div
      data-tutorial-target="timeline-panel"
      className="flex flex-col h-full bg-[var(--vx-timeline-bg)] text-[var(--vx-text)] select-none"
    >
      {/* Timeline Action Bar */}
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-[var(--vx-border)] bg-[var(--vx-surface)] overflow-x-auto">
        <div className="flex items-center gap-1 shrink-0">
          <button
            data-tutorial-target="timeline-split-btn"
            onClick={() => splitClipAtPlayhead()}
            title="Split Clip at Playhead (S)"
            className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[var(--vx-surface-2)] hover:bg-violet-600 hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Scissors className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Split</span>
          </button>
          <button
            onClick={() => duplicateClipById()}
            disabled={!selectedClipId}
            title="Duplicate Clip (Ctrl+D)"
            className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[var(--vx-surface-2)] disabled:opacity-40 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => deleteClipById(undefined, false)}
            disabled={!selectedClipId}
            title="Delete Selected Clip"
            className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[var(--vx-surface-2)] hover:bg-rose-600 hover:text-white disabled:opacity-40 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>

          {!compact && (
            <>
              <button
                onClick={() => deleteClipById(undefined, true)}
                disabled={!selectedClipId}
                title="Ripple Delete Clip (Closes gap on track)"
                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[var(--vx-surface-2)] hover:bg-rose-600/80 hover:text-white disabled:opacity-40 text-xs font-medium whitespace-nowrap"
              >
                Ripple Del
              </button>
              <button
                onClick={removeTimelineGaps}
                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[var(--vx-surface-2)] text-xs font-medium whitespace-nowrap hover:opacity-90"
              >
                Close Gaps
              </button>
              <button
                onClick={() => selectedClipId && copyKeyframesFromClip(selectedClipId)}
                disabled={!selectedClipId}
                title="Copy Keyframes from Selected Clip"
                className="min-h-[34px] px-2 py-1 rounded-lg bg-[var(--vx-surface-2)] disabled:opacity-40 text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap"
              >
                <ClipboardCopy className="w-3 h-3" />
                <span>Copy KF</span>
              </button>
              <button
                onClick={() => selectedClipId && pasteKeyframesToClip(selectedClipId)}
                disabled={!selectedClipId || !hasCopiedKeyframes}
                title="Paste Keyframes onto Selected Clip"
                className="min-h-[34px] px-2 py-1 rounded-lg bg-[var(--vx-surface-2)] disabled:opacity-40 text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap"
              >
                <ClipboardPaste className="w-3 h-3" />
                <span>Paste KF</span>
              </button>
              <button
                onClick={() => setShowKeyframeRows((v) => !v)}
                disabled={!selectedClip}
                title="Expand Per-Property Keyframe Timeline Tracks"
                className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-40 ${
                  showKeyframeRows
                    ? 'bg-amber-500/25 border border-amber-400/50 text-amber-300'
                    : 'bg-[var(--vx-surface-2)]'
                }`}
              >
                <Diamond className="w-3.5 h-3.5" />
                <span>Keyframes</span>
              </button>
              <button
                data-tutorial-target="timeline-graph-btn"
                onClick={() => setShowGraph((g) => !g)}
                className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
                  showGraph
                    ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white'
                    : 'bg-[var(--vx-surface-2)]'
                }`}
              >
                <Activity className="w-3.5 h-3.5" />
                <span>Graph Editor</span>
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {selectedClipIds.length > 1 && (
            <span className="text-[10px] font-semibold text-violet-300 bg-violet-600/20 px-2 py-0.5 rounded whitespace-nowrap">
              {selectedClipIds.length} selected
            </span>
          )}
          <button
            onClick={() => setSnapping(!snapping)}
            title="Toggle Magnetic Snapping"
            className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${
              snapping ? 'bg-violet-600/20 text-violet-400 border border-violet-500/40' : 'bg-[var(--vx-surface-2)] text-[var(--vx-text-muted)]'
            }`}
          >
            <Magnet className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Snap</span>
          </button>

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
              className="vx-slider w-16 sm:w-24"
            />
            <button
              onClick={() => setTimelineZoom(clamp(timelineZoom + 15, 18, 220))}
              aria-label="Zoom In Timeline"
              className="p-1.5 rounded hover:bg-[var(--vx-surface-2)]"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Scrollable Multitrack Grid */}
      <div
        ref={scrollContainerRef}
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
              className="px-2 border-b border-[var(--vx-border)] flex flex-col justify-center gap-1 bg-[var(--vx-surface)]"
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
            </div>
          ))}
        </div>

        {/* Timeline Canvas & Clips */}
        <div className="relative" style={{ width: timelineWidth, minWidth: '100%' }}>
          {/* Time Ruler */}
          <div
            onPointerDown={handleRulerPointerDown}
            className="h-7 sticky top-0 z-10 border-b border-[var(--vx-border)] bg-[var(--vx-surface-2)] cursor-ew-resize relative"
          >
            {ticks.map((sec) => (
              <div
                key={sec}
                style={{ left: sec * pxPerSec }}
                className="absolute top-0 bottom-0 border-l border-[var(--vx-border)] pl-1 text-[10px] font-mono-num text-[var(--vx-text-muted)] flex items-center"
              >
                {formatTimecode(sec, project.settings.fps).slice(3, 8)}
              </div>
            ))}
          </div>

          {/* Tracks & Clips */}
          {project.tracks.map((track) => {
            const trackClips = project.clips.filter((c) => c.trackId === track.id);
            return (
              <div
                key={track.id}
                style={{ height: compact ? 48 : track.height }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const rect = e.currentTarget.getBoundingClientRect();
                  const dropSec = snapTime(Math.max(0, (e.clientX - rect.left) / pxPerSec));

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
                }`}
              >
                {trackClips.map((clip, cIdx) => {
                  const leftPx = clip.startTime * pxPerSec;
                  const widthPx = Math.max(24, clip.duration * pxPerSec);
                  const isSel = clip.id === selectedClipId || selectedClipIds.includes(clip.id);
                  const asset = clip.mediaId ? project.media.find((m) => m.id === clip.mediaId) : undefined;
                  const kfEntries = Object.entries(clip.keyframes);

                  return (
                    <div
                      key={clip.id}
                      data-tutorial-target={cIdx === 0 ? 'timeline-clip-item' : undefined}
                      onPointerDown={(e) => startClipDrag(e, clip, 'move')}
                      style={{ left: leftPx, width: widthPx }}
                      className={`absolute top-1 bottom-1 rounded-lg bg-gradient-to-r ${
                        TRACK_COLORS[clip.kind] || TRACK_COLORS.video
                      } border ${
                        isSel ? 'ring-2 ring-white border-white shadow-lg z-10' : 'border-white/20'
                      } overflow-hidden cursor-grab active:cursor-grabbing flex flex-col justify-between px-2 py-1 text-white`}
                    >
                      {/* Left Trim Handle */}
                      <div
                        onPointerDown={(e) => startClipDrag(e, clip, 'trim-left')}
                        className="absolute left-0 top-0 bottom-0 w-2.5 cursor-ew-resize bg-black/25 hover:bg-white/40 z-10"
                        title="Trim In"
                      />
                      {/* Right Trim Handle */}
                      <div
                        onPointerDown={(e) => startClipDrag(e, clip, 'trim-right')}
                        className="absolute right-0 top-0 bottom-0 w-2.5 cursor-ew-resize bg-black/25 hover:bg-white/40 z-10"
                        title="Trim Out"
                      />

                      <div className="flex items-center justify-between gap-1 pl-1.5 pr-1.5 min-w-0">
                        <span className="text-[11px] font-semibold truncate">{clip.name}</span>
                        <div className="flex items-center gap-0.5 shrink-0">
                          {clip.effects.length > 0 && (
                            <span className="text-[9px] font-mono-num bg-black/40 px-1 rounded">
                              {clip.effects.length} FX
                            </span>
                          )}
                          {(clip.filters?.length || 0) > 0 && (
                            <span className="text-[9px] font-mono-num bg-rose-950/60 px-1 rounded">
                              {clip.filters.length} FLT
                            </span>
                          )}
                          {(clip.transitionIn || clip.transitionOut) && (
                            <span className="text-[9px] font-mono-num bg-cyan-950/60 px-1 rounded">
                              TR
                            </span>
                          )}
                        </div>
                      </div>

                      {clip.effectTarget?.scope && (clip.kind === 'effect-layer' || clip.kind === 'filter-layer') && (
                        <div className="text-[9px] text-white/80 truncate px-1.5">
                          Target: {clip.effectTarget.scope.replace('selected-', '')}
                        </div>
                      )}

                      {/* Waveform visualization for audio/video */}
                      {settings.audio.showWaveforms && asset?.waveform && asset.waveform.length > 0 && (
                        <div className="flex items-end gap-px h-3.5 opacity-75 px-1 pointer-events-none">
                          {asset.waveform.slice(0, Math.max(8, Math.floor(widthPx / 4))).map((pk, idx) => (
                            <div
                              key={idx}
                              style={{ height: `${Math.max(15, pk * 100)}%` }}
                              className="flex-1 bg-white/80 rounded-t-sm"
                            />
                          ))}
                        </div>
                      )}

                      {/* Draggable Keyframe diamonds */}
                      {kfEntries.some(([, arr]) => arr.length > 0) && (
                        <div className="absolute bottom-0.5 left-0 right-0 h-3">
                          {kfEntries.map(([propKey, arr]) =>
                            arr.map((kf) => (
                              <div
                                key={kf.id}
                                onPointerDown={(e) => startKeyframeDrag(e, clip, propKey, kf)}
                                title={`Keyframe ${propKey} @ ${kf.time.toFixed(2)}s (drag to move)`}
                                style={{ left: clamp(kf.time * pxPerSec, 4, widthPx - 8) }}
                                className="absolute bottom-0.5 w-2 h-2 bg-amber-300 border border-black/50 rotate-45 cursor-ew-resize hover:scale-125"
                              />
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}

          {/* Playhead Needle */}
          <div
            style={{ left: currentTime * pxPerSec }}
            className="absolute top-0 bottom-0 w-0.5 bg-violet-400 pointer-events-none z-30"
          >
            <div className="w-3 h-3 -ml-[5px] bg-violet-400 rotate-45 rounded-[1px]" />
          </div>
        </div>
      </div>

      {/* Expandable Keyframe Timeline Dope-Sheet */}
      {showKeyframeRows && selectedClip && (
        <div className="border-t border-[var(--vx-border)] bg-[#0b0b12] max-h-44 overflow-y-auto">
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

            <div className="flex items-center gap-1.5">
              {selectedClipKfItems.length > 0 && (
                <>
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
              No keyframed properties on "{selectedClip.name}" yet. Click any diamond button in the Inspector or Contextual Toolbar to start animating.
            </div>
          ) : (
            <div className="divide-y divide-[var(--vx-border)]">
              {Object.entries(selectedClip.keyframes)
                .filter(([, list]) => list.length > 0)
                .map(([propKey, list]) => {
                  const localTime = clamp(currentTime - selectedClip.startTime, 0, selectedClip.duration);
                  const liveVal = evaluateKeyframes(list, localTime, list[0]?.value ?? 0);
                  return (
                    <div key={propKey} className="flex items-center h-7 text-[11px]">
                      <div className="w-52 shrink-0 px-3 flex items-center justify-between gap-2 bg-[var(--vx-surface)] border-r border-[var(--vx-border)] h-full">
                        <span className="truncate font-medium">{getKeyframePropertyLabel(propKey)}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="font-mono-num text-[10px] text-sky-300">{liveVal.toFixed(1)}</span>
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
                        {/* Clip duration bar highlight */}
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
    </div>
  );
};
