import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Columns2,
  Crosshair,
  Grid,
  Hand,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Shield,
  SkipBack,
  SkipForward,
  Square,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { LiveAudioPlayer } from '../engine/audioEngine';
import { renderCompositionFrame } from '../engine/compositor';
import { getProjectDuration } from '../engine/exporter';
import { getVideoElement } from '../engine/mediaLoader';
import { useVexora } from '../state/useVexoraStore';
import { clamp, formatTimecode } from '../utils/math';

export const PreviewPlayer: React.FC<{
  compact?: boolean;
  trackingPickMode?: boolean;
  pickPromptLabel?: string;
  onPickTrackingPoint?: (nx: number, ny: number) => void;
}> = ({ compact = false, trackingPickMode = false, pickPromptLabel, onPickTrackingPoint }) => {
  const {
    activeProject: project,
    settings,
    updateSettings,
    currentTime,
    setCurrentTime,
    subscribePlayhead,
    emitPlayheadTime,
    getPlayheadTime,
    isPlaying,
    setIsPlaying,
    playbackRate,
    setPlaybackRate,
    selectedClipId,
    selectedClipIds,
    updateClip,
    pushUndoSnapshot,
    beforeAfterCompare,
    setBeforeAfterCompare,
    splitRatio,
    setSplitRatio,
    notify,
  } = useVexora();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewportAreaRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioPlayerRef = useRef<LiveAudioPlayer | null>(null);
  const timecodeRef = useRef<HTMLSpanElement | null>(null);
  const projectLatestRef = useRef(project);
  projectLatestRef.current = project;

  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>({ w: 800, h: 480 });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [viewportZoom, setViewportZoom] = useState<number>(100);
  const [fitMode, setFitMode] = useState(true);
  const [panMode, setPanMode] = useState(false);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [penAddMode, setPenAddMode] = useState(false);

  const showCheckerboard = Boolean(settings.interfacePrefs.showCheckerboard);
  const showGrid = Boolean(settings.interfacePrefs.showGrid);
  const showCanvasGuides = Boolean(settings.interfacePrefs.showCanvasGuides);
  const showSafeZones = Boolean(settings.interfacePrefs.showSafeZones);

  const totalDuration = useMemo(() => (project ? Math.max(1, getProjectDuration(project)) : 1), [project]);
  const selectedClip = useMemo(
    () => project?.clips.find((c) => c.id === selectedClipId) || null,
    [project, selectedClipId]
  );

  // Measure actual preview area reliably with ResizeObserver so canvas ALWAYS maximizes inside available space
  useEffect(() => {
    const el = viewportAreaRef.current;
    if (!el) return;
    const updateMeasure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewportSize({ w: rect.width, h: rect.height });
      }
    };
    updateMeasure();
    const ro = new ResizeObserver(updateMeasure);
    ro.observe(el);
    window.addEventListener('resize', updateMeasure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateMeasure);
    };
  }, [compact, isFullscreen]);

  // Exact After Effects-style composition fit calculation for portrait, landscape, and square projects
  const canvasDisplayBox = useMemo(() => {
    const pw = Math.max(1, project?.settings.width || 1920);
    const ph = Math.max(1, project?.settings.height || 1080);
    const ratio = pw / ph;

    const pad = compact ? 16 : 36;
    const availW = Math.max(160, viewportSize.w - pad);
    const availH = Math.max(140, viewportSize.h - pad);

    let fitW = availW;
    let fitH = fitW / ratio;
    if (fitH > availH) {
      fitH = availH;
      fitW = fitH * ratio;
    }

    fitW = Math.max(120, Math.round(fitW));
    fitH = Math.max(120, Math.round(fitH));

    if (fitMode) {
      return { w: fitW, h: fitH, fitPct: Math.round((fitW / pw) * 100) };
    }
    const zScale = clamp(viewportZoom, 25, 300) / 100;
    return {
      w: Math.max(120, Math.round(pw * zScale)),
      h: Math.max(120, Math.round(ph * zScale)),
      fitPct: Math.round(viewportZoom),
    };
  }, [project?.settings.width, project?.settings.height, viewportSize.w, viewportSize.h, compact, fitMode, viewportZoom]);

  // Compute preview canvas backing resolution respecting quality settings
  const renderDims = useMemo(() => {
    if (!project) return { w: 1280, h: 720 };
    const q = project.settings.previewQuality;
    const qScale = q === 'quarter' ? 0.25 : q === 'half' ? 0.5 : 1;
    const perfScale = settings.performance.previewResolutionScale || 1;
    const scale = clamp(Math.min(qScale, perfScale), 0.2, 1);
    return {
      w: Math.max(240, Math.round(project.settings.width * scale)),
      h: Math.max(135, Math.round(project.settings.height * scale)),
    };
  }, [project, settings.performance.previewResolutionScale]);

  // Keep timecode DOM readout synced cleanly even during zero-re-render playback
  useEffect(() => {
    const fpsNow = Math.max(1, project?.settings.fps || 30);
    return subscribePlayhead((t) => {
      if (timecodeRef.current) {
        timecodeRef.current.textContent = formatTimecode(t, fpsNow);
      }
    });
  }, [subscribePlayhead, project?.settings.fps]);

  // Render paused frame (skip during playback; playback RAF loop owns the canvas)
  useEffect(() => {
    if (!project || !canvasRef.current || isPlaying) return;
    let cancelled = false;
    (async () => {
      if (cancelled || !canvasRef.current) return;
      await renderCompositionFrame(canvasRef.current, project, {
        width: renderDims.w,
        height: renderDims.h,
        time: currentTime,
        seekVideos: true,
        selectedClipId,
        selectedClipIds,
        showMaskOverlay: true,
        beforeAfterSplit: beforeAfterCompare,
        splitRatio,
        transparentBackground: showCheckerboard,
      });
      if (!cancelled) {
        window.dispatchEvent(new CustomEvent('vexora-frame-rendered'));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    project,
    currentTime,
    renderDims.w,
    renderDims.h,
    isPlaying,
    selectedClipId,
    selectedClipIds,
    beforeAfterCompare,
    splitRatio,
    showCheckerboard,
  ]);

  // Real-time playback loop + Web Audio sync (zero React state re-renders per frame)
  useEffect(() => {
    if (!project || !isPlaying) {
      audioPlayerRef.current?.stop();
      project?.media.forEach((m) => {
        if (m.kind === 'video') {
          const vid = getVideoElement(m.id);
          if (vid && !vid.paused) vid.pause();
        }
      });
      return;
    }

    if (!audioPlayerRef.current) {
      audioPlayerRef.current = new LiveAudioPlayer();
    }
    const startClock = getPlayheadTime();
    audioPlayerRef.current.start(project.clips, project.tracks, startClock);

    let raf = 0;
    let lastPerf = performance.now();
    let localClock = startClock;
    let ended = false;
    let renderingFrame = false;

    let lastScopeNotify = 0;

    const tick = async (now: number) => {
      const liveProj = projectLatestRef.current || project;
      const dt = Math.min(0.1, (now - lastPerf) / 1000) * playbackRate;
      lastPerf = now;
      localClock += dt;

      const loopStart = Math.max(0, liveProj.loopStart ?? 0);
      const loopEnd = liveProj.loopEnd ?? 0;
      const loopActive = Boolean(liveProj.loopEnabled && loopEnd > loopStart + 0.05);

      if (loopActive && localClock >= loopEnd) {
        localClock = clamp(loopStart, 0, totalDuration);
        audioPlayerRef.current?.start(liveProj.clips, liveProj.tracks, localClock);
        for (const clip of liveProj.clips) {
          if ((clip.kind !== 'video' && clip.kind !== 'overlay') || !clip.mediaId) continue;
          const vid = getVideoElement(clip.mediaId);
          if (!vid) continue;
          if (localClock >= clip.startTime && localClock <= clip.startTime + clip.duration) {
            const expectedSrc = clip.sourceStart + (localClock - clip.startTime) * (clip.speed || 1);
            vid.currentTime = clamp(expectedSrc, 0, Math.max(0.01, vid.duration - 0.05));
          }
        }
      } else if (!loopActive && localClock >= totalDuration) {
        ended = true;
        setCurrentTime(0);
        setIsPlaying(false);
        return;
      }

      for (const clip of liveProj.clips) {
        if ((clip.kind !== 'video' && clip.kind !== 'overlay') || !clip.mediaId) continue;
        const vid = getVideoElement(clip.mediaId);
        if (!vid) continue;
        const inRange = localClock >= clip.startTime && localClock <= clip.startTime + clip.duration;
        if (inRange) {
          const expectedSrc = clip.sourceStart + (localClock - clip.startTime) * (clip.speed || 1);
          if (Math.abs(vid.currentTime - expectedSrc) > 0.25) {
            vid.currentTime = clamp(expectedSrc, 0, Math.max(0.01, vid.duration - 0.05));
          }
          vid.playbackRate = clamp((clip.speed || 1) * playbackRate, 0.25, 4);
          if (vid.paused && !clip.freezeFrame && !clip.reverse) {
            vid.play().catch(() => {});
          }
        } else if (!vid.paused) {
          vid.pause();
        }
      }

      emitPlayheadTime(localClock);
      if (canvasRef.current && !renderingFrame) {
        renderingFrame = true;
        renderCompositionFrame(canvasRef.current, liveProj, {
          width: renderDims.w,
          height: renderDims.h,
          time: localClock,
          seekVideos: false,
          selectedClipId,
          selectedClipIds,
          showMaskOverlay: false,
          beforeAfterSplit: beforeAfterCompare,
          splitRatio,
          transparentBackground: showCheckerboard,
        }).finally(() => {
          renderingFrame = false;
          const tNow = performance.now();
          if (tNow - lastScopeNotify > 120) {
            lastScopeNotify = tNow;
            window.dispatchEvent(new CustomEvent('vexora-frame-rendered'));
          }
        });
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      audioPlayerRef.current?.stop();
      if (!ended) {
        setCurrentTime(localClock);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, playbackRate, project?.id, beforeAfterCompare, splitRatio, showCheckerboard, renderDims.w, renderDims.h]);

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    try {
      if (!document.fullscreenElement) {
        await containerRef.current.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      setIsFullscreen((v) => !v);
    }
  };

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  if (!project) return null;

  const fps = project.settings.fps || 30;
  const frameStep = 1 / fps;

  const togglePref = (key: 'showCheckerboard' | 'showGrid' | 'showCanvasGuides' | 'showSafeZones') => {
    updateSettings((s) => ({
      ...s,
      interfacePrefs: {
        ...s.interfacePrefs,
        [key]: !s.interfacePrefs[key],
      },
    }));
  };

  const handleViewportPanStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!panMode && e.button !== 1 && !e.altKey) return;
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const initPan = { ...panOffset };
    const onMove = (ev: PointerEvent) => {
      setPanOffset({ x: initPan.x + (ev.clientX - startX), y: initPan.y + (ev.clientY - startY) });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const nx = clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
    const ny = clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0, 1);

    if (trackingPickMode && onPickTrackingPoint) {
      onPickTrackingPoint(clamp(nx, 0.05, 0.95), clamp(ny, 0.05, 0.95));
      return;
    }

    if (panMode || e.button === 1 || e.altKey) {
      return;
    }

    if (!selectedClip) return;

    // Pen / freehand mask vertex placement when Shift+Click or pen toggle active
    if ((penAddMode || e.shiftKey) && (selectedClip.mask.type === 'pen' || selectedClip.mask.type === 'freehand')) {
      const maskX = clamp(nx - 0.5, -0.5, 0.5);
      const maskY = clamp(ny - 0.5, -0.5, 0.5);
      updateClip(selectedClip.id, (c) => ({
        ...c,
        mask: {
          ...c.mask,
          points: [...(c.mask.points || []), { x: maskX, y: maskY }],
        },
      }));
      notify(`Added mask point (${Math.round(nx * 100)}%, ${Math.round(ny * 100)}%)`, 'info');
      return;
    }

    // Direct Layer Repositioning on Canvas Drag (RAF-coalesced + single undo step)
    if (selectedClip.locked) return;
    const beforeDragSnapshot = project;
    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const origX = selectedClip.transform.x;
    const origY = selectedClip.transform.y;
    const scaleToProjX = project.settings.width / Math.max(1, rect.width);
    const scaleToProjY = project.settings.height / Math.max(1, rect.height);
    let moved = false;
    let pendingEv: PointerEvent | null = null;
    let dragRaf = 0;

    const flushMove = () => {
      dragRaf = 0;
      if (!pendingEv) return;
      const dx = (pendingEv.clientX - startClientX) * scaleToProjX;
      const dy = (pendingEv.clientY - startClientY) * scaleToProjY;
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) moved = true;
      updateClip(
        selectedClip.id,
        (c) => ({
          ...c,
          transform: { ...c.transform, x: Math.round(origX + dx), y: Math.round(origY + dy) },
        }),
        false
      );
      pendingEv = null;
    };

    const onMove = (ev: PointerEvent) => {
      pendingEv = ev;
      if (!dragRaf) dragRaf = requestAnimationFrame(flushMove);
    };
    const onUp = () => {
      if (dragRaf) {
        cancelAnimationFrame(dragRaf);
        flushMove();
      }
      if (moved) {
        pushUndoSnapshot(beforeDragSnapshot);
      }
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div
      ref={containerRef}
      className={`flex flex-col bg-[#16161d] text-white select-none ${
        isFullscreen ? 'fixed inset-0 z-[120]' : 'h-full w-full min-h-[240px]'
      }`}
    >
      {/* Top Composition Viewer Bar (Zoom, Pan, Checkerboard, Guides, Grid, Safe Zones, Before/After) */}
      {!compact && (
        <div className="h-9 shrink-0 px-2.5 border-b border-white/10 bg-[#111118] flex items-center justify-between gap-2 text-[11px] overflow-x-auto">
          <div data-tutorial-target="preview-zoom-controls" className="flex items-center gap-1 shrink-0">
            <button
              onClick={() => {
                setFitMode(true);
                setPanOffset({ x: 0, y: 0 });
              }}
              title="Fit Composition to Viewer"
              className={`px-2 py-0.5 rounded font-semibold ${
                fitMode ? 'bg-violet-600/35 text-violet-200 border border-violet-500/50' : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              Fit
            </button>
            <button
              onClick={() => {
                setFitMode(false);
                setViewportZoom(100);
                setPanOffset({ x: 0, y: 0 });
              }}
              title="100% Native Composition Pixels"
              className={`px-2 py-0.5 rounded font-semibold ${
                !fitMode && viewportZoom === 100
                  ? 'bg-violet-600/35 text-violet-200 border border-violet-500/50'
                  : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              100%
            </button>
            <button
              onClick={() => {
                const startZ = fitMode ? Math.max(25, canvasDisplayBox.fitPct) : viewportZoom;
                setFitMode(false);
                setViewportZoom(clamp(Math.round(startZ - 20), 25, 300));
              }}
              title="Zoom Out"
              aria-label="Zoom Out"
              className="p-1 rounded hover:bg-white/10 text-slate-300"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono-num min-w-[44px] text-center text-slate-200">
              {fitMode ? `FIT` : `${viewportZoom}%`}
            </span>
            <button
              onClick={() => {
                const startZ = fitMode ? Math.max(25, canvasDisplayBox.fitPct) : viewportZoom;
                setFitMode(false);
                setViewportZoom(clamp(Math.round(startZ + 20), 25, 300));
              }}
              title="Zoom In"
              aria-label="Zoom In"
              className="p-1 rounded hover:bg-white/10 text-slate-300"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={() => setPanMode((p) => !p)}
              title="Hand / Pan Tool (or Alt + Drag)"
              className={`px-2 py-0.5 rounded inline-flex items-center gap-1 ${
                panMode ? 'bg-blue-600/35 text-blue-200 border border-blue-500/50' : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              <Hand className="w-3 h-3" />
              <span>Hand</span>
            </button>

            {(panOffset.x !== 0 || panOffset.y !== 0) && (
              <button
                onClick={() => setPanOffset({ x: 0, y: 0 })}
                title="Center Composition"
                className="p-1 rounded hover:bg-white/10 text-slate-300"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <span className="hidden xl:inline text-[10px] font-mono-num text-slate-400 mr-1.5">
              {project.settings.width}×{project.settings.height} · {project.settings.aspectRatio}
            </span>

            {/* Transparency Checkerboard */}
            <button
              onClick={() => togglePref('showCheckerboard')}
              title="Toggle Transparency Checkerboard"
              aria-label="Toggle Transparency Checkerboard"
              className={`px-1.5 py-0.5 rounded inline-flex items-center gap-1 border ${
                showCheckerboard
                  ? 'border-violet-500/60 bg-violet-500/20 text-violet-200'
                  : 'border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              <span
                className="w-2.5 h-2.5 rounded-xs border border-white/30 inline-block"
                style={{
                  backgroundImage:
                    'linear-gradient(45deg, #6b7280 25%, transparent 25%), linear-gradient(-45deg, #6b7280 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #6b7280 75%), linear-gradient(-45deg, transparent 75%, #6b7280 75%)',
                  backgroundSize: '6px 6px',
                  backgroundPosition: '0 0, 0 3px, 3px -3px, -3px 0px',
                }}
              />
              <span className="hidden lg:inline">Alpha</span>
            </button>

            {/* Proportional Grid */}
            <button
              onClick={() => togglePref('showGrid')}
              title="Toggle Rule-of-Thirds & Studio Grid"
              aria-label="Toggle Studio Grid"
              className={`px-1.5 py-0.5 rounded inline-flex items-center gap-1 border ${
                showGrid
                  ? 'border-cyan-500/60 bg-cyan-500/20 text-cyan-200'
                  : 'border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              <Grid className="w-3 h-3" />
              <span className="hidden lg:inline">Grid</span>
            </button>

            {/* Center Canvas Guides */}
            <button
              onClick={() => togglePref('showCanvasGuides')}
              title="Toggle Center Canvas Guides"
              aria-label="Toggle Canvas Guides"
              className={`px-1.5 py-0.5 rounded inline-flex items-center gap-1 border ${
                showCanvasGuides
                  ? 'border-amber-500/60 bg-amber-500/20 text-amber-200'
                  : 'border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              <Crosshair className="w-3 h-3" />
              <span className="hidden lg:inline">Guides</span>
            </button>

            {/* Safe Areas */}
            <button
              onClick={() => togglePref('showSafeZones')}
              title="Toggle Action & Title Safe Areas"
              aria-label="Toggle Safe Areas"
              className={`px-1.5 py-0.5 rounded inline-flex items-center gap-1 border ${
                showSafeZones
                  ? 'border-violet-500/60 bg-violet-500/20 text-violet-200'
                  : 'border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              <Shield className="w-3 h-3" />
              <span className="hidden lg:inline">Safe</span>
            </button>

            {selectedClip && (selectedClip.mask.type === 'pen' || selectedClip.mask.type === 'freehand') && (
              <button
                onClick={() => setPenAddMode((v) => !v)}
                className={`px-2 py-0.5 rounded font-semibold ${
                  penAddMode ? 'bg-fuchsia-600 text-white' : 'bg-white/10 text-fuchsia-300'
                }`}
              >
                {penAddMode ? 'Click Canvas: Pen Point' : 'Pen Mode'}
              </button>
            )}

            <button
              data-tutorial-target="preview-compare-btn"
              onClick={() => setBeforeAfterCompare((v) => !v)}
              title="Toggle Before / After Split Comparison"
              className={`px-2 py-0.5 rounded font-semibold inline-flex items-center gap-1 ${
                beforeAfterCompare
                  ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white'
                  : 'bg-white/5 border border-white/10 text-slate-300 hover:text-white'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span>Compare</span>
            </button>

            {beforeAfterCompare && (
              <input
                type="range"
                min={0.05}
                max={0.95}
                step={0.01}
                value={splitRatio}
                onChange={(e) => setSplitRatio(Number(e.target.value))}
                title="Drag Before / After Curtain Split"
                className="vx-slider w-16"
              />
            )}
          </div>
        </div>
      )}

      {/* Center After Effects-Style Dark Charcoal Composition Viewport */}
      <div
        ref={viewportAreaRef}
        onPointerDown={handleViewportPanStart}
        className={`flex-1 min-h-[160px] bg-[#181820] relative overflow-auto flex p-2 sm:p-4 ${
          panMode ? 'cursor-grab active:cursor-grabbing' : ''
        }`}
      >
        <div
          className="relative m-auto shrink-0 shadow-[0_14px_45px_rgba(0,0,0,0.65)] ring-1 ring-white/20 overflow-hidden"
          style={{
            width: `${canvasDisplayBox.w}px`,
            height: `${canvasDisplayBox.h}px`,
            transform: `translate(${panOffset.x}px, ${panOffset.y}px)`,
            backgroundColor: showCheckerboard ? '#2a2a35' : '#000000',
            backgroundImage: showCheckerboard
              ? 'linear-gradient(45deg, #3c3c4a 25%, transparent 25%), linear-gradient(-45deg, #3c3c4a 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #3c3c4a 75%), linear-gradient(-45deg, transparent 75%, #3c3c4a 75%)'
              : undefined,
            backgroundSize: showCheckerboard ? '20px 20px' : undefined,
            backgroundPosition: showCheckerboard ? '0 0, 0 10px, 10px -10px, -10px 0px' : undefined,
          }}
        >
          <canvas
            ref={canvasRef}
            data-vexora-preview-canvas="true"
            width={renderDims.w}
            height={renderDims.h}
            onPointerDown={handleCanvasPointerDown}
            className={`w-full h-full block ${
              trackingPickMode || penAddMode
                ? 'cursor-crosshair'
                : panMode
                  ? 'cursor-grab'
                  : selectedClip
                    ? 'cursor-move'
                    : ''
            }`}
          />

          {/* Proportional & Rule of Thirds Grid Overlay */}
          {showGrid && (
            <div className="pointer-events-none absolute inset-0">
              <div className="absolute left-1/3 top-0 bottom-0 w-px bg-cyan-300/35" />
              <div className="absolute left-2/3 top-0 bottom-0 w-px bg-cyan-300/35" />
              <div className="absolute top-1/3 left-0 right-0 h-px bg-cyan-300/35" />
              <div className="absolute top-2/3 left-0 right-0 h-px bg-cyan-300/35" />
              <div className="absolute left-1/6 top-0 bottom-0 w-px bg-white/10" />
              <div className="absolute left-5/6 top-0 bottom-0 w-px bg-white/10" />
              <div className="absolute top-1/6 left-0 right-0 h-px bg-white/10" />
              <div className="absolute top-5/6 left-0 right-0 h-px bg-white/10" />
            </div>
          )}

          {/* Center Crosshairs & Snap Guides */}
          {showCanvasGuides && (
            <div className="pointer-events-none absolute inset-0">
              <div className="absolute left-1/2 top-0 bottom-0 w-px bg-amber-400/55" />
              <div className="absolute top-1/2 left-0 right-0 h-px bg-amber-400/55" />
              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full border border-amber-400/75" />
            </div>
          )}

          {/* Title & Action Safe Areas */}
          {showSafeZones && (
            <div className="pointer-events-none absolute inset-0">
              <div className="absolute inset-[5%] border border-cyan-400/45" />
              <div className="absolute inset-[10%] border border-violet-400/55 border-dashed" />
            </div>
          )}

          {trackingPickMode && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-lg bg-sky-600/90 text-white text-xs font-semibold shadow-lg">
              {pickPromptLabel || 'Click on subject in preview to set tracking point'}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Transport Controls */}
      <div
        className={`flex items-center justify-between gap-2 px-3 shrink-0 ${
          compact ? 'py-1.5' : 'py-2'
        } border-t border-white/10 bg-[#111118]`}
      >
        <div className="flex items-center gap-2">
          <span ref={timecodeRef} className="font-mono-num text-xs font-semibold text-violet-300">
            {formatTimecode(currentTime, fps)}
          </span>
          {!compact && (
            <span className="font-mono-num text-[11px] text-slate-400">
              / {formatTimecode(totalDuration, fps)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5">
          <button
            onClick={() => {
              setIsPlaying(false);
              setCurrentTime(0);
            }}
            title="Jump to Beginning"
            aria-label="Jump to Beginning"
            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg hover:bg-white/10 text-slate-300"
          >
            <SkipBack className="w-4 h-4" />
          </button>
          <button
            onClick={() => {
              setIsPlaying(false);
              setCurrentTime((t) => Math.max(0, t - frameStep));
            }}
            title="Previous Frame"
            aria-label="Previous Frame"
            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg hover:bg-white/10 text-slate-300"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            onClick={() => setIsPlaying((p) => !p)}
            title={isPlaying ? 'Pause' : 'Play'}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="min-h-[36px] min-w-[44px] px-3 flex items-center justify-center rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 text-white shadow-lg shadow-violet-600/25 hover:opacity-95"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </button>

          <button
            onClick={() => {
              setIsPlaying(false);
              setCurrentTime(0);
            }}
            title="Stop"
            aria-label="Stop"
            className="hidden sm:flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg hover:bg-white/10 text-slate-300"
          >
            <Square className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => {
              setIsPlaying(false);
              setCurrentTime((t) => Math.min(totalDuration, t + frameStep));
            }}
            title="Next Frame"
            aria-label="Next Frame"
            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg hover:bg-white/10 text-slate-300"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            onClick={() => {
              setIsPlaying(false);
              setCurrentTime(totalDuration);
            }}
            title="Jump to End"
            aria-label="Jump to End"
            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg hover:bg-white/10 text-slate-300"
          >
            <SkipForward className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {!compact && (
            <select
              value={playbackRate}
              onChange={(e) => setPlaybackRate(Number(e.target.value))}
              aria-label="Playback Speed"
              className="px-2 py-1 rounded-md bg-white/5 border border-white/10 text-[11px] font-mono-num text-slate-200"
            >
              <option value={0.25} className="bg-[#111118]">0.25x</option>
              <option value={0.5} className="bg-[#111118]">0.5x</option>
              <option value={1} className="bg-[#111118]">1.0x</option>
              <option value={1.5} className="bg-[#111118]">1.5x</option>
              <option value={2} className="bg-[#111118]">2.0x</option>
            </select>
          )}

          <button
            onClick={toggleFullscreen}
            title="Full-Screen Preview"
            aria-label="Full-Screen Preview"
            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg hover:bg-white/10 text-slate-300"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </div>
  );
};
