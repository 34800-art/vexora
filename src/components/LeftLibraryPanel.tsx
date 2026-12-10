import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Blend,
  Box,
  Check,
  Columns2,
  Crown,
  Diamond,
  Edit3,
  Film,
  FolderOpen,
  Heart,
  Image as ImageIcon,
  Layers,
  Lock,
  Music,
  Package,
  Palette,
  Plus,
  Power,
  RotateCcw,
  Save,
  Search,
  Shapes,
  Sparkles,
  Sticker,
  Trash2,
  Type,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import {
  FILTER_CATALOG,
  FILTER_CATEGORIES,
  getFilterThumbnailUrl,
  renderFilterBeforeAfterCanvas,
} from '../data/filtersCatalog';
import { PROJECT_TEMPLATES } from '../data/presetsAndTemplates';
import { useVexora } from '../state/useVexoraStore';
import { TRANSITION_CATALOG, TRANSITION_CATEGORIES, getTransitionThumbnailUrl } from '../transitions/transitionRegistry';
import {
  BlendMode,
  EffectTargetScope,
  FilterDefinition,
  ImportFolderId,
  MediaAsset,
  TextAnimationPreset,
} from '../types/vexora';
import {
  BLEND_MODE_CATALOG,
  getBlendModeThumbnailUrl,
  renderBlendSampleCanvas,
} from '../utils/blendModes';
import { clamp, formatBytes, generateId } from '../utils/math';
import { BeatEditorPanel } from './BeatEditorPanel';
import { EffectsBrowser, EffectsLayoutMode } from './EffectsBrowser';

export type LeftTab =
  | 'media'
  | 'imports'
  | 'overlays'
  | 'effects'
  | 'filters'
  | 'blend'
  | 'transitions'
  | 'text'
  | 'studio3d'
  | 'audio'
  | 'beats'
  | 'presets'
  | 'templates';

const TABS: { id: LeftTab; label: string; icon: React.ReactNode; tutorialTarget?: string }[] = [
  { id: 'media', label: 'Media', icon: <Film className="w-3.5 h-3.5" />, tutorialTarget: 'left-tab-media' },
  { id: 'imports', label: 'Imports', icon: <FolderOpen className="w-3.5 h-3.5 text-emerald-400" /> },
  { id: 'overlays', label: 'Overlays', icon: <Sticker className="w-3.5 h-3.5" />, tutorialTarget: 'left-tab-overlays' },
  { id: 'effects', label: 'Effects', icon: <Sparkles className="w-3.5 h-3.5" />, tutorialTarget: 'left-tab-effects' },
  { id: 'filters', label: 'Filters', icon: <Palette className="w-3.5 h-3.5" />, tutorialTarget: 'left-tab-filters' },
  { id: 'blend', label: 'Blend', icon: <Blend className="w-3.5 h-3.5" />, tutorialTarget: 'left-tab-blend' },
  { id: 'transitions', label: 'Transitions', icon: <Wand2 className="w-3.5 h-3.5" />, tutorialTarget: 'left-tab-transitions' },
  { id: 'text', label: 'Text', icon: <Type className="w-3.5 h-3.5" />, tutorialTarget: 'left-tab-text' },
  { id: 'studio3d', label: '3D & Masks', icon: <Box className="w-3.5 h-3.5" />, tutorialTarget: 'left-tab-3d' },
  { id: 'audio', label: 'Audio', icon: <Music className="w-3.5 h-3.5" />, tutorialTarget: 'left-tab-audio' },
  { id: 'beats', label: 'Beats', icon: <Activity className="w-3.5 h-3.5 text-rose-400" />, tutorialTarget: 'left-tab-beats' },
  { id: 'presets', label: 'Presets', icon: <Layers className="w-3.5 h-3.5" /> },
  { id: 'templates', label: 'Templates', icon: <ImageIcon className="w-3.5 h-3.5" /> },
];

const TEXT_ANIMATION_PRESETS: { label: string; anim: TextAnimationPreset; sample: string }[] = [
  { label: 'Clean Fade', anim: 'fade', sample: 'Minimal Title' },
  { label: 'Energetic Pop', anim: 'pop', sample: 'POP TITLE' },
  { label: 'Elastic Bounce', anim: 'bounce', sample: 'BOUNCE' },
  { label: 'Slide Up Reveal', anim: 'slide-up', sample: 'LOWER THIRD' },
  { label: 'Typewriter Mono', anim: 'typewriter', sample: 'TYPEWRITER_' },
  { label: 'Cinematrix Tracking', anim: 'tracking', sample: 'CINEMA' },
  { label: 'Glitch Burst', anim: 'glitch', sample: 'GLITCH FX' },
  { label: 'Wave Float', anim: 'wave', sample: 'WAVE TEXT' },
];

const VECTOR_STICKERS = [
  { name: 'REC Badge', path: 'M -80 -32 L 80 -32 L 80 32 L -80 32 Z', fill: '#ef4444' },
  { name: 'Play Arrow', path: 'M -60 -70 L 80 0 L -60 70 Z', fill: '#8b5cf6' },
  { name: 'Lightning Bolt', path: 'M 10 -85 L -55 10 L -5 10 L -25 85 L 55 -15 L 5 -15 Z', fill: '#facc15' },
  { name: 'Diamond Crest', path: 'M 0 -85 L 70 0 L 0 85 L -70 0 Z', fill: '#38bdf8' },
  { name: 'Cinema Frame', path: 'M -110 -70 L 110 -70 L 110 70 L -110 70 Z', fill: '#1e1b4b' },
  { name: 'Hexagon Emblem', path: 'M 0 -85 L 74 -42 L 74 42 L 0 85 L -74 42 L -74 -42 Z', fill: '#ec4899' },
];

const FilterBeforeAfterPreview: React.FC<{
  filterDef: FilterDefinition;
  intensity: number;
  splitRatio: number;
}> = ({ filterDef, intensity, splitRatio }) => {
  const cRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (!cRef.current) return;
    renderFilterBeforeAfterCanvas(cRef.current, filterDef, intensity, splitRatio);
  }, [filterDef, intensity, splitRatio]);
  return (
    <canvas
      ref={cRef}
      width={280}
      height={145}
      className="w-full h-32 rounded-lg border border-[var(--vx-border)] object-cover bg-black"
    />
  );
};

const BlendStudioPreviewCanvas: React.FC<{
  mode: BlendMode;
  opacity: number;
  strength: number;
  beforeAfter: boolean;
}> = ({ mode, opacity, strength, beforeAfter }) => {
  const cRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (!cRef.current) return;
    renderBlendSampleCanvas(cRef.current, mode, opacity, strength, beforeAfter);
  }, [mode, opacity, strength, beforeAfter]);
  return (
    <canvas
      ref={cRef}
      width={280}
      height={130}
      className="w-full h-28 rounded-lg border border-[var(--vx-border)] object-cover bg-[#0b0b12]"
    />
  );
};

