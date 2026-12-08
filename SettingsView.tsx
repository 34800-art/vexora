import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Check,
  Cpu,
  Download,
  Film,
  HardDrive,
  Home,
  Keyboard,
  Layers,
  Monitor,
  Palette,
  RotateCcw,
  Shield,
  Sliders,
  Sparkles,
  Upload,
  User,
  Volume2,
} from 'lucide-react';
import { useVexora } from '../state/useVexoraStore';
import {
  clearAutosaveSnapshot,
  clearMediaCacheBlobs,
  getStorageEstimate,
  mergeWithDefaultSettings,
} from '../storage/indexedDb';
import { VexoraSettings } from '../types/vexora';
import { createDefaultSettings } from '../utils/defaults';
import { formatBytes } from '../utils/math';
import { VexoraLogo } from './VexoraLogo';

export type SettingsTab =
  | 'general'
  | 'appearance'
  | 'editor'
  | 'performance'
  | 'media'
  | 'audio'
  | 'export'
  | 'interface'
  | 'shortcuts'
  | 'device'
  | 'storage'
  | 'notifications'
  | 'account'
  | 'privacy'
  | 'about';

export const SETTINGS_CATEGORIES: { id: SettingsTab; label: string; icon: React.ReactNode }[] = [
  { id: 'general', label: 'General', icon: <Sliders className="w-4 h-4" /> },
  { id: 'appearance', label: 'Appearance', icon: <Palette className="w-4 h-4" /> },
  { id: 'editor', label: 'Editor', icon: <Layers className="w-4 h-4" /> },
  { id: 'performance', label: 'Performance', icon: <Cpu className="w-4 h-4" /> },
  { id: 'media', label: 'Media', icon: <Film className="w-4 h-4" /> },
  { id: 'audio', label: 'Audio', icon: <Volume2 className="w-4 h-4" /> },
  { id: 'export', label: 'Export', icon: <Download className="w-4 h-4" /> },
  { id: 'interface', label: 'Interface', icon: <Monitor className="w-4 h-4" /> },
  { id: 'shortcuts', label: 'Keyboard Shortcuts', icon: <Keyboard className="w-4 h-4" /> },
  { id: 'device', label: 'Device Settings', icon: <Monitor className="w-4 h-4" /> },
  { id: 'storage', label: 'Storage', icon: <HardDrive className="w-4 h-4" /> },
  { id: 'notifications', label: 'Notifications', icon: <Bell className="w-4 h-4" /> },
  { id: 'account', label: 'Account', icon: <User className="w-4 h-4" /> },
  { id: 'privacy', label: 'Privacy', icon: <Shield className="w-4 h-4" /> },
  { id: 'about', label: 'About VEXORA', icon: <Sparkles className="w-4 h-4" /> },
];

const SHORTCUT_DESCRIPTIONS: Record<keyof VexoraSettings['shortcuts'], { label: string; desc: string }> = {
  playPause: { label: 'Play / Pause', desc: 'Toggle timeline preview playback.' },
  stepBack: { label: 'Previous Frame', desc: 'Step backward by one exact composition frame.' },
  stepForward: { label: 'Next Frame', desc: 'Step forward by one exact composition frame.' },
  split: { label: 'Split Clip', desc: 'Cut the selected clip at the active playhead position.' },
  deleteClip: { label: 'Delete Clip', desc: 'Remove the currently selected clip from the timeline.' },
  undo: { label: 'Undo', desc: 'Step backward through the editing history stack.' },
  redo: { label: 'Redo', desc: 'Re-apply the last undone timeline edit.' },
  copy: { label: 'Copy Clip', desc: 'Copy selected clip properties, effects, and keyframes.' },
  paste: { label: 'Paste Clip', desc: 'Insert copied clip at the current playhead.' },
  duplicate: { label: 'Duplicate Clip', desc: 'Place an immediate clone right after the selected clip.' },
  save: { label: 'Save Project', desc: 'Save project changes persistently to IndexedDB.' },
  fullscreen: { label: 'Freeze Frame / Toggle', desc: 'Toggle freeze-frame capture at playhead.' },
  exportVideo: { label: 'Export Video', desc: 'Open the VEXORA video export pipeline.' },
};

