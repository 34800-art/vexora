import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  ChevronDown,
  Download,
  Film,
  HelpCircle,
  Home,
  Keyboard,
  Music,
  Palette,
  PanelLeft,
  PanelRight,
  Redo2,
  Save,
  Scissors,
  Settings,
  Sliders,
  Sparkles,
  Sticker,
  Type,
  Undo2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { useVexora } from '../state/useVexoraStore';
import { clamp } from '../utils/math';
import { EffectsLayoutMode } from './EffectsBrowser';
import { ExportModal } from './ExportModal';
import { LeftLibraryPanel, LeftTab } from './LeftLibraryPanel';
import { PreviewPlayer } from './PreviewPlayer';
import { RightInspectorPanel } from './RightInspectorPanel';
import { TimelinePanel } from './TimelinePanel';
import { VexoraLogo } from './VexoraLogo';

type MobileSheet = 'none' | 'media' | 'overlays' | 'effects' | 'filters' | 'text' | 'audio' | 'beats' | 'inspect';

export const EditorWorkspace: React.FC<{
  onOpenNewProject: () => void;
  onOpenStatus: () => void;
}> = ({ onOpenNewProject, onOpenStatus }) => {
  const {
    project,
    deviceFormFactor,
    setScreen,
    openSettings,
    selectedClipId,
    setSelectedClipId,
    setCurrentTime,
    setIsPlaying,
    canUndo,
    canRedo,
    undo,
    redo,
    saveCurrentProject,
    exportProjectJson,
    importProjectJsonFile,
    importFiles,
    splitClipAtPlayhead,
    deleteClipById,
    duplicateClipById,
    copySelectedClip,
    pasteCopiedClip,
    freezeFrameAtPlayhead,
    updateClip,
    requestedLeftTab,
    requestedRightTab,
    openEditorLeftTab,
    addBeatMarkerAtPlayhead,
    settings,
    updateSettings,
    notify,
  } = useVexora();

  const [leftWidth, setLeftWidth] = useState(326);
  const [rightWidth, setRightWidth] = useState(340);
  const [timelineHeight, setTimelineHeight] = useState(265);
  const [showLeft, setShowLeft] = useState(settings.interfacePrefs.showLeftPanel);
  const [showRight, setShowRight] = useState(settings.interfacePrefs.showRightPanel);
  const [showTimeline, setShowTimeline] = useState(settings.interfacePrefs.showTimeline);

  const [activeLeftTab, setActiveLeftTab] = useState<LeftTab>('media');
  const [effectsLayoutMode, setEffectsLayoutMode] = useState<EffectsLayoutMode>('expanded');
  const [effectsWidthPct, setEffectsWidthPct] = useState(70);
  const [isDraggingPane, setIsDraggingPane] = useState(false);

  const [tabletLeftOpen, setTabletLeftOpen] = useState(false);
  const [tabletRightOpen, setTabletRightOpen] = useState(false);

  const [mobileSheet, setMobileSheet] = useState<MobileSheet>('none');
  const [leftTabKey, setLeftTabKey] = useState<{ tab: LeftTab; nonce: number }>({ tab: 'media', nonce: 0 });

  const [openMenu, setOpenMenu] = useState<'none' | 'file' | 'edit' | 'view'>('none');
  const [exportOpen, setExportOpen] = useState(false);
  const [saveAsOpen, setSaveAsOpen] = useState(false);
  const [saveAsName, setSaveAsName] = useState('');
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [trackingPickMode, setTrackingPickMode] = useState(false);
  const [visionPickTarget, setVisionPickTarget] = useState<{
    clipId: string;
    effectId: string;
    paramX: string;
    paramY: string;
    label: string;
  } | null>(null);

  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const projectInputRef = useRef<HTMLInputElement | null>(null);
  const activeLeftTabRef = useRef<LeftTab>(activeLeftTab);
  activeLeftTabRef.current = activeLeftTab;

  useEffect(() => {
    if (!requestedLeftTab?.tab) return;
    const tab = requestedLeftTab.tab as LeftTab;
    setActiveLeftTab(tab);
    setShowLeft(true);
    setTabletLeftOpen(true);
    if (tab === 'effects') {
      setEffectsLayoutMode((prev) => (prev === 'fullscreen' ? 'fullscreen' : 'expanded'));
    }
  }, [requestedLeftTab]);

  useEffect(() => {
    if (!requestedRightTab?.tab) return;
    setShowRight(true);
    if (activeLeftTabRef.current === 'effects') {
      setEffectsLayoutMode('compact');
    }
  }, [requestedRightTab]);

  const handleLeftTabChange = useCallback((tab: LeftTab) => {
    setActiveLeftTab(tab);
    if (tab === 'effects') {
      setEffectsLayoutMode((prev) => (prev === 'fullscreen' ? 'fullscreen' : 'expanded'));
    }
  }, []);

  const handleCloseEffects = useCallback(() => {
    setEffectsLayoutMode('expanded');
    setTabletLeftOpen(false);
    openEditorLeftTab('media');
  }, [openEditorLeftTab]);

  const openLeftSection = useCallback(
    (tab: LeftTab) => {
      setShowLeft(true);
      setTabletLeftOpen(true);
      setActiveLeftTab(tab);
      if (tab === 'effects') {
        setEffectsLayoutMode((prev) => (prev === 'fullscreen' ? 'fullscreen' : 'expanded'));
      }
      openEditorLeftTab(tab);
      setLeftTabKey({ tab, nonce: Date.now() });
    },
    [openEditorLeftTab]
  );

  const editorMode = settings.interfacePrefs.editorMode || 'advanced';
  const toggleEditorMode = () => {
    const next = editorMode === 'advanced' ? 'basic' : 'advanced';
    updateSettings((s) => ({
      ...s,
      interfacePrefs: { ...s.interfacePrefs, editorMode: next },
    }));
    notify(`Switched workspace to ${next === 'basic' ? 'Basic' : 'Advanced'} Mode.`, 'info');
  };

  const isAnyPickMode = trackingPickMode || Boolean(visionPickTarget);

  const handlePickTrackingPoint = useCallback(
    (nx: number, ny: number) => {
      if (visionPickTarget) {
        const px = Number((nx * 100).toFixed(2));
        const py = Number((ny * 100).toFixed(2));
        updateClip(visionPickTarget.clipId, (c) => ({
          ...c,
          effects: c.effects.map((e) =>
            e.id === visionPickTarget.effectId
              ? {
                  ...e,
                  params: {
                    ...e.params,
                    manualCorrection: true,
                    [visionPickTarget.paramX]: px,
                    [visionPickTarget.paramY]: py,
                  },
                }
              : e
          ),
        }));
        notify(`${visionPickTarget.label} anchored at (${Math.round(px)}%, ${Math.round(py)}%) with Manual Correction enabled`, 'success');
        setVisionPickTarget(null);
        return;
      }
      if (!selectedClipId) return;
      updateClip(selectedClipId, (c) => ({
        ...c,
        motionTrack: {
          status: c.motionTrack?.status || 'idle',
          samples: c.motionTrack?.samples || [],
          appliedToPosition: c.motionTrack?.appliedToPosition || false,
          point: {
            id: c.motionTrack?.point?.id || 'pt1',
            label: 'Track Point 1',
            x: nx,
            y: ny,
            searchRadius: c.motionTrack?.point?.searchRadius || 20,
            patchSize: c.motionTrack?.point?.patchSize || 12,
          },
        },
      }));
      setTrackingPickMode(false);
      notify(`Tracking point placed at (${Math.round(nx * 100)}%, ${Math.round(ny * 100)}%)`, 'success');
    },
    [selectedClipId, updateClip, notify, visionPickTarget]
  );

  const handleStartPickVisionPoint = useCallback(
    (clipId: string, effectId: string, paramX: string, paramY: string, label: string) => {
      setTrackingPickMode(false);
      setVisionPickTarget({ clipId, effectId, paramX, paramY, label });
    },
    []
  );

  useEffect(() => {
    if (!project) return;
    const matchesBinding = (e: KeyboardEvent, binding: string): boolean => {
      if (!binding) return false;
      const parts = binding.split('+').map((p) => p.trim());
      const keyToken = parts[parts.length - 1];
      const wantsMod = parts.includes('Mod') || parts.includes('Ctrl') || parts.includes('Cmd');
      const wantsShift = parts.includes('Shift');
      const hasMod = e.metaKey || e.ctrlKey;
      if (wantsMod !== hasMod) return false;
      if (wantsShift !== e.shiftKey) return false;
      return e.code === keyToken || e.key.toLowerCase() === keyToken.toLowerCase();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const fps = project.settings.fps || 30;
      const frameStep = 1 / fps;
      const sc = settings.shortcuts;

      if (matchesBinding(e, sc.playPause)) {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (matchesBinding(e, sc.stepBack)) {
        e.preventDefault();
        setIsPlaying(false);
        setCurrentTime((t) => Math.max(0, t - frameStep));
      } else if (matchesBinding(e, sc.stepForward)) {
        e.preventDefault();
        setIsPlaying(false);
        setCurrentTime((t) => t + frameStep);
      } else if (matchesBinding(e, sc.undo)) {
        e.preventDefault();
        undo();
      } else if (matchesBinding(e, sc.redo) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y')) {
        e.preventDefault();
        redo();
      } else if (matchesBinding(e, sc.copy)) {
        e.preventDefault();
        copySelectedClip();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'x') {
        e.preventDefault();
        copySelectedClip();
        deleteClipById();
      } else if (matchesBinding(e, sc.paste)) {
        e.preventDefault();
        pasteCopiedClip();
      } else if (matchesBinding(e, sc.duplicate)) {
        e.preventDefault();
        duplicateClipById();
      } else if (matchesBinding(e, sc.save)) {
        e.preventDefault();
        saveCurrentProject();
      } else if (matchesBinding(e, sc.exportVideo)) {
        e.preventDefault();
        setExportOpen(true);
      } else if (matchesBinding(e, sc.split)) {
        e.preventDefault();
        splitClipAtPlayhead();
      } else if (matchesBinding(e, sc.fullscreen)) {
        e.preventDefault();
        freezeFrameAtPlayhead();
      } else if (matchesBinding(e, sc.deleteClip) || (!(e.metaKey || e.ctrlKey) && e.key === 'Backspace')) {
        e.preventDefault();
        deleteClipById();
      } else if (!(e.metaKey || e.ctrlKey) && !e.altKey && e.code === 'KeyM') {
        e.preventDefault();
        addBeatMarkerAtPlayhead(undefined, e.shiftKey);
      } else if (e.key === 'Escape') {
        setOpenMenu('none');
        setTrackingPickMode(false);
        setEffectsLayoutMode((cur) => (cur === 'fullscreen' ? 'expanded' : cur));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    project,
    settings.shortcuts,
    setIsPlaying,
    setCurrentTime,
    undo,
    redo,
    copySelectedClip,
    pasteCopiedClip,
    duplicateClipById,
    saveCurrentProject,
    splitClipAtPlayhead,
    freezeFrameAtPlayhead,
    deleteClipById,
    addBeatMarkerAtPlayhead,
  ]);

  const isEffectsActive = showLeft && activeLeftTab === 'effects';
  const isEffectsExpanded = isEffectsActive && effectsLayoutMode === 'expanded';
  const isEffectsFullscreen = isEffectsActive && effectsLayoutMode === 'fullscreen';

  const startResize = (e: React.PointerEvent, axis: 'x-left' | 'x-right' | 'y-timeline') => {
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const initLeft = leftWidth;
    const initRight = rightWidth;
    const initTimeline = timelineHeight;
    const expandingEffects = isEffectsExpanded;
    setIsDraggingPane(true);

    const onMove = (ev: PointerEvent) => {
      if (axis === 'x-left') {
        if (expandingEffects) {
          const vw = Math.max(window.innerWidth, 1);
          const nextPct = clamp((ev.clientX / vw) * 100, 45, 82);
          setEffectsWidthPct(Math.round(nextPct * 10) / 10);
        } else {
          setLeftWidth(clamp(initLeft + (ev.clientX - startX), 240, 520));
        }
      } else if (axis === 'x-right') {
        setRightWidth(clamp(initRight - (ev.clientX - startX), 260, 520));
      } else {
        setTimelineHeight(clamp(initTimeline - (ev.clientY - startY), 150, 460));
      }
    };
    const onUp = () => {
      setIsDraggingPane(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  if (!project) return null;

  const hiddenInputs = (
    <>
      <input
        ref={mediaInputRef}
        type="file"
        multiple
        accept="video/*,image/*,audio/*,.ttf,.otf,.woff,.woff2,.cube"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            importFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />
      <input
        ref={projectInputRef}
        type="file"
        accept=".vexora,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            importProjectJsonFile(f);
            e.target.value = '';
          }
        }}
      />
    </>
  );

  const sharedModals = (
    <>
      <ExportModal open={exportOpen} onClose={() => setExportOpen(false)} />

      {saveAsOpen && (
        <div className="fixed inset-0 z-[105] flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await saveCurrentProject(saveAsName);
              setSaveAsOpen(false);
            }}
            className="w-full max-w-md rounded-2xl border border-[var(--vx-border)] bg-[var(--vx-surface)] text-[var(--vx-text)] p-6 space-y-4 shadow-2xl"
          >
            <h3 className="font-display text-lg font-bold">Save Project As Copy</h3>
            <input
              type="text"
              value={saveAsName}
              onChange={(e) => setSaveAsName(e.target.value)}
              placeholder="New project name..."
              autoFocus
              required
              className="w-full px-3 py-2.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSaveAsOpen(false)}
                className="min-h-[38px] px-4 py-1.5 rounded-lg border border-[var(--vx-border)] text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[38px] px-4 py-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 text-white text-xs font-semibold"
              >
                Save Copy
              </button>
            </div>
          </form>
        </div>
      )}

      {shortcutsOpen && (
        <div className="fixed inset-0 z-[105] flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[var(--vx-border)] bg-[var(--vx-surface)] text-[var(--vx-text)] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--vx-border)]">
              <h3 className="font-display text-base font-bold flex items-center gap-2">
                <Keyboard className="w-4 h-4 text-violet-400" />
                <span>Keyboard Shortcuts & Gestures</span>
              </h3>
              <button onClick={() => setShortcutsOpen(false)} className="p-1.5 rounded-lg hover:bg-[var(--vx-surface-2)]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-2 text-xs max-h-[70vh] overflow-y-auto">
              {[
                ['Space', 'Play / Pause composition preview'],
                ['Arrow Left / Right', 'Step backward or forward 1 exact frame'],
                ['S', 'Split selected clip at playhead'],
                ['M / Shift+M', 'Add Beat Marker / Strong Beat at playhead'],
                ['F', 'Freeze frame toggle at playhead'],
                ['Delete / Backspace', 'Delete selected clip'],
                ['Shift + Click Clip', 'Select multiple clips simultaneously'],
                ['Ctrl/Cmd + Z', 'Undo last editing action'],
                ['Ctrl/Cmd + Shift + Z', 'Redo editing action'],
                ['Ctrl/Cmd + C / X / V', 'Copy, Cut, or Paste selected clip'],
                ['Ctrl/Cmd + D', 'Duplicate selected clip'],
                ['Ctrl/Cmd + S', 'Save project immediately to IndexedDB'],
                ['Ctrl/Cmd + E', 'Open video export pipeline'],
              ].map(([k, desc]) => (
                <div key={k} className="flex items-center justify-between py-1.5 border-b border-[var(--vx-border)]">
                  <span className="text-[var(--vx-text-muted)]">{desc}</span>
                  <kbd className="px-2 py-0.5 rounded bg-[var(--vx-surface-2)] border border-[var(--vx-border)] font-mono-num text-[11px] font-semibold">
                    {k}
                  </kbd>
                </div>
              ))}
              <div className="pt-3 flex justify-between items-center">
                <button
                  onClick={() => {
                    setShortcutsOpen(false);
                    onOpenStatus();
                  }}
                  className="text-violet-400 hover:underline font-semibold"
                >
                  Open Feature Status Matrix
                </button>
                <button
                  onClick={() => setShortcutsOpen(false)}
                  className="px-4 py-1.5 rounded-lg bg-violet-600 text-white font-semibold"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );

  // =========================================================================
  // 1. DEDICATED MOBILE INTERFACE (< 768px)
  // =========================================================================
  if (deviceFormFactor === 'mobile') {
    const openSheetTab = (sheet: MobileSheet, tab?: LeftTab) => {
      if (tab) {
        setLeftTabKey({ tab, nonce: Date.now() });
        openEditorLeftTab(tab);
      }
      setMobileSheet((cur) => (cur === sheet ? 'none' : sheet));
    };

    return (
      <div className="h-[100dvh] flex flex-col bg-[var(--vx-bg)] text-[var(--vx-text)] overflow-hidden">
        {hiddenInputs}
        {sharedModals}

        <header className="h-12 shrink-0 flex items-center justify-between gap-2 px-2.5 border-b border-[var(--vx-border)] bg-[var(--vx-surface)]">
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              onClick={() => setScreen('home')}
              aria-label="Home Screen"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-[var(--vx-surface-2)]"
            >
              <Home className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="text-xs font-bold truncate">{project.settings.name}</div>
              <div className="text-[10px] text-[var(--vx-text-muted)] font-mono-num">
                {project.settings.width}×{project.settings.height} · {project.settings.fps}p
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button onClick={undo} disabled={!canUndo} aria-label="Undo" className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg disabled:opacity-35">
              <Undo2 className="w-4 h-4" />
            </button>
            <button onClick={redo} disabled={!canRedo} aria-label="Redo" className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg disabled:opacity-35">
              <Redo2 className="w-4 h-4" />
            </button>
            <button data-tutorial-target="toolbar-save-btn" onClick={() => saveCurrentProject()} aria-label="Save Project" className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg hover:bg-[var(--vx-surface-2)]">
              <Save className="w-4 h-4" />
            </button>
            <button
              data-tutorial-target="toolbar-export-btn"
              onClick={() => setExportOpen(true)}
              className="min-h-[36px] px-3 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export</span>
            </button>
          </div>
        </header>

        <div className="h-[42%] min-h-[200px] shrink-0 border-b border-[var(--vx-border)]">
          <PreviewPlayer
            compact
            trackingPickMode={isAnyPickMode}
            pickPromptLabel={visionPickTarget ? `Click on ${visionPickTarget.label} in preview` : undefined}
            onPickTrackingPoint={handlePickTrackingPoint}
          />
        </div>

        <div className="flex-1 min-h-0">
          <TimelinePanel compact />
        </div>

        {mobileSheet !== 'none' && (
          <div className="fixed inset-x-0 bottom-16 top-[18%] z-40 rounded-t-3xl border-t border-[var(--vx-border)] bg-[var(--vx-surface)] shadow-2xl flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-[var(--vx-border)] bg-[var(--vx-surface-2)]">
              <span className="text-xs font-bold uppercase tracking-wide text-violet-400">
                {mobileSheet === 'inspect' ? 'Clip Inspector' : `${mobileSheet} Library`}
              </span>
              <button
                onClick={() => setMobileSheet('none')}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-[var(--vx-surface)]"
                aria-label="Close Sheet"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              {mobileSheet === 'inspect' ? (
                <RightInspectorPanel
                  touchFriendly
                  trackingPickMode={trackingPickMode}
                  onStartPickTracking={() => {
                    setVisionPickTarget(null);
                    setTrackingPickMode(true);
                    setMobileSheet('none');
                  }}
                  onStartPickVisionPoint={(clipId, effectId, paramX, paramY, label) => {
                    handleStartPickVisionPoint(clipId, effectId, paramX, paramY, label);
                    setMobileSheet('none');
                  }}
                />
              ) : (
                <LeftLibraryPanel key={`${leftTabKey.tab}-${leftTabKey.nonce}`} initialTab={leftTabKey.tab} />
              )}
            </div>
          </div>
        )}

        <nav className="h-16 shrink-0 border-t border-[var(--vx-border)] bg-[var(--vx-surface)] grid grid-cols-8 z-50">
          <button onClick={() => openSheetTab('media', 'media')} className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${mobileSheet === 'media' ? 'text-violet-400' : 'text-[var(--vx-text-muted)]'}`}>
            <Film className="w-4 h-4" />
            <span>Media</span>
          </button>
          <button data-tutorial-target="toolbar-overlays-btn" onClick={() => openSheetTab('overlays', 'overlays')} className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${mobileSheet === 'overlays' ? 'text-violet-400' : 'text-[var(--vx-text-muted)]'}`}>
            <Sticker className="w-4 h-4" />
            <span>Overlays</span>
          </button>
          <button data-tutorial-target="toolbar-effects-btn" onClick={() => openSheetTab('effects', 'effects')} className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${mobileSheet === 'effects' ? 'text-violet-400' : 'text-[var(--vx-text-muted)]'}`}>
            <Sparkles className="w-4 h-4" />
            <span>Effects</span>
          </button>
          <button data-tutorial-target="toolbar-filters-btn" onClick={() => openSheetTab('filters', 'filters')} className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${mobileSheet === 'filters' ? 'text-violet-400' : 'text-[var(--vx-text-muted)]'}`}>
            <Palette className="w-4 h-4" />
            <span>Filters</span>
          </button>
          <button onClick={() => openSheetTab('text', 'text')} className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${mobileSheet === 'text' ? 'text-violet-400' : 'text-[var(--vx-text-muted)]'}`}>
            <Type className="w-4 h-4" />
            <span>Text</span>
          </button>
          <button onClick={() => openSheetTab('beats', 'beats')} className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${mobileSheet === 'beats' ? 'text-rose-400' : 'text-[var(--vx-text-muted)]'}`}>
            <Activity className="w-4 h-4" />
            <span>Beats</span>
          </button>
          <button onClick={() => openSheetTab('inspect')} className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${mobileSheet === 'inspect' ? 'text-violet-400' : 'text-[var(--vx-text-muted)]'}`}>
            <Sliders className="w-4 h-4" />
            <span>Inspect</span>
          </button>
          <button onClick={() => openSheetTab('audio', 'audio')} className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${mobileSheet === 'audio' ? 'text-violet-400' : 'text-[var(--vx-text-muted)]'}`}>
            <Music className="w-4 h-4" />
            <span>Audio</span>
          </button>
        </nav>
      </div>
    );
  }

  // =========================================================================
  // 2. DEDICATED TABLET INTERFACE (768px - 1023px)
  // =========================================================================
  if (deviceFormFactor === 'tablet') {
    return (
      <div className="h-[100dvh] flex flex-col bg-[var(--vx-bg)] text-[var(--vx-text)] overflow-hidden">
        {hiddenInputs}
        {sharedModals}

        <header className="h-12 shrink-0 flex items-center justify-between gap-2 px-3 border-b border-[var(--vx-border)] bg-[var(--vx-surface)]">
          <div className="flex items-center gap-1.5 min-w-0">
            <button onClick={() => setScreen('home')} className="min-h-[36px] px-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs font-semibold inline-flex items-center gap-1">
              <Home className="w-4 h-4" />
            </button>
            <button
              onClick={() => setTabletLeftOpen((v) => !v)}
              className={`min-h-[36px] px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 ${
                tabletLeftOpen ? 'border-violet-500 bg-violet-600/20 text-violet-300' : 'border-[var(--vx-border)] bg-[var(--vx-surface-2)]'
              }`}
            >
              <PanelLeft className="w-4 h-4" />
              <span>Library</span>
            </button>
            <button data-tutorial-target="toolbar-overlays-btn" onClick={() => openLeftSection('overlays')} className="min-h-[36px] px-2 rounded-lg bg-[var(--vx-surface-2)] text-xs font-semibold inline-flex items-center gap-1 text-teal-300">
              <Sticker className="w-3.5 h-3.5" />
              <span>Overlays</span>
            </button>
            <button data-tutorial-target="toolbar-effects-btn" onClick={() => openLeftSection('effects')} className="min-h-[36px] px-2 rounded-lg bg-[var(--vx-surface-2)] text-xs font-semibold inline-flex items-center gap-1 text-violet-300">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Effects</span>
            </button>
            <button data-tutorial-target="toolbar-filters-btn" onClick={() => openLeftSection('filters')} className="min-h-[36px] px-2 rounded-lg bg-[var(--vx-surface-2)] text-xs font-semibold inline-flex items-center gap-1 text-rose-300">
              <Palette className="w-3.5 h-3.5" />
              <span>Filters</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button data-tutorial-target="toolbar-save-btn" onClick={() => saveCurrentProject()} className="min-h-[36px] px-2.5 rounded-lg bg-[var(--vx-surface-2)] text-xs font-semibold inline-flex items-center gap-1">
              <Save className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setTabletRightOpen((v) => !v)}
              className={`min-h-[36px] px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 ${
                tabletRightOpen ? 'border-violet-500 bg-violet-600/20 text-violet-300' : 'border-[var(--vx-border)] bg-[var(--vx-surface-2)]'
              }`}
            >
              <PanelRight className="w-4 h-4" />
              <span>Inspector</span>
            </button>
            <button
              data-tutorial-target="toolbar-export-btn"
              onClick={() => setExportOpen(true)}
              className="min-h-[36px] px-3 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export</span>
            </button>
          </div>
        </header>

        <div className="flex-1 min-h-0 relative flex overflow-hidden">
          {tabletLeftOpen && (
            <aside
              className={
                activeLeftTab === 'effects' && effectsLayoutMode === 'fullscreen'
                  ? 'fixed inset-0 z-[60] w-screen h-[100dvh] bg-[var(--vx-bg)] flex flex-col min-h-0 overflow-hidden transition-all duration-200 ease-out'
                  : activeLeftTab === 'effects' && effectsLayoutMode === 'expanded'
                  ? 'w-[70%] shrink-0 h-full min-h-0 flex flex-col border-r border-[var(--vx-border)] overflow-hidden transition-[width] duration-200 ease-out'
                  : 'w-80 shrink-0 h-full min-h-0 flex flex-col border-r border-[var(--vx-border)] overflow-hidden transition-[width] duration-200 ease-out'
              }
            >
              <LeftLibraryPanel
                effectsLayoutMode={effectsLayoutMode}
                onChangeEffectsLayout={setEffectsLayoutMode}
                onTabChange={handleLeftTabChange}
                onCloseEffects={handleCloseEffects}
              />
            </aside>
          )}
          <div className="flex-1 min-w-0 h-full">
            <PreviewPlayer
              trackingPickMode={isAnyPickMode}
              pickPromptLabel={visionPickTarget ? `Click on ${visionPickTarget.label} in preview` : undefined}
              onPickTrackingPoint={handlePickTrackingPoint}
            />
          </div>
          {tabletRightOpen && (
            <aside className="w-80 shrink-0 border-l border-[var(--vx-border)] h-full overflow-hidden">
              <RightInspectorPanel
                touchFriendly
                trackingPickMode={trackingPickMode}
                onStartPickTracking={() => {
                  setVisionPickTarget(null);
                  setTrackingPickMode((v) => !v);
                }}
                onStartPickVisionPoint={handleStartPickVisionPoint}
              />
            </aside>
          )}
        </div>

        <div className="h-[255px] shrink-0 border-t border-[var(--vx-border)]">
          <TimelinePanel />
        </div>
      </div>
    );
  }

  // =========================================================================
  // 3. PROFESSIONAL DESKTOP & LAPTOP WORKSPACE (>= 1024px)
  // =========================================================================
  return (
    <div
      className="h-screen flex flex-col bg-[var(--vx-bg)] text-[var(--vx-text)] overflow-hidden"
      onClick={() => {
        if (openMenu !== 'none') setOpenMenu('none');
      }}
    >
      {hiddenInputs}
      {sharedModals}

      {/* Top Editing Toolbar */}
      <header className="h-12 shrink-0 flex items-center justify-between gap-2 px-3 border-b border-[var(--vx-border)] bg-[var(--vx-surface)] z-30">
        {/* Left: Home, Logo & Menus */}
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            onClick={() => setScreen('home')}
            title="Return to VEXORA Home Screen"
            className="min-h-[34px] px-2.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] hover:border-violet-500 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
          >
            <Home className="w-3.5 h-3.5 text-violet-400" />
            <span>Home</span>
          </button>
          <VexoraLogo size={22} showWordmark={false} />

          {/* Menu Bar */}
          <div className="relative flex items-center gap-0.5 ml-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
            <div className="relative">
              <button
                onClick={() => setOpenMenu((m) => (m === 'file' ? 'none' : 'file'))}
                className="px-2 py-1.5 rounded-md hover:bg-[var(--vx-surface-2)] text-xs font-medium inline-flex items-center gap-0.5"
              >
                <span>File</span>
                <ChevronDown className="w-3 h-3 opacity-60" />
              </button>
              {openMenu === 'file' && (
                <div className="absolute left-0 top-full mt-1 w-52 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface)] shadow-2xl py-1.5 z-50 text-xs">
                  <button onClick={() => { setOpenMenu('none'); onOpenNewProject(); }} className="w-full text-left px-3 py-2 hover:bg-[var(--vx-surface-2)]">New Project...</button>
                  <button onClick={() => { setOpenMenu('none'); projectInputRef.current?.click(); }} className="w-full text-left px-3 py-2 hover:bg-[var(--vx-surface-2)]">Open Project File (.vexora)...</button>
                  <button onClick={() => { setOpenMenu('none'); mediaInputRef.current?.click(); }} className="w-full text-left px-3 py-2 hover:bg-[var(--vx-surface-2)]">Import Media / Fonts / LUT...</button>
                  <div className="my-1 border-t border-[var(--vx-border)]" />
                  <button onClick={() => { setOpenMenu('none'); saveCurrentProject(); }} className="w-full text-left px-3 py-2 hover:bg-[var(--vx-surface-2)] flex justify-between">
                    <span>Save Project</span>
                    <span className="text-[var(--vx-text-muted)] font-mono-num">Ctrl+S</span>
                  </button>
                  <button onClick={() => { setOpenMenu('none'); setSaveAsName(`${project.settings.name} Copy`); setSaveAsOpen(true); }} className="w-full text-left px-3 py-2 hover:bg-[var(--vx-surface-2)]">Save Project As...</button>
                  <button onClick={() => { setOpenMenu('none'); exportProjectJson(); }} className="w-full text-left px-3 py-2 hover:bg-[var(--vx-surface-2)]">Download .vexora File</button>
                  <div className="my-1 border-t border-[var(--vx-border)]" />
                  <button onClick={() => { setOpenMenu('none'); setExportOpen(true); }} className="w-full text-left px-3 py-2 hover:bg-violet-600 hover:text-white font-semibold flex justify-between">
                    <span>Export Video...</span>
                    <span className="font-mono-num opacity-75">Ctrl+E</span>
                  </button>
                </div>
              )}
            </div>

            <div className="relative">
              <button
                onClick={() => setOpenMenu((m) => (m === 'edit' ? 'none' : 'edit'))}
                className="px-2 py-1.5 rounded-md hover:bg-[var(--vx-surface-2)] text-xs font-medium inline-flex items-center gap-0.5"
              >
                <span>Edit</span>
                <ChevronDown className="w-3 h-3 opacity-60" />
              </button>
              {openMenu === 'edit' && (
                <div className="absolute left-0 top-full mt-1 w-52 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface)] shadow-2xl py-1.5 z-50 text-xs">
                  <button onClick={() => { setOpenMenu('none'); undo(); }} disabled={!canUndo} className="w-full text-left px-3 py-2 hover:bg-[var(--vx-surface-2)] disabled:opacity-40 flex justify-between"><span>Undo</span><span className="text-[var(--vx-text-muted)] font-mono-num">Ctrl+Z</span></button>
                  <button onClick={() => { setOpenMenu('none'); redo(); }} disabled={!canRedo} className="w-full text-left px-3 py-2 hover:bg-[var(--vx-surface-2)] disabled:opacity-40 flex justify-between"><span>Redo</span><span className="text-[var(--vx-text-muted)] font-mono-num">Ctrl+Shift+Z</span></button>
                  <div className="my-1 border-t border-[var(--vx-border)]" />
                  <button onClick={() => { setOpenMenu('none'); copySelectedClip(); deleteClipById(); }} disabled={!selectedClipId} className="w-full text-left px-3 py-2 hover:bg-[var(--vx-surface-2)] disabled:opacity-40">Cut Selected Clip</button>
                  <button onClick={() => { setOpenMenu('none'); copySelectedClip(); }} disabled={!selectedClipId} className="w-full text-left px-3 py-2 hover:bg-[var(--vx-surface-2)] disabled:opacity-40">Copy Clip</button>
                  <button onClick={() => { setOpenMenu('none'); pasteCopiedClip(); }} className="w-full text-left px-3 py-2 hover:bg-[var(--vx-surface-2)]">Paste Clip at Playhead</button>
                  <button onClick={() => { setOpenMenu('none'); duplicateClipById(); }} disabled={!selectedClipId} className="w-full text-left px-3 py-2 hover:bg-[var(--vx-surface-2)] disabled:opacity-40">Duplicate Clip</button>
                  <div className="my-1 border-t border-[var(--vx-border)]" />
                  <button onClick={() => { setOpenMenu('none'); splitClipAtPlayhead(); }} className="w-full text-left px-3 py-2 hover:bg-[var(--vx-surface-2)] flex justify-between"><span>Split Clip at Playhead</span><span className="text-[var(--vx-text-muted)] font-mono-num">S</span></button>
                  <button onClick={() => { setOpenMenu('none'); freezeFrameAtPlayhead(); }} disabled={!selectedClipId} className="w-full text-left px-3 py-2 hover:bg-[var(--vx-surface-2)] disabled:opacity-40 flex justify-between"><span>Toggle Freeze Frame</span><span className="text-[var(--vx-text-muted)] font-mono-num">F</span></button>
                  <button onClick={() => { setOpenMenu('none'); deleteClipById(undefined, true); }} disabled={!selectedClipId} className="w-full text-left px-3 py-2 hover:bg-[var(--vx-surface-2)] disabled:opacity-40 text-rose-400">Ripple Delete Clip</button>
                  <button onClick={() => { setOpenMenu('none'); setSelectedClipId(null); }} className="w-full text-left px-3 py-2 hover:bg-[var(--vx-surface-2)]">Deselect Clip</button>
                </div>
              )}
            </div>

            <div className="relative">
              <button
                onClick={() => setOpenMenu((m) => (m === 'view' ? 'none' : 'view'))}
                className="px-2 py-1.5 rounded-md hover:bg-[var(--vx-surface-2)] text-xs font-medium inline-flex items-center gap-0.5"
              >
                <span>View</span>
                <ChevronDown className="w-3 h-3 opacity-60" />
              </button>
              {openMenu === 'view' && (
                <div className="absolute left-0 top-full mt-1 w-52 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface)] shadow-2xl py-1.5 z-50 text-xs">
                  <button onClick={() => { setShowLeft((v) => !v); setOpenMenu('none'); }} className="w-full text-left px-3 py-2 hover:bg-[var(--vx-surface-2)] flex justify-between"><span>Left Media & Effects Panel</span><span>{showLeft ? '✓' : ''}</span></button>
                  <button onClick={() => { setShowRight((v) => !v); setOpenMenu('none'); }} className="w-full text-left px-3 py-2 hover:bg-[var(--vx-surface-2)] flex justify-between"><span>Right Inspector Panel</span><span>{showRight ? '✓' : ''}</span></button>
                  <button onClick={() => { setShowTimeline((v) => !v); setOpenMenu('none'); }} className="w-full text-left px-3 py-2 hover:bg-[var(--vx-surface-2)] flex justify-between"><span>Multitrack Timeline</span><span>{showTimeline ? '✓' : ''}</span></button>
                  <button onClick={() => { updateSettings((s) => ({ ...s, interfacePrefs: { ...s.interfacePrefs, showSafeZones: !s.interfacePrefs.showSafeZones } })); setOpenMenu('none'); }} className="w-full text-left px-3 py-2 hover:bg-[var(--vx-surface-2)] flex justify-between"><span>Preview Safe Zones</span><span>{settings.interfacePrefs.showSafeZones ? '✓' : ''}</span></button>
                </div>
              )}
            </div>
          </div>

          {/* Dedicated Quick Creative Tool Buttons (Visible Overlays, Effects, Filters, Transitions) */}
          <div className="flex items-center gap-1 ml-1 pl-2 border-l border-[var(--vx-border)]">
            <button
              data-tutorial-target="toolbar-overlays-btn"
              onClick={() => openLeftSection('overlays')}
              title="Open Overlays Panel"
              className="min-h-[32px] px-2.5 rounded-lg bg-[var(--vx-surface-2)] hover:border-teal-500 border border-[var(--vx-border)] text-xs font-semibold inline-flex items-center gap-1 text-teal-300"
            >
              <Sticker className="w-3.5 h-3.5" />
              <span>Overlays</span>
            </button>
            <button
              data-tutorial-target="toolbar-effects-btn"
              onClick={() => openLeftSection('effects')}
              title="Open Expanded Effects Studio"
              className={`min-h-[32px] px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 transition-colors ${
                isEffectsActive
                  ? 'border-violet-500 bg-violet-600/25 text-white'
                  : 'bg-[var(--vx-surface-2)] hover:border-violet-500 border-[var(--vx-border)] text-violet-300'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Effects</span>
            </button>
            <button
              data-tutorial-target="toolbar-filters-btn"
              onClick={() => openLeftSection('filters')}
              title="Open Color Filters"
              className="min-h-[32px] px-2.5 rounded-lg bg-[var(--vx-surface-2)] hover:border-rose-500 border border-[var(--vx-border)] text-xs font-semibold inline-flex items-center gap-1 text-rose-300"
            >
              <Palette className="w-3.5 h-3.5" />
              <span>Filters</span>
            </button>
            <button
              data-tutorial-target="toolbar-transitions-btn"
              onClick={() => openLeftSection('transitions')}
              title="Open Transitions"
              className="hidden xl:inline-flex min-h-[32px] px-2.5 rounded-lg bg-[var(--vx-surface-2)] hover:border-cyan-500 border border-[var(--vx-border)] text-xs font-semibold items-center gap-1 text-cyan-300"
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span>Transitions</span>
            </button>
            <button
              data-tutorial-target="toolbar-beats-btn"
              onClick={() => openLeftSection('beats')}
              title="Open Free Auto Beat Detection & Beat Sync Studio"
              className="min-h-[32px] px-2.5 rounded-lg bg-[var(--vx-surface-2)] hover:border-rose-500 border border-[var(--vx-border)] text-xs font-semibold inline-flex items-center gap-1 text-rose-300"
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Beats</span>
            </button>
          </div>
        </div>

        {/* Center Undo/Redo/Split + Mode Switcher */}
        <div className="flex items-center gap-1 shrink-0">
          <button onClick={undo} disabled={!canUndo} title="Undo (Ctrl+Z)" aria-label="Undo" className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg hover:bg-[var(--vx-surface-2)] disabled:opacity-35">
            <Undo2 className="w-4 h-4" />
          </button>
          <button onClick={redo} disabled={!canRedo} title="Redo (Ctrl+Shift+Z)" aria-label="Redo" className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg hover:bg-[var(--vx-surface-2)] disabled:opacity-35">
            <Redo2 className="w-4 h-4" />
          </button>
          <button onClick={() => splitClipAtPlayhead()} title="Split Clip at Playhead (S)" className="min-h-[32px] px-2 rounded-lg hover:bg-[var(--vx-surface-2)] text-xs font-medium inline-flex items-center gap-1">
            <Scissors className="w-3.5 h-3.5" />
            <span className="hidden 2xl:inline">Split</span>
          </button>
          <button
            data-tutorial-target="toolbar-mode-toggle"
            onClick={toggleEditorMode}
            title="Switch between Beginner Basic Mode and full Advanced Pro Mode"
            className="min-h-[30px] px-2.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] hover:border-violet-500 text-[11px] font-semibold"
          >
            {editorMode === 'basic' ? 'Basic Mode' : 'Pro Mode'}
          </button>
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button onClick={() => mediaInputRef.current?.click()} className="min-h-[34px] px-2.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] hover:border-violet-500 text-xs font-semibold inline-flex items-center gap-1">
            <Upload className="w-3.5 h-3.5 text-blue-400" />
            <span>Import</span>
          </button>
          <button
            data-tutorial-target="toolbar-save-btn"
            onClick={() => saveCurrentProject()}
            title="Save Project (Ctrl+S)"
            className="min-h-[34px] px-2.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] hover:border-violet-500 text-xs font-semibold inline-flex items-center gap-1"
          >
            <Save className="w-3.5 h-3.5 text-emerald-400" />
            <span>Save</span>
          </button>
          <button onClick={() => setShortcutsOpen(true)} title="Keyboard Shortcuts & Help" aria-label="Help & Shortcuts" className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)]">
            <HelpCircle className="w-4 h-4" />
          </button>
          <button type="button" onClick={() => openSettings('editor')} title="Preferences & Settings" aria-label="Settings" className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] hover:border-violet-500 cursor-pointer">
            <Settings className="w-4 h-4" />
          </button>
          <button
            data-tutorial-target="toolbar-export-btn"
            onClick={() => setExportOpen(true)}
            className="min-h-[34px] px-3.5 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 hover:opacity-95 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-lg shadow-violet-600/20"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>
        </div>
      </header>

      {/* Upper 3-Panel Studio Area */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {showLeft && (
          <>
            <aside
              style={
                isEffectsFullscreen
                  ? undefined
                  : isEffectsExpanded
                  ? { width: `${effectsWidthPct}%` }
                  : { width: leftWidth }
              }
              className={
                isEffectsFullscreen
                  ? 'fixed inset-0 z-[60] w-screen h-[100dvh] bg-[var(--vx-bg)] flex flex-col min-h-0 overflow-hidden transition-all duration-200 ease-out'
                  : `shrink-0 h-full min-h-0 flex flex-col overflow-hidden border-r border-[var(--vx-border)] ${
                      isDraggingPane ? '' : 'transition-[width] duration-200 ease-out'
                    }`
              }
            >
              <LeftLibraryPanel
                effectsLayoutMode={effectsLayoutMode}
                onChangeEffectsLayout={setEffectsLayoutMode}
                onTabChange={handleLeftTabChange}
                onCloseEffects={handleCloseEffects}
              />
            </aside>
            {!isEffectsFullscreen && (
              <div
                onPointerDown={(e) => startResize(e, 'x-left')}
                title={
                  isEffectsExpanded
                    ? 'Drag to resize Effects Studio width'
                    : 'Drag to resize Library panel'
                }
                className="w-1.5 shrink-0 cursor-col-resize bg-transparent hover:bg-violet-500/60 transition-colors"
              />
            )}
          </>
        )}

        <main className="flex-1 min-w-0 h-full overflow-hidden">
          <PreviewPlayer
            trackingPickMode={isAnyPickMode}
            pickPromptLabel={visionPickTarget ? `Click on ${visionPickTarget.label} in preview` : undefined}
            onPickTrackingPoint={handlePickTrackingPoint}
          />
        </main>

        {showRight && !isEffectsExpanded && !isEffectsFullscreen && (
          <>
            <div onPointerDown={(e) => startResize(e, 'x-right')} title="Drag to resize Inspector panel" className="w-1 shrink-0 cursor-col-resize bg-transparent hover:bg-violet-500/60 transition-colors" />
            <aside style={{ width: rightWidth }} className="shrink-0 h-full overflow-hidden border-l border-[var(--vx-border)]">
              <RightInspectorPanel
                trackingPickMode={trackingPickMode}
                onStartPickTracking={() => {
                  setVisionPickTarget(null);
                  setTrackingPickMode((v) => !v);
                }}
                onStartPickVisionPoint={handleStartPickVisionPoint}
              />
            </aside>
          </>
        )}
      </div>

      {/* Resizable Multitrack Timeline */}
      {showTimeline && (
        <>
          <div onPointerDown={(e) => startResize(e, 'y-timeline')} title="Drag to resize Timeline height" className="h-1 shrink-0 cursor-row-resize bg-[var(--vx-border)] hover:bg-violet-500 transition-colors" />
          <section style={{ height: timelineHeight }} className="shrink-0 overflow-hidden">
            <TimelinePanel />
          </section>
        </>
      )}
    </div>
  );
};