export const LeftLibraryPanel: React.FC<{
  initialTab?: LeftTab;
  effectsLayoutMode?: EffectsLayoutMode;
  onChangeEffectsLayout?: (mode: EffectsLayoutMode) => void;
  onTabChange?: (tab: LeftTab) => void;
  onCloseEffects?: () => void;
}> = ({
  initialTab = 'media',
  effectsLayoutMode = 'compact',
  onChangeEffectsLayout,
  onTabChange,
  onCloseEffects,
}) => {
  const {
    project,
    settings,
    importFiles,
    renameMedia,
    deleteMedia,
    addMediaToTimeline,
    addProceduralClip,
    add3DObjectClip,
    addMaskLayerClip,
    addTransitionTrackClip,
    addFilterToClip,
    addFilterLayer,
    resetFiltersOnClip,
    toggleFavoriteFilter,
    toggleFavoriteBlendMode,
    saveBlendPreset,
    deleteBlendPreset,
    addOrUpdateKeyframe,
    setAnimatedClipProp,
    currentTime,
    selectedClipId,
    selectedClipIds,
    updateClip,
    beforeAfterCompare,
    setBeforeAfterCompare,
    allPresets,
    applyPresetToClip,
    deleteCustomPreset,
    importedPacks,
    importedAssets,
    importPackZipFile,
    importPackFiles,
    applyImportedAssetToTimeline,
    applyImportedShakeOrPresetToClip,
    openExistingProject,
    requestedLeftTab,
    openEditorRightTab,
    notify,
    askConfirm,
    premiumStatus,
    ensurePremiumAccess,
  } = useVexora();

  const [activeTab, setActiveTab] = useState<LeftTab>(initialTab);
  const [mediaSearch, setMediaSearch] = useState('');
  const [mediaSort, setMediaSort] = useState<'newest' | 'name' | 'size'>('newest');
  const [importFolderFilter, setImportFolderFilter] = useState<'ALL' | ImportFolderId>('ALL');
  const [importSearch, setImportSearch] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameVal, setRenameVal] = useState('');
  const [transCat, setTransCat] = useState<string>('All');
  const [presetCat, setPresetCat] = useState<string>('All');
  const [filterCat, setFilterCat] = useState<string>('All Filters');
  const [filterSearch, setFilterSearch] = useState('');
  const [filterTarget, setFilterTarget] = useState<EffectTargetScope>('selected-clip');
  const [previewFilterId, setPreviewFilterId] = useState<string>(FILTER_CATALOG[0].id);
  const [filterDraftIntensity, setFilterDraftIntensity] = useState<number>(100);
  const [filterPreviewSplit, setFilterPreviewSplit] = useState<number>(0.5);

  const [blendGroupFilter, setBlendGroupFilter] = useState<string>('All');
  const [blendSearch, setBlendSearch] = useState<string>('');
  const [blendSampleCompare, setBlendSampleCompare] = useState<boolean>(true);
  const [previewBlendMode, setPreviewBlendMode] = useState<BlendMode>('overlay');
  const [blendPresetDraft, setBlendPresetDraft] = useState<string>('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const overlayFileRef = useRef<HTMLInputElement | null>(null);
  const packZipInputRef = useRef<HTMLInputElement | null>(null);
  const packLooseInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (requestedLeftTab?.tab) {
      const next = requestedLeftTab.tab as LeftTab;
      setActiveTab(next);
      onTabChange?.(next);
    }
  }, [requestedLeftTab, onTabChange]);

  const selectedClip = useMemo(
    () => project?.clips.find((c) => c.id === selectedClipId) || null,
    [project, selectedClipId]
  );

  const favoriteFilterIds = useMemo(() => settings.favoriteFilters || [], [settings.favoriteFilters]);
  const favoriteBlendModes = useMemo(() => settings.favoriteBlendModes || [], [settings.favoriteBlendModes]);
  const savedBlendPresets = useMemo(() => settings.blendPresets || [], [settings.blendPresets]);

  const filteredMedia = useMemo(() => {
    if (!project) return [];
    const q = mediaSearch.trim().toLowerCase();
    let items = project.media.filter((m) => !q || m.name.toLowerCase().includes(q));
    if (mediaSort === 'name') items = [...items].sort((a, b) => a.name.localeCompare(b.name));
    else if (mediaSort === 'size') items = [...items].sort((a, b) => b.size - a.size);
    else items = [...items].sort((a, b) => b.createdAt - a.createdAt);
    return items;
  }, [project, mediaSearch, mediaSort]);

  const visualAssetsForOverlay = useMemo(
    () => (project?.media || []).filter((m) => m.kind === 'image' || m.kind === 'video'),
    [project]
  );

  const filteredAudio = useMemo(
    () => (project?.media || []).filter((m) => m.kind === 'audio' || (m.kind === 'video' && m.hasAudio)),
    [project]
  );

  const filteredTransitions = useMemo(() => {
    if (transCat === 'All') return TRANSITION_CATALOG;
    return TRANSITION_CATALOG.filter((t) => t.category === transCat);
  }, [transCat]);

  const filteredFilters = useMemo(() => {
    const q = filterSearch.trim().toLowerCase();
    return FILTER_CATALOG.filter((f) => {
      if (filterCat === 'Favorites' && !favoriteFilterIds.includes(f.id)) return false;
      if (
        filterCat !== 'All' &&
        filterCat !== 'All Filters' &&
        filterCat !== 'Favorites' &&
        f.category !== filterCat
      ) {
        return false;
      }
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q) ||
        f.description.toLowerCase().includes(q)
      );
    });
  }, [filterCat, filterSearch, favoriteFilterIds]);

  const previewFilterDef = useMemo(
    () => FILTER_CATALOG.find((f) => f.id === previewFilterId) || FILTER_CATALOG[0],
    [previewFilterId]
  );

  const filteredBlendModes = useMemo(() => {
    const q = blendSearch.trim().toLowerCase();
    return BLEND_MODE_CATALOG.filter((m) => {
      if (blendGroupFilter === 'Favorites' && !favoriteBlendModes.includes(m.value)) return false;
      if (blendGroupFilter !== 'All' && blendGroupFilter !== 'Favorites' && m.group !== blendGroupFilter) {
        return false;
      }
      if (!q) return true;
      return (
        m.label.toLowerCase().includes(q) ||
        m.group.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q)
      );
    });
  }, [blendGroupFilter, blendSearch, favoriteBlendModes]);

  const presetCategories = useMemo(
    () => ['All', ...Array.from(new Set(allPresets.map((p) => p.category)))],
    [allPresets]
  );

  const filteredPresets = useMemo(
    () => (presetCat === 'All' ? allPresets : allPresets.filter((p) => p.category === presetCat)),
    [allPresets, presetCat]
  );

  const handleApplyTransition = (transitionId: string, side: 'in' | 'out') => {
    if (!selectedClipId) {
      addTransitionTrackClip(transitionId);
      return;
    }
    const def = TRANSITION_CATALOG.find((t) => t.id === transitionId);
    if (!def) return;
    if (def.isPremium && !ensurePremiumAccess(`Transition: ${def.name}`)) return;
    const inst = {
      transitionId: def.id,
      duration: def.defaultDuration,
      direction: 'left' as const,
      intensity: 1,
      easing: 'ease-in-out' as const,
    };
    updateClip(selectedClipId, (c) => ({
      ...c,
      transitionIn: side === 'in' ? inst : c.transitionIn,
      transitionOut: side === 'out' ? inst : c.transitionOut,
    }));
    notify(`Added ${def.name} (${side === 'in' ? 'In' : 'Out'})`, 'success');
  };

  const handleDragMedia = (e: React.DragEvent, asset: MediaAsset) => {
    e.dataTransfer.setData('application/vexora-media', JSON.stringify(asset));
  };

  const overlayTrackId = project?.tracks.find((t) => t.type === 'overlay')?.id;

  return (
    <div
      data-tutorial-target="left-library-panel"
      className="flex-1 min-h-0 h-full w-full flex flex-col overflow-hidden bg-[var(--vx-surface)] text-[var(--vx-text)]"
    >
      <input
        ref={fileInputRef}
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
        ref={overlayFileRef}
        type="file"
        multiple
        accept="video/*,image/*,.png,.gif,.webp,.svg"
        className="hidden"
        onChange={async (e) => {
          if (e.target.files && e.target.files.length > 0) {
            const added = await importFiles(e.target.files);
            for (const asset of added) {
              addMediaToTimeline(asset, overlayTrackId);
            }
            e.target.value = '';
          }
        }}
      />
      <input
        ref={packZipInputRef}
        type="file"
        accept=".zip"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) {
            await importPackZipFile(f, 'zip');
            e.target.value = '';
          }
        }}
      />
      <input
        ref={packLooseInputRef}
        type="file"
        multiple
        accept="video/*,image/*,audio/*,.ttf,.otf,.woff,.woff2,.cube,.json,.vexorapreset"
        className="hidden"
        onChange={async (e) => {
          if (e.target.files && e.target.files.length > 0) {
            await importPackFiles(e.target.files, undefined, 'assets');
            e.target.value = '';
          }
        }}
      />

      {/* Category Tabs */}
      <div className="shrink-0 flex items-center gap-1 p-1.5 border-b border-[var(--vx-border)] overflow-x-auto overflow-y-hidden touch-pan-x">
        {TABS.map((t) => (
          <button
            key={t.id}
            data-tutorial-target={t.tutorialTarget}
            onClick={() => {
              setActiveTab(t.id);
              onTabChange?.(t.id);
            }}
            className={`min-h-[34px] px-2.5 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
              activeTab === t.id
                ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white'
                : 'text-[var(--vx-text-muted)] hover:bg-[var(--vx-surface-2)] hover:text-[var(--vx-text)]'
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
          </button>
        ))}
      </div>

      {/* Tab Body */}
      <div
        className={`flex-1 min-h-0 ${
          activeTab === 'effects'
            ? 'flex flex-col overflow-hidden p-0'
            : 'vx-scroll-panel p-3'
        }`}
      >
        {activeTab === 'imports' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={() => packZipInputRef.current?.click()}
                className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5"
              >
                <Package className="w-3.5 h-3.5" />
                <span>Import Pack (.zip)</span>
              </button>
              <button
                onClick={() => packLooseInputRef.current?.click()}
                className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] hover:border-emerald-500 text-[11px] font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5 text-emerald-400" />
                <span>Import Assets / LUT</span>
              </button>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--vx-text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={importSearch}
                onChange={(e) => setImportSearch(e.target.value)}
                placeholder="Search shakes, LUTs, overlays, fonts..."
                className="w-full pl-8 pr-2 py-1.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs"
              />
            </div>

            <div className="flex items-center gap-1 overflow-x-auto pb-1">
              {(['ALL', 'SHAKES', 'PRESETS', 'LUTS', 'OVERLAYS', 'TRANSITIONS', 'TEXTURES', 'AUDIO', 'FONTS', 'ASSETS'] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setImportFolderFilter(f)}
                  className={`px-2 py-1 rounded-md text-[10px] font-semibold whitespace-nowrap shrink-0 ${
                    importFolderFilter === f
                      ? 'bg-emerald-600 text-white'
                      : 'bg-[var(--vx-surface-2)] text-[var(--vx-text-muted)] hover:text-white'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>

            {importedPacks.length > 0 && (
              <div className="text-[10px] text-[var(--vx-text-muted)] flex items-center justify-between px-0.5">
                <span>{importedPacks.length} imported pack{importedPacks.length === 1 ? '' : 's'}</span>
                <span className="font-mono-num">{importedAssets.length} assets</span>
              </div>
            )}

            {(() => {
              const q = importSearch.trim().toLowerCase();
              const list = importedAssets.filter((item) => {
                if (importFolderFilter !== 'ALL' && item.folder !== importFolderFilter) return false;
                if (!q) return true;
                return (
                  item.name.toLowerCase().includes(q) ||
                  item.folder.toLowerCase().includes(q) ||
                  (item.description || '').toLowerCase().includes(q)
                );
              });
              if (list.length === 0) {
                return (
                  <div className="p-6 text-center text-xs text-[var(--vx-text-muted)] border border-dashed border-[var(--vx-border)] rounded-xl">
                    No imported pack assets in {importFolderFilter} yet. Import a .zip pack, AE resource bundle, .cube LUT, shake preset, font, or overlay above.
                  </div>
                );
              }
              return (
                <div className="grid grid-cols-2 gap-2">
                  {list.map((item) => {
                    const isFxPreset = item.assetKind === 'shake' || item.assetKind === 'preset' || item.assetKind === 'transition';
                    const isVisual = item.assetKind === 'image' || item.assetKind === 'video' || item.assetKind === 'overlay' || item.assetKind === 'texture';
                    return (
                      <div
                        key={item.id}
                        className="rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)] p-2 flex flex-col gap-1.5"
                      >
                        <div className="relative">
                          {item.thumbnailUrl ? (
                            <img
                              src={item.thumbnailUrl}
                              alt={item.name}
                              className="w-full aspect-[16/10] rounded-lg object-cover bg-black border border-[var(--vx-border)]"
                            />
                          ) : (
                            <div className="w-full aspect-[16/10] rounded-lg bg-[#0d0d16] border border-[var(--vx-border)] flex items-center justify-center">
                              <Package className="w-5 h-5 text-emerald-400" />
                            </div>
                          )}
                          <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-black/75 text-[9px] font-bold text-emerald-300">
                            {item.folder}
                          </span>
                        </div>
                        <div className="text-[11px] font-bold truncate" title={item.name}>
                          {item.name}
                        </div>
                        <div className="text-[9px] text-[var(--vx-text-muted)] truncate">
                          {item.description || formatBytes(item.size)}
                        </div>
                        <div className="flex gap-1 pt-0.5">
                          {isFxPreset ? (
                            <button
                              onClick={() => applyImportedShakeOrPresetToClip(selectedClipId, item)}
                              className="flex-1 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-semibold"
                            >
                              Apply FX
                            </button>
                          ) : isVisual ? (
                            <>
                              <button
                                onClick={() => applyImportedAssetToTimeline(item, false)}
                                className="flex-1 py-1 rounded bg-violet-600 hover:bg-violet-500 text-white text-[10px] font-semibold"
                              >
                                + Track
                              </button>
                              <button
                                onClick={() => applyImportedAssetToTimeline(item, true)}
                                className="px-2 py-1 rounded bg-[var(--vx-surface)] border border-[var(--vx-border)] text-[10px] font-semibold"
                              >
                                Overlay
                              </button>
                            </>
                          ) : (
                            <button
                              onClick={() => applyImportedAssetToTimeline(item, false)}
                              className="flex-1 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-semibold"
                            >
                              {item.assetKind === 'lut' ? 'Apply LUT' : item.assetKind === 'font' ? 'Use Font' : 'Add'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        )}

        {activeTab === 'media' && (
          <div
            className="space-y-3 h-full flex flex-col"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                e.preventDefault();
                importFiles(e.dataTransfer.files);
              }
            }}
          >
            <div className="flex items-center gap-2">
              <button
                data-tutorial-target="media-import-btn"
                onClick={() => fileInputRef.current?.click()}
                className="flex-1 min-h-[38px] px-3 py-2 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Import Media / Fonts / LUT</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-[var(--vx-text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={mediaSearch}
                  onChange={(e) => setMediaSearch(e.target.value)}
                  placeholder="Search media..."
                  className="w-full pl-8 pr-2 py-1.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs"
                />
              </div>
              <select
                value={mediaSort}
                onChange={(e) => setMediaSort(e.target.value as 'newest' | 'name' | 'size')}
                className="px-2 py-1.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs"
              >
                <option value="newest">Recent</option>
                <option value="name">Name</option>
                <option value="size">Size</option>
              </select>
            </div>

            {filteredMedia.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center border border-dashed border-[var(--vx-border)] rounded-xl p-6 text-center gap-2">
                <Upload className="w-8 h-8 text-violet-400" />
                <div className="text-xs font-semibold">Drop Video, Image, Audio, Fonts, or .CUBE LUTs</div>
                <p className="text-[11px] text-[var(--vx-text-muted)]">
                  Or click Import above, then drag items onto any timeline track.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                {filteredMedia.map((asset, mIdx) => (
                  <div
                    key={asset.id}
                    draggable
                    onDragStart={(e) => handleDragMedia(e, asset)}
                    data-tutorial-target={mIdx === 0 ? 'media-item-first' : undefined}
                    className="rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)] p-2 flex flex-col gap-1.5 cursor-grab active:cursor-grabbing"
                  >
                    <div className="relative aspect-video rounded-lg overflow-hidden bg-black">
                      <img
                        src={asset.thumbnailUrl}
                        alt={asset.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>

                    {renamingId === asset.id ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          renameMedia(asset.id, renameVal);
                          setRenamingId(null);
                        }}
                        className="flex gap-1"
                      >
                        <input
                          value={renameVal}
                          onChange={(e) => setRenameVal(e.target.value)}
                          autoFocus
                          className="flex-1 px-1.5 py-0.5 rounded bg-[var(--vx-surface)] border border-violet-500 text-[11px]"
                        />
                        <button type="submit" className="p-0.5 text-emerald-400">
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      </form>
                    ) : (
                      <div className="text-[11px] font-semibold truncate">{asset.name}</div>
                    )}

                    <div className="text-[10px] text-[var(--vx-text-muted)] font-mono-num truncate">
                      {asset.kind.toUpperCase()} · {formatBytes(asset.size)}
                      {asset.duration > 0 ? ` · ${asset.duration.toFixed(1)}s` : ''}
                    </div>

                    <div className="flex items-center justify-between gap-1 pt-1">
                      <button
                        onClick={() => addMediaToTimeline(asset)}
                        className="flex-1 py-1 rounded bg-violet-600/20 hover:bg-violet-600 text-violet-300 hover:text-white text-[10px] font-semibold inline-flex items-center justify-center gap-1"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add</span>
                      </button>
                      <button
                        onClick={() => {
                          setRenamingId(asset.id);
                          setRenameVal(asset.name);
                        }}
                        aria-label="Rename Media"
                        className="p-1 rounded hover:bg-[var(--vx-surface)] text-[var(--vx-text-muted)]"
                      >
                        <Edit3 className="w-3 h-3" />
                      </button>
                      <button
                        onClick={() => deleteMedia(asset.id)}
                        aria-label="Delete Media"
                        className="p-1 rounded hover:bg-rose-500/20 text-rose-400"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-2 border-t border-[var(--vx-border)] grid grid-cols-2 gap-2">
              <button
                onClick={() => addProceduralClip('adjustment', 'Adjustment Layer')}
                className="min-h-[34px] px-2 py-1.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-[11px] font-semibold hover:opacity-90"
              >
                + Adjustment Layer
              </button>
              <button
                onClick={() => addProceduralClip('generator', 'Color Matte')}
                className="min-h-[34px] px-2 py-1.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-[11px] font-semibold hover:opacity-90"
              >
                + Solid Generator
              </button>
            </div>
          </div>
        )}

        {activeTab === 'overlays' && (
          <div className="space-y-4">
            <div className="p-3 rounded-xl border border-violet-500/30 bg-violet-500/10 space-y-2">
              <div className="text-xs font-bold">Add Overlays Above Video</div>
              <p className="text-[11px] text-[var(--vx-text-muted)] leading-snug">
                Import PNGs, GIFs, transparent logos, videos, or add stickers, shapes, and text as independent Overlay timeline layers.
              </p>
              <button
                onClick={() => overlayFileRef.current?.click()}
                className="w-full min-h-[38px] px-3 py-2 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Import Overlay (PNG / GIF / Video / Logo)</span>
              </button>
            </div>

            {visualAssetsForOverlay.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-[var(--vx-text-muted)]">Project Media as Overlay</div>
                <div className="grid grid-cols-2 gap-2">
                  {visualAssetsForOverlay.map((asset) => (
                    <button
                      key={asset.id}
                      onClick={() => addMediaToTimeline(asset, overlayTrackId)}
                      className="p-2 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)] hover:border-violet-500 text-left space-y-1"
                    >
                      <img
                        src={asset.thumbnailUrl}
                        alt={asset.name}
                        referrerPolicy="no-referrer"
                        className="w-full aspect-video rounded object-cover bg-black"
                      />
                      <div className="text-[10px] font-semibold truncate">{asset.name}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <div className="text-xs font-bold text-[var(--vx-text-muted)]">Stickers, Logos & Custom Graphics</div>
              <div className="grid grid-cols-2 gap-2">
                {VECTOR_STICKERS.map((st) => (
                  <button
                    key={st.name}
                    onClick={() =>
                      addProceduralClip('overlay', st.name, 'custom-path', {
                        shapeStyle: {
                          shapeType: 'custom-path',
                          customPath: st.path,
                          fillColor: st.fill,
                          useGradient: false,
                          strokeColor: '#ffffff',
                          strokeWidth: 6,
                        },
                      })
                    }
                    className="p-2.5 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)] hover:border-violet-500 flex flex-col items-center gap-1.5"
                  >
                    <svg viewBox="-120 -95 240 190" className="w-14 h-10">
                      <path d={st.path} fill={st.fill} stroke="#ffffff" strokeWidth="6" />
                    </svg>
                    <span className="text-[10px] font-semibold">{st.name}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold text-[var(--vx-text-muted)]">Shapes & Text Overlays</div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['rectangle', 'circle', 'ellipse', 'star', 'polygon', 'line'] as const).map((shapeKey) => (
                  <button
                    key={shapeKey}
                    onClick={() => addProceduralClip('overlay', `Overlay ${shapeKey}`, shapeKey)}
                    className="p-2.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] hover:border-violet-500 text-[10px] font-semibold capitalize flex flex-col items-center gap-1"
                  >
                    <Shapes className="w-4 h-4 text-teal-400" />
                    <span>{shapeKey}</span>
                  </button>
                ))}
              </div>
              <button
                onClick={() => addProceduralClip('text', 'TEXT OVERLAY')}
                className="w-full py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] hover:border-violet-500 text-xs font-semibold"
              >
                + Add Text Overlay Layer
              </button>
            </div>
          </div>
        )}

        {activeTab === 'effects' && (
          <EffectsBrowser
            compact={effectsLayoutMode === 'compact'}
            layoutMode={effectsLayoutMode}
            onChangeLayoutMode={onChangeEffectsLayout}
            onCloseEffects={onCloseEffects}
          />
        )}

        {activeTab === 'filters' && (
          <div className="space-y-3">
            {/* Search Filters */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--vx-text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={filterSearch}
                onChange={(e) => setFilterSearch(e.target.value)}
                placeholder="Search filters (Warm, Film, Portrait, Night...)"
                className="w-full pl-8 pr-7 py-1.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs"
              />
              {filterSearch && (
                <button
                  onClick={() => setFilterSearch('')}
                  aria-label="Clear filter search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--vx-text-muted)] hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Interactive Filter Preview & Before/After Inspector Card */}
            <div className="p-2.5 rounded-xl border border-violet-500/35 bg-[var(--vx-surface-2)] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">{previewFilterDef.name}</div>
                  <div className="text-[10px] text-rose-300 font-semibold">{previewFilterDef.category}</div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => toggleFavoriteFilter(previewFilterDef.id)}
                    title="Favorite Filter"
                    className={`p-1.5 rounded-lg border ${
                      favoriteFilterIds.includes(previewFilterDef.id)
                        ? 'border-rose-500 bg-rose-500/20 text-rose-400'
                        : 'border-[var(--vx-border)] text-[var(--vx-text-muted)]'
                    }`}
                  >
                    <Heart className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => {
                      setFilterDraftIntensity(100);
                      setFilterPreviewSplit(0.5);
                      if (selectedClipId) resetFiltersOnClip(selectedClipId);
                    }}
                    title="Reset Filter Intensity & Clear Clip Filters"
                    className="px-2 py-1 rounded-lg border border-[var(--vx-border)] text-[10px] font-semibold inline-flex items-center gap-1 hover:border-violet-500"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                </div>
              </div>

              <div className="relative">
                <FilterBeforeAfterPreview
                  filterDef={previewFilterDef}
                  intensity={filterDraftIntensity}
                  splitRatio={filterPreviewSplit}
                />
                <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/70 text-[9px] font-semibold text-white">
                  Before
                </span>
                <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-violet-600/85 text-[9px] font-semibold text-white">
                  After
                </span>
              </div>

              <p className="text-[11px] text-[var(--vx-text-muted)] leading-snug">{previewFilterDef.description}</p>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-[var(--vx-text-muted)]">Intensity</span>
                  <span className="font-mono-num font-semibold text-violet-300">{filterDraftIntensity}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={150}
                  value={filterDraftIntensity}
                  onChange={(e) => setFilterDraftIntensity(Number(e.target.value))}
                  className="vx-slider w-full"
                />
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-[var(--vx-text-muted)]">Before / After Split</span>
                  <span className="font-mono-num text-slate-400">{Math.round(filterPreviewSplit * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.05}
                  max={0.95}
                  step={0.01}
                  value={filterPreviewSplit}
                  onChange={(e) => setFilterPreviewSplit(Number(e.target.value))}
                  className="vx-slider w-full"
                />
              </div>

              <div className="grid grid-cols-2 gap-1.5 pt-1">
                <button
                  onClick={() => {
                    if (!selectedClipId) {
                      notify('Select a clip first or click "+ Track" to create a Filter layer.', 'info');
                      return;
                    }
                    addFilterToClip(selectedClipId, previewFilterDef.id, filterDraftIntensity);
                    openEditorRightTab('effects');
                  }}
                  className="py-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 text-white text-[11px] font-semibold"
                >
                  Apply to Clip
                </button>
                <button
                  onClick={() => {
                    addFilterLayer(
                      previewFilterDef.id,
                      {
                        scope: filterTarget,
                        targetClipId: selectedClipId,
                        targetClipIds: selectedClipIds,
                      },
                      undefined,
                      filterDraftIntensity
                    );
                    openEditorRightTab('effects');
                  }}
                  className="py-1.5 rounded-lg bg-[var(--vx-surface)] border border-[var(--vx-border)] text-[11px] font-semibold"
                >
                  + Filter Track
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="text-[var(--vx-text-muted)] shrink-0">Track Target:</span>
              <select
                value={filterTarget}
                onChange={(e) => setFilterTarget(e.target.value as EffectTargetScope)}
                className="flex-1 px-2 py-1 rounded-md border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-[11px]"
              >
                <option value="selected-clip">Selected Clip</option>
                <option value="selected-video">Selected Video Track</option>
                <option value="selected-image">Selected Image Layer</option>
                <option value="selected-overlay">Selected Overlay</option>
                <option value="selected-text">Selected Text</option>
                <option value="adjustment-layer">Adjustment (Layers Below)</option>
                <option value="all-layers">All Visible Layers</option>
              </select>
            </div>

            {/* Category Bar */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {FILTER_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setFilterCat(cat)}
                  className={`px-2 py-1 rounded-md text-[10px] font-semibold whitespace-nowrap shrink-0 ${
                    filterCat === cat
                      ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white'
                      : 'bg-[var(--vx-surface-2)] text-[var(--vx-text-muted)] hover:text-[var(--vx-text)]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="text-[10px] text-[var(--vx-text-muted)] flex justify-between">
              <span>{filteredFilters.length} Studio Filters</span>
              <span>Real pixel color grading</span>
            </div>

            {/* Filters Grid */}
            <div className="grid grid-cols-2 gap-2.5">
              {filteredFilters.map((flt) => {
                const isFav = favoriteFilterIds.includes(flt.id);
                const isPreviewing = previewFilterId === flt.id;
                const isLocked = Boolean(flt.isPremium && !premiumStatus.unlocked);
                return (
                  <div
                    key={flt.id}
                    draggable={!isLocked}
                    onDragStart={(e) => {
                      if (isLocked) {
                        e.preventDefault();
                        return;
                      }
                      e.dataTransfer.setData('application/vexora-filter', flt.id);
                    }}
                    onClick={() => setPreviewFilterId(flt.id)}
                    className={`rounded-xl border p-2 flex flex-col gap-1.5 cursor-pointer transition-colors ${
                      isPreviewing
                        ? 'border-violet-500 bg-violet-500/10'
                        : 'border-[var(--vx-border)] bg-[var(--vx-surface-2)] hover:border-violet-500/40'
                    }`}
                  >
                    <div className="relative">
                      <img
                        src={getFilterThumbnailUrl(flt)}
                        alt={flt.name}
                        referrerPolicy="no-referrer"
                        className="w-full aspect-[16/10] rounded-lg object-cover bg-black border border-[var(--vx-border)]"
                      />
                      {flt.isPremium && (
                        <span
                          className={`absolute top-1 left-1 px-1.5 py-0.5 rounded text-[9px] font-extrabold inline-flex items-center gap-0.5 shadow ${
                            isLocked ? 'bg-amber-500 text-slate-950' : 'bg-emerald-600/90 text-white'
                          }`}
                        >
                          {isLocked ? <Lock className="w-2.5 h-2.5" /> : <Crown className="w-2.5 h-2.5" />}
                          <span>PRO</span>
                        </span>
                      )}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFavoriteFilter(flt.id);
                        }}
                        aria-label={`Favorite ${flt.name}`}
                        className={`absolute top-1 right-1 p-1 rounded-md bg-black/65 ${
                          isFav ? 'text-rose-400' : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        <Heart className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="text-xs font-bold truncate">{flt.name}</div>
                    <div className="text-[10px] text-rose-300">{flt.category}</div>
                    <p className="text-[10px] text-[var(--vx-text-muted)] line-clamp-2 leading-tight">{flt.description}</p>
                    <div className="grid grid-cols-2 gap-1 pt-1">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          if (!selectedClipId) {
                            notify('Select a clip first or click "+ Track" to create a Filter layer.', 'info');
                            return;
                          }
                          addFilterToClip(selectedClipId, flt.id, filterDraftIntensity);
                          openEditorRightTab('effects');
                        }}
                        className="py-1 rounded bg-gradient-to-r from-violet-600 to-blue-600 text-white text-[10px] font-semibold"
                      >
                        To Clip
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          addFilterLayer(
                            flt.id,
                            {
                              scope: filterTarget,
                              targetClipId: selectedClipId,
                              targetClipIds: selectedClipIds,
                            },
                            undefined,
                            filterDraftIntensity
                          );
                          openEditorRightTab('effects');
                        }}
                        className="py-1 rounded bg-[var(--vx-surface)] border border-[var(--vx-border)] text-[10px] font-semibold"
                      >
                        + Track
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'blend' && (
          <div className="space-y-3">
            {/* Beginner Explanation Banner */}
            <div className="p-2.5 rounded-xl border border-indigo-500/30 bg-indigo-500/10 text-[11px] leading-snug text-indigo-100">
              <strong className="text-indigo-300">What Blending Modes Do:</strong> Blending mixes colors and brightness of your selected layer (video, image, PNG, text, shape, or effect) with every layer underneath it.
            </div>

            {/* Blend Controls & Live Preview Card */}
            <div className="p-2.5 rounded-xl border border-indigo-500/40 bg-[var(--vx-surface-2)] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold flex items-center gap-1.5">
                    <Blend className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Blending Studio (26 Modes)</span>
                  </div>
                  <div className="text-[10px] text-[var(--vx-text-muted)] truncate">
                    {selectedClip ? `Target: ${selectedClip.name}` : 'Select a timeline layer to blend'}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {selectedClip && (
                    <button
                      onClick={() =>
                        updateClip(selectedClip.id, (c) => ({ ...c, blendEnabled: c.blendEnabled === false }))
                      }
                      title={selectedClip.blendEnabled === false ? 'Enable Blending' : 'Disable Blending'}
                      className={`px-2 py-1 rounded-lg border text-[10px] font-semibold inline-flex items-center gap-1 ${
                        selectedClip.blendEnabled !== false
                          ? 'border-emerald-500/50 bg-emerald-600/20 text-emerald-300'
                          : 'border-[var(--vx-border)] text-[var(--vx-text-muted)]'
                      }`}
                    >
                      <Power className="w-3 h-3" />
                      <span>{selectedClip.blendEnabled !== false ? 'On' : 'Off'}</span>
                    </button>
                  )}
                  <button
                    onClick={() => {
                      setBlendSampleCompare((v) => !v);
                      setBeforeAfterCompare((v) => !v);
                    }}
                    title="Toggle Before / After Blend Comparison"
                    className={`px-2 py-1 rounded-lg border text-[10px] font-semibold inline-flex items-center gap-1 ${
                      blendSampleCompare || beforeAfterCompare
                        ? 'border-violet-500 bg-violet-600/25 text-violet-200'
                        : 'border-[var(--vx-border)] text-[var(--vx-text-muted)]'
                    }`}
                  >
                    <Columns2 className="w-3 h-3" />
                  </button>
                  <button
                    onClick={() => {
                      setPreviewBlendMode('source-over');
                      if (selectedClip) {
                        updateClip(selectedClip.id, (c) => ({
                          ...c,
                          blendMode: 'source-over',
                          blendEnabled: true,
                          blendStrength: 1,
                          transform: { ...c.transform, opacity: 1 },
                        }));
                        notify('Reset Blend Mode, Blend Strength, and Opacity to Normal.', 'info');
                      }
                    }}
                    title="Reset Blend Mode & Opacity to Normal"
                    className="px-2 py-1 rounded-lg border border-[var(--vx-border)] text-[10px] font-semibold inline-flex items-center gap-1 hover:border-violet-500"
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {/* Live Pixel-Blended Preview */}
              <div className="relative">
                <BlendStudioPreviewCanvas
                  mode={selectedClip ? (selectedClip.blendEnabled === false ? 'source-over' : selectedClip.blendMode) : previewBlendMode}
                  opacity={selectedClip ? selectedClip.transform.opacity : 1}
                  strength={selectedClip ? selectedClip.blendStrength ?? 1 : 1}
                  beforeAfter={blendSampleCompare}
                />
                {blendSampleCompare && (
                  <>
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/70 text-[9px] font-semibold text-white">
                      Before (Normal)
                    </span>
                    <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-indigo-600/85 text-[9px] font-semibold text-white">
                      After ({BLEND_MODE_CATALOG.find((m) => m.value === (selectedClip ? selectedClip.blendMode : previewBlendMode))?.label})
                    </span>
                  </>
                )}
              </div>

              {/* Selector + Keyframable Opacity & Blend Strength */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-[var(--vx-text-muted)]">Mode:</span>
                  <select
                    value={selectedClip ? selectedClip.blendMode : previewBlendMode}
                    onChange={(e) => {
                      const nextMode = e.target.value as BlendMode;
                      setPreviewBlendMode(nextMode);
                      if (selectedClip) {
                        updateClip(selectedClip.id, (c) => ({ ...c, blendMode: nextMode, blendEnabled: true }));
                      }
                    }}
                    className="flex-1 px-2 py-1 rounded-md border border-[var(--vx-border)] bg-[var(--vx-surface)] text-xs font-semibold"
                  >
                    {BLEND_MODE_CATALOG.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label} ({m.group})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[10px] mb-0.5">
                    <span className="text-[var(--vx-text-muted)]">Layer Opacity</span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono-num text-indigo-300">
                        {Math.round((selectedClip ? selectedClip.transform.opacity : 1) * 100)}%
                      </span>
                      {selectedClip && (
                        <button
                          onClick={() => {
                            const lt = clamp(currentTime - selectedClip.startTime, 0, selectedClip.duration);
                            addOrUpdateKeyframe(selectedClip.id, 'transform.opacity', {
                              id: generateId('kf'),
                              time: lt,
                              value: selectedClip.transform.opacity,
                              easing: 'ease-in-out',
                            });
                            notify('Added Opacity keyframe.', 'success');
                          }}
                          title="Add Opacity Keyframe at Playhead"
                          className={`p-0.5 rounded ${
                            (selectedClip.keyframes['transform.opacity']?.length || 0) > 0
                              ? 'text-amber-400'
                              : 'text-[var(--vx-text-muted)] hover:text-white'
                          }`}
                        >
                          <Diamond className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round((selectedClip ? selectedClip.transform.opacity : 1) * 100)}
                    disabled={!selectedClip}
                    onChange={(e) => {
                      if (!selectedClip) return;
                      const op = Number(e.target.value) / 100;
                      setAnimatedClipProp(
                        selectedClip.id,
                        'transform.opacity',
                        op,
                        (c) => ({ ...c, transform: { ...c.transform, opacity: op } }),
                        false
                      );
                    }}
                    className="vx-slider w-full"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-[10px] mb-0.5">
                    <span className="text-[var(--vx-text-muted)]">Blend Strength</span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono-num text-indigo-300">
                        {Math.round((selectedClip ? selectedClip.blendStrength ?? 1 : 1) * 100)}%
                      </span>
                      {selectedClip && (
                        <button
                          onClick={() => {
                            const lt = clamp(currentTime - selectedClip.startTime, 0, selectedClip.duration);
                            addOrUpdateKeyframe(selectedClip.id, 'blendStrength', {
                              id: generateId('kf'),
                              time: lt,
                              value: selectedClip.blendStrength ?? 1,
                              easing: 'ease-in-out',
                            });
                            notify('Added Blend Strength keyframe.', 'success');
                          }}
                          title="Add Blend Strength Keyframe at Playhead"
                          className={`p-0.5 rounded ${
                            (selectedClip.keyframes.blendStrength?.length || 0) > 0
                              ? 'text-amber-400'
                              : 'text-[var(--vx-text-muted)] hover:text-white'
                          }`}
                        >
                          <Diamond className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round((selectedClip ? selectedClip.blendStrength ?? 1 : 1) * 100)}
                    disabled={!selectedClip}
                    onChange={(e) => {
                      if (!selectedClip) return;
                      const st = Number(e.target.value) / 100;
                      setAnimatedClipProp(selectedClip.id, 'blendStrength', st, (c) => ({ ...c, blendStrength: st }), false);
                    }}
                    className="vx-slider w-full"
                  />
                </div>

                {/* Save as Preset */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const mode = selectedClip ? selectedClip.blendMode : previewBlendMode;
                    const op = selectedClip ? selectedClip.transform.opacity : 1;
                    const str = selectedClip ? selectedClip.blendStrength ?? 1 : 1;
                    saveBlendPreset(blendPresetDraft || `${BLEND_MODE_CATALOG.find((m) => m.value === mode)?.label} Preset`, mode, op, str);
                    setBlendPresetDraft('');
                  }}
                  className="flex items-center gap-1.5 pt-1"
                >
                  <input
                    type="text"
                    value={blendPresetDraft}
                    onChange={(e) => setBlendPresetDraft(e.target.value)}
                    placeholder="Preset name..."
                    className="flex-1 min-w-0 px-2 py-1 rounded border border-[var(--vx-border)] bg-[var(--vx-surface)] text-[11px]"
                  />
                  <button
                    type="submit"
                    className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-semibold inline-flex items-center gap-1 shrink-0"
                  >
                    <Save className="w-3 h-3" />
                    <span>Save Preset</span>
                  </button>
                </form>

                {savedBlendPresets.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {savedBlendPresets.map((bp) => (
                      <div key={bp.id} className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--vx-surface)] border border-[var(--vx-border)] text-[10px]">
                        <button
                          onClick={() => {
                            setPreviewBlendMode(bp.blendMode);
                            if (selectedClip) {
                              updateClip(selectedClip.id, (c) => ({
                                ...c,
                                blendMode: bp.blendMode,
                                blendEnabled: true,
                                blendStrength: bp.blendStrength,
                                transform: { ...c.transform, opacity: bp.opacity },
                              }));
                            }
                            notify(`Applied blend preset "${bp.name}".`, 'success');
                          }}
                          className="font-semibold text-indigo-300 hover:underline"
                        >
                          {bp.name}
                        </button>
                        <button onClick={() => deleteBlendPreset(bp.id)} className="text-[var(--vx-text-muted)] hover:text-rose-400">
                          <X className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Search Bar */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--vx-text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={blendSearch}
                onChange={(e) => setBlendSearch(e.target.value)}
                placeholder="Search 26 blending modes..."
                className="w-full pl-8 pr-7 py-1.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs"
              />
              {blendSearch && (
                <button
                  onClick={() => setBlendSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--vx-text-muted)] hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Blend Mode Category Tabs */}
            <div className="flex items-center gap-1 overflow-x-auto pb-1">
              {['All', 'Favorites', 'Basic', 'Darken', 'Lighten', 'Contrast', 'Inversion', 'Component'].map((grp) => (
                <button
                  key={grp}
                  onClick={() => setBlendGroupFilter(grp)}
                  className={`px-2 py-1 rounded-md text-[10px] font-semibold whitespace-nowrap shrink-0 ${
                    blendGroupFilter === grp
                      ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white'
                      : 'bg-[var(--vx-surface-2)] text-[var(--vx-text-muted)]'
                  }`}
                >
                  {grp}
                </button>
              ))}
            </div>

            {/* All 26 Blend Modes Visual Library */}
            <div className="grid grid-cols-2 gap-2.5">
              {filteredBlendModes.map((bm) => {
                const active = selectedClip ? selectedClip.blendMode === bm.value : previewBlendMode === bm.value;
                const isFav = favoriteBlendModes.includes(bm.value);
                return (
                  <div
                    key={bm.value}
                    onClick={() => {
                      setPreviewBlendMode(bm.value);
                      if (!selectedClip) {
                        notify(`Previewing "${bm.label}". Select a timeline layer to apply it directly.`, 'info');
                        return;
                      }
                      updateClip(selectedClip.id, (c) => ({ ...c, blendMode: bm.value, blendEnabled: true }));
                      notify(`Set "${selectedClip.name}" blend mode to ${bm.label}.`, 'success');
                    }}
                    className={`rounded-xl border p-2 text-left flex flex-col gap-1.5 cursor-pointer transition-colors ${
                      active
                        ? 'border-indigo-500 bg-indigo-500/15 ring-1 ring-indigo-400/40'
                        : 'border-[var(--vx-border)] bg-[var(--vx-surface-2)] hover:border-indigo-500/40'
                    }`}
                  >
                    <div className="relative">
                      <img
                        src={getBlendModeThumbnailUrl(bm.value)}
                        alt={bm.label}
                        referrerPolicy="no-referrer"
                        className="w-full aspect-[16/10] rounded-lg object-cover border border-[var(--vx-border)]"
                      />
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFavoriteBlendMode(bm.value);
                        }}
                        title={isFav ? 'Remove from Favorites' : 'Favorite Blend Mode'}
                        className={`absolute top-1 right-1 p-1 rounded-full bg-black/60 ${
                          isFav ? 'text-rose-400' : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        <Heart className="w-3 h-3" fill={isFav ? 'currentColor' : 'none'} />
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold truncate">{bm.label}</span>
                      <span className="text-[9px] text-indigo-300 font-semibold shrink-0">{bm.group}</span>
                    </div>
                    <p className="text-[10px] text-[var(--vx-text-muted)] line-clamp-2 leading-tight">
                      {bm.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'transitions' && (
          <div className="space-y-3">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {TRANSITION_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setTransCat(cat)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                    transCat === cat
                      ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white'
                      : 'bg-[var(--vx-surface-2)] text-[var(--vx-text-muted)]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {filteredTransitions.map((tr) => {
                const isLocked = Boolean(tr.isPremium && !premiumStatus.unlocked);
                return (
                  <div
                    key={tr.id}
                    draggable={!isLocked}
                    onDragStart={(e) => {
                      if (isLocked) {
                        e.preventDefault();
                        return;
                      }
                      e.dataTransfer.setData('application/vexora-transition', tr.id);
                    }}
                    className="rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)] p-2 flex flex-col gap-1.5 cursor-grab"
                  >
                    <div className="relative">
                      <img
                        src={getTransitionThumbnailUrl(tr)}
                        alt={tr.name}
                        referrerPolicy="no-referrer"
                        className="w-full aspect-[7/4] rounded-lg object-cover bg-black border border-[var(--vx-border)]"
                      />
                      {tr.isPremium && (
                        <span
                          className={`absolute top-1 left-1 px-1.5 py-0.5 rounded text-[9px] font-extrabold inline-flex items-center gap-0.5 shadow ${
                            isLocked ? 'bg-amber-500 text-slate-950' : 'bg-emerald-600/90 text-white'
                          }`}
                        >
                          {isLocked ? <Lock className="w-2.5 h-2.5" /> : <Crown className="w-2.5 h-2.5" />}
                          <span>PRO</span>
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-bold truncate">{tr.name}</div>
                    <div className="text-[10px] text-[var(--vx-text-muted)] line-clamp-2">{tr.description}</div>
                    <div className="grid grid-cols-3 gap-1 pt-1">
                      <button
                        onClick={() => handleApplyTransition(tr.id, 'in')}
                        className="py-1 rounded bg-[var(--vx-surface)] hover:bg-violet-600 hover:text-white text-[10px] font-semibold"
                      >
                        In
                      </button>
                      <button
                        onClick={() => handleApplyTransition(tr.id, 'out')}
                        className="py-1 rounded bg-[var(--vx-surface)] hover:bg-blue-600 hover:text-white text-[10px] font-semibold"
                      >
                        Out
                      </button>
                      <button
                        onClick={() => addTransitionTrackClip(tr.id)}
                        className="py-1 rounded bg-[var(--vx-surface)] hover:bg-cyan-600 hover:text-white text-[10px] font-semibold"
                      >
                        Track
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'text' && (
          <div className="space-y-3">
            <button
              onClick={() => addProceduralClip('text', 'VEXORA TITLE')}
              className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>Add Custom Text Layer</span>
            </button>

            <div className="text-xs font-semibold text-[var(--vx-text-muted)] pt-1">Animated Text Presets</div>
            <div className="grid grid-cols-2 gap-2">
              {TEXT_ANIMATION_PRESETS.map((tp) => (
                <button
                  key={tp.anim}
                  onClick={() =>
                    addProceduralClip('text', tp.sample, undefined, {
                      textStyle: { animation: tp.anim },
                    })
                  }
                  className="p-3 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)] hover:border-violet-500 text-left space-y-1"
                >
                  <div className="text-xs font-bold">{tp.sample}</div>
                  <div className="text-[10px] text-violet-400">{tp.label}</div>
                </button>
              ))}
            </div>
            <p className="text-[11px] text-[var(--vx-text-muted)] leading-relaxed">
              Tip: Import .ttf, .otf, or .woff fonts in the Media tab to use custom typography inside any Text layer.
            </p>
          </div>
        )}

        {activeTab === 'studio3d' && (
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="text-xs font-bold">3D Objects & Spatial Rigs</div>
              <p className="text-[11px] text-[var(--vx-text-muted)]">
                Add real WebGL Three.js 3D models onto dedicated 3D tracks with XYZ depth, lighting, shadows, and Depth of Field.
              </p>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ['orb-rig', '3D Orb Rig'],
                    ['cube', '3D Cyber Cube'],
                    ['prism', '3D Prism Ring'],
                    ['rings', '3D Orbit Rings'],
                  ] as const
                ).map(([modelKey, label]) => (
                  <button
                    key={modelKey}
                    onClick={() => add3DObjectClip(modelKey, label)}
                    className="p-3 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)] hover:border-violet-500 text-xs font-semibold flex flex-col items-center gap-1.5"
                  >
                    <Box className="w-5 h-5 text-sky-400" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-[var(--vx-border)] space-y-2">
              <div className="text-xs font-bold">Standalone Mask Layers</div>
              <p className="text-[11px] text-[var(--vx-text-muted)]">
                Add dedicated mask layers onto Mask tracks or edit clip masks & Pen vertices in the Inspector.
              </p>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ['rectangle', 'Rectangle Mask'],
                    ['ellipse', 'Circle / Ellipse Mask'],
                    ['polygon', 'Polygon Mask'],
                    ['pen', 'Pen Path Mask'],
                  ] as const
                ).map(([mKey, label]) => (
                  <button
                    key={mKey}
                    onClick={() => addMaskLayerClip(mKey, label)}
                    className="p-2.5 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)] hover:border-violet-500 text-[11px] font-semibold"
                  >
                    + {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'audio' && (
          <div className="space-y-3">
            <button
              onClick={() => fileInputRef.current?.click()}
              className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-2"
            >
              <Upload className="w-4 h-4" />
              <span>Import Audio (MP3, WAV, AAC, OGG)</span>
            </button>
            {filteredAudio.length === 0 ? (
              <div className="p-6 text-center text-xs text-[var(--vx-text-muted)] border border-dashed border-[var(--vx-border)] rounded-xl">
                No audio tracks imported yet. Import MP3, WAV, M4A, or OGG files to view waveforms and mix with EQ, Echo, Reverb, and Compression.
              </div>
            ) : (
              <div className="space-y-2">
                {filteredAudio.map((a) => (
                  <div
                    key={a.id}
                    className="p-2.5 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{a.name}</div>
                      <div className="text-[10px] text-[var(--vx-text-muted)] font-mono-num">
                        {a.duration.toFixed(1)}s · {a.sampleRate || 48000} Hz
                      </div>
                    </div>
                    <button
                      onClick={() => addMediaToTimeline(a)}
                      className="px-3 py-1.5 rounded-lg bg-violet-600 text-white text-[11px] font-semibold shrink-0"
                    >
                      Add
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'beats' && <BeatEditorPanel />}

        {activeTab === 'presets' && (
          <div className="space-y-3">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {presetCategories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setPresetCat(cat)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                    presetCat === cat
                      ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white'
                      : 'bg-[var(--vx-surface-2)] text-[var(--vx-text-muted)]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              {filteredPresets.map((prs) => (
                <div
                  key={prs.id}
                  className="p-3 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)] space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs font-bold truncate">{prs.name}</span>
                      {prs.isPremium && (
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold shrink-0 ${
                            premiumStatus.unlocked ? 'bg-emerald-600/80 text-white' : 'bg-amber-500 text-slate-950'
                          }`}
                        >
                          PRO
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-violet-400 font-semibold shrink-0">{prs.category}</span>
                  </div>
                  <p className="text-[11px] text-[var(--vx-text-muted)]">{prs.description}</p>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[10px] text-[var(--vx-text-muted)] font-mono-num">
                      {prs.effects.length} stacked effects
                    </span>
                    <div className="flex gap-1.5">
                      {!prs.isBuiltIn && (
                        <button
                          onClick={() =>
                            askConfirm({
                              title: 'Delete Custom Preset?',
                              message: `Remove "${prs.name}" from saved presets?`,
                              destructive: true,
                              onConfirm: () => deleteCustomPreset(prs.id),
                            })
                          }
                          className="p-1.5 rounded hover:bg-rose-500/20 text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        onClick={() => {
                          if (!selectedClipId) {
                            notify('Select a clip on the timeline to apply this preset.', 'info');
                            return;
                          }
                          applyPresetToClip(selectedClipId, prs);
                        }}
                        className="px-3 py-1 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 text-white text-[11px] font-semibold"
                      >
                        Apply Preset
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'templates' && (
          <div className="space-y-2.5">
            {PROJECT_TEMPLATES.map((tpl) => (
              <div
                key={tpl.id}
                className="p-3 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)] space-y-2"
              >
                <div className="text-xs font-bold">{tpl.name}</div>
                <p className="text-[11px] text-[var(--vx-text-muted)]">{tpl.description}</p>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono-num text-[var(--vx-text-muted)]">
                    {tpl.resolution} · {tpl.fps} fps
                  </span>
                  <button
                    onClick={() =>
                      askConfirm({
                        title: 'Load Template Composition?',
                        message: `Opening "${tpl.name}" creates a new template composition. Save your current project first if needed.`,
                        confirmLabel: 'Open Template',
                        onConfirm: () => openExistingProject(tpl.build()),
                      })
                    }
                    className="px-3 py-1 rounded-lg bg-violet-600 text-white text-[11px] font-semibold"
                  >
                    Load
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