export const SettingsView: React.FC<{ onOpenStatus: () => void }> = ({ onOpenStatus }) => {
  const {
    settings,
    updateSettings,
    resetAllSettings,
    project,
    previousScreen,
    setScreen,
    goBackFromSettings,
    deviceFormFactor,
    recentProjects,
    notify,
    askConfirm,
  } = useVexora();

  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
  const [storageInfo, setStorageInfo] = useState({ usedBytes: 0, quotaBytes: 0 });
  const [gpuInfo, setGpuInfo] = useState<string>('Detecting...');
  const [viewportSize, setViewportSize] = useState<string>(() =>
    typeof window !== 'undefined' ? `${window.innerWidth} × ${window.innerHeight}` : '—'
  );
  const [capturingShortcutKey, setCapturingShortcutKey] = useState<keyof VexoraSettings['shortcuts'] | null>(null);
  const [accountSavedBadge, setAccountSavedBadge] = useState(false);
  const settingsImportRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    getStorageEstimate().then(setStorageInfo);
    try {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      if (gl) {
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'WebGL Enabled';
        setGpuInfo(name);
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      } else {
        setGpuInfo('WebGL Unavailable (2D Canvas Fallback)');
      }
    } catch {
      setGpuInfo('Standard Browser Graphics');
    }
  }, []);

  useEffect(() => {
    const onResize = () => setViewportSize(`${window.innerWidth} × ${window.innerHeight}`);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!capturingShortcutKey) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        setCapturingShortcutKey(null);
        return;
      }
      if (['Control', 'Meta', 'Shift', 'Alt'].includes(e.key)) return;
      const parts: string[] = [];
      if (e.ctrlKey || e.metaKey) parts.push('Mod');
      if (e.shiftKey) parts.push('Shift');
      parts.push(e.code || e.key);
      const binding = parts.join('+');
      updateSettings((s) => ({
        ...s,
        shortcuts: { ...s.shortcuts, [capturingShortcutKey]: binding },
      }));
      setCapturingShortcutKey(null);
      notify(`Updated shortcut to ${binding}`, 'success');
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [capturingShortcutKey, updateSettings, notify]);

  const handleClearUnusedCache = async () => {
    const activeIds = new Set<string>();
    for (const p of recentProjects) {
      for (const m of p.media) activeIds.add(m.id);
    }
    if (project) {
      for (const m of project.media) activeIds.add(m.id);
    }
    const cleared = await clearMediaCacheBlobs(activeIds);
    setStorageInfo(await getStorageEstimate());
    notify(`Cleared ${cleared} orphaned media cache item(s).`, 'success');
  };

  const handleClearRecovery = async () => {
    await clearAutosaveSnapshot();
    notify('Cleared autosave crash-recovery snapshot.', 'info');
  };

  const handleExportSettingsFile = () => {
    const blob = new Blob([JSON.stringify(settings, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'vexora-settings-backup.json';
    a.click();
    URL.revokeObjectURL(url);
    notify('Downloaded VEXORA settings backup (.json).', 'success');
  };

  const handleImportSettingsFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<VexoraSettings>;
      const merged = mergeWithDefaultSettings(parsed);
      updateSettings(() => merged);
      notify('Restored VEXORA settings from backup file.', 'success');
    } catch {
      notify('Invalid settings JSON file.', 'error');
    }
  };

  const SettingRow: React.FC<{ title: string; description: string; control: React.ReactNode }> = ({
    title,
    description,
    control,
  }) => (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-4 border-b border-[var(--vx-border)] last:border-b-0">
      <div className="max-w-lg">
        <div className="text-sm font-semibold text-[var(--vx-text)]">{title}</div>
        <div className="text-xs text-[var(--vx-text-muted)] mt-0.5 leading-relaxed">{description}</div>
      </div>
      <div className="shrink-0">{control}</div>
    </div>
  );

  const storagePct =
    storageInfo.quotaBytes > 0
      ? Math.min(100, Math.round((storageInfo.usedBytes / storageInfo.quotaBytes) * 1000) / 10)
      : 0;

  return (
    <div
      data-testid="settings-page"
      className="min-h-screen flex flex-col bg-[var(--vx-bg)] text-[var(--vx-text)]"
    >
      <input
        ref={settingsImportRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            handleImportSettingsFile(f);
            e.target.value = '';
          }
        }}
      />

      {/* Sticky Header with Back Navigation */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-[var(--vx-border)] bg-[var(--vx-surface)]">
        <div className="flex items-center gap-2.5 min-w-0">
          {previousScreen === 'editor' && project && (
            <button
              type="button"
              onClick={goBackFromSettings}
              data-testid="settings-back-previous"
              className="min-h-[40px] px-3 py-2 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 text-white text-xs font-semibold inline-flex items-center gap-2 hover:opacity-95 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Editor</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setScreen('home')}
            data-testid="settings-back-home"
            className="min-h-[40px] px-3.5 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] hover:border-violet-500 text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            {previousScreen === 'editor' && project ? (
              <Home className="w-4 h-4 text-violet-400" />
            ) : (
              <ArrowLeft className="w-4 h-4 text-violet-400" />
            )}
            <span>Back to Home</span>
          </button>

          <div className="hidden sm:flex items-center gap-2.5 pl-2 border-l border-[var(--vx-border)] min-w-0">
            <VexoraLogo size={26} showWordmark={false} />
            <div className="min-w-0">
              <h1 className="font-display text-base sm:text-lg font-bold truncate">VEXORA Settings</h1>
              {project && (
                <div className="text-[11px] text-[var(--vx-text-muted)] truncate">
                  Active project kept open: {project.settings.name}
                </div>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() =>
            askConfirm({
              title: 'Reset All Settings?',
              message:
                'This restores every General, Appearance, Editor, Performance, Audio, Export, Notification, Privacy, and Shortcut setting to VEXORA factory defaults.',
              confirmLabel: 'Reset Defaults',
              destructive: true,
              onConfirm: resetAllSettings,
            })
          }
          className="min-h-[40px] px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] hover:border-rose-500/50 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Reset All</span>
        </button>
      </header>

      {/* Main Split Content */}
      <div className="flex-1 flex flex-col md:flex-row max-w-6xl w-full mx-auto p-4 sm:p-6 gap-6">
        <nav
          aria-label="Settings Categories"
          className="md:w-64 shrink-0 flex md:flex-col gap-1 overflow-x-auto pb-2 md:pb-0"
        >
          {SETTINGS_CATEGORIES.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              data-testid={`settings-tab-${tab.id}`}
              className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white shadow-md shadow-violet-600/20'
                  : 'text-[var(--vx-text-muted)] hover:bg-[var(--vx-surface)] hover:text-[var(--vx-text)]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </nav>

        <main className="flex-1 rounded-2xl border border-[var(--vx-border)] bg-[var(--vx-surface)] p-5 sm:p-6 min-w-0">
          {/* 1. GENERAL */}
          {activeTab === 'general' && (
            <div data-testid="settings-panel-general">
              <h2 className="font-display text-base font-bold mb-2">General Preferences</h2>
              <SettingRow
                title="Application Language"
                description="Selects interface language tag and localization preference."
                control={
                  <select
                    value={settings.general.language}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        general: { ...s.general, language: e.target.value as typeof s.general.language },
                      }))
                    }
                    className="px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs font-medium"
                  >
                    <option value="en">English</option>
                    <option value="nl">Nederlands</option>
                    <option value="fr">Français</option>
                    <option value="de">Deutsch</option>
                    <option value="es">Español</option>
                    <option value="ja">日本語</option>
                  </select>
                }
              />
              <SettingRow
                title="Startup Screen"
                description="Opens VEXORA on the Home Screen or shows crash recovery prompt immediately when available."
                control={
                  <select
                    value={settings.general.startupScreen}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        general: { ...s.general, startupScreen: e.target.value as 'home' | 'last-project' },
                      }))
                    }
                    className="px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs font-medium"
                  >
                    <option value="home">VEXORA Home Screen</option>
                    <option value="last-project">Home + Recovery Prompt</option>
                  </select>
                }
              />
              <SettingRow
                title="Default Project Name"
                description="Pre-filled project title when creating a new composition."
                control={
                  <input
                    type="text"
                    value={settings.general.defaultProjectName}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        general: { ...s.general, defaultProjectName: e.target.value },
                      }))
                    }
                    className="w-48 px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs"
                  />
                }
              />
              <SettingRow
                title="Default Workspace Location"
                description="Label assigned to newly created project storage locations."
                control={
                  <input
                    type="text"
                    value={settings.general.defaultLocation}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        general: { ...s.general, defaultLocation: e.target.value },
                      }))
                    }
                    className="w-48 px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs"
                  />
                }
              />
              <SettingRow
                title="Autosave & Crash Recovery"
                description="Automatically writes timeline recovery snapshots to IndexedDB while editing."
                control={
                  <input
                    type="checkbox"
                    checked={settings.general.autosave}
                    onChange={(e) =>
                      updateSettings((s) => ({ ...s, general: { ...s.general, autosave: e.target.checked } }))
                    }
                    className="w-5 h-5 accent-violet-600 cursor-pointer"
                  />
                }
              />
              <SettingRow
                title="Autosave Interval"
                description="Seconds between automatic background recovery snapshots."
                control={
                  <select
                    value={settings.general.autosaveIntervalSec}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        general: { ...s.general, autosaveIntervalSec: Number(e.target.value) },
                      }))
                    }
                    className="px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs font-mono-num"
                  >
                    <option value={10}>10 sec</option>
                    <option value={20}>20 sec</option>
                    <option value={45}>45 sec</option>
                    <option value={90}>90 sec</option>
                  </select>
                }
              />
              <SettingRow
                title="Confirmation Dialogs"
                description="Prompts before non-destructive workspace switches; destructive deletes always ask confirmation."
                control={
                  <input
                    type="checkbox"
                    checked={settings.general.confirmDialogs}
                    onChange={(e) =>
                      updateSettings((s) => ({ ...s, general: { ...s.general, confirmDialogs: e.target.checked } }))
                    }
                    className="w-5 h-5 accent-violet-600 cursor-pointer"
                  />
                }
              />
            </div>
          )}

          {/* 2. APPEARANCE */}
          {activeTab === 'appearance' && (
            <div data-testid="settings-panel-appearance">
              <h2 className="font-display text-base font-bold mb-2">Appearance & Theme</h2>
              <SettingRow
                title="Theme Mode"
                description="Switches VEXORA immediately between Studio Dark and Daylight Studio Light themes."
                control={
                  <div className="flex items-center gap-2">
                    {(
                      [
                        ['dark', 'Studio Dark'],
                        ['light', 'Studio Light'],
                      ] as const
                    ).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        data-testid={`theme-option-${mode}`}
                        onClick={() =>
                          updateSettings((s) => ({ ...s, general: { ...s.general, theme: mode } }))
                        }
                        className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                          settings.general.theme === mode
                            ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white border-transparent'
                            : 'bg-[var(--vx-surface-2)] border-[var(--vx-border)] text-[var(--vx-text)]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                }
              />
              <SettingRow
                title="Accent Gradient Palette"
                description="Sets active highlight CSS variables across sliders, focus borders, and studio controls."
                control={
                  <select
                    value={settings.general.accentColor}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        general: { ...s.general, accentColor: e.target.value as typeof s.general.accentColor },
                      }))
                    }
                    className="px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs font-medium"
                  >
                    <option value="purple-blue">Purple & Electric Blue</option>
                    <option value="electric-blue">Electric Blue & Cyan</option>
                    <option value="violet-rose">Violet & Crimson Rose</option>
                    <option value="cyan-indigo">Cyan & Indigo</option>
                  </select>
                }
              />
              <SettingRow
                title="Interface Scale"
                description={`Scales typography and spacing cleanly across the workspace (${Math.round(
                  settings.general.interfaceScale * 100
                )}%).`}
                control={
                  <div className="flex items-center gap-2.5">
                    <input
                      type="range"
                      min={0.85}
                      max={1.15}
                      step={0.05}
                      value={settings.general.interfaceScale}
                      onChange={(e) =>
                        updateSettings((s) => ({
                          ...s,
                          general: { ...s.general, interfaceScale: Number(e.target.value) },
                        }))
                      }
                      className="vx-slider w-36"
                    />
                    <span className="text-xs font-mono-num w-11 text-right">
                      {Math.round(settings.general.interfaceScale * 100)}%
                    </span>
                  </div>
                }
              />
              <SettingRow
                title="Compact Controls Mode"
                description="Reduces padding across timeline rows and inspector sliders for dense high-track workflows."
                control={
                  <input
                    type="checkbox"
                    checked={settings.interfacePrefs.compactMode}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        interfacePrefs: { ...s.interfacePrefs, compactMode: e.target.checked },
                      }))
                    }
                    className="w-5 h-5 accent-violet-600 cursor-pointer"
                  />
                }
              />
              <SettingRow
                title="Reduce UI Motion"
                description="Disables interface transitions and animations while preserving your video canvas playback."
                control={
                  <input
                    type="checkbox"
                    checked={settings.general.reduceMotion}
                    onChange={(e) =>
                      updateSettings((s) => ({ ...s, general: { ...s.general, reduceMotion: e.target.checked } }))
                    }
                    className="w-5 h-5 accent-violet-600 cursor-pointer"
                  />
                }
              />
            </div>
          )}

          {/* 3. EDITOR */}
          {activeTab === 'editor' && (
            <div data-testid="settings-panel-editor">
              <h2 className="font-display text-base font-bold mb-2">Editor & Sequence Defaults</h2>
              <SettingRow
                title="Default Project Resolution"
                description="Pre-selected canvas resolution when creating new projects."
                control={
                  <select
                    value={`${settings.editor.defaultWidth}x${settings.editor.defaultHeight}`}
                    onChange={(e) => {
                      const [w, h] = e.target.value.split('x').map(Number);
                      updateSettings((s) => ({ ...s, editor: { ...s.editor, defaultWidth: w, defaultHeight: h } }));
                    }}
                    className="px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs font-mono-num"
                  >
                    <option value="3840x2160">3840 × 2160 (4K)</option>
                    <option value="2560x1440">2560 × 1440 (2K)</option>
                    <option value="1920x1080">1920 × 1080 (1080p)</option>
                    <option value="1280x720">1280 × 720 (720p)</option>
                    <option value="1080x1920">1080 × 1920 (9:16 Vertical)</option>
                    <option value="1080x1080">1080 × 1080 (1:1 Square)</option>
                  </select>
                }
              />
              <SettingRow
                title="Default Aspect Ratio"
                description="Default frame aspect preset in the New Project dialog."
                control={
                  <select
                    value={settings.editor.defaultAspectRatio}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        editor: { ...s.editor, defaultAspectRatio: e.target.value },
                      }))
                    }
                    className="px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs font-mono-num"
                  >
                    <option value="16:9">16:9 Widescreen</option>
                    <option value="9:16">9:16 Vertical</option>
                    <option value="1:1">1:1 Square</option>
                    <option value="4:3">4:3 Classic</option>
                    <option value="21:9">21:9 Cinema</option>
                  </select>
                }
              />
              <SettingRow
                title="Default Frame Rate"
                description="Base timeline FPS for newly created projects."
                control={
                  <select
                    value={settings.editor.defaultFps}
                    onChange={(e) =>
                      updateSettings((s) => ({ ...s, editor: { ...s.editor, defaultFps: Number(e.target.value) } }))
                    }
                    className="px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs font-mono-num"
                  >
                    <option value={24}>24 FPS</option>
                    <option value={25}>25 FPS</option>
                    <option value={30}>30 FPS</option>
                    <option value={60}>60 FPS</option>
                    <option value={120}>120 FPS</option>
                  </select>
                }
              />
              <SettingRow
                title="Default Preview Quality"
                description="Initial live canvas downscaling factor for new projects."
                control={
                  <select
                    value={settings.editor.defaultPreviewQuality}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        editor: { ...s.editor, defaultPreviewQuality: e.target.value as 'full' | 'half' | 'quarter' },
                      }))
                    }
                    className="px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs"
                  >
                    <option value="full">Full (100%)</option>
                    <option value="half">Half (50%)</option>
                    <option value="quarter">Quarter (25%)</option>
                  </select>
                }
              />
              <SettingRow
                title="Magnetic Timeline Snapping"
                description="Automatically snaps clip edges and playhead to nearby cut boundaries."
                control={
                  <input
                    type="checkbox"
                    checked={settings.editor.snapping}
                    onChange={(e) =>
                      updateSettings((s) => ({ ...s, editor: { ...s.editor, snapping: e.target.checked } }))
                    }
                    className="w-5 h-5 accent-violet-600 cursor-pointer"
                  />
                }
              />
              <SettingRow
                title="Default Timeline Zoom"
                description={`Horizontal pixels per second when opening a timeline (${settings.editor.defaultTimelineZoom} px/s).`}
                control={
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={20}
                      max={180}
                      value={settings.editor.defaultTimelineZoom}
                      onChange={(e) =>
                        updateSettings((s) => ({
                          ...s,
                          editor: { ...s.editor, defaultTimelineZoom: Number(e.target.value) },
                        }))
                      }
                      className="vx-slider w-32"
                    />
                    <span className="text-xs font-mono-num w-14 text-right">
                      {settings.editor.defaultTimelineZoom} px/s
                    </span>
                  </div>
                }
              />
              <SettingRow
                title="Default Track Row Height"
                description={`Row height for tracks in new timelines (${settings.editor.defaultTrackHeight}px).`}
                control={
                  <select
                    value={settings.editor.defaultTrackHeight}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        editor: { ...s.editor, defaultTrackHeight: Number(e.target.value) },
                      }))
                    }
                    className="px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs font-mono-num"
                  >
                    <option value={44}>Compact (44 px)</option>
                    <option value={56}>Standard (56 px)</option>
                    <option value={72}>Expanded (72 px)</option>
                    <option value={90}>Large Waveforms (90 px)</option>
                  </select>
                }
              />
              <SettingRow
                title="Default Video & Audio Tracks"
                description="Number of initial video and audio lanes generated in new projects."
                control={
                  <div className="flex items-center gap-2 text-xs">
                    <select
                      value={settings.editor.defaultVideoTracks}
                      onChange={(e) =>
                        updateSettings((s) => ({
                          ...s,
                          editor: { ...s.editor, defaultVideoTracks: Number(e.target.value) },
                        }))
                      }
                      aria-label="Default Video Tracks"
                      className="px-2.5 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] font-mono-num"
                    >
                      {[1, 2, 3, 4].map((n) => (
                        <option key={n} value={n}>{n} Video</option>
                      ))}
                    </select>
                    <select
                      value={settings.editor.defaultAudioTracks}
                      onChange={(e) =>
                        updateSettings((s) => ({
                          ...s,
                          editor: { ...s.editor, defaultAudioTracks: Number(e.target.value) },
                        }))
                      }
                      aria-label="Default Audio Tracks"
                      className="px-2.5 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] font-mono-num"
                    >
                      {[1, 2, 3, 4].map((n) => (
                        <option key={n} value={n}>{n} Audio</option>
                      ))}
                    </select>
                  </div>
                }
              />
            </div>
          )}

          {/* 4. PERFORMANCE */}
          {activeTab === 'performance' && (
            <div data-testid="settings-panel-performance">
              <h2 className="font-display text-base font-bold mb-2">Performance & Rendering Engine</h2>
              <SettingRow
                title="Preview Resolution Scale"
                description="Scales live playback canvas resolution without affecting full-resolution export."
                control={
                  <select
                    value={settings.performance.previewResolutionScale}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        performance: { ...s.performance, previewResolutionScale: Number(e.target.value) },
                      }))
                    }
                    className="px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs font-mono-num"
                  >
                    <option value={1}>100% (Full)</option>
                    <option value={0.5}>50% (Balanced)</option>
                    <option value={0.25}>25% (Fast)</option>
                  </select>
                }
              />
              <SettingRow
                title="Rendering Precision"
                description="Controls pixel filter quality during compositing passes."
                control={
                  <select
                    value={settings.performance.renderingQuality}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        performance: {
                          ...s.performance,
                          renderingQuality: e.target.value as 'high' | 'medium' | 'draft',
                        },
                      }))
                    }
                    className="px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs"
                  >
                    <option value="high">High Precision</option>
                    <option value="medium">Balanced</option>
                    <option value="draft">Draft Preview</option>
                  </select>
                }
              />
              <SettingRow
                title="Performance Profile"
                description="Balances frame accuracy against laptop or mobile battery usage."
                control={
                  <select
                    value={settings.performance.performanceMode}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        performance: {
                          ...s.performance,
                          performanceMode: e.target.value as 'quality' | 'balanced' | 'battery',
                        },
                      }))
                    }
                    className="px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs font-medium"
                  >
                    <option value="quality">Maximum Quality</option>
                    <option value="balanced">Balanced</option>
                    <option value="battery">Battery Saver</option>
                  </select>
                }
              />
              <SettingRow
                title="Max Memory Cache"
                description="Soft ceiling for decoded video frames and effect thumbnails held in memory."
                control={
                  <select
                    value={settings.performance.maxCacheMb}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        performance: { ...s.performance, maxCacheMb: Number(e.target.value) },
                      }))
                    }
                    className="px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs font-mono-num"
                  >
                    <option value={256}>256 MB</option>
                    <option value={512}>512 MB</option>
                    <option value={1024}>1,024 MB</option>
                    <option value={2048}>2,048 MB</option>
                  </select>
                }
              />
              <SettingRow
                title="Hardware Acceleration (WebCodecs / WebGL)"
                description="Uses device GPU for 3D transforms and video encoding when supported by browser."
                control={
                  <input
                    type="checkbox"
                    checked={settings.performance.hardwareAcceleration}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        performance: { ...s.performance, hardwareAcceleration: e.target.checked },
                      }))
                    }
                    className="w-5 h-5 accent-violet-600 cursor-pointer"
                  />
                }
              />
              <SettingRow
                title="GPU Layer Processing"
                description="Accelerates 3D perspective planes and camera matrices via Three.js WebGL."
                control={
                  <input
                    type="checkbox"
                    checked={settings.performance.gpuProcessing}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        performance: { ...s.performance, gpuProcessing: e.target.checked },
                      }))
                    }
                    className="w-5 h-5 accent-violet-600 cursor-pointer"
                  />
                }
              />
              <SettingRow
                title="Proxy Media Mode"
                description="Prioritizes lower-memory frame decoding on large 4K source footage."
                control={
                  <input
                    type="checkbox"
                    checked={settings.performance.proxyMedia}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        performance: { ...s.performance, proxyMedia: e.target.checked },
                      }))
                    }
                    className="w-5 h-5 accent-violet-600 cursor-pointer"
                  />
                }
              />
            </div>
          )}

          {/* 5. MEDIA */}
          {activeTab === 'media' && (
            <div data-testid="settings-panel-media">
              <h2 className="font-display text-base font-bold mb-2">Media & Asset Handling</h2>
              <SettingRow
                title="Default Import Destination"
                description="Default bin identifier for newly imported clips, fonts, and LUT files."
                control={
                  <input
                    type="text"
                    value={settings.media.defaultImportLocation}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        media: { ...s.media, defaultImportLocation: e.target.value },
                      }))
                    }
                    className="w-48 px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs"
                  />
                }
              />
              <SettingRow
                title="Thumbnail Generation Quality"
                description="Controls resolution of preview posters extracted on media import."
                control={
                  <select
                    value={settings.media.thumbnailQuality}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        media: { ...s.media, thumbnailQuality: e.target.value as 'high' | 'medium' | 'low' },
                      }))
                    }
                    className="px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs"
                  >
                    <option value="high">High Detail</option>
                    <option value="medium">Balanced</option>
                    <option value="low">Fast Low-Mem</option>
                  </select>
                }
              />
              <SettingRow
                title="Library Tile Size"
                description="Thumbnail card size inside the Media & Effects browser."
                control={
                  <select
                    value={settings.media.thumbnailSize}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        media: { ...s.media, thumbnailSize: e.target.value as 'small' | 'medium' | 'large' },
                      }))
                    }
                    className="px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs"
                  >
                    <option value="small">Small</option>
                    <option value="medium">Medium</option>
                    <option value="large">Large</option>
                  </select>
                }
              />
              <SettingRow
                title="Automatic Audio Waveform Generation"
                description="Decodes imported audio/video files to generate accurate timeline amplitude peaks."
                control={
                  <input
                    type="checkbox"
                    checked={settings.media.autoWaveform}
                    onChange={(e) =>
                      updateSettings((s) => ({ ...s, media: { ...s.media, autoWaveform: e.target.checked } }))
                    }
                    className="w-5 h-5 accent-violet-600 cursor-pointer"
                  />
                }
              />
              <SettingRow
                title="Unsupported File Warnings"
                description="Shows clear diagnostics whenever a browser cannot decode a dropped codec or container."
                control={
                  <input
                    type="checkbox"
                    checked={settings.media.warnUnsupported}
                    onChange={(e) =>
                      updateSettings((s) => ({ ...s, media: { ...s.media, warnUnsupported: e.target.checked } }))
                    }
                    className="w-5 h-5 accent-violet-600 cursor-pointer"
                  />
                }
              />
            </div>
          )}

          {/* 6. AUDIO */}
          {activeTab === 'audio' && (
            <div data-testid="settings-panel-audio">
              <h2 className="font-display text-base font-bold mb-2">Audio Engine & Mixing</h2>
              <SettingRow
                title="Master Sample Rate"
                description="Sample rate used for Web Audio mixing and Export defaults."
                control={
                  <select
                    value={settings.audio.sampleRate}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        audio: { ...s.audio, sampleRate: Number(e.target.value) as 44100 | 48000 | 96000 },
                        editor: { ...s.editor, defaultAudioSampleRate: Number(e.target.value) as 44100 | 48000 | 96000 },
                      }))
                    }
                    className="px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs font-mono-num"
                  >
                    <option value={44100}>44,100 Hz</option>
                    <option value={48000}>48,000 Hz</option>
                    <option value={96000}>96,000 Hz</option>
                  </select>
                }
              />
              <SettingRow
                title="Default Clip Gain Volume"
                description={`Initial volume assigned when adding clips to the timeline (${Math.round(
                  settings.audio.defaultVolume * 100
                )}%).`}
                control={
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={0}
                      max={2}
                      step={0.05}
                      value={settings.audio.defaultVolume}
                      onChange={(e) =>
                        updateSettings((s) => ({
                          ...s,
                          audio: { ...s.audio, defaultVolume: Number(e.target.value) },
                        }))
                      }
                      className="vx-slider w-32"
                    />
                    <span className="text-xs font-mono-num w-11 text-right">
                      {Math.round(settings.audio.defaultVolume * 100)}%
                    </span>
                  </div>
                }
              />
              <SettingRow
                title="Show Timeline Waveforms"
                description="Draws real decoded waveform bars inside timeline audio clips."
                control={
                  <input
                    type="checkbox"
                    checked={settings.audio.showWaveforms}
                    onChange={(e) =>
                      updateSettings((s) => ({ ...s, audio: { ...s.audio, showWaveforms: e.target.checked } }))
                    }
                    className="w-5 h-5 accent-violet-600 cursor-pointer"
                  />
                }
              />
              <SettingRow
                title="Live Audio Monitoring"
                description="Enables real-time Web Audio DSP output during timeline playback."
                control={
                  <input
                    type="checkbox"
                    checked={settings.audio.audioMonitoring}
                    onChange={(e) =>
                      updateSettings((s) => ({ ...s, audio: { ...s.audio, audioMonitoring: e.target.checked } }))
                    }
                    className="w-5 h-5 accent-violet-600 cursor-pointer"
                  />
                }
              />
              <SettingRow
                title="Audio Buffer Size"
                description="DSP latency buffer size; larger buffers reduce crackles on dense stacks."
                control={
                  <select
                    value={settings.audio.bufferSize}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        audio: { ...s.audio, bufferSize: Number(e.target.value) as 256 | 512 | 1024 | 2048 },
                      }))
                    }
                    className="px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs font-mono-num"
                  >
                    <option value={256}>256 samples (Low Latency)</option>
                    <option value={512}>512 samples</option>
                    <option value={1024}>1,024 samples</option>
                    <option value={2048}>2,048 samples (High Stability)</option>
                  </select>
                }
              />
            </div>
          )}

          {/* 7. EXPORT */}
          {activeTab === 'export' && (
            <div data-testid="settings-panel-export">
              <h2 className="font-display text-base font-bold mb-2">Export Pipeline Defaults</h2>
              <SettingRow
                title="Default Export Format"
                description="Preferred container selected automatically when opening the Export modal."
                control={
                  <select
                    value={settings.exportDefaults.format}
                    onChange={(e) => {
                      const fmt = e.target.value as VexoraSettings['exportDefaults']['format'];
                      const codecMap: Record<typeof fmt, VexoraSettings['exportDefaults']['codec']> = {
                        mp4: 'avc1',
                        webm: 'vp9',
                        'png-sequence': 'png',
                        wav: 'pcm',
                      };
                      updateSettings((s) => ({
                        ...s,
                        exportDefaults: { ...s.exportDefaults, format: fmt, codec: codecMap[fmt] },
                      }));
                    }}
                    className="px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs font-medium"
                  >
                    <option value="mp4">MP4 (H.264)</option>
                    <option value="webm">WebM (VP9 / VP8)</option>
                    <option value="png-sequence">PNG Image Sequence (.zip)</option>
                    <option value="wav">WAV Audio Only</option>
                  </select>
                }
              />
              <SettingRow
                title="Default Video Codec"
                description="Hardware-accelerated or high-efficiency video encoder preference."
                control={
                  <select
                    value={settings.exportDefaults.codec}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        exportDefaults: {
                          ...s.exportDefaults,
                          codec: e.target.value as VexoraSettings['exportDefaults']['codec'],
                        },
                      }))
                    }
                    className="px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs"
                  >
                    <option value="avc1">H.264 (AVC)</option>
                    <option value="vp9">VP9 (WebM)</option>
                    <option value="vp8">VP8 (Broad Compatibility)</option>
                    <option value="png">PNG Lossless Frames</option>
                    <option value="pcm">16-bit PCM Audio</option>
                  </select>
                }
              />
              <SettingRow
                title="Default Video Bitrate (Mbps)"
                description="Higher video bitrates preserve crisp motion and film grain texture."
                control={
                  <input
                    type="number"
                    min={1}
                    max={80}
                    value={settings.exportDefaults.bitrateMbps}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        exportDefaults: {
                          ...s.exportDefaults,
                          bitrateMbps: Math.max(1, Math.min(80, Number(e.target.value) || 12)),
                        },
                      }))
                    }
                    className="w-24 px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs font-mono-num"
                  />
                }
              />
              <SettingRow
                title="Default Audio Quality"
                description="Encoded audio bitrate used for MP4/WebM exports."
                control={
                  <select
                    value={settings.exportDefaults.audioQualityKbps}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        exportDefaults: {
                          ...s.exportDefaults,
                          audioQualityKbps: Number(e.target.value) as 128 | 192 | 256 | 320,
                        },
                      }))
                    }
                    className="px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs font-mono-num"
                  >
                    <option value={128}>128 kbps</option>
                    <option value={192}>192 kbps</option>
                    <option value={256}>256 kbps</option>
                    <option value={320}>320 kbps</option>
                  </select>
                }
              />
              <SettingRow
                title="Export Destination Label"
                description="Default target folder/location label displayed in export confirmations."
                control={
                  <input
                    type="text"
                    value={settings.exportDefaults.defaultExportLocation}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        exportDefaults: { ...s.exportDefaults, defaultExportLocation: e.target.value },
                      }))
                    }
                    className="w-48 px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs"
                  />
                }
              />
            </div>
          )}

          {/* 8. INTERFACE */}
          {activeTab === 'interface' && (
            <div data-testid="settings-panel-interface">
              <h2 className="font-display text-base font-bold mb-2">Interface & Workspace Panels</h2>
              <SettingRow
                title="Show Left Library Panel"
                description="Controls whether the Media, Effects, Transitions, and Text browser is visible on editor open."
                control={
                  <input
                    type="checkbox"
                    checked={settings.interfacePrefs.showLeftPanel}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        interfacePrefs: { ...s.interfacePrefs, showLeftPanel: e.target.checked },
                      }))
                    }
                    className="w-5 h-5 accent-violet-600 cursor-pointer"
                  />
                }
              />
              <SettingRow
                title="Show Right Inspector Panel"
                description="Controls whether clip Transform, Effects, Mask, and Audio controls open by default."
                control={
                  <input
                    type="checkbox"
                    checked={settings.interfacePrefs.showRightPanel}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        interfacePrefs: { ...s.interfacePrefs, showRightPanel: e.target.checked },
                      }))
                    }
                    className="w-5 h-5 accent-violet-600 cursor-pointer"
                  />
                }
              />
              <SettingRow
                title="Show Multitrack Timeline"
                description="Toggles default timeline visibility when entering the editor."
                control={
                  <input
                    type="checkbox"
                    checked={settings.interfacePrefs.showTimeline}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        interfacePrefs: { ...s.interfacePrefs, showTimeline: e.target.checked },
                      }))
                    }
                    className="w-5 h-5 accent-violet-600 cursor-pointer"
                  />
                }
              />
              <SettingRow
                title="Show Preview Safe Zones"
                description="Displays broadcast action-safe and title-safe guide overlays over the preview canvas."
                control={
                  <input
                    type="checkbox"
                    checked={settings.interfacePrefs.showSafeZones}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        interfacePrefs: { ...s.interfacePrefs, showSafeZones: e.target.checked },
                      }))
                    }
                    className="w-5 h-5 accent-violet-600 cursor-pointer"
                  />
                }
              />
              <SettingRow
                title="Show Parameter Tooltips"
                description="Displays explanatory help icons next to inspector sliders and effect settings."
                control={
                  <input
                    type="checkbox"
                    checked={settings.interfacePrefs.showTooltips}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        interfacePrefs: { ...s.interfacePrefs, showTooltips: e.target.checked },
                      }))
                    }
                    className="w-5 h-5 accent-violet-600 cursor-pointer"
                  />
                }
              />
              <SettingRow
                title="Workspace Layout Preset"
                description="Preferred panel layout emphasis inside the editing studio."
                control={
                  <select
                    value={settings.interfacePrefs.workspacePreset}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        interfacePrefs: {
                          ...s.interfacePrefs,
                          workspacePreset: e.target.value as VexoraSettings['interfacePrefs']['workspacePreset'],
                        },
                      }))
                    }
                    className="px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs"
                  >
                    <option value="standard">Standard Editing</option>
                    <option value="color">Color Grading</option>
                    <option value="motion">Motion Graphics</option>
                    <option value="audio">Audio Mixing</option>
                  </select>
                }
              />
            </div>
          )}

          {/* 9. KEYBOARD SHORTCUTS */}
          {activeTab === 'shortcuts' && (
            <div data-testid="settings-panel-shortcuts">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h2 className="font-display text-base font-bold">Keyboard Shortcuts</h2>
                  <p className="text-xs text-[var(--vx-text-muted)]">
                    Click Capture or type a binding (for example <code className="font-mono-num">Space</code>,{' '}
                    <code className="font-mono-num">KeyS</code>, or <code className="font-mono-num">Mod+KeyZ</code>).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const def = createDefaultSettings().shortcuts;
                    updateSettings((s) => ({ ...s, shortcuts: def }));
                    notify('Restored default keyboard shortcuts.', 'info');
                  }}
                  className="px-3 py-1.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs font-semibold hover:border-violet-500 cursor-pointer"
                >
                  Reset Shortcuts
                </button>
              </div>

              {(Object.entries(settings.shortcuts) as [keyof VexoraSettings['shortcuts'], string][]).map(
                ([key, binding]) => {
                  const meta = SHORTCUT_DESCRIPTIONS[key];
                  const isCapturing = capturingShortcutKey === key;
                  return (
                    <SettingRow
                      key={key}
                      title={meta.label}
                      description={meta.desc}
                      control={
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={binding}
                            aria-label={`${meta.label} keybinding`}
                            onChange={(e) =>
                              updateSettings((s) => ({
                                ...s,
                                shortcuts: { ...s.shortcuts, [key]: e.target.value },
                              }))
                            }
                            className="w-32 px-2.5 py-1.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs font-mono-num text-center"
                          />
                          <button
                            type="button"
                            onClick={() => setCapturingShortcutKey(isCapturing ? null : key)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                              isCapturing
                                ? 'bg-violet-600 text-white border-violet-400 animate-pulse'
                                : 'bg-[var(--vx-surface-2)] border-[var(--vx-border)] hover:border-violet-500'
                            }`}
                          >
                            {isCapturing ? 'Press key...' : 'Capture'}
                          </button>
                        </div>
                      }
                    />
                  );
                }
              )}
            </div>
          )}

          {/* 10. DEVICE SETTINGS */}
          {activeTab === 'device' && (
            <div data-testid="settings-panel-device">
              <h2 className="font-display text-base font-bold mb-2">Device Settings & Hardware Capabilities</h2>
              <SettingRow
                title="Active Layout Profile"
                description="Automatically adapts between Desktop Studio, Tablet Split, and Mobile Touch workspaces."
                control={<span className="text-xs font-semibold capitalize">{deviceFormFactor}</span>}
              />
              <SettingRow
                title="Viewport Resolution"
                description="Detected logical browser dimensions."
                control={<span className="text-xs font-mono-num">{viewportSize}</span>}
              />
              <SettingRow
                title="Display Pixel Density"
                description="Device pixel ratio used for high-DPI canvas crispness."
                control={
                  <span className="text-xs font-mono-num">
                    {typeof window !== 'undefined' ? `${window.devicePixelRatio || 1}×` : '1×'}
                  </span>
                }
              />
              <SettingRow
                title="Logical CPU Cores"
                description="Hardware concurrency threads reported by browser."
                control={
                  <span className="text-xs font-mono-num">
                    {typeof navigator !== 'undefined' && navigator.hardwareConcurrency
                      ? `${navigator.hardwareConcurrency} cores`
                      : 'Standard'}
                  </span>
                }
              />
              <SettingRow
                title="Touch & Stylus Input"
                description="Indicates whether coarse touch targets and pinch zoom gestures are active."
                control={
                  <span className="text-xs font-semibold">
                    {typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0
                      ? `Touch Supported (${navigator.maxTouchPoints} pts)`
                      : 'Mouse / Trackpad'}
                  </span>
                }
              />
              <SettingRow
                title="Graphics Acceleration"
                description="Detected WebGL renderer for 3D transforms and compositing."
                control={<span className="text-xs font-mono-num max-w-[240px] truncate block">{gpuInfo}</span>}
              />
            </div>
          )}

          {/* 11. STORAGE */}
          {activeTab === 'storage' && (
            <div data-testid="settings-panel-storage">
              <h2 className="font-display text-base font-bold mb-2">Storage, Backups & Cache</h2>
              <SettingRow
                title="IndexedDB Storage Used"
                description="Persistent browser storage occupied by VEXORA projects, imported media blobs, and custom presets."
                control={
                  <div className="text-right space-y-1 min-w-[180px]">
                    <div className="text-xs font-mono-num font-semibold">
                      {formatBytes(storageInfo.usedBytes)} / {formatBytes(storageInfo.quotaBytes)} ({storagePct}%)
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[var(--vx-surface-2)] overflow-hidden">
                      <div
                        style={{ width: `${storagePct}%` }}
                        className="h-full bg-gradient-to-r from-violet-500 to-blue-500"
                      />
                    </div>
                  </div>
                }
              />
              <SettingRow
                title="Storage Warning Threshold"
                description="Alerts when local IndexedDB consumption passes this megabyte threshold."
                control={
                  <select
                    value={settings.storage.storageWarningMb}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        storage: { ...s.storage, storageWarningMb: Number(e.target.value) },
                      }))
                    }
                    className="px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs font-mono-num"
                  >
                    <option value={256}>256 MB</option>
                    <option value={512}>512 MB</option>
                    <option value={1024}>1,024 MB (1 GB)</option>
                    <option value={4096}>4,096 MB (4 GB)</option>
                  </select>
                }
              />
              <SettingRow
                title="Automatic Workspace Backup"
                description="Keeps dual persistent copies across localStorage and IndexedDB."
                control={
                  <input
                    type="checkbox"
                    checked={settings.storage.autoBackup}
                    onChange={(e) =>
                      updateSettings((s) => ({ ...s, storage: { ...s.storage, autoBackup: e.target.checked } }))
                    }
                    className="w-5 h-5 accent-violet-600 cursor-pointer"
                  />
                }
              />
              <SettingRow
                title="Clean Orphaned Media Cache"
                description="Deletes stored media blobs no longer referenced by any saved project."
                control={
                  <button
                    type="button"
                    onClick={handleClearUnusedCache}
                    className="min-h-[38px] px-4 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] hover:border-violet-500 text-xs font-semibold cursor-pointer"
                  >
                    Clean Unused Cache
                  </button>
                }
              />
              <SettingRow
                title="Clear Crash Recovery Snapshot"
                description="Removes temporary autosave recovery snapshot without touching saved projects."
                control={
                  <button
                    type="button"
                    onClick={handleClearRecovery}
                    className="min-h-[38px] px-4 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] hover:border-violet-500 text-xs font-semibold cursor-pointer"
                  >
                    Clear Recovery Snapshot
                  </button>
                }
              />
              <SettingRow
                title="Backup & Restore Preferences"
                description="Export all VEXORA preferences to a JSON file or restore from a previous backup."
                control={
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleExportSettingsFile}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => settingsImportRef.current?.click()}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Import</span>
                    </button>
                  </div>
                }
              />
            </div>
          )}

          {/* 12. NOTIFICATIONS */}
          {activeTab === 'notifications' && (
            <div data-testid="settings-panel-notifications">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h2 className="font-display text-base font-bold">Notifications & Alerts</h2>
                <button
                  type="button"
                  onClick={() => notify('Notification settings are active and saved.', 'success')}
                  className="px-3 py-1.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] hover:border-violet-500 text-xs font-semibold cursor-pointer"
                >
                  Send Test Alert
                </button>
              </div>
              <SettingRow
                title="Enable Studio Notifications"
                description="Master toggle controlling all non-error toast alerts across VEXORA."
                control={
                  <input
                    type="checkbox"
                    checked={settings.notifications.enabled && settings.general.notifications}
                    onChange={(e) => {
                      const val = e.target.checked;
                      updateSettings((s) => ({
                        ...s,
                        general: { ...s.general, notifications: val },
                        notifications: { ...s.notifications, enabled: val },
                      }));
                    }}
                    className="w-5 h-5 accent-violet-600 cursor-pointer"
                  />
                }
              />
              <SettingRow
                title="Export Completion Alerts"
                description="Displays a toast alert when MP4, WebM, PNG ZIP, or WAV exports complete."
                control={
                  <input
                    type="checkbox"
                    checked={settings.notifications.exportComplete}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        notifications: { ...s.notifications, exportComplete: e.target.checked },
                      }))
                    }
                    className="w-5 h-5 accent-violet-600 cursor-pointer"
                  />
                }
              />
              <SettingRow
                title="Autosave Status Notifications"
                description="Shows subtle feedback whenever a background recovery snapshot is captured."
                control={
                  <input
                    type="checkbox"
                    checked={settings.notifications.autosaveAlerts}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        notifications: { ...s.notifications, autosaveAlerts: e.target.checked },
                      }))
                    }
                    className="w-5 h-5 accent-violet-600 cursor-pointer"
                  />
                }
              />
              <SettingRow
                title="Storage Quota Warnings"
                description="Warns when local media cache exceeds the configured Storage threshold."
                control={
                  <input
                    type="checkbox"
                    checked={settings.notifications.storageWarnings}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        notifications: { ...s.notifications, storageWarnings: e.target.checked },
                      }))
                    }
                    className="w-5 h-5 accent-violet-600 cursor-pointer"
                  />
                }
              />
              <SettingRow
                title="Subtle Notification Sound Chime"
                description="Plays a crisp synthesized Web Audio tone alongside completion and error alerts."
                control={
                  <input
                    type="checkbox"
                    checked={settings.notifications.soundChime}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        notifications: { ...s.notifications, soundChime: e.target.checked },
                      }))
                    }
                    className="w-5 h-5 accent-violet-600 cursor-pointer"
                  />
                }
              />
            </div>
          )}

          {/* 13. ACCOUNT */}
          {activeTab === 'account' && (
            <div data-testid="settings-panel-account" className="space-y-2">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h2 className="font-display text-base font-bold">Account & Studio Profile</h2>
                {accountSavedBadge && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                    <Check className="w-3.5 h-3.5" /> Saved Locally
                  </span>
                )}
              </div>
              <SettingRow
                title="Display Name"
                description="Creator name displayed in your local studio profile and project attribution."
                control={
                  <input
                    type="text"
                    value={settings.account.displayName}
                    onChange={(e) => {
                      updateSettings((s) => ({
                        ...s,
                        account: { ...s.account, displayName: e.target.value },
                      }));
                      setAccountSavedBadge(true);
                    }}
                    className="w-56 px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs"
                  />
                }
              />
              <SettingRow
                title="Creator Handle"
                description="Unique studio handle used for creator metadata."
                control={
                  <input
                    type="text"
                    value={settings.account.username}
                    onChange={(e) => {
                      updateSettings((s) => ({
                        ...s,
                        account: { ...s.account, username: e.target.value.replace(/\s+/g, '_') },
                      }));
                      setAccountSavedBadge(true);
                    }}
                    className="w-56 px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs font-mono-num"
                  />
                }
              />
              <SettingRow
                title="Studio Email"
                description="Optional contact email stored strictly inside your local persistent settings."
                control={
                  <input
                    type="email"
                    value={settings.account.email}
                    placeholder="creator@studio.local"
                    onChange={(e) => {
                      updateSettings((s) => ({
                        ...s,
                        account: { ...s.account, email: e.target.value },
                      }));
                      setAccountSavedBadge(true);
                    }}
                    className="w-56 px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs"
                  />
                }
              />
              <SettingRow
                title="Workspace Role"
                description="Identifies your primary creative role in VEXORA."
                control={
                  <select
                    value={settings.account.workspaceRole}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        account: {
                          ...s.account,
                          workspaceRole: e.target.value as VexoraSettings['account']['workspaceRole'],
                        },
                      }))
                    }
                    className="px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs"
                  >
                    <option value="Creator">Creator</option>
                    <option value="Editor">Video Editor</option>
                    <option value="Motion Designer">Motion Designer</option>
                    <option value="Studio">Post-Production Studio</option>
                  </select>
                }
              />
              <SettingRow
                title="Creator Bio"
                description="Short tagline saved with your local creator identity."
                control={
                  <input
                    type="text"
                    value={settings.account.bio}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        account: { ...s.account, bio: e.target.value },
                      }))
                    }
                    className="w-64 px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs"
                  />
                }
              />
            </div>
          )}

          {/* 14. PRIVACY */}
          {activeTab === 'privacy' && (
            <div data-testid="settings-panel-privacy">
              <h2 className="font-display text-base font-bold mb-2">Privacy & Data Control</h2>
              <SettingRow
                title="Store Recent Effects History"
                description="Remembers recently applied effects for faster filtering inside the Effects Library."
                control={
                  <input
                    type="checkbox"
                    checked={settings.privacy.saveRecentHistory}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        privacy: { ...s.privacy, saveRecentHistory: e.target.checked },
                        recentEffects: e.target.checked ? s.recentEffects : [],
                      }))
                    }
                    className="w-5 h-5 accent-violet-600 cursor-pointer"
                  />
                }
              />
              <SettingRow
                title="Local Crash Recovery Snapshots"
                description="Saves timeline snapshots locally in IndexedDB to recover unsaved edits after browser crashes."
                control={
                  <input
                    type="checkbox"
                    checked={settings.privacy.crashRecoverySnapshots}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        privacy: { ...s.privacy, crashRecoverySnapshots: e.target.checked },
                      }))
                    }
                    className="w-5 h-5 accent-violet-600 cursor-pointer"
                  />
                }
              />
              <SettingRow
                title="Remember Panel Layout"
                description="Persists your preferred left/right/timeline visibility across studio sessions."
                control={
                  <input
                    type="checkbox"
                    checked={settings.privacy.rememberWindowLayout}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        privacy: { ...s.privacy, rememberWindowLayout: e.target.checked },
                      }))
                    }
                    className="w-5 h-5 accent-violet-600 cursor-pointer"
                  />
                }
              />
              <SettingRow
                title="Include Creator Handle in Project Metadata"
                description="Attaches your local creator handle metadata when saving project files."
                control={
                  <input
                    type="checkbox"
                    checked={settings.privacy.showUsernameInExports}
                    onChange={(e) =>
                      updateSettings((s) => ({
                        ...s,
                        privacy: { ...s.privacy, showUsernameInExports: e.target.checked },
                      }))
                    }
                    className="w-5 h-5 accent-violet-600 cursor-pointer"
                  />
                }
              />
              <SettingRow
                title="Clear Local Activity History"
                description="Clears your recent effects list and autosave recovery snapshot immediately."
                control={
                  <button
                    type="button"
                    onClick={async () => {
                      updateSettings((s) => ({ ...s, recentEffects: [] }));
                      await clearAutosaveSnapshot();
                      notify('Cleared local recent effects and recovery history.', 'success');
                    }}
                    className="min-h-[38px] px-4 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] hover:border-rose-500/60 text-xs font-semibold cursor-pointer"
                  >
                    Clear History
                  </button>
                }
              />
            </div>
          )}

          {/* 15. ABOUT VEXORA */}
          {activeTab === 'about' && (
            <div data-testid="settings-panel-about" className="space-y-4">
              <VexoraLogo size={40} />
              <div className="text-xs font-mono-num text-violet-400 font-semibold">
                VEXORA Studio Engine v1.0.0 · Deterministic Non-AI Pipeline
              </div>
              <p className="text-sm text-[var(--vx-text-muted)] leading-relaxed">
                VEXORA is a cross-platform video editing and motion graphics studio built with Canvas2D pixel pipelines,
                Three.js WebGL 3D projection, Web Audio API DSP mixing, IndexedDB + localStorage settings persistence,
                and WebCodecs hardware-accelerated export.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-xs">
                <div className="p-3 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)]">
                  <div className="font-bold">Rendering</div>
                  <div className="text-[var(--vx-text-muted)] mt-0.5">Canvas2D + Three.js WebGL</div>
                </div>
                <div className="p-3 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)]">
                  <div className="font-bold">Audio DSP</div>
                  <div className="text-[var(--vx-text-muted)] mt-0.5">3-Band EQ · Compressor · Delay</div>
                </div>
                <div className="p-3 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)]">
                  <div className="font-bold">Persistence</div>
                  <div className="text-[var(--vx-text-muted)] mt-0.5">IndexedDB + LocalStorage Sync</div>
                </div>
              </div>
              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={onOpenStatus}
                  className="min-h-[40px] px-4 py-2 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 text-white text-xs font-semibold cursor-pointer"
                >
                  Open Feature Status & Diagnostics
                </button>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
