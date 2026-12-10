import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Crown, Eye, Layers, Lock, Plus, Search, Sparkles, Star, X } from 'lucide-react';
import { EFFECT_CATALOG, EFFECT_CATEGORIES } from '../effects/effectRegistry';
import { getEffectThumbnailUrl, renderEffectPreviewCanvas } from '../effects/thumbnailGenerator';
import { useVexora } from '../state/useVexoraStore';
import { EffectDefinition, EffectTargetScope } from '../types/vexora';

const AnimatedEffectThumbnail: React.FC<{ def: EffectDefinition }> = ({ def }) => {
  const [hovered, setHovered] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const staticUrl = useMemo(() => getEffectThumbnailUrl(def), [def]);

  useEffect(() => {
    if (!hovered || !def.animatedPreview || !canvasRef.current) return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = (now - start) / 1000;
      const preview = renderEffectPreviewCanvas(def, elapsed, 160, 96);
      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, 160, 96);
        ctx.drawImage(preview, 0, 0);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [hovered, def]);

  return (
    <div
      className="relative w-full aspect-[5/3] rounded-lg overflow-hidden bg-[#0b0b12] border border-[var(--vx-border)]"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {hovered && def.animatedPreview ? (
        <canvas ref={canvasRef} width={160} height={96} className="w-full h-full object-cover" />
      ) : staticUrl ? (
        <img
          src={staticUrl}
          alt={`${def.name} visual preview`}
          referrerPolicy="no-referrer"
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

const EffectLivePreviewModal: React.FC<{
  def: EffectDefinition;
  onClose: () => void;
  onApplyClip: () => void;
  onAddLayer?: () => void;
}> = ({ def, onClose, onApplyClip, onAddLayer }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = (now - start) / 1000;
      const out = renderEffectPreviewCanvas(def, elapsed, 420, 252);
      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, 420, 252);
        ctx.drawImage(out, 0, 0);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [def]);

  return (
    <div className="fixed inset-0 z-[115] flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-md rounded-2xl border border-[var(--vx-border)] bg-[var(--vx-surface)] text-[var(--vx-text)] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--vx-border)]">
          <div>
            <h3 className="font-display text-sm font-bold">{def.name} — Live Preview</h3>
            <span className="text-[11px] text-violet-400">{def.category}</span>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-[var(--vx-surface-2)]" aria-label="Close Preview">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 space-y-3">
          <canvas ref={canvasRef} width={420} height={252} className="w-full aspect-[5/3] rounded-xl border border-[var(--vx-border)] bg-black" />
          <p className="text-xs text-[var(--vx-text-muted)] leading-relaxed">{def.description}</p>
          <div className="text-[11px] text-[var(--vx-text-muted)]">
            Adjustable Parameters: <strong className="text-[var(--vx-text)]">{def.params.map((p) => p.label).join(', ')}</strong>
          </div>
          <div className="flex gap-2 pt-1">
            <button
              onClick={() => {
                onApplyClip();
                onClose();
              }}
              className="flex-1 min-h-[38px] px-3 py-2 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 text-white text-xs font-semibold"
            >
              Apply to Clip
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

export const EffectsBrowser: React.FC<{
  compact?: boolean;
  onApplyEffect?: (def: EffectDefinition) => void;
}> = ({ compact = false, onApplyEffect }) => {
  const {
    settings,
    toggleFavoriteEffect,
    selectedClipId,
    selectedClipIds,
    addEffectToClip,
    addEffectLayer,
    openEditorRightTab,
    notify,
    premiumStatus,
  } = useVexora();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>('All Effects');
  const [sortMode, setSortMode] = useState<'default' | 'alpha' | 'recent'>('default');
  const [targetScope, setTargetScope] = useState<EffectTargetScope>('selected-clip');
  const [previewDef, setPreviewDef] = useState<EffectDefinition | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = EFFECT_CATALOG.filter((eff) => {
      if (category === 'Favorites') {
        if (!settings.favorites.includes(eff.id)) return false;
      } else if (category === 'Free Effects') {
        if (eff.isPremium) return false;
      } else if (
        category === 'Free Studio FX' ||
        category === 'After Effects Style' ||
        category === 'CapCut Style' ||
        category === 'Alight Motion Style'
      ) {
        if (!eff.styleTags.includes(category)) return false;
      } else if (category !== 'All Effects') {
        if (eff.category !== category) return false;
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

  const handleApplyToClip = (def: EffectDefinition) => {
    if (onApplyEffect) {
      onApplyEffect(def);
      return;
    }
    if (!selectedClipId) {
      notify('Select a clip on the timeline or click "+ Track" to create a separate effect layer.', 'info');
      return;
    }
    addEffectToClip(selectedClipId, def.id);
    openEditorRightTab('effects');
    notify(`Applied ${def.name} directly to selected clip.`, 'success');
  };

  const handleAddEffectTrack = (def: EffectDefinition) => {
    if (onApplyEffect) {
      onApplyEffect(def);
      return;
    }
    addEffectLayer(def.id, {
      scope: targetScope,
      targetClipId: selectedClipId,
      targetClipIds: selectedClipIds,
    });
    openEditorRightTab('effects');
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {previewDef && (
        <EffectLivePreviewModal
          def={previewDef}
          onClose={() => setPreviewDef(null)}
          onApplyClip={() => handleApplyToClip(previewDef)}
          onAddLayer={onApplyEffect ? undefined : () => handleAddEffectTrack(previewDef)}
        />
      )}

      <div className="flex flex-col gap-2 pb-3 border-b border-[var(--vx-border)]">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-[var(--vx-text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              data-tutorial-target="effects-search-input"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search 135+ effects..."
              className="w-full pl-8 pr-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs focus:outline-none focus:ring-1 focus:ring-violet-500"
            />
          </div>
          <select
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as 'default' | 'alpha' | 'recent')}
            aria-label="Sort effects"
            className="px-2.5 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs"
          >
            <option value="default">Featured</option>
            <option value="alpha">A–Z</option>
            <option value="recent">Recent</option>
          </select>
        </div>

        {!onApplyEffect && (
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="text-[var(--vx-text-muted)] shrink-0">Track Target:</span>
            <select
              data-tutorial-target="effects-target-select"
              value={targetScope}
              onChange={(e) => setTargetScope(e.target.value as EffectTargetScope)}
              aria-label="Effect Layer Target"
              className="flex-1 px-2 py-1 rounded-md border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-[11px]"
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

        <div data-tutorial-target="effects-category-bar" className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {EFFECT_CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                category === cat
                  ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white'
                  : 'bg-[var(--vx-surface-2)] text-[var(--vx-text-muted)] hover:text-[var(--vx-text)]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div
        className={`flex-1 overflow-y-auto pt-3 grid gap-3 ${
          compact
            ? 'grid-cols-2'
            : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5'
        }`}
      >
        {filtered.length === 0 ? (
          <div className="col-span-full py-10 text-center text-xs text-[var(--vx-text-muted)]">
            No effects match "{search}". Clear your search or switch category.
          </div>
        ) : (
          filtered.map((def, idx) => {
            const isFav = settings.favorites.includes(def.id);
            const isLocked = Boolean(def.isPremium && !premiumStatus.unlocked);
            return (
              <div
                key={def.id}
                draggable={!onApplyEffect && !isLocked}
                onDragStart={(e) => {
                  if (isLocked) {
                    e.preventDefault();
                    return;
                  }
                  e.dataTransfer.setData('application/vexora-effect', def.id);
                }}
                data-tutorial-target={idx === 0 ? 'effect-card-first' : undefined}
                className="flex flex-col rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface)] p-2.5 hover:border-violet-500/50 transition-colors"
              >
                <div className="relative">
                  <AnimatedEffectThumbnail def={def} />
                  {def.isPremium ? (
                    <span
                      className={`absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded text-[9px] font-extrabold inline-flex items-center gap-0.5 shadow ${
                        isLocked
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-emerald-600/90 text-white'
                      }`}
                    >
                      {isLocked ? <Lock className="w-2.5 h-2.5" /> : <Crown className="w-2.5 h-2.5" />}
                      <span>PRO</span>
                    </span>
                  ) : (
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-emerald-500/90 text-slate-950 shadow">
                      FREE
                    </span>
                  )}
                </div>
                <div className="mt-2 flex items-start justify-between gap-1.5">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[var(--vx-text)] truncate">{def.name}</div>
                    <div className="text-[10px] text-[var(--vx-text-muted)] truncate">
                      {def.category} · {def.params.length} settings
                    </div>
                  </div>
                  <div className="flex items-center shrink-0">
                    <button
                      data-tutorial-target={idx === 0 ? 'effect-preview-btn' : undefined}
                      onClick={() => setPreviewDef(def)}
                      title={`Preview ${def.name}`}
                      aria-label={`Preview ${def.name}`}
                      className="p-1 rounded hover:bg-[var(--vx-surface-2)] text-[var(--vx-text-muted)] hover:text-violet-400"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => toggleFavoriteEffect(def.id)}
                      aria-label={isFav ? `Remove ${def.name} from favorites` : `Favorite ${def.name}`}
                      className={`p-1 rounded hover:bg-[var(--vx-surface-2)] ${
                        isFav ? 'text-amber-400' : 'text-[var(--vx-text-muted)]'
                      }`}
                    >
                      <Star className="w-3.5 h-3.5" fill={isFav ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                </div>

                {!compact && (
                  <p className="mt-1 text-[11px] text-[var(--vx-text-muted)] line-clamp-2 leading-snug flex-1">
                    {def.description}
                  </p>
                )}

                {onApplyEffect ? (
                  <button
                    onClick={() => handleApplyToClip(def)}
                    className="mt-2.5 w-full min-h-[34px] px-2.5 py-1.5 rounded-lg bg-[var(--vx-surface-2)] hover:bg-gradient-to-r hover:from-violet-600 hover:to-blue-600 hover:text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Try in Studio</span>
                  </button>
                ) : (
                  <div className="mt-2.5 grid grid-cols-2 gap-1">
                    <button
                      data-tutorial-target={idx === 0 ? 'effect-apply-clip-btn' : undefined}
                      onClick={() => handleApplyToClip(def)}
                      className="min-h-[32px] px-1.5 py-1 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 hover:opacity-95 text-white text-[10px] font-semibold inline-flex items-center justify-center gap-1"
                    >
                      <Plus className="w-3 h-3" />
                      <span>To Clip</span>
                    </button>
                    <button
                      data-tutorial-target={idx === 0 ? 'effect-add-layer-btn' : undefined}
                      onClick={() => handleAddEffectTrack(def)}
                      title="Add as independent Effect Track clip"
                      className="min-h-[32px] px-1.5 py-1 rounded-lg bg-[var(--vx-surface-2)] hover:bg-violet-600/30 border border-[var(--vx-border)] text-[10px] font-semibold inline-flex items-center justify-center gap-1"
                    >
                      <Layers className="w-3 h-3 text-violet-400" />
                      <span>Track</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
