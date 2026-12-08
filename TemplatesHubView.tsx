import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  ArrowLeft,
  Check,
  Clock,
  Edit3,
  Eye,
  EyeOff,
  Film,
  Globe,
  Heart,
  History,
  Lock,
  LogIn,
  LogOut,
  Play,
  Plus,
  Search,
  Share2,
  Sparkles,
  Trash2,
  Upload,
  User as UserIcon,
  X,
} from 'lucide-react';
import { PROJECT_TEMPLATES } from '../data/presetsAndTemplates';
import { renderCompositionFrame } from '../engine/compositor';
import { importMediaFile } from '../engine/mediaLoader';
import { auth, signInWithGoogleForCommunity, signOutFromCommunity } from '../firebase';
import { useVexora } from '../state/useVexoraStore';
import { saveProjectToDb } from '../storage/indexedDb';
import {
  CommunityTemplateRecord,
  compressImageFileForFirestore,
  deleteTemplateFromCloud,
  generateProjectCoverDataUrl,
  incrementTemplateUsageInCloud,
  instantiateProjectFromTemplate,
  listMyFavoriteTemplateIds,
  listMyTemplatesFromCloud,
  listPublicTemplatesFromCloud,
  publishOrUpdateTemplateInCloud,
  TEMPLATE_STYLE_CATEGORIES,
  toggleTemplateFavoriteInCloud,
  toggleTemplateVisibilityInCloud,
} from '../storage/templatesCommunity';
import { MediaAsset, Project } from '../types/vexora';
import { VexoraLogo } from './VexoraLogo';

const SEARCH_HISTORY_KEY = 'vexora_tpl_searches';

const SEARCH_EXAMPLES = [
  'Anime edit',
  'Velocity edit',
  'Football edit',
  'Sad edit',
  'Couple edit',
  'Cinematic edit',
  'Shake edit',
  'Trending templates',
  'Photo edit',
  '3D edit',
  'Glitch edit',
];

const FEED_TABS = [
  'For You',
  'All',
  'Trending',
  'Popular',
  'New',
  'Favorites',
  'My Templates',
  ...TEMPLATE_STYLE_CATEGORIES,
];

function starterTemplatesAsRecords(): CommunityTemplateRecord[] {
  return PROJECT_TEMPLATES.map((tpl) => {
    const built = tpl.build();
    const cover = generateProjectCoverDataUrl(built);
    const slots = built.clips
      .filter((c) => c.kind === 'video' || c.kind === 'image' || c.kind === 'generator')
      .map((c) => ({
        clipId: c.id,
        name: c.name,
        kind: (c.kind === 'image' ? 'image' : c.kind === 'video' ? 'video' : 'any') as 'video' | 'image' | 'any',
        duration: c.duration,
        aspectRatio: tpl.aspectRatio,
      }));
    return {
      id: tpl.id,
      name: tpl.name,
      description: tpl.description,
      category: tpl.category,
      tags: [tpl.category.toLowerCase(), tpl.aspectRatio, 'starter', 'vexora'],
      visibility: 'public',
      status: 'active',
      creatorId: 'vexora-official-starter',
      creatorUsername: 'VEXORA Studio (Starter)',
      coverImageUrl: cover,
      duration: built.clips.reduce((m, c) => Math.max(m, c.startTime + c.duration), 5),
      width: built.settings.width,
      height: built.settings.height,
      aspectRatio: tpl.aspectRatio,
      requiredMediaCount: slots.length,
      requiredSlots: slots,
      effectsUsed: Array.from(new Set(built.clips.flatMap((c) => c.effects.map((e) => e.name)))),
      transitionsUsed: Array.from(
        new Set(
          built.clips.flatMap((c) => [
            ...(c.transitionIn ? [c.transitionIn.transitionId] : []),
            ...(c.transitionOut ? [c.transitionOut.transitionId] : []),
          ])
        )
      ),
      projectSpec: {
        settings: built.settings,
        tracks: built.tracks,
        clips: built.clips,
      },
      likesCount: 0,
      commentsCount: 0,
      usageCount: 0,
      favoritesCount: 0,
      createdAtMs: 1700000000000,
      updatedAtMs: 1700000000000,
      isBuiltInStarter: true,
    };
  });
}

