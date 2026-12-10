import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Columns2,
  Eye,
  Layers,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import {
  EFFECT_CATALOG,
  EFFECT_CATEGORIES,
  createEffectDefaultParams,
  matchesEffectCategory,
} from '../effects/effectRegistry';
import { getEffectThumbnailUrl, renderEffectPreviewCanvas } from '../effects/thumbnailGenerator';
import { useVexora } from '../state/useVexoraStore';
import { EffectDefinition, EffectTargetScope } from '../types/vexora';

export type EffectsLayoutMode = 'compact' | 'expanded' | 'fullscreen';

export interface EffectsBrowserProps {
  compact?: boolean;
  layoutMode?: EffectsLayoutMode;
  onChangeLayoutMode?: (mode: EffectsLayoutMode) => void;
  onCloseEffects?: () => void;
  onApplyEffect?: (
    def: EffectDefinition,
    customParams?: Record<string, number | boolean | string>
  ) => void;
}

const PRIORITY_CATEGORIES = [
  'FREE EFFECTS',
  'All Effects',
  'Favorites',
  'BLUR',
  'COLOR',
  'DISTORTION',
  'GLITCH',
  'LIGHTING',
  'MOTION',
];

const ORDERED_CATEGORIES: string[] = [
  ...PRIORITY_CATEGORIES,
  ...EFFECT_CATEGORIES.filter((c) => !PRIORITY_CATEGORIES.includes(c)),
];

const AnimatedEffectThumbnail: React.FC<{
  def: EffectDefinition;
  hd?: boolean;
}> = ({ def, hd = false }) => {
  const [hovered, setHovered] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const w = hd ? 320 : 160;
  const h = hd ? 200 : 96;
  const staticUrl = useMemo(() => getEffectThumbnailUrl(def, hd ? 'hd' : 'sm'), [def, hd]);

  useEffect(() => {
    if (!hovered || !def.animatedPreview || !canvasRef.current) return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = (now - start) / 1000;
      const preview = renderEffectPreviewCanvas(def, elapsed, w, h);
      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(preview, 0, 0);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [hovered, def, w, h]);

  return (
    <div
      className={`relative w-full ${hd ? 'aspect-[16/10]' : 'aspect-[5/3]'} rounded-lg overflow-hidden bg-[#0b0b12] border border-[var(--vx-border)]`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {hovered && def.animatedPreview ? (
        <canvas ref={canvasRef} width={w} height={h} className="w-full h-full object-cover" />
      ) : staticUrl ? (
        <img
          src={staticUrl}
          alt={`${def.name} visual preview`}
          referrerPolicy="no-referrer"
          loading="lazy"
          className="w-full h-full object-cover"
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center text-xs text-[var(--vx-text-muted)]">
          {def.name}
        </div>
      )}
    </div>
  );
};

const InspectorLiveCanvas: React.FC<{
  def: EffectDefinition;
  params: Record<string, number | boolean | string>;
}> = ({ def, params }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const paramsRef = useRef(params);
  paramsRef.current = params;

  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const renderFrame = (elapsed: number) => {
      const out = renderEffectPreviewCanvas(def, elapsed, 420, 252, paramsRef.current);
      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, 420, 252);
        ctx.drawImage(out, 0, 0);
      }
    };

    renderFrame(0.75);

    if (!def.animatedPreview) return;

    const tick = (now: number) => {
      const elapsed = (now - start) / 1000;
      renderFrame(elapsed);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [def, params]);

  return (
    <canvas
      ref={canvasRef}
      width={420}
      height={252}
      className="w-full aspect-[5/3] rounded-xl border border-[var(--vx-border)] bg-[#07070c] object-cover"
    />
  );
};

