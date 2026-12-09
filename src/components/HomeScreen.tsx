import React, { useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Compass,
  Copy,
  Crown,
  Edit3,
  Film,
  FolderOpen,
  HelpCircle,
  Layers,
  Play,
  Plus,
  Search,
  Settings,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { PROJECT_TEMPLATES } from '../data/presetsAndTemplates';
import { INTERACTIVE_TUTORIALS } from '../data/tutorialsData';
import { createEffectDefaultParams } from '../effects/effectRegistry';
import { useVexora } from '../state/useVexoraStore';
import { EffectDefinition, Project } from '../types/vexora';
import { saveProjectToDb } from '../storage/indexedDb';
import { createDefaultClip, createDefaultShapeStyle } from '../utils/defaults';
import { generateId } from '../utils/math';
import { EffectsBrowser } from './EffectsBrowser';
import { VexoraLogo } from './VexoraLogo';

type HomeSection = 'projects' | 'effects' | 'tutorials' | 'support';

export const HomeScreen: React.FC<{
  onOpenNewProject: () => void;
  onOpenStatus: () => void;
}> = ({ onOpenNewProject, onOpenStatus }) => {
  const {
    setScreen,
    startTutorial,
    recentProjects,
    openExistingProject,
    renameProjectById,
    duplicateProjectById,
    deleteProjectById,
    importFiles,
    importProjectJsonFile,
    openSettings,
    recoveryProject,
    restoreRecovery,
    dismissRecovery,
    askConfirm,
    notify,
    deviceFormFactor,
    createNewProject,
    premiumStatus,
    openPremiumModal,
    ensurePremiumAccess,
  } = useVexora();

  const [section, setSection] = useState<HomeSection>('projects');
  const [search, setSearch] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const projectInputRef = useRef<HTMLInputElement | null>(null);

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return recentProjects;
    return recentProjects.filter(
      (p) =>
        p.settings.name.toLowerCase().includes(q) ||
        p.settings.aspectRatio.toLowerCase().includes(q)
    );
  }, [recentProjects, search]);

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return PROJECT_TEMPLATES;
    return PROJECT_TEMPLATES.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
    );
  }, [search]);

  const handleUseTemplate = async (tplId: string) => {
    const tpl = PROJECT_TEMPLATES.find((t) => t.id === tplId);
    if (!tpl) return;
    const built = tpl.build();
    await openExistingProject(built);
    notify(`Started project from "${tpl.name}" template.`, 'success');
  };

  const handleTryEffectFromHome = async (def: EffectDefinition) => {
    if (def.isPremium && !ensurePremiumAccess(`Effect: ${def.name}`)) return;
    const prj = await createNewProject({ name: `${def.name} Showcase` });
    const vidTrack = prj.tracks.find((t) => t.type === 'video') || prj.tracks[0];
    const sampleClip = createDefaultClip({
      trackId: vidTrack.id,
      name: `${def.name} Layer`,
      kind: 'shape',
      startTime: 0,
      duration: 5,
      shapeStyle: createDefaultShapeStyle('star'),
    });
    sampleClip.effects = [
      {
        id: generateId('ef'),
        effectId: def.id,
        name: def.name,
        enabled: true,
        params: createEffectDefaultParams(def),
      },
    ];
    const updatedPrj: Project = {
      ...prj,
      clips: [...prj.clips, sampleClip],
      updatedAt: Date.now(),
    };
    await saveProjectToDb(updatedPrj);
    await openExistingProject(updatedPrj);
    notify(`Opened "${def.name}" in the editor.`, 'success');
  };

  const formatDate = (ts: number) =>
    new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

  const renderProjectPreviewBox = (p: Project) => (
    <div className="w-full aspect-video rounded-lg bg-[#09090e] border border-[var(--vx-border)] overflow-hidden relative flex items-center justify-center">
      <div
        className="w-full h-full flex flex-col items-center justify-center p-3 text-center"
        style={{
          background:
            p.clips.length > 0
              ? 'radial-gradient(circle at 30% 30%, rgba(139,92,246,0.35), rgba(15,23,42,0.95))'
              : 'linear-gradient(135deg, #0d0d14, #151522)',
        }}
      >
        <Film className="w-6 h-6 text-violet-400 mb-1" />
        <span className="text-[11px] font-mono-num text-slate-300">
          {p.settings.width}×{p.settings.height} · {p.clips.length} clip{p.clips.length === 1 ? '' : 's'}
        </span>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col bg-[var(--vx-bg)] text-[var(--vx-text)]">
      {/* Hidden file pickers */}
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

      {/* Top Navigation Bar (Strict 3-zone contract) */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-4 sm:gap-8 px-4 sm:px-8 py-3.5 border-b border-[var(--vx-border)] bg-[var(--vx-surface)]">
        <VexoraLogo size={30} />

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[var(--vx-text-muted)]">
          {(
            [
              ['projects', 'Projects'],
              ['templates', 'Templates'],
              ['effects', 'Effects Library'],
              ['tutorials', 'Tutorials'],
              ['support', 'Help'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => {
                if (id === 'templates') {
                  setScreen('templates');
                } else {
                  setSection(id);
                }
              }}
              data-tutorial-target={id === 'templates' ? 'home-templates-btn' : undefined}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                id !== 'templates' && section === id
                  ? 'border-violet-500 text-[var(--vx-text)] font-semibold'
                  : 'border-transparent hover:text-[var(--vx-text)]'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => openPremiumModal()}
            data-testid="home-premium-button"
            className={`min-h-[40px] px-3 sm:px-3.5 py-2 rounded-lg text-xs font-extrabold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-all cursor-pointer ${
              premiumStatus.unlocked
                ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                : 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 hover:opacity-95 shadow-lg shadow-amber-500/20'
            }`}
          >
            <Crown className="w-3.5 h-3.5" />
            <span>{premiumStatus.unlocked ? 'PREMIUM ACTIVE' : 'VEXORA PREMIUM'}</span>
          </button>
          <button
            type="button"
            onClick={() => openSettings('home')}
            data-testid="home-settings-button"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-[var(--vx-text)] hover:border-violet-500 hover:bg-[var(--vx-surface-3)] cursor-pointer transition-colors"
            aria-label="Open Settings"
            title="Settings"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            onClick={onOpenNewProject}
            className="min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold text-white bg-gradient-to-r from-violet-600 to-blue-600 hover:opacity-95 whitespace-nowrap shrink-0 inline-flex items-center gap-2 shadow-lg shadow-violet-600/20"
          >
            <Plus className="w-4 h-4" />
            <span>New Project</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-8 py-6 pb-24 md:pb-10 space-y-8">
        {/* Recovery Banner if unsaved autosave exists */}
        {recoveryProject && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-violet-500/40 bg-violet-500/10">
            <div>
              <div className="text-sm font-bold text-[var(--vx-text)]">
                Unsaved Workspace Snapshot Available
              </div>
              <div className="text-xs text-[var(--vx-text-muted)]">
                "{recoveryProject.settings.name}" · {recoveryProject.clips.length} clip(s) · {formatDate(recoveryProject.updatedAt)}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={dismissRecovery}
                className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[var(--vx-border)] text-xs font-medium"
              >
                Discard
              </button>
              <button
                onClick={restoreRecovery}
                className="min-h-[38px] px-4 py-1.5 rounded-lg bg-violet-600 text-white text-xs font-semibold"
              >
                Recover Project
              </button>
            </div>
          </div>
        )}

        {/* Hero Welcome & Quick Actions */}
        <section className="rounded-2xl border border-[var(--vx-border)] bg-[var(--vx-surface)] p-5 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-2xl space-y-2.5">
            <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-balance">
              Create motion, effects, and cinema edits in VEXORA.
            </h1>
            <p className="text-sm sm:text-base text-[var(--vx-text-muted)] leading-relaxed">
              Welcome to your cross-platform editing studio. Start a new composition, open a saved project, import
              footage directly, or explore over 95 real-time effects and transitions.
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                onClick={onOpenNewProject}
                data-tutorial-target="home-new-project-btn"
                className="min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-violet-600 to-blue-600 hover:opacity-95 inline-flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                <span>New Project</span>
              </button>
              <button
                onClick={() => setScreen('templates')}
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-violet-500/40 bg-violet-500/15 hover:bg-violet-500/25 text-sm font-semibold inline-flex items-center gap-2 text-violet-200 transition-colors"
              >
                <Compass className="w-4 h-4 text-violet-400" />
                <span>Templates</span>
              </button>
              <button
                onClick={() => projectInputRef.current?.click()}
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-sm font-semibold inline-flex items-center gap-2 hover:opacity-90"
              >
                <FolderOpen className="w-4 h-4 text-violet-400" />
                <span>Open Project File</span>
              </button>
              <button
                onClick={() => mediaInputRef.current?.click()}
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-sm font-semibold inline-flex items-center gap-2 hover:opacity-90"
              >
                <Upload className="w-4 h-4 text-blue-400" />
                <span>Import Media</span>
              </button>
              <button
                type="button"
                onClick={() => openPremiumModal()}
                className={`min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-extrabold inline-flex items-center gap-2 transition-all ${
                  premiumStatus.unlocked
                    ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    : 'border border-amber-400/50 bg-gradient-to-r from-amber-500/20 to-orange-500/20 text-amber-300 hover:from-amber-500/30 hover:to-orange-500/30'
                }`}
              >
                <Crown className="w-4 h-4 text-amber-400" />
                <span>{premiumStatus.unlocked ? 'VEXORA PREMIUM UNLOCKED' : 'VEXORA PREMIUM · $3'}</span>
              </button>
            </div>
          </div>

          <div className="w-full lg:w-80 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[var(--vx-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search projects, templates..."
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>
            <div className="text-xs text-[var(--vx-text-muted)] flex items-center justify-between px-1">
              <span>Active Device: <strong className="text-[var(--vx-text)] capitalize">{deviceFormFactor}</strong></span>
              <button onClick={onOpenStatus} className="text-violet-400 hover:underline font-medium">
                Feature Status & QA
              </button>
            </div>
          </div>
        </section>

        {/* Section Content */}
        {section === 'projects' && (
          <div className="space-y-8">
            <section>
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display text-lg font-bold">Recent Projects</h2>
                <span className="text-xs text-[var(--vx-text-muted)] tabular-nums">
                  {filteredProjects.length} saved locally
                </span>
              </div>

              {filteredProjects.length === 0 ? (
                <div className="rounded-2xl border border-[var(--vx-border)] bg-[var(--vx-surface)] p-10 text-center space-y-3">
                  <Film className="w-10 h-10 text-violet-400 mx-auto" />
                  <h3 className="font-display text-base font-bold">No Saved Projects Yet</h3>
                  <p className="text-xs sm:text-sm text-[var(--vx-text-muted)] max-w-md mx-auto">
                    Create a new project or pick one of the ready-made starter templates below to enter the multitrack studio.
                  </p>
                  <button
                    onClick={onOpenNewProject}
                    className="min-h-[42px] px-5 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 text-white text-sm font-semibold inline-flex items-center gap-2"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Create First Project</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {filteredProjects.map((prj) => (
                    <div
                      key={prj.id}
                      className="rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface)] p-3 flex flex-col gap-3 hover:border-violet-500/40 transition-colors"
                    >
                      <button onClick={() => openExistingProject(prj)} className="text-left block w-full">
                        {renderProjectPreviewBox(prj)}
                      </button>

                      <div className="min-w-0">
                        {renamingId === prj.id ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              renameProjectById(prj.id, renameValue);
                              setRenamingId(null);
                            }}
                            className="flex gap-1.5"
                          >
                            <input
                              type="text"
                              value={renameValue}
                              onChange={(e) => setRenameValue(e.target.value)}
                              autoFocus
                              onBlur={() => setRenamingId(null)}
                              className="flex-1 px-2 py-1 rounded border border-violet-500 bg-[var(--vx-surface-2)] text-xs"
                            />
                          </form>
                        ) : (
                          <div className="font-semibold text-sm truncate">{prj.settings.name}</div>
                        )}
                        <div className="text-[11px] text-[var(--vx-text-muted)] mt-0.5 tabular-nums">
                          {prj.settings.width}×{prj.settings.height} · {prj.settings.fps} fps · {formatDate(prj.updatedAt)}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-1 pt-1 border-t border-[var(--vx-border)]">
                        <button
                          onClick={() => openExistingProject(prj)}
                          className="min-h-[34px] px-3 py-1.5 rounded-lg bg-[var(--vx-surface-2)] hover:bg-violet-600 hover:text-white text-xs font-semibold transition-colors"
                        >
                          Open
                        </button>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => {
                              setRenamingId(prj.id);
                              setRenameValue(prj.settings.name);
                            }}
                            title="Rename Project"
                            aria-label={`Rename ${prj.settings.name}`}
                            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg hover:bg-[var(--vx-surface-2)] text-[var(--vx-text-muted)]"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => duplicateProjectById(prj.id)}
                            title="Duplicate Project"
                            aria-label={`Duplicate ${prj.settings.name}`}
                            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg hover:bg-[var(--vx-surface-2)] text-[var(--vx-text-muted)]"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() =>
                              askConfirm({
                                title: 'Delete Project Permanently?',
                                message: `Are you sure you want to delete "${prj.settings.name}"? This action cannot be undone.`,
                                confirmLabel: 'Delete Project',
                                destructive: true,
                                onConfirm: () => deleteProjectById(prj.id),
                              })
                            }
                            title="Delete Project"
                            aria-label={`Delete ${prj.settings.name}`}
                            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg hover:bg-rose-500/15 text-rose-400"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Quick Starter Templates strip on Home */}
            <section>
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display text-lg font-bold">Starter Templates</h2>
                <button
                  onClick={() => setScreen('templates')}
                  className="text-xs text-violet-400 hover:underline font-medium"
                >
                  Open Templates Hub
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredTemplates.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface)] p-4 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="text-xs text-violet-400 font-semibold">{tpl.category}</div>
                      <h3 className="font-display text-base font-bold mt-0.5">{tpl.name}</h3>
                      <p className="text-xs text-[var(--vx-text-muted)] mt-1 leading-relaxed">{tpl.description}</p>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-[var(--vx-border)]">
                      <span className="text-[11px] text-[var(--vx-text-muted)] font-mono-num">
                        {tpl.resolution} · {tpl.fps} fps · {tpl.aspectRatio}
                      </span>
                      <button
                        onClick={() => handleUseTemplate(tpl.id)}
                        className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-[var(--vx-surface-2)] hover:bg-gradient-to-r hover:from-violet-600 hover:to-blue-600 hover:text-white text-xs font-semibold transition-colors"
                      >
                        Use Template
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {section === 'effects' && (
          <section className="rounded-2xl border border-[var(--vx-border)] bg-[var(--vx-surface)] p-4 sm:p-6 min-h-[600px] flex flex-col">
            <div className="mb-3">
              <h2 className="font-display text-xl font-bold">VEXORA Effects Library</h2>
              <p className="text-xs text-[var(--vx-text-muted)]">
                Every thumbnail below is rendered live by its real pixel, distortion, glow, glitch, or 3D algorithm. Hover animated effects to preview motion.
              </p>
            </div>
            <EffectsBrowser onApplyEffect={handleTryEffectFromHome} />
          </section>
        )}

        {section === 'tutorials' && (
          <section className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-xl font-bold">Interactive Studio Tutorials</h2>
                <p className="text-xs text-[var(--vx-text-muted)] mt-0.5">
                  Launch any step-by-step interactive walkthrough to spotlight the real tools and practice live inside VEXORA.
                </p>
              </div>
              <span className="text-xs font-mono-num text-violet-400">{INTERACTIVE_TUTORIALS.length} Guided Courses</span>
            </div>

            {/* Featured Beginner Effects Tutorial */}
            {INTERACTIVE_TUTORIALS.filter((t) => t.featured).map((feat) => (
              <div
                key={feat.id}
                className="rounded-2xl border border-violet-500/40 bg-gradient-to-br from-violet-950/35 via-[var(--vx-surface)] to-blue-950/25 p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1.5 max-w-2xl">
                    <div className="flex items-center gap-2 text-xs font-bold text-violet-300">
                      <Sparkles className="w-4 h-4 text-violet-400" />
                      <span>Featured Beginner Guide · {feat.duration}</span>
                    </div>
                    <h3 className="font-display text-lg sm:text-xl font-extrabold">{feat.title}</h3>
                    <p className="text-xs sm:text-sm text-[var(--vx-text-muted)] leading-relaxed">{feat.description}</p>
                  </div>
                  <button
                    onClick={() => startTutorial(feat.id)}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 hover:opacity-95 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 shrink-0 shadow-lg shadow-violet-600/25"
                  >
                    <Play className="w-4 h-4" />
                    <span>Start Interactive Tutorial</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-2 border-t border-[var(--vx-border)]">
                  {feat.steps.slice(0, 8).map((s) => (
                    <div key={s.id} className="text-[11px] text-[var(--vx-text-muted)] truncate">
                      {s.title}
                    </div>
                  ))}
                  {feat.steps.length > 8 && (
                    <div className="text-[11px] font-semibold text-violet-400">
                      + {feat.steps.length - 8} more guided steps (through Export)
                    </div>
                  )}
                </div>
              </div>
            ))}

            {/* Full Interactive Tutorial Library Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {INTERACTIVE_TUTORIALS.filter((t) => !t.featured).map((tut) => (
                <div
                  key={tut.id}
                  className="rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface)] p-5 flex flex-col justify-between gap-4 hover:border-violet-500/40 transition-colors"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-violet-400">{tut.category}</span>
                      <span className="text-[11px] font-mono-num text-[var(--vx-text-muted)]">{tut.duration}</span>
                    </div>
                    <h3 className="font-display text-base font-bold">{tut.title}</h3>
                    <p className="text-xs text-[var(--vx-text-muted)] leading-relaxed">{tut.description}</p>
                    <ol className="space-y-1 text-[11px] text-[var(--vx-text-muted)] list-decimal list-inside leading-relaxed">
                      {tut.steps.map((s) => (
                        <li key={s.id}>{s.title}</li>
                      ))}
                    </ol>
                  </div>
                  <div className="pt-2 border-t border-[var(--vx-border)] flex justify-end">
                    <button
                      onClick={() => startTutorial(tut.id)}
                      className="min-h-[38px] px-4 py-2 rounded-lg bg-[var(--vx-surface-2)] hover:bg-gradient-to-r hover:from-violet-600 hover:to-blue-600 hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Start Tutorial</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {section === 'support' && (
          <section className="rounded-2xl border border-[var(--vx-border)] bg-[var(--vx-surface)] p-6 space-y-4">
            <h2 className="font-display text-xl font-bold">Help, Compatibility & Diagnostics</h2>
            <p className="text-sm text-[var(--vx-text-muted)] leading-relaxed max-w-2xl">
              VEXORA stores your projects and media locally in your browser via IndexedDB. Use Export Project (.vexora)
              to back up or move project structures between Windows, macOS, iPad, iPhone, and Android devices.
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                onClick={onOpenStatus}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 text-white text-xs font-semibold"
              >
                Feature Status & Engine Diagnostics
              </button>
              <button
                type="button"
                onClick={() => openSettings('home')}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs font-semibold hover:border-violet-500 transition-colors cursor-pointer"
              >
                Open User Preferences
              </button>
            </div>
          </section>
        )}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 border-t border-[var(--vx-border)] bg-[var(--vx-surface)]/95 backdrop-blur-md grid grid-cols-5 h-16">
        {(
          [
            ['projects', 'Projects', <Layers key="l" className="w-5 h-5" />],
            ['templates', 'Templates', <Film key="f" className="w-5 h-5" />],
            ['effects', 'Effects', <Sparkles key="s" className="w-5 h-5" />],
            ['tutorials', 'Learn', <BookOpen key="b" className="w-5 h-5" />],
            ['support', 'Help', <HelpCircle key="h" className="w-5 h-5" />],
          ] as const
        ).map(([id, label, icon]) => (
          <button
            key={id}
            onClick={() => {
              if (id === 'templates') {
                setScreen('templates');
              } else {
                setSection(id);
              }
            }}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
              id !== 'templates' && section === id ? 'text-violet-400' : 'text-[var(--vx-text-muted)]'
            }`}
          >
            {icon}
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
};