const LiveTemplateCanvasPreview: React.FC<{ tpl: CommunityTemplateRecord }> = ({ tpl }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const previewProj = instantiateProjectFromTemplate(tpl, {});
    let raf = 0;
    const start = performance.now();
    const totalDur = Math.max(1.5, tpl.duration || 5);
    const w = tpl.width > tpl.height ? 640 : 360;
    const h = Math.round((w * tpl.height) / Math.max(1, tpl.width));

    const draw = async (now: number) => {
      const t = ((now - start) / 1000) % totalDur;
      if (canvasRef.current) {
        await renderCompositionFrame(canvasRef.current, previewProj, {
          width: w,
          height: h,
          time: t,
          seekVideos: false,
          showMaskOverlay: false,
        });
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [tpl]);

  if (tpl.previewVideoUrl) {
    return (
      <video
        src={tpl.previewVideoUrl}
        controls
        autoPlay
        loop
        muted
        playsInline
        className="w-full max-h-[360px] rounded-xl bg-black object-contain border border-[var(--vx-border)]"
      />
    );
  }

  return (
    <canvas
      ref={canvasRef}
      className="w-full max-h-[360px] rounded-xl bg-black object-contain border border-[var(--vx-border)] mx-auto block"
    />
  );
};

export const TemplatesHubView: React.FC<{
  embedded?: boolean;
}> = ({ embedded = false }) => {
  const { setScreen, recentProjects, project, openExistingProject, notify, askConfirm } = useVexora();

  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [cloudTemplates, setCloudTemplates] = useState<CommunityTemplateRecord[]>([]);
  const [myTemplates, setMyTemplates] = useState<CommunityTemplateRecord[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [backendWarning, setBackendWarning] = useState<string | null>(null);

  // Search & Filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(SEARCH_HISTORY_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [activeCategory, setActiveCategory] = useState<string>('For You');

  // Modals
  const [previewTpl, setPreviewTpl] = useState<CommunityTemplateRecord | null>(null);
  const [useTplTarget, setUseTplTarget] = useState<CommunityTemplateRecord | null>(null);
  const [slotAssets, setSlotAssets] = useState<Record<string, MediaAsset>>({});
  const [publisherOpen, setPublisherOpen] = useState(false);
  const [editingTpl, setEditingTpl] = useState<CommunityTemplateRecord | null>(null);

  // Publisher form state
  const candidateProjects = useMemo(() => {
    const list: Project[] = [];
    if (project) list.push(project);
    for (const p of recentProjects) {
      if (!list.some((x) => x.id === p.id)) list.push(p);
    }
    return list;
  }, [project, recentProjects]);

  const [pubProjectId, setPubProjectId] = useState<string>('');
  const [pubTitle, setPubTitle] = useState('');
  const [pubDesc, setPubDesc] = useState('');
  const [pubCategory, setPubCategory] = useState<string>(TEMPLATE_STYLE_CATEGORIES[0]);
  const [pubTagsText, setPubTagsText] = useState('edit, motion, vexora');
  const [pubPreviewVideoUrl, setPubPreviewVideoUrl] = useState('');
  const [pubCoverDataUrl, setPubCoverDataUrl] = useState('');
  const [pubAudioTitle, setPubAudioTitle] = useState('');
  const [pubAudioArtist, setPubAudioArtist] = useState('');
  const [pubVisibility, setPubVisibility] = useState<'public' | 'private'>('public');
  const [pubSlotIds, setPubSlotIds] = useState<string[]>([]);
  const [publishing, setPublishing] = useState(false);

  const starterRecords = useMemo(() => starterTemplatesAsRecords(), []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
    });
    return unsub;
  }, []);

  const refreshData = useCallback(async () => {
    setLoading(true);
    setBackendWarning(null);
    try {
      const publicList = await listPublicTemplatesFromCloud(50);
      setCloudTemplates(publicList);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setBackendWarning(
        `Community Templates cloud database could not be reached (${msg.slice(0, 120)}). Browsing offline VEXORA starter templates instead; cloud publishing, favorites, and My Templates require network & Firebase access.`
      );
    }

    if (auth.currentUser) {
      try {
        const [mine, favs] = await Promise.all([
          listMyTemplatesFromCloud(auth.currentUser.uid),
          listMyFavoriteTemplateIds(auth.currentUser.uid),
        ]);
        setMyTemplates(mine);
        setFavoriteIds(favs);
      } catch {
        // Handled cleanly if signed-in read fails
      }
    } else {
      setMyTemplates([]);
      setFavoriteIds([]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    refreshData();
  }, [refreshData, user?.uid]);

  const saveSearchToHistory = (q: string) => {
    const clean = q.trim();
    if (!clean) return;
    const next = [clean, ...recentSearches.filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, 8);
    setRecentSearches(next);
    try {
      localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota
    }
  };

  const allDiscoverable = useMemo(() => {
    const byId = new Map<string, CommunityTemplateRecord>();
    cloudTemplates.forEach((t) => byId.set(t.id, t));
    starterRecords.forEach((s) => {
      if (!byId.has(s.id)) byId.set(s.id, s);
    });
    return Array.from(byId.values());
  }, [cloudTemplates, starterRecords]);

  const searchSuggestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const pool = new Set<string>([
      ...SEARCH_EXAMPLES,
      ...allDiscoverable.map((t) => t.name),
      ...allDiscoverable.flatMap((t) => t.tags),
    ]);
    return Array.from(pool)
      .filter((item) => (!q ? true : item.toLowerCase().includes(q)))
      .slice(0, 7);
  }, [searchQuery, allDiscoverable]);

  const displayedTemplates = useMemo(() => {
    let base: CommunityTemplateRecord[];
    if (activeCategory === 'My Templates') {
      base = myTemplates;
    } else if (activeCategory === 'Favorites') {
      const favSet = new Set(favoriteIds);
      base = allDiscoverable.filter((t) => favSet.has(t.id));
    } else if (activeCategory === 'For You' || activeCategory === 'All' || activeCategory === 'Trending' || activeCategory === 'Popular' || activeCategory === 'New') {
      base = [...allDiscoverable];
      if (activeCategory === 'Popular' || activeCategory === 'Trending') {
        base.sort((a, b) => (b.usageCount + b.favoritesCount) - (a.usageCount + a.favoritesCount));
      } else if (activeCategory === 'New') {
        base.sort((a, b) => b.createdAtMs - a.createdAtMs);
      }
    } else {
      const catLower = activeCategory.toLowerCase();
      base = allDiscoverable.filter(
        (t) =>
          t.category.toLowerCase() === catLower ||
          t.tags.some((tg) => tg.toLowerCase().includes(catLower))
      );
    }

    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.creatorUsername.toLowerCase().includes(q) ||
        t.tags.some((tag) => tag.toLowerCase().includes(q))
    );
  }, [activeCategory, allDiscoverable, myTemplates, favoriteIds, searchQuery]);

  const selectedPubProject = useMemo(
    () => candidateProjects.find((p) => p.id === pubProjectId) || candidateProjects[0] || null,
    [candidateProjects, pubProjectId]
  );

  const openPublisherModal = (existing?: CommunityTemplateRecord) => {
    if (existing) {
      setEditingTpl(existing);
      setPubTitle(existing.name);
      setPubDesc(existing.description);
      setPubCategory(existing.category);
      setPubTagsText(existing.tags.join(', '));
      setPubPreviewVideoUrl(existing.previewVideoUrl || '');
      setPubCoverDataUrl(existing.coverImageUrl || '');
      setPubAudioTitle(existing.audioTitle || '');
      setPubAudioArtist(existing.audioArtist || '');
      setPubVisibility(existing.visibility);
      setPubSlotIds(existing.requiredSlots.map((s) => s.clipId));
      setPubProjectId(candidateProjects[0]?.id || '');
    } else {
      const firstProj = candidateProjects[0] || null;
      setEditingTpl(null);
      setPubProjectId(firstProj?.id || '');
      setPubTitle(firstProj ? `${firstProj.settings.name} Template` : '');
      setPubDesc('');
      setPubCategory(TEMPLATE_STYLE_CATEGORIES[0]);
      setPubTagsText('edit, vexora');
      setPubPreviewVideoUrl('');
      setPubCoverDataUrl(firstProj ? generateProjectCoverDataUrl(firstProj) : '');
      setPubAudioTitle('');
      setPubAudioArtist('');
      setPubVisibility('public');
      setPubSlotIds(
        firstProj
          ? firstProj.clips.filter((c) => c.kind === 'video' || c.kind === 'image').map((c) => c.id)
          : []
      );
    }
    setPublisherOpen(true);
  };

  const handlePublishSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser) {
      notify('Please sign in with Google before publishing your template.', 'error');
      return;
    }
    const baseProj: Project | null = editingTpl
      ? {
          id: editingTpl.id,
          settings: editingTpl.projectSpec.settings,
          tracks: editingTpl.projectSpec.tracks,
          clips: editingTpl.projectSpec.clips,
          media: [],
          createdAt: editingTpl.createdAtMs,
          updatedAt: Date.now(),
          version: '1.0.0',
        }
      : selectedPubProject;

    if (!baseProj) {
      notify('Create or save a VEXORA project first before publishing it as a template.', 'error');
      return;
    }

    setPublishing(true);
    try {
      const tags = pubTagsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const saved = await publishOrUpdateTemplateInCloud({
        existingTemplateId: editingTpl?.id,
        project: baseProj,
        title: pubTitle,
        description: pubDesc,
        category: pubCategory,
        tags,
        visibility: pubVisibility,
        selectedSlotClipIds: pubSlotIds,
        coverImageUrl: pubCoverDataUrl,
        previewVideoUrl: pubPreviewVideoUrl,
        audioTitle: pubAudioTitle,
        audioArtist: pubAudioArtist,
      });

      notify(
        saved.visibility === 'public'
          ? `Published "${saved.name}" to the VEXORA Templates community!`
          : `Saved "${saved.name}" privately in My Templates.`,
        'success'
      );
      setPublisherOpen(false);
      await refreshData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      notify(`Publish failed: ${msg}`, 'error');
    } finally {
      setPublishing(false);
    }
  };

  const handleToggleFavorite = async (tpl: CommunityTemplateRecord) => {
    if (tpl.isBuiltInStarter) {
      notify('Creator favorites are stored for community templates. Sign in to favorite creator templates.', 'info');
      return;
    }
    if (!auth.currentUser) {
      notify('Sign in with Google at the top to favorite templates.', 'info');
      return;
    }
    try {
      const isFav = favoriteIds.includes(tpl.id);
      const next = await toggleTemplateFavoriteInCloud(tpl.id, isFav, tpl.favoritesCount);
      setFavoriteIds((prev) => (next ? [...prev, tpl.id] : prev.filter((x) => x !== tpl.id)));
      setCloudTemplates((prev) =>
        prev.map((c) =>
          c.id === tpl.id
            ? { ...c, favoritesCount: Math.max(0, c.favoritesCount + (next ? 1 : -1)) }
            : c
        )
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), 'error');
    }
  };

  const handleShareTemplate = async (tpl: CommunityTemplateRecord) => {
    const shareText = `${tpl.name} by ${tpl.creatorUsername} on VEXORA`;
    const shareUrl = `${window.location.origin}/?template=${encodeURIComponent(tpl.id)}`;
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(`${shareText} — ${shareUrl}`);
      }
      notify(`Copied template link for "${tpl.name}".`, 'success');
    } catch {
      notify(`Template ID: ${tpl.id}`, 'info');
    }
  };

  const handleLaunchTemplateInEditor = async () => {
    if (!useTplTarget) return;
    const built = instantiateProjectFromTemplate(useTplTarget, slotAssets);
    const saved = await saveProjectToDb(built);
    if (!useTplTarget.isBuiltInStarter) {
      incrementTemplateUsageInCloud(useTplTarget.id, useTplTarget.usageCount).catch(() => {});
    }
    setUseTplTarget(null);
    setSlotAssets({});
    await openExistingProject(saved);
    notify(`Loaded template "${useTplTarget.name}" into editor.`, 'success');
  };

  const handleSlotFileUpload = async (clipId: string, file: File) => {
    const res = await importMediaFile(file);
    if (res.error || !res.asset) {
      notify(res.error || 'Could not load selected media file.', 'error');
      return;
    }
    setSlotAssets((prev) => ({ ...prev, [clipId]: res.asset! }));
    notify(`Loaded "${res.asset.name}" into slot.`, 'success');
  };

  return (
    <div className={`${embedded ? '' : 'min-h-screen bg-[var(--vx-bg)] text-[var(--vx-text)]'} flex flex-col`}>
      {/* Dedicated Top Header when standalone */}
      {!embedded && (
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 px-4 sm:px-8 py-3 border-b border-[var(--vx-border)] bg-[var(--vx-surface)]">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setScreen('home')}
              className="min-h-[38px] px-3 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] hover:border-violet-500 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4 text-violet-400" />
              <span>Back to Home</span>
            </button>
            <VexoraLogo size={26} />
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => openPublisherModal()}
              data-tutorial-target="templates-add-btn"
              className="min-h-[38px] px-3.5 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 hover:opacity-95 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-lg shadow-violet-600/25"
            >
              <Plus className="w-4 h-4" />
              <span>+ Add Your Template</span>
            </button>

            {user ? (
              <div className="flex items-center gap-2 pl-2 border-l border-[var(--vx-border)]">
                <span className="hidden sm:inline text-xs font-medium truncate max-w-[140px]">
                  {user.displayName || user.email}
                </span>
                <button
                  onClick={() => signOutFromCommunity()}
                  title="Sign Out"
                  className="min-h-[36px] px-2.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs font-semibold inline-flex items-center gap-1"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Sign Out</span>
                </button>
              </div>
            ) : (
              <button
                onClick={async () => {
                  try {
                    await signInWithGoogleForCommunity();
                    notify('Signed in! You can now publish templates and save favorites.', 'success');
                  } catch (err) {
                    notify(err instanceof Error ? err.message : 'Sign-in cancelled', 'error');
                  }
                }}
                className="min-h-[36px] px-3 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] hover:border-violet-500 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <LogIn className="w-3.5 h-3.5 text-violet-400" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </header>
      )}

      <main className={`flex-1 w-full ${embedded ? '' : 'max-w-[1360px] mx-auto px-4 sm:px-8 py-6'} space-y-5`}>
        {/* Embedded Header Bar when rendered inside Home Templates tab */}
        {embedded && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-extrabold">VEXORA Templates Community</h2>
              <p className="text-xs text-[var(--vx-text-muted)]">
                Browse templates, preview live compositions, replace media slots, or publish your own edit.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => openPublisherModal()}
                data-tutorial-target="templates-add-btn"
                className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-lg shadow-violet-600/20"
              >
                <Plus className="w-4 h-4" />
                <span>+ Add Your Template</span>
              </button>
              {user ? (
                <button
                  onClick={() => signOutFromCommunity()}
                  className="min-h-[40px] px-3 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <UserIcon className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{user.displayName?.split(' ')[0] || 'Account'}</span>
                  <LogOut className="w-3 h-3 opacity-60" />
                </button>
              ) : (
                <button
                  onClick={async () => {
                    try {
                      await signInWithGoogleForCommunity();
                    } catch (err) {
                      notify(err instanceof Error ? err.message : 'Sign-in cancelled', 'error');
                    }
                  }}
                  className="min-h-[40px] px-3 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <LogIn className="w-3.5 h-3.5 text-violet-400" />
                  <span>Sign In</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* LARGE TOP SEARCH BAR WITH SUGGESTIONS & RECENT HISTORY */}
        <div className="relative z-20">
          <div className="relative flex items-center">
            <Search className="w-5 h-5 text-violet-400 absolute left-4 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  saveSearchToHistory(searchQuery);
                  setSearchFocused(false);
                }
              }}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search templates: Anime edit, Velocity edit, Cinematic edit, Football edit, Glitch edit..."
              className="w-full pl-12 pr-12 py-3.5 rounded-2xl border border-[var(--vx-border)] bg-[var(--vx-surface)] text-sm sm:text-base focus:outline-none focus:ring-2 focus:ring-violet-500 shadow-lg"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-4 p-1 rounded-lg hover:bg-[var(--vx-surface-2)] text-[var(--vx-text-muted)]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {searchFocused && (
            <div className="absolute left-0 right-0 top-full mt-2 rounded-2xl border border-[var(--vx-border)] bg-[var(--vx-surface)] shadow-2xl p-4 space-y-3 z-30">
              {recentSearches.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-bold text-[var(--vx-text-muted)]">
                    <span className="inline-flex items-center gap-1">
                      <History className="w-3.5 h-3.5" /> Recent Searches
                    </span>
                    <button
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setRecentSearches([]);
                        localStorage.removeItem(SEARCH_HISTORY_KEY);
                      }}
                      className="text-rose-400 hover:underline"
                    >
                      Clear History
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {recentSearches.map((item) => (
                      <button
                        key={item}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          setSearchQuery(item);
                          setSearchFocused(false);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[var(--vx-surface-2)] border border-[var(--vx-border)] hover:border-violet-500 text-xs"
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-[var(--vx-text-muted)]">Suggestions</div>
                <div className="flex flex-wrap gap-1.5">
                  {searchSuggestions.map((sug) => (
                    <button
                      key={sug}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setSearchQuery(sug);
                        saveSearchToHistory(sug);
                        setSearchFocused(false);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-violet-600/15 border border-violet-500/30 hover:bg-violet-600 hover:text-white text-xs font-medium"
                    >
                      {sug}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* CATEGORIES DIRECTLY UNDER SEARCH BAR (Horizontally Scrollable) */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2">
          {FEED_TABS.map((cat) => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                activeCategory === cat
                  ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white shadow-md shadow-violet-600/20'
                  : 'bg-[var(--vx-surface)] border border-[var(--vx-border)] text-[var(--vx-text-muted)] hover:text-[var(--vx-text)]'
              }`}
            >
              {cat}
              {cat === 'My Templates' && myTemplates.length > 0 ? ` (${myTemplates.length})` : ''}
            </button>
          ))}
        </div>

        {backendWarning && (
          <div className="p-3.5 rounded-xl border border-amber-500/40 bg-amber-500/10 text-xs text-amber-200 leading-relaxed">
            {backendWarning}
          </div>
        )}

        {/* MY TEMPLATES SIGN-IN CALLOUT */}
        {activeCategory === 'My Templates' && !user && (
          <div className="rounded-2xl border border-[var(--vx-border)] bg-[var(--vx-surface)] p-8 text-center space-y-3">
            <UserIcon className="w-9 h-9 text-violet-400 mx-auto" />
            <h3 className="font-display text-base font-bold">Sign in to Manage Your Templates</h3>
            <p className="text-xs text-[var(--vx-text-muted)] max-w-md mx-auto">
              Sign in with Google to view, edit, publish, unpublish, or delete your saved community and private templates.
            </p>
            <button
              onClick={() => signInWithGoogleForCommunity().catch(() => {})}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 text-white text-xs font-bold inline-flex items-center gap-2"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign In with Google</span>
            </button>
          </div>
        )}

        {/* TEMPLATES FEED GRID */}
        {loading ? (
          <div className="p-10 text-center text-xs text-[var(--vx-text-muted)]">Loading templates...</div>
        ) : displayedTemplates.length === 0 ? (
          <div className="rounded-2xl border border-[var(--vx-border)] bg-[var(--vx-surface)] p-10 text-center space-y-3">
            <Film className="w-9 h-9 text-violet-400 mx-auto" />
            <div className="text-sm font-bold">No Matching Templates Found</div>
            <p className="text-xs text-[var(--vx-text-muted)]">
              Try a different search keyword, pick another category, or publish your own project with + Add Your Template.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {displayedTemplates.map((tpl) => {
              const isFav = favoriteIds.includes(tpl.id);
              const isMine = user && tpl.creatorId === user.uid;
              return (
                <div
                  key={tpl.id}
                  className="rounded-2xl border border-[var(--vx-border)] bg-[var(--vx-surface)] overflow-hidden flex flex-col justify-between hover:border-violet-500/50 transition-colors"
                >
                  <div>
                    <button
                      onClick={() => setPreviewTpl(tpl)}
                      className="relative w-full aspect-[16/10] bg-black overflow-hidden block group"
                    >
                      {tpl.coverImageUrl ? (
                        <img
                          src={tpl.coverImageUrl}
                          alt={tpl.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-violet-950 to-slate-900">
                          <Film className="w-8 h-8 text-violet-400" />
                        </div>
                      )}
                      <div className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                        <span className="px-3 py-1.5 rounded-full bg-violet-600 text-white text-xs font-bold inline-flex items-center gap-1">
                          <Play className="w-3.5 h-3.5" /> Preview
                        </span>
                      </div>
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/75 text-[10px] font-semibold text-violet-300">
                        {tpl.category}
                      </span>
                      {tpl.visibility === 'private' && (
                        <span className="absolute top-2 right-2 px-2 py-0.5 rounded bg-amber-600/90 text-[10px] font-bold text-white inline-flex items-center gap-1">
                          <Lock className="w-2.5 h-2.5" /> Private
                        </span>
                      )}
                    </button>

                    <div className="p-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-display text-sm font-bold leading-snug line-clamp-1">{tpl.name}</h3>
                        <span className="text-[10px] font-mono-num text-[var(--vx-text-muted)] shrink-0">
                          {tpl.aspectRatio}
                        </span>
                      </div>
                      <div className="text-[11px] text-violet-300 font-medium truncate">
                        by {tpl.creatorUsername}
                      </div>
                      <p className="text-xs text-[var(--vx-text-muted)] line-clamp-2 min-h-[32px]">
                        {tpl.description || 'Editable VEXORA multitrack composition template.'}
                      </p>

                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-[var(--vx-text-muted)] font-mono-num pt-1">
                        <span className="px-1.5 py-0.5 rounded bg-[var(--vx-surface-2)]">
                          <Clock className="w-2.5 h-2.5 inline mr-0.5" />
                          {tpl.duration.toFixed(1)}s
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-[var(--vx-surface-2)]">
                          {tpl.requiredMediaCount} media slot{tpl.requiredMediaCount === 1 ? '' : 's'}
                        </span>
                        {tpl.effectsUsed.length > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-violet-600/15 text-violet-300">
                            <Sparkles className="w-2.5 h-2.5 inline mr-0.5" />
                            {tpl.effectsUsed.length} FX
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="px-3.5 py-2.5 border-t border-[var(--vx-border)] space-y-2">
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleToggleFavorite(tpl)}
                          title="Favorite Template"
                          className={`p-1.5 rounded-lg border text-xs inline-flex items-center gap-1 ${
                            isFav
                              ? 'border-rose-500/50 bg-rose-500/15 text-rose-400'
                              : 'border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-[var(--vx-text-muted)]'
                          }`}
                        >
                          <Heart className="w-3.5 h-3.5" fill={isFav ? 'currentColor' : 'none'} />
                          {!tpl.isBuiltInStarter && <span className="font-mono-num text-[10px]">{tpl.favoritesCount}</span>}
                        </button>
                        <button
                          onClick={() => handleShareTemplate(tpl)}
                          title="Share Template Link"
                          className="p-1.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-[var(--vx-text-muted)] hover:text-[var(--vx-text)]"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => setPreviewTpl(tpl)}
                          className="px-2.5 py-1.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs font-semibold"
                        >
                          Preview
                        </button>
                        <button
                          onClick={() => {
                            setUseTplTarget(tpl);
                            setSlotAssets({});
                          }}
                          className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 text-white text-xs font-bold"
                        >
                          Use Template
                        </button>
                      </div>
                    </div>

                    {isMine && !tpl.isBuiltInStarter && (
                      <div className="flex items-center justify-between gap-1 pt-2 border-t border-[var(--vx-border)] text-[11px]">
                        <button
                          onClick={() => openPublisherModal(tpl)}
                          className="px-2 py-1 rounded bg-[var(--vx-surface-2)] hover:text-violet-300 inline-flex items-center gap-1"
                        >
                          <Edit3 className="w-3 h-3" /> Edit
                        </button>
                        <button
                          onClick={async () => {
                            const nextVis = tpl.visibility === 'public' ? 'private' : 'public';
                            await toggleTemplateVisibilityInCloud(tpl.id, nextVis);
                            notify(`Template visibility changed to ${nextVis}.`, 'info');
                            refreshData();
                          }}
                          className="px-2 py-1 rounded bg-[var(--vx-surface-2)] hover:text-amber-300 inline-flex items-center gap-1"
                        >
                          {tpl.visibility === 'public' ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                          <span>{tpl.visibility === 'public' ? 'Unpublish' : 'Make Public'}</span>
                        </button>
                        <button
                          onClick={() =>
                            askConfirm({
                              title: 'Delete Community Template?',
                              message: `Delete "${tpl.name}" permanently from VEXORA Templates?`,
                              destructive: true,
                              onConfirm: async () => {
                                await deleteTemplateFromCloud(tpl.id);
                                notify(`Deleted "${tpl.name}".`, 'info');
                                refreshData();
                              },
                            })
                          }
                          className="px-2 py-1 rounded bg-rose-500/15 text-rose-400 inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" /> Delete
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* LIVE TEMPLATE PREVIEW MODAL */}
      {previewTpl && (
        <div className="fixed inset-0 z-[115] bg-black/80 flex items-center justify-center p-4" onClick={() => setPreviewTpl(null)}>
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-2xl border border-[var(--vx-border)] bg-[var(--vx-surface)] text-[var(--vx-text)] shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--vx-border)]">
              <div>
                <h3 className="font-display text-base font-bold">{previewTpl.name}</h3>
                <div className="text-[11px] text-[var(--vx-text-muted)]">
                  {previewTpl.category} · by {previewTpl.creatorUsername} · {previewTpl.width}×{previewTpl.height}
                </div>
              </div>
              <button onClick={() => setPreviewTpl(null)} className="p-1.5 rounded-lg hover:bg-[var(--vx-surface-2)]">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <LiveTemplateCanvasPreview tpl={previewTpl} />
              <p className="text-xs text-[var(--vx-text-muted)]">{previewTpl.description}</p>
              <div className="flex flex-wrap gap-1.5">
                {previewTpl.effectsUsed.map((ef) => (
                  <span key={ef} className="px-2 py-0.5 rounded bg-violet-600/20 text-violet-300 text-[10px] font-semibold">
                    {ef}
                  </span>
                ))}
                {previewTpl.tags.map((tg) => (
                  <span key={tg} className="px-2 py-0.5 rounded bg-[var(--vx-surface-2)] text-[var(--vx-text-muted)] text-[10px]">
                    #{tg}
                  </span>
                ))}
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[var(--vx-border)]">
                <button
                  onClick={() => handleShareTemplate(previewTpl)}
                  className="px-3.5 py-2 rounded-xl border border-[var(--vx-border)] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Share2 className="w-3.5 h-3.5" /> Share
                </button>
                <button
                  onClick={() => {
                    setUseTplTarget(previewTpl);
                    setSlotAssets({});
                    setPreviewTpl(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 text-white text-xs font-bold"
                >
                  Use Template & Replace Media
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* USE TEMPLATE MEDIA-SLOT REPLACER MODAL */}
      {useTplTarget && (
        <div className="fixed inset-0 z-[120] bg-black/80 flex items-center justify-center p-4" onClick={() => setUseTplTarget(null)}>
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-[var(--vx-border)] bg-[var(--vx-surface)] text-[var(--vx-text)] shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--vx-border)]">
              <div>
                <h3 className="font-display text-base font-bold">Fill Template Media Slots</h3>
                <div className="text-[11px] text-[var(--vx-text-muted)]">
                  Replace any slot below with your own videos or photos. Effects, keyframes & transitions stay intact!
                </div>
              </div>
              <button onClick={() => setUseTplTarget(null)} className="p-1.5 rounded-lg hover:bg-[var(--vx-surface-2)]">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 max-h-[60vh] overflow-y-auto">
              {useTplTarget.requiredSlots.length === 0 ? (
                <div className="p-4 rounded-xl bg-[var(--vx-surface-2)] text-xs text-[var(--vx-text-muted)]">
                  This template consists of procedural titles, effects, and graphics ready to edit directly in VEXORA.
                </div>
              ) : (
                useTplTarget.requiredSlots.map((slot, idx) => {
                  const chosen = slotAssets[slot.clipId];
                  return (
                    <div key={slot.clipId} className="p-3 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)] flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">
                          Slot {idx + 1}: {slot.name}
                        </div>
                        <div className="text-[10px] text-[var(--vx-text-muted)] font-mono-num">
                          {slot.kind.toUpperCase()} · {slot.duration}s · {slot.aspectRatio}
                        </div>
                        {chosen && (
                          <div className="text-[11px] text-emerald-400 font-semibold mt-0.5 truncate">
                            ✓ {chosen.name}
                          </div>
                        )}
                      </div>
                      <label className="px-3 py-1.5 rounded-lg bg-violet-600 hover:opacity-95 text-white text-xs font-semibold cursor-pointer shrink-0 inline-flex items-center gap-1.5">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{chosen ? 'Replace' : 'Choose Media'}</span>
                        <input
                          type="file"
                          accept={slot.kind === 'image' ? 'image/*' : slot.kind === 'video' ? 'video/*' : 'video/*,image/*'}
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleSlotFileUpload(slot.clipId, f);
                          }}
                        />
                      </label>
                    </div>
                  );
                })
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-[var(--vx-border)] flex justify-end gap-2">
              <button onClick={() => setUseTplTarget(null)} className="px-4 py-2 rounded-xl border border-[var(--vx-border)] text-xs font-semibold">
                Cancel
              </button>
              <button
                onClick={handleLaunchTemplateInEditor}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 text-white text-xs font-bold"
              >
                Open in VEXORA Editor
              </button>
            </div>
          </div>
        </div>
      )}

      {/* + ADD YOUR TEMPLATE PUBLISHER MODAL */}
      {publisherOpen && (
        <div className="fixed inset-0 z-[120] bg-black/80 flex items-center justify-center p-4" onClick={() => setPublisherOpen(false)}>
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-2xl border border-[var(--vx-border)] bg-[var(--vx-surface)] text-[var(--vx-text)] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--vx-border)]">
              <h3 className="font-display text-base font-bold">
                {editingTpl ? 'Edit Published Template' : '+ Add Your Template to VEXORA Community'}
              </h3>
              <button onClick={() => setPublisherOpen(false)} className="p-1.5 rounded-lg hover:bg-[var(--vx-surface-2)]">
                <X className="w-4 h-4" />
              </button>
            </div>

            {!user ? (
              <div className="p-8 text-center space-y-4">
                <LogIn className="w-10 h-10 text-violet-400 mx-auto" />
                <div className="text-base font-bold">Sign In Required to Publish Templates</div>
                <p className="text-xs text-[var(--vx-text-muted)] max-w-md mx-auto">
                  Publishing or saving templates privately requires a verified Google account so other creators can credit your username and you can edit or delete your templates anytime.
                </p>
                <button
                  onClick={async () => {
                    try {
                      await signInWithGoogleForCommunity();
                    } catch (err) {
                      notify(err instanceof Error ? err.message : 'Sign-in cancelled', 'error');
                    }
                  }}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 text-white text-xs font-bold"
                >
                  Continue with Google Sign-In
                </button>
              </div>
            ) : (
              <form onSubmit={handlePublishSubmit} className="p-5 space-y-4 overflow-y-auto text-xs">
                {!editingTpl && (
                  <div>
                    <label className="block font-semibold mb-1">1. Select Source Project</label>
                    {candidateProjects.length === 0 ? (
                      <div className="p-3 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-200">
                        You have no saved projects yet. Create a project first, add your effects/transitions, then return here to publish it as a template!
                      </div>
                    ) : (
                      <select
                        value={pubProjectId}
                        onChange={(e) => {
                          const p = candidateProjects.find((x) => x.id === e.target.value);
                          setPubProjectId(e.target.value);
                          if (p) {
                            setPubTitle(`${p.settings.name} Template`);
                            setPubCoverDataUrl(generateProjectCoverDataUrl(p));
                            setPubSlotIds(p.clips.filter((c) => c.kind === 'video' || c.kind === 'image').map((c) => c.id));
                          }
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)]"
                      >
                        {candidateProjects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.settings.name} ({p.clips.length} layers · {p.settings.aspectRatio})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Template Title</label>
                    <input
                      type="text"
                      required
                      value={pubTitle}
                      onChange={(e) => setPubTitle(e.target.value)}
                      placeholder="e.g. Smooth Anime Velocity Edit"
                      className="w-full px-3 py-2 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Category</label>
                    <select
                      value={pubCategory}
                      onChange={(e) => setPubCategory(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)]"
                    >
                      {TEMPLATE_STYLE_CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold mb-1">Description</label>
                  <textarea
                    rows={2}
                    value={pubDesc}
                    onChange={(e) => setPubDesc(e.target.value)}
                    placeholder="Describe the effects, pacing, and ideal footage for this template..."
                    className="w-full px-3 py-2 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Tags (comma separated)</label>
                    <input
                      type="text"
                      value={pubTagsText}
                      onChange={(e) => setPubTagsText(e.target.value)}
                      placeholder="velocity, shake, glow"
                      className="w-full px-3 py-2 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Preview Video URL (optional)</label>
                    <input
                      type="url"
                      value={pubPreviewVideoUrl}
                      onChange={(e) => setPubPreviewVideoUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full px-3 py-2 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Audio / Track Title (optional)</label>
                    <input
                      type="text"
                      value={pubAudioTitle}
                      onChange={(e) => setPubAudioTitle(e.target.value)}
                      placeholder="Soundtrack name"
                      className="w-full px-3 py-2 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Cover Image Upload</label>
                    <label className="w-full px-3 py-2 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)] flex items-center justify-between cursor-pointer hover:border-violet-500">
                      <span className="truncate">{pubCoverDataUrl ? 'Cover Image Ready (Replace)' : 'Upload JPG/PNG Cover'}</span>
                      <Upload className="w-4 h-4 text-violet-400" />
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (f) {
                            const compressed = await compressImageFileForFirestore(f);
                            setPubCoverDataUrl(compressed);
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>

                {selectedPubProject && selectedPubProject.clips.length > 0 && !editingTpl && (
                  <div className="p-3 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)] space-y-2">
                    <div className="font-bold">Select Editable Media Slots for Other Users</div>
                    <div className="grid grid-cols-2 gap-1.5 max-h-28 overflow-y-auto">
                      {selectedPubProject.clips.map((c) => {
                        const checked = pubSlotIds.includes(c.id);
                        return (
                          <label key={c.id} className="flex items-center gap-1.5 text-[11px] p-1 rounded bg-[var(--vx-surface)]">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setPubSlotIds((prev) =>
                                  e.target.checked ? [...prev, c.id] : prev.filter((x) => x !== c.id)
                                )
                              }
                              className="accent-violet-600"
                            />
                            <span className="truncate">{c.name} ({c.kind})</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Visibility & Live Card Preview */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="space-y-2">
                    <div className="font-bold">Visibility</div>
                    <button
                      type="button"
                      onClick={() => setPubVisibility('public')}
                      className={`w-full p-2.5 rounded-xl border text-left flex items-center justify-between ${
                        pubVisibility === 'public'
                          ? 'border-violet-500 bg-violet-600/15'
                          : 'border-[var(--vx-border)] bg-[var(--vx-surface-2)]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 font-semibold">
                        <Globe className="w-4 h-4 text-emerald-400" /> Public Community Feed
                      </span>
                      {pubVisibility === 'public' && <Check className="w-4 h-4 text-violet-400" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPubVisibility('private')}
                      className={`w-full p-2.5 rounded-xl border text-left flex items-center justify-between ${
                        pubVisibility === 'private'
                          ? 'border-violet-500 bg-violet-600/15'
                          : 'border-[var(--vx-border)] bg-[var(--vx-surface-2)]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 font-semibold">
                        <Lock className="w-4 h-4 text-amber-400" /> Save Privately (My Templates)
                      </span>
                      {pubVisibility === 'private' && <Check className="w-4 h-4 text-violet-400" />}
                    </button>
                  </div>

                  <div className="p-3 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)] space-y-2">
                    <div className="text-[10px] font-bold uppercase text-[var(--vx-text-muted)]">Live Preview Card</div>
                    {pubCoverDataUrl && (
                      <img src={pubCoverDataUrl} alt="Cover Preview" className="w-full h-24 object-cover rounded-lg border border-[var(--vx-border)]" />
                    )}
                    <div className="font-bold truncate">{pubTitle || 'Template Title'}</div>
                    <div className="text-[11px] text-violet-300">{pubCategory} · {pubSlotIds.length} replaceable slot(s)</div>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-[var(--vx-border)]">
                  <button type="button" onClick={() => setPublisherOpen(false)} className="px-4 py-2 rounded-xl border border-[var(--vx-border)] font-semibold">
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={publishing || (!editingTpl && candidateProjects.length === 0)}
                    className="px-5 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 text-white font-bold disabled:opacity-40"
                  >
                    {publishing
                      ? 'Saving...'
                      : editingTpl
                        ? 'Save Changes'
                        : pubVisibility === 'public'
                          ? 'Publish Template'
                          : 'Save Privately'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