const EffectLivePreviewModal: React.FC<{
  def: EffectDefinition;
  params?: Record<string, number | boolean | string>;
  onClose: () => void;
  onApplyClip: () => void;
  onAddLayer?: () => void;
}> = ({ def, params, onClose, onApplyClip, onAddLayer }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = (now - start) / 1000;
      const out = renderEffectPreviewCanvas(def, elapsed, 420, 252, params);
      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, 420, 252);
        ctx.drawImage(out, 0, 0);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [def, params]);

  return (
    <div className="fixed inset-0 z-[115] flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-[var(--vx-border)] bg-[var(--vx-surface)] text-[var(--vx-text)] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--vx-border)]">
          <div>
            <h3 className="font-display text-sm font-bold">{def.name} — Live Preview</h3>
            <span className="text-[11px] text-violet-400">{def.category} · Free Studio Effect</span>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[var(--vx-surface-2)]"
            aria-label="Close Preview"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 space-y-3">
          <canvas
            ref={canvasRef}
            width={420}
            height={252}
            className="w-full aspect-[5/3] rounded-xl border border-[var(--vx-border)] bg-black"
          />
          <p className="text-xs text-[var(--vx-text-muted)] leading-relaxed">{def.description}</p>
          <div className="text-[11px] text-[var(--vx-text-muted)]">
            Adjustable Parameters:{' '}
            <strong className="text-[var(--vx-text)]">
              {def.params.map((p) => p.label).join(', ')}
            </strong>
          </div>
          <div className="flex gap-2 pt-1">
            <button
              onClick={() => {
                onApplyClip();
                onClose();
              }}
              className="flex-1 min-h-[38px] px-3 py-2 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 text-white text-xs font-semibold"
            >
              Apply Effect
            </button>
            {onAddLayer && (
              <button
                onClick={() => {
                  onAddLayer();
                  onClose();
                }}
                className="flex-1 min-h-[38px] px-3 py-2 rounded-lg border border-violet-500/50 bg-violet-500/15 text-violet-300 text-xs font-semibold"
              >
                + Effect Track
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const EffectsBrowser: React.FC<EffectsBrowserProps> = ({
  compact = false,
  layoutMode,
  onChangeLayoutMode,
  onCloseEffects,
  onApplyEffect,
}) => {
  const {
    project,
    currentTime,
    settings,
    toggleFavoriteEffect,
    selectedClipId,
    selectedClipIds,
    setSelectedClipId,
    addEffectToClip,
    addEffectLayer,
    openEditorRightTab,
    notify,
  } = useVexora();

  const resolvedMode: EffectsLayoutMode = layoutMode || (compact ? 'compact' : 'expanded');
  const isCompact = resolvedMode === 'compact';
  const isFullscreen = resolvedMode === 'fullscreen';

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>('FREE EFFECTS');
  const [sortMode, setSortMode] = useState<'default' | 'alpha' | 'recent'>('default');
  const [targetScope, setTargetScope] = useState<EffectTargetScope>('selected-clip');
  const [previewDef, setPreviewDef] = useState<EffectDefinition | null>(null);
  const [selectedEffectId, setSelectedEffectId] = useState<string>(EFFECT_CATALOG[0]?.id || '');
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(true);
  const [draftParamsByEffect, setDraftParamsByEffect] = useState<
    Record<string, Record<string, number | boolean | string>>
  >({});

  const gridScrollRef = useRef<HTMLDivElement | null>(null);
  const inspectorScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (gridScrollRef.current) {
      gridScrollRef.current.scrollTop = 0;
    }
  }, [category, search, sortMode]);

  useEffect(() => {
    if (inspectorScrollRef.current) {
      inspectorScrollRef.current.scrollTop = 0;
    }
  }, [selectedEffectId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = EFFECT_CATALOG.filter((eff) => {
      if (category === 'Favorites') {
        if (!settings.favorites.includes(eff.id)) return false;
      } else if (!matchesEffectCategory(eff, category)) {
        return false;
      }
      if (!q) return true;
      return (
        eff.name.toLowerCase().includes(q) ||
        eff.description.toLowerCase().includes(q) ||
        eff.category.toLowerCase().includes(q)
      );
    });

    if (sortMode === 'alpha') {
      list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortMode === 'recent') {
      const order = new Map(settings.recentEffects.map((id, idx) => [id, idx]));
      list = [...list].sort((a, b) => {
        const ia = order.has(a.id) ? order.get(a.id)! : 9999;
        const ib = order.has(b.id) ? order.get(b.id)! : 9999;
        return ia - ib;
      });
    }
    return list;
  }, [search, category, sortMode, settings.favorites, settings.recentEffects]);

  const selectedDef = useMemo(() => {
    return (
      filtered.find((e) => e.id === selectedEffectId) ||
      EFFECT_CATALOG.find((e) => e.id === selectedEffectId) ||
      filtered[0] ||
      EFFECT_CATALOG[0] ||
      null
    );
  }, [filtered, selectedEffectId]);

  const getDraftParams = (def: EffectDefinition): Record<string, number | boolean | string> => {
    return draftParamsByEffect[def.id] || createEffectDefaultParams(def);
  };

  const updateDraftParam = (
    def: EffectDefinition,
    key: string,
    value: number | boolean | string
  ) => {
    setDraftParamsByEffect((prev) => ({
      ...prev,
      [def.id]: {
        ...(prev[def.id] || createEffectDefaultParams(def)),
        [key]: value,
      },
    }));
  };

  const resetDraftParams = (def: EffectDefinition) => {
    setDraftParamsByEffect((prev) => ({
      ...prev,
      [def.id]: createEffectDefaultParams(def),
    }));
  };

  const resolveTargetClipId = (): string | null => {
    if (selectedClipId) return selectedClipId;
    if (!project) return null;
    const atPlayhead = project.clips.find(
      (c) =>
        !c.hidden &&
        c.kind !== 'audio' &&
        currentTime >= c.startTime &&
        currentTime <= c.startTime + c.duration
    );
    if (atPlayhead) return atPlayhead.id;
    const firstVisual = project.clips.find((c) => !c.hidden && c.kind !== 'audio');
    return firstVisual ? firstVisual.id : null;
  };

  const handleApplyToClip = (def: EffectDefinition) => {
    const customParams = draftParamsByEffect[def.id];
    if (onApplyEffect) {
      onApplyEffect(def, customParams);
      return;
    }
    const targetId = resolveTargetClipId();
    if (!targetId) {
      notify(
        'No visual clip found on the timeline. Add media or click "+ Track" to create an Effect layer.',
        'info'
      );
      return;
    }
    if (!selectedClipId) {
      setSelectedClipId(targetId);
    }
    addEffectToClip(targetId, def.id, customParams);
    if (isCompact) openEditorRightTab('effects');
    notify(`Applied ${def.name} to clip.`, 'success');
  };

  const handleAddEffectTrack = (def: EffectDefinition) => {
    const customParams = draftParamsByEffect[def.id];
    if (onApplyEffect) {
      onApplyEffect(def, customParams);
      return;
    }
    addEffectLayer(
      def.id,
      {
        scope: targetScope,
        targetClipId: selectedClipId,
        targetClipIds: selectedClipIds,
      },
      undefined,
      customParams
    );
    if (isCompact) openEditorRightTab('effects');
  };

  const selectedParams = selectedDef ? getDraftParams(selectedDef) : {};
  const isSelectedFav = selectedDef ? settings.favorites.includes(selectedDef.id) : false;

  return (
    <div className="flex-1 min-h-0 h-full w-full flex flex-col overflow-hidden bg-[var(--vx-bg)] text-[var(--vx-text)]">
      {previewDef && (
        <EffectLivePreviewModal
          def={previewDef}
          params={draftParamsByEffect[previewDef.id]}
          onClose={() => setPreviewDef(null)}
          onApplyClip={() => handleApplyToClip(previewDef)}
          onAddLayer={onApplyEffect ? undefined : () => handleAddEffectTrack(previewDef)}
        />
      )}

      {/* Top Workspace Header & Search Toolbar */}
      <div
        className={`shrink-0 border-b border-[var(--vx-border)] bg-[var(--vx-surface)] ${
          isCompact ? 'px-3 py-2.5 space-y-2' : 'px-5 py-3.5 space-y-3'
        }`}
      >
        {/* Studio Header Strip */}
        {isCompact ? (
          onChangeLayoutMode && (
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[var(--vx-text)] truncate">
                Effects Studio · <span className="tabular-nums text-[var(--vx-text-muted)]">{filtered.length}</span>
              </div>
              <button
                type="button"
                onClick={() => onChangeLayoutMode('expanded')}
                className="px-2.5 py-1 rounded-md border border-violet-500/40 bg-violet-600/15 hover:bg-violet-600/25 text-violet-300 text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
                title="Expand Effects Workspace (70% Width)"
              >
                <Maximize2 className="w-3 h-3" />
                <span>Expand</span>
              </button>
            </div>
          )
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex items-baseline gap-3">
              <h2 className="font-display text-base sm:text-lg font-bold tracking-tight text-[var(--vx-text)]">
                Effects Studio
              </h2>
              <span className="text-xs text-[var(--vx-text-muted)] tabular-nums">
                {filtered.length} of {EFFECT_CATALOG.length} effects · Free Studio Library
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {!onApplyEffect && (
                <button
                  type="button"
                  onClick={() => setInspectorOpen((v) => !v)}
                  className={`min-h-[32px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                    inspectorOpen
                      ? 'border-violet-500/50 bg-violet-600/15 text-violet-300'
                      : 'border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-[var(--vx-text-muted)] hover:text-[var(--vx-text)]'
                  }`}
                  title={inspectorOpen ? 'Hide Effect Inspector' : 'Show Effect Inspector'}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Inspector</span>
                </button>
              )}

              {onChangeLayoutMode && (
                <>
                  <button
                    type="button"
                    onClick={() => onChangeLayoutMode('compact')}
                    className="min-h-[32px] px-2.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] hover:border-violet-500/50 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                    title="Collapse to compact sidebar"
                  >
                    <PanelLeftClose className="w-3.5 h-3.5" />
                    <span className="hidden md:inline">Collapse</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeLayoutMode(isFullscreen ? 'expanded' : 'fullscreen')
                    }
                    className={`min-h-[32px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                      isFullscreen
                        ? 'border-violet-500 bg-violet-600 text-white'
                        : 'border-[var(--vx-border)] bg-[var(--vx-surface-2)] hover:border-violet-500/50'
                    }`}
                    title={isFullscreen ? 'Exit Full Screen (Esc)' : 'Expand to Full Screen'}
                  >
                    {isFullscreen ? (
                      <>
                        <Columns2 className="w-3.5 h-3.5" />
                        <span>Exit Full Screen</span>
                      </>
                    ) : (
                      <>
                        <Maximize2 className="w-3.5 h-3.5" />
                        <span>Full Screen</span>
                      </>
                    )}
                  </button>
                </>
              )}

              {onCloseEffects && (
                <button
                  type="button"
                  onClick={onCloseEffects}
                  aria-label="Close Effects Workspace"
                  title="Close Effects Workspace"
                  className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] hover:border-rose-500/50 text-[var(--vx-text-muted)] hover:text-[var(--vx-text)] transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Search Bar + Sort + Target Scope */}
        <div className={`flex flex-wrap items-center gap-2.5 ${isCompact ? '' : 'pt-0.5'}`}>
          <div className="relative flex-1 min-w-[200px]">
            <Search
              className={`${
                isCompact ? 'w-3.5 h-3.5 left-2.5' : 'w-4 h-4 left-3.5'
              } text-[var(--vx-text-muted)] absolute top-1/2 -translate-y-1/2 pointer-events-none`}
            />
            <input
              data-tutorial-target="effects-search-input"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${EFFECT_CATALOG.length}+ effects by name, category, or style...`}
              className={`w-full rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)] focus:outline-none focus:ring-1 focus:ring-violet-500 ${
                isCompact
                  ? 'pl-8 pr-7 py-2 text-xs'
                  : 'h-11 pl-10 pr-9 text-sm font-medium'
              }`}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear effects search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded hover:bg-[var(--vx-surface-3)] text-[var(--vx-text-muted)] hover:text-[var(--vx-text)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <select
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as 'default' | 'alpha' | 'recent')}
            aria-label="Sort effects"
            className={`rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)] shrink-0 ${
              isCompact ? 'px-2.5 py-2 text-xs' : 'h-11 px-3.5 text-xs font-medium'
            }`}
          >
            <option value="default">Sort: Featured</option>
            <option value="alpha">Sort: A–Z</option>
            <option value="recent">Sort: Recent</option>
          </select>

          {!onApplyEffect && (
            <div
              className={`flex items-center gap-2 ${
                isCompact ? 'w-full text-[11px]' : 'shrink-0'
              }`}
            >
              <span className="text-[11px] text-[var(--vx-text-muted)] whitespace-nowrap shrink-0">
                Track Target:
              </span>
              <select
                data-tutorial-target="effects-target-select"
                value={targetScope}
                onChange={(e) => setTargetScope(e.target.value as EffectTargetScope)}
                aria-label="Effect Layer Target"
                className={`rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)] ${
                  isCompact
                    ? 'flex-1 px-2 py-1.5 text-[11px]'
                    : 'h-11 px-3 text-xs font-medium min-w-[175px]'
                }`}
              >
                <option value="selected-clip">Selected Clip</option>
                <option value="selected-video">Selected Video Track</option>
                <option value="selected-image">Selected Image Layer</option>
                <option value="selected-overlay">Selected Overlay</option>
                <option value="selected-text">Selected Text Layer</option>
                <option value="selected-multi">Multiple Selected Layers</option>
                <option value="adjustment-layer">Adjustment (Layers Below)</option>
                <option value="all-layers">All Visible Layers</option>
              </select>
            </div>
          )}
        </div>

        {/* Horizontal Category Tab Strip */}
        <div
          data-tutorial-target="effects-category-bar"
          className="flex items-center gap-1.5 overflow-x-auto overflow-y-hidden touch-pan-x pb-1"
        >
          {ORDERED_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-lg font-semibold whitespace-nowrap shrink-0 transition-colors ${
                isCompact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3.5 py-2 text-xs'
              } ${
                category === cat
                  ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white'
                  : 'bg-[var(--vx-surface-2)] text-[var(--vx-text-muted)] hover:text-[var(--vx-text)] hover:bg-[var(--vx-surface-3)]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split Workspace: Scrollable Card Grid + Large Selected Effect Inspector */}
      <div className="flex-1 min-h-0 h-full flex overflow-hidden">
        {/* Scrollable Effect Cards Library */}
        <div
          ref={gridScrollRef}
          tabIndex={0}
          onWheel={(e) => e.stopPropagation()}
          className={`flex-1 min-w-0 min-h-0 h-full vx-scroll-panel focus:outline-none ${
            isCompact ? 'p-3' : isFullscreen ? 'p-6' : 'p-5'
          }`}
        >
          <div className="@container w-full pb-8">
            {filtered.length === 0 ? (
              <div className="py-16 text-center space-y-2">
                <p className="text-sm font-medium text-[var(--vx-text)]">
                  No effects match &ldquo;{search}&rdquo;
                </p>
                <p className="text-xs text-[var(--vx-text-muted)]">
                  Try another keyword or switch back to FREE EFFECTS.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setCategory('FREE EFFECTS');
                  }}
                  className="mt-2 px-4 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] hover:border-violet-500 text-xs font-semibold"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <div
                className={`grid ${
                  isCompact
                    ? 'grid-cols-2 gap-2.5'
                    : isFullscreen
                    ? 'grid-cols-1 @[380px]:grid-cols-2 @[640px]:grid-cols-3 @[960px]:grid-cols-4 gap-5'
                    : 'grid-cols-1 @[360px]:grid-cols-2 @[580px]:grid-cols-3 @[920px]:grid-cols-4 gap-4'
                }`}
              >
                {filtered.map((def, idx) => {
                  const isFav = settings.favorites.includes(def.id);
                  const isSelected = selectedDef?.id === def.id && !isCompact;
                  return (
                    <div
                      key={def.id}
                      draggable={!onApplyEffect}
                      onDragStart={(e) => {
                        e.dataTransfer.setData('application/vexora-effect', def.id);
                      }}
                      onClick={() => setSelectedEffectId(def.id)}
                      data-tutorial-target={idx === 0 ? 'effect-card-first' : undefined}
                      className={`group touch-pan-y flex flex-col rounded-xl border transition-colors cursor-pointer ${
                        isCompact ? 'p-2.5' : 'p-3.5'
                      } ${
                      isSelected
                        ? 'border-violet-500 ring-1 ring-violet-500/40 bg-[var(--vx-surface-2)]'
                        : 'border-[var(--vx-border)] bg-[var(--vx-surface)] hover:border-violet-500/50'
                    }`}
                  >
                    <div className="relative">
                      <AnimatedEffectThumbnail def={def} hd={!isCompact} />
                      {!isCompact && (
                        <div className="absolute top-2 right-2 flex items-center gap-1 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                          <button
                            type="button"
                            data-tutorial-target={idx === 0 ? 'effect-preview-btn' : undefined}
                            onClick={(e) => {
                              e.stopPropagation();
                              setPreviewDef(def);
                            }}
                            title={`Fullscreen Preview: ${def.name}`}
                            aria-label={`Preview ${def.name}`}
                            className="p-1.5 rounded-lg bg-black/70 text-white hover:bg-violet-600 transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleFavoriteEffect(def.id);
                            }}
                            aria-label={
                              isFav
                                ? `Remove ${def.name} from favorites`
                                : `Favorite ${def.name}`
                            }
                            className={`p-1.5 rounded-lg bg-black/70 transition-colors ${
                              isFav ? 'text-amber-400' : 'text-white hover:text-amber-300'
                            }`}
                          >
                            <Star className="w-3.5 h-3.5" fill={isFav ? 'currentColor' : 'none'} />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className={`${isCompact ? 'mt-2' : 'mt-3'} flex items-start justify-between gap-2`}>
                      <div className="min-w-0">
                        <div
                          className={`${
                            isCompact ? 'text-xs' : 'text-sm'
                          } font-semibold text-[var(--vx-text)] truncate`}
                        >
                          {def.name}
                        </div>
                        <div className="text-[11px] text-[var(--vx-text-muted)] truncate tabular-nums">
                          {def.category} · {def.params.length} settings
                        </div>
                      </div>
                      {isCompact && (
                        <div className="flex items-center shrink-0">
                          <button
                            type="button"
                            data-tutorial-target={idx === 0 ? 'effect-preview-btn' : undefined}
                            onClick={(e) => {
                              e.stopPropagation();
                              setPreviewDef(def);
                            }}
                            title={`Preview ${def.name}`}
                            aria-label={`Preview ${def.name}`}
                            className="p-1 rounded hover:bg-[var(--vx-surface-2)] text-[var(--vx-text-muted)] hover:text-violet-400"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleFavoriteEffect(def.id);
                            }}
                            aria-label={
                              isFav
                                ? `Remove ${def.name} from favorites`
                                : `Favorite ${def.name}`
                            }
                            className={`p-1 rounded hover:bg-[var(--vx-surface-2)] ${
                              isFav ? 'text-amber-400' : 'text-[var(--vx-text-muted)]'
                            }`}
                          >
                            <Star className="w-3.5 h-3.5" fill={isFav ? 'currentColor' : 'none'} />
                          </button>
                        </div>
                      )}
                    </div>

                    {!isCompact && (
                      <p className="mt-1.5 text-xs text-[var(--vx-text-muted)] line-clamp-2 leading-relaxed flex-1">
                        {def.description}
                      </p>
                    )}

                    {onApplyEffect ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleApplyToClip(def);
                        }}
                        className="mt-3 w-full min-h-[36px] px-3 py-1.5 rounded-lg bg-[var(--vx-surface-2)] hover:bg-gradient-to-r hover:from-violet-600 hover:to-blue-600 hover:text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Apply</span>
                      </button>
                    ) : (
                      <div className={`mt-3 flex items-center gap-1.5 ${isCompact ? '' : 'pt-0.5'}`}>
                        <button
                          type="button"
                          data-tutorial-target={idx === 0 ? 'effect-apply-clip-btn' : undefined}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedEffectId(def.id);
                            handleApplyToClip(def);
                          }}
                          className={`flex-1 px-2.5 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 hover:opacity-95 text-white font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap ${
                            isCompact ? 'min-h-[32px] text-[10px]' : 'min-h-[36px] text-xs'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5 shrink-0" />
                          <span>APPLY</span>
                        </button>
                        <button
                          type="button"
                          data-tutorial-target={idx === 0 ? 'effect-add-layer-btn' : undefined}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedEffectId(def.id);
                            handleAddEffectTrack(def);
                          }}
                          title="Add as independent Effect Track layer"
                          className={`px-2.5 rounded-lg bg-[var(--vx-surface-2)] hover:bg-violet-600/20 border border-[var(--vx-border)] font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                            isCompact ? 'min-h-[32px] text-[10px]' : 'min-h-[36px] text-xs'
                          }`}
                        >
                          <Layers className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                          <span>Track</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          </div>
        </div>

        {/* Large Selected Effect Inspector Pane */}
        {!isCompact && inspectorOpen && selectedDef && (
          <aside className="hidden sm:flex sm:w-[260px] md:w-[290px] lg:w-[320px] xl:w-[370px] shrink-0 h-full min-h-0 border-l border-[var(--vx-border)] bg-[var(--vx-surface)] flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--vx-border)] flex items-start justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3 className="font-display text-sm font-bold text-[var(--vx-text)] truncate">
                  {selectedDef.name}
                </h3>
                <div className="text-[11px] text-[var(--vx-text-muted)] truncate">
                  {selectedDef.category} · {selectedDef.params.length} parameters
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => toggleFavoriteEffect(selectedDef.id)}
                  title={isSelectedFav ? 'Remove from Favorites' : 'Save to Favorites'}
                  className={`p-1.5 rounded-lg border border-[var(--vx-border)] hover:bg-[var(--vx-surface-2)] ${
                    isSelectedFav ? 'text-amber-400' : 'text-[var(--vx-text-muted)]'
                  }`}
                >
                  <Star className="w-3.5 h-3.5" fill={isSelectedFav ? 'currentColor' : 'none'} />
                </button>
                <button
                  type="button"
                  onClick={() => resetDraftParams(selectedDef)}
                  title="Reset parameters to defaults"
                  className="px-2 py-1.5 rounded-lg border border-[var(--vx-border)] hover:border-violet-500/50 bg-[var(--vx-surface-2)] text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            <div
              ref={inspectorScrollRef}
              onWheel={(e) => e.stopPropagation()}
              className="flex-1 min-h-0 vx-scroll-panel p-4 pb-8 space-y-4"
            >
              <InspectorLiveCanvas def={selectedDef} params={selectedParams} />

              <p className="text-xs text-[var(--vx-text-muted)] leading-relaxed">
                {selectedDef.description}
              </p>

              <div className="space-y-3 pt-1 border-t border-[var(--vx-border)]">
                <div className="text-xs font-semibold text-[var(--vx-text)]">
                  Live Effect Settings
                </div>
                {selectedDef.params.map((p) => {
                  const val = selectedParams[p.key] ?? p.defaultValue;
                  if (p.type === 'number') {
                    const num = typeof val === 'number' ? val : Number(p.defaultValue) || 0;
                    return (
                      <div key={p.key} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-[var(--vx-text)] font-medium truncate" title={p.tooltip}>
                            {p.label}
                          </span>
                          <span className="font-mono-num tabular-nums text-violet-400 shrink-0">
                            {Number.isInteger(num) ? num : num.toFixed(2)}
                            {p.unit || ''}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={p.min ?? 0}
                          max={p.max ?? 100}
                          step={p.step ?? 1}
                          value={num}
                          onChange={(e) =>
                            updateDraftParam(selectedDef, p.key, Number(e.target.value))
                          }
                          className="vx-slider w-full"
                        />
                        <div className="text-[10px] text-[var(--vx-text-muted)] leading-snug">
                          {p.tooltip}
                        </div>
                      </div>
                    );
                  }

                  if (p.type === 'boolean') {
                    const checked = Boolean(val);
                    return (
                      <div
                        key={p.key}
                        className="flex items-center justify-between gap-3 py-1"
                        title={p.tooltip}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[var(--vx-text)]">{p.label}</div>
                          <div className="text-[10px] text-[var(--vx-text-muted)] truncate">
                            {p.tooltip}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => updateDraftParam(selectedDef, p.key, !checked)}
                          className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-colors shrink-0 ${
                            checked
                              ? 'border-violet-500 bg-violet-600 text-white'
                              : 'border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-[var(--vx-text-muted)]'
                          }`}
                        >
                          {checked ? 'On' : 'Off'}
                        </button>
                      </div>
                    );
                  }

                  if (p.type === 'select' && p.options) {
                    return (
                      <div key={p.key} className="space-y-1">
                        <label className="block text-xs font-medium text-[var(--vx-text)]">
                          {p.label}
                        </label>
                        <select
                          value={String(val)}
                          onChange={(e) => updateDraftParam(selectedDef, p.key, e.target.value)}
                          className="w-full px-2.5 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs"
                        >
                          {p.options.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                        <div className="text-[10px] text-[var(--vx-text-muted)]">{p.tooltip}</div>
                      </div>
                    );
                  }

                  if (p.type === 'color') {
                    return (
                      <div key={p.key} className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[var(--vx-text)]">{p.label}</div>
                          <div className="text-[10px] text-[var(--vx-text-muted)] truncate">
                            {p.tooltip}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono-num text-[11px] text-[var(--vx-text-muted)]">
                            {String(val)}
                          </span>
                          <input
                            type="color"
                            value={String(val)}
                            onChange={(e) => updateDraftParam(selectedDef, p.key, e.target.value)}
                            className="w-8 h-8 rounded cursor-pointer border border-[var(--vx-border)] bg-transparent"
                          />
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={p.key}
                      className="p-2.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-[11px] text-[var(--vx-text-muted)]"
                    >
                      <div className="font-medium text-[var(--vx-text)]">{p.label}</div>
                      <div className="mt-0.5 leading-snug">{p.tooltip}</div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="p-4 border-t border-[var(--vx-border)] bg-[var(--vx-surface)] shrink-0 space-y-2">
              <button
                type="button"
                onClick={() => handleApplyToClip(selectedDef)}
                className="w-full min-h-[40px] px-4 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 hover:opacity-95 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 shadow-lg shadow-violet-600/20"
              >
                <Check className="w-4 h-4" />
                <span>{onApplyEffect ? 'Apply Effect in Studio' : 'Apply to Clip'}</span>
              </button>
              {!onApplyEffect && (
                <button
                  type="button"
                  onClick={() => handleAddEffectTrack(selectedDef)}
                  className="w-full min-h-[36px] px-3 py-1.5 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)] hover:border-violet-500/50 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Layers className="w-3.5 h-3.5 text-violet-400" />
                  <span>+ Add as Separate Effect Track</span>
                </button>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
