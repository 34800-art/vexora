import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { ConfirmOptions, ToastItem } from '../components/CommonUI';
import { getFilterDefinition } from '../data/filtersCatalog';
import { BUILTIN_PRESETS } from '../data/presetsAndTemplates';
import { createEffectDefaultParams, getEffectDefinition } from '../effects/effectRegistry';
import { ensureMediaLoaded, importMediaFile, releaseMediaFromMemory } from '../engine/mediaLoader';
import { analyzeProjectAudioForBeats, findNearestBeatTime } from '../engine/beatEngine';
import { auth, signInWithGoogleForCommunity } from '../firebase';
import {
  clearAutosaveSnapshot,
  deleteCustomPresetFromDb,
  deleteProjectFromDb,
  listCustomPresetsFromDb,
  listProjectsFromDb,
  loadAutosaveSnapshot,
  loadSettingsFromDb,
  loadSettingsSync,
  parseProjectFile,
  saveAutosaveSnapshot,
  saveCustomPresetToDb,
  saveProjectToDb,
  saveSettingsToDb,
  serializeProjectFile,
} from '../storage/indexedDb';
import {
  FREE_PREMIUM_STATUS,
  PremiumConfig,
  PremiumStatus,
  VEXORA_GUMROAD_CHECKOUT_URL,
  fetchPremiumConfig,
  fetchPremiumStatus,
  verifyGumroadPurchase,
  verifyPremiumLicense,
} from '../storage/premiumService';
import { getTransitionDefinition } from '../transitions/transitionRegistry';
import {
  BeatDetectionSettings,
  BeatMarker,
  BeatSyncConfig,
  BlendMode,
  BlendPreset,
  Clip,
  ClipKind,
  DeviceFormFactor,
  EffectInstance,
  EffectPreset,
  EffectTargetConfig,
  FilterInstance,
  Keyframe,
  MaskShapeType,
  MediaAsset,
  Project,
  ProjectSettings,
  ShapeStyle,
  ShapeType,
  TextStyle,
  Track,
  TrackType,
  VexoraSettings,
} from '../types/vexora';
import {
  createDefaultBeatSettings,
  createDefaultBeatSyncConfig,
  createDefaultClip,
  createDefaultSettings,
  createDefaultShapeStyle,
  createDefaultTextStyle,
  createDefaultTrack,
  createEmptyProject,
} from '../utils/defaults';
import { buildAnimationPresetKeyframes, removeKeyframe, upsertKeyframe } from '../utils/keyframes';
import { clamp, generateId } from '../utils/math';

export type ActiveScreen = 'home' | 'editor' | 'settings' | 'templates';

interface VexoraContextValue {
  screen: ActiveScreen;
  previousScreen: Exclude<ActiveScreen, 'settings'>;
  setScreen: (s: ActiveScreen) => void;
  openSettings: (fromScreen?: Exclude<ActiveScreen, 'settings'>) => void;
  goBackFromSettings: () => void;
  deviceFormFactor: DeviceFormFactor;
  settings: VexoraSettings;
  updateSettings: (updater: (prev: VexoraSettings) => VexoraSettings) => void;
  resetAllSettings: () => void;

  recentProjects: Project[];
  project: Project | null;
  recoveryProject: Project | null;
  dismissRecovery: () => void;
  restoreRecovery: () => void;

  customPresets: EffectPreset[];
  allPresets: EffectPreset[];

  selectedClipId: string | null;
  setSelectedClipId: (id: string | null) => void;
  selectedClipIds: string[];
  setSelectedClipIds: React.Dispatch<React.SetStateAction<string[]>>;
  toggleSelectClip: (clipId: string, multi: boolean) => void;
  selectedEffectId: string | null;
  setSelectedEffectId: (id: string | null) => void;
  selectedTrackId: string | null;
  setSelectedTrackId: (id: string | null) => void;

  currentTime: number;
  setCurrentTime: React.Dispatch<React.SetStateAction<number>>;
  subscribePlayhead: (cb: (t: number) => void) => () => void;
  emitPlayheadTime: (t: number) => void;
  getPlayheadTime: () => number;
  isPlaying: boolean;
  setIsPlaying: React.Dispatch<React.SetStateAction<boolean>>;
  playbackRate: number;
  setPlaybackRate: (r: number) => void;
  timelineZoom: number;
  setTimelineZoom: (z: number) => void;
  snapping: boolean;
  setSnapping: (s: boolean) => void;
  beforeAfterCompare: boolean;
  setBeforeAfterCompare: React.Dispatch<React.SetStateAction<boolean>>;
  splitRatio: number;
  setSplitRatio: (r: number) => void;

  // Tutorial state
  activeTutorialId: string | null;
  tutorialStepIndex: number;
  startTutorial: (id: string) => void;
  setTutorialStepIndex: React.Dispatch<React.SetStateAction<number>>;
  stopTutorial: () => void;

  // Toolbar/Tab sync signals
  requestedLeftTab: { tab: string; nonce: number } | null;
  openEditorLeftTab: (tab: string) => void;
  requestedRightTab: { tab: string; nonce: number } | null;
  openEditorRightTab: (tab: string) => void;

  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;
  pushUndoSnapshot: (snapshotBeforeDrag: Project) => void;

  toasts: ToastItem[];
  notify: (message: string, type?: ToastItem['type']) => void;
  dismissToast: (id: string) => void;
  confirmDialog: ConfirmOptions | null;
  askConfirm: (opts: ConfirmOptions) => void;
  closeConfirm: () => void;

  // Project lifecycle
  createNewProject: (overrides: Partial<ProjectSettings>) => Promise<Project>;
  openExistingProject: (prj: Project) => Promise<void>;
  saveCurrentProject: (asNewName?: string) => Promise<void>;
  renameProjectById: (id: string, name: string) => Promise<void>;
  duplicateProjectById: (id: string) => Promise<void>;
  deleteProjectById: (id: string) => Promise<void>;
  exportProjectJson: () => void;
  importProjectJsonFile: (file: File) => Promise<void>;

  // Media & Timeline
  importFiles: (files: FileList | File[]) => Promise<MediaAsset[]>;
  renameMedia: (mediaId: string, name: string) => void;
  deleteMedia: (mediaId: string) => void;
  addMediaToTimeline: (asset: MediaAsset, trackId?: string, atTime?: number) => void;
  addProceduralClip: (
    kind: 'text' | 'shape' | 'adjustment' | 'generator' | 'overlay',
    label?: string,
    shapeType?: ShapeType,
    styleOverrides?: { textStyle?: Partial<TextStyle>; shapeStyle?: Partial<ShapeStyle>; generatorColor?: string }
  ) => void;
  add3DObjectClip: (modelType: 'cube' | 'prism' | 'orb-rig' | 'rings', label?: string) => void;
  addMaskLayerClip: (maskType: MaskShapeType, label?: string) => void;
  addTransitionTrackClip: (transitionId: string, atTime?: number) => void;

  addTrack: (type: TrackType) => void;
  updateTrack: (trackId: string, patch: Partial<Track>) => void;
  renameTrack: (trackId: string, name: string) => void;
  reorderTrack: (trackId: string, dir: -1 | 1) => void;
  deleteTrack: (trackId: string) => void;

  updateClip: (clipId: string, updater: (clip: Clip) => Clip, recordHistory?: boolean) => void;
  batchMoveClips: (moves: { clipId: string; startTime: number; trackId?: string }[], recordHistory?: boolean) => void;
  splitClipAtPlayhead: (clipId?: string) => void;
  deleteClipById: (clipId?: string, ripple?: boolean) => void;
  duplicateClipById: (clipId?: string) => void;
  copySelectedClip: () => void;
  cutSelectedClip: () => void;
  pasteCopiedClip: () => void;
  hasCopiedClips: boolean;
  freezeFrameAtPlayhead: (clipId?: string) => void;
  removeTimelineGaps: () => void;

  // Effects, Filters & Presets
  addEffectToClip: (clipId: string, effectId: string) => void;
  addEffectLayer: (effectId: string, target?: EffectTargetConfig, duration?: number) => void;
  updateEffectParam: (clipId: string, effectInstanceId: string, key: string, val: number | boolean | string) => void;
  toggleEffectEnabled: (clipId: string, effectInstanceId: string) => void;
  reorderEffect: (clipId: string, effectInstanceId: string, dir: -1 | 1) => void;
  removeEffectFromClip: (clipId: string, effectInstanceId: string) => void;
  duplicateEffectOnClip: (clipId: string, effectInstanceId: string) => void;
  resetSingleEffect: (clipId: string, effectInstanceId: string) => void;
  resetAllEffectsOnClip: (clipId: string) => void;
  copyEffectsFromClip: (clipId: string) => void;
  pasteEffectsToClip: (clipId: string) => void;

  addFilterToClip: (clipId: string, filterId: string, intensityOverride?: number) => void;
  addFilterLayer: (filterId: string, target?: EffectTargetConfig, duration?: number, intensityOverride?: number) => void;
  updateFilterOnClip: (clipId: string, filterInstanceId: string, patch: Partial<FilterInstance>) => void;
  removeFilterFromClip: (clipId: string, filterInstanceId: string) => void;
  resetFiltersOnClip: (clipId: string) => void;
  reorderFilterOnClip: (clipId: string, filterInstanceId: string, dir: -1 | 1) => void;

  applyPresetToClip: (clipId: string, preset: EffectPreset) => void;
  saveClipEffectsAsPreset: (clipId: string, name: string, category: string) => Promise<void>;
  deleteCustomPreset: (presetId: string) => Promise<void>;
  toggleFavoriteEffect: (effectId: string) => void;
  toggleFavoriteFilter: (filterId: string) => void;
  toggleFavoriteBlendMode: (mode: BlendMode) => void;
  saveBlendPreset: (name: string, mode: BlendMode, opacity: number, blendStrength: number) => void;
  deleteBlendPreset: (presetId: string) => void;

  extractAudioFromClip: (clipId?: string) => void;
  replaceClipMedia: (clipId: string, asset: MediaAsset) => void;
  applyAnimationPreset: (clipId: string, presetId: string) => void;

  // Keyframes
  selectedKeyframeIds: string[];
  setSelectedKeyframeIds: React.Dispatch<React.SetStateAction<string[]>>;
  toggleSelectKeyframe: (kfId: string, multi: boolean) => void;
  setAnimatedClipProp: (
    clipId: string,
    propKey: string,
    val: number,
    updater: (clip: Clip) => Clip,
    recordHistory?: boolean
  ) => void;
  addOrUpdateKeyframe: (clipId: string, propKey: string, kf: Keyframe) => void;
  deleteKeyframeFromClip: (clipId: string, propKey: string, kfId: string) => void;
  duplicateKeyframes: (clipId: string, items: { propKey: string; kfId: string }[]) => void;
  deleteKeyframesBatch: (clipId: string, items: { propKey: string; kfId: string }[]) => void;
  moveKeyframesBatch: (
    clipId: string,
    items: { propKey: string; kfId: string }[],
    deltaTimeSec: number,
    deltaValue?: number,
    recordHistory?: boolean
  ) => void;
  jumpToAdjacentKeyframe: (clipId: string, dir: 'prev' | 'next') => void;
  copyKeyframesFromClip: (clipId: string) => void;
  pasteKeyframesToClip: (clipId: string) => void;
  hasCopiedKeyframes: boolean;
  copyPropertyKeyframes: (clipId: string, propKey: string) => void;
  pastePropertyKeyframes: (clipId: string, targetPropKey: string) => void;
  hasCopiedPropertyKeyframes: boolean;
  copiedPropertySource: string | null;

  // Free Beat Detection & Beat Sync Engine
  addBeatMarkerAtPlayhead: (atTime?: number, isStrong?: boolean) => void;
  updateBeatMarker: (markerId: string, patch: Partial<BeatMarker>, recordHistory?: boolean) => void;
  deleteBeatMarker: (markerId: string) => void;
  clearBeatMarkers: (sourceOnly?: 'auto' | 'manual') => void;
  updateBeatSettings: (patch: Partial<BeatDetectionSettings>) => void;
  toggleBeatSnapping: () => void;
  runAutoBeatDetection: (onProgress?: (pct: number) => void) => Promise<{ count: number; bpm: number }>;
  autoCutClipAtBeats: (clipId?: string, strongOnly?: boolean) => void;
  snapSelectedKeyframesToBeats: (clipId?: string, strongOnly?: boolean) => void;
  snapClipTransitionsToBeats: (clipId?: string) => void;
  applyBeatPulseToClip: (clipId: string, patch: Partial<BeatSyncConfig>) => void;

  // VEXORA Premium Pass
  authUser: User | null;
  premiumStatus: PremiumStatus;
  premiumConfig: PremiumConfig;
  premiumLoading: boolean;
  premiumModalOpen: boolean;
  premiumTriggerReason: string | null;
  openPremiumModal: (reason?: string) => void;
  closePremiumModal: () => void;
  signInForPremium: () => Promise<void>;
  refreshPremiumStatus: () => Promise<void>;
  verifyPurchaseAutomatically: (options?: { saleId?: string; silent?: boolean }) => Promise<PremiumStatus>;
  verifyAndUnlockPremium: (licenseKey: string) => Promise<void>;
  ensurePremiumAccess: (featureLabel?: string) => boolean;
}

const VexoraContext = createContext<VexoraContextValue | null>(null);

function detectFormFactor(): DeviceFormFactor {
  if (typeof window === 'undefined') return 'desktop';
  const w = window.innerWidth;
  if (w < 768) return 'mobile';
  if (w < 1024) return 'tablet';
  return 'desktop';
}

const ACCENT_MAP: Record<VexoraSettings['general']['accentColor'], { a: string; b: string }> = {
  'purple-blue': { a: '#8b5cf6', b: '#3b82f6' },
  'electric-blue': { a: '#3b82f6', b: '#06b6d4' },
  'violet-rose': { a: '#a855f7', b: '#ec4899' },
  'cyan-indigo': { a: '#06b6d4', b: '#6366f1' },
};

export const VexoraProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [screen, setScreenState] = useState<ActiveScreen>('home');
  const [previousScreen, setPreviousScreen] = useState<Exclude<ActiveScreen, 'settings'>>('home');
  const [deviceFormFactor, setDeviceFormFactor] = useState<DeviceFormFactor>(detectFormFactor);
  const [settings, setSettings] = useState<VexoraSettings>(() => loadSettingsSync());
  const [recentProjects, setRecentProjects] = useState<Project[]>([]);
  const [project, setProject] = useState<Project | null>(null);
  const [recoveryProject, setRecoveryProject] = useState<Project | null>(null);
  const [customPresets, setCustomPresets] = useState<EffectPreset[]>([]);

  const [selectedClipId, setSelectedClipIdState] = useState<string | null>(null);
  const [selectedClipIds, setSelectedClipIds] = useState<string[]>([]);
  const [selectedEffectId, setSelectedEffectId] = useState<string | null>(null);
  const [selectedTrackId, setSelectedTrackId] = useState<string | null>(null);

  const [currentTime, setCurrentTimeRaw] = useState(0);
  const playheadTimeRef = useRef(0);
  const playheadListenersRef = useRef<Set<(t: number) => void>>(new Set());

  const subscribePlayhead = useCallback((cb: (t: number) => void) => {
    playheadListenersRef.current.add(cb);
    return () => {
      playheadListenersRef.current.delete(cb);
    };
  }, []);

  const emitPlayheadTime = useCallback((t: number) => {
    playheadTimeRef.current = t;
    playheadListenersRef.current.forEach((cb) => cb(t));
  }, []);

  const getPlayheadTime = useCallback(() => playheadTimeRef.current, []);

  const setCurrentTime: React.Dispatch<React.SetStateAction<number>> = useCallback((valOrUpdater) => {
    setCurrentTimeRaw((prev) => {
      const base = playheadTimeRef.current;
      const next = typeof valOrUpdater === 'function' ? (valOrUpdater as (p: number) => number)(base) : valOrUpdater;
      const safe = Math.max(0, Number.isFinite(next) ? next : prev);
      playheadTimeRef.current = safe;
      playheadListenersRef.current.forEach((cb) => cb(safe));
      return safe;
    });
  }, []);

  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [timelineZoom, setTimelineZoom] = useState(60);
  const [snapping, setSnapping] = useState(true);
  const [beforeAfterCompare, setBeforeAfterCompare] = useState(false);
  const [splitRatio, setSplitRatio] = useState(0.5);

  const [activeTutorialId, setActiveTutorialId] = useState<string | null>(null);
  const [tutorialStepIndex, setTutorialStepIndex] = useState(0);
  const [requestedLeftTab, setRequestedLeftTab] = useState<{ tab: string; nonce: number } | null>(null);
  const [requestedRightTab, setRequestedRightTab] = useState<{ tab: string; nonce: number } | null>(null);

  const [undoStack, setUndoStack] = useState<Project[]>([]);
  const [redoStack, setRedoStack] = useState<Project[]>([]);
  const [copiedClips, setCopiedClips] = useState<Clip[]>([]);
  const [copiedEffects, setCopiedEffects] = useState<EffectInstance[]>([]);
  const [copiedKeyframes, setCopiedKeyframes] = useState<Record<string, Keyframe[]> | null>(null);
  const [copiedPropKeyframes, setCopiedPropKeyframes] = useState<{ sourceProp: string; keyframes: Keyframe[] } | null>(null);
  const [selectedKeyframeIds, setSelectedKeyframeIds] = useState<string[]>([]);

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmOptions | null>(null);

  const [authUser, setAuthUser] = useState<User | null>(auth.currentUser);
  const [premiumStatus, setPremiumStatus] = useState<PremiumStatus>(FREE_PREMIUM_STATUS);
  const [premiumConfig, setPremiumConfig] = useState<PremiumConfig>({
    priceUsd: 3,
    priceDisplay: '$3',
    productName: 'VEXORA Premium Pass',
    checkoutUrl: VEXORA_GUMROAD_CHECKOUT_URL,
    configured: true,
    autoVerificationAvailable: false,
    licenseApiConfigured: true,
  });
  const [premiumLoading, setPremiumLoading] = useState(false);
  const [premiumModalOpen, setPremiumModalOpen] = useState(false);
  const [premiumTriggerReason, setPremiumTriggerReason] = useState<string | null>(null);

  const settingsRef = useRef<VexoraSettings>(settings);
  settingsRef.current = settings;
  const projectRef = useRef<Project | null>(null);
  projectRef.current = project;
  const premiumStatusRef = useRef<PremiumStatus>(premiumStatus);
  premiumStatusRef.current = premiumStatus;
  const pendingSaleIdRef = useRef<string | null>(null);

  const setSelectedClipId = useCallback((id: string | null) => {
    setSelectedClipIdState(id);
    setSelectedClipIds(id ? [id] : []);
  }, []);

  const toggleSelectClip = useCallback((clipId: string, multi: boolean) => {
    setSelectedClipIdState(clipId);
    if (!multi) {
      setSelectedClipIds([clipId]);
    } else {
      setSelectedClipIds((prev) =>
        prev.includes(clipId) ? (prev.length > 1 ? prev.filter((x) => x !== clipId) : prev) : [...prev, clipId]
      );
    }
  }, []);

  const setScreen = useCallback((next: ActiveScreen) => {
    setScreenState((cur) => {
      if (next === 'settings' && cur !== 'settings') {
        setPreviousScreen(cur);
      }
      return next;
    });
  }, []);

  const openSettings = useCallback((fromScreen?: Exclude<ActiveScreen, 'settings'>) => {
    setIsPlaying(false);
    setScreenState((cur) => {
      const origin = fromScreen ?? (cur !== 'settings' ? cur : previousScreen);
      setPreviousScreen(origin);
      return 'settings';
    });
  }, [previousScreen]);

  const goBackFromSettings = useCallback(() => {
    if (previousScreen === 'editor' && projectRef.current) {
      setScreenState('editor');
    } else if (previousScreen === 'templates') {
      setScreenState('templates');
    } else {
      setScreenState('home');
    }
  }, [previousScreen]);

  const startTutorial = useCallback((id: string) => {
    setActiveTutorialId(id);
    setTutorialStepIndex(0);
  }, []);

  const stopTutorial = useCallback(() => {
    setActiveTutorialId(null);
    setTutorialStepIndex(0);
  }, []);

  const openEditorLeftTab = useCallback((tab: string) => {
    setRequestedLeftTab({ tab, nonce: Date.now() });
  }, []);

  const openEditorRightTab = useCallback((tab: string) => {
    setRequestedRightTab({ tab, nonce: Date.now() });
  }, []);

  const notify = useCallback((message: string, type: ToastItem['type'] = 'info') => {
    const curSettings = settingsRef.current;
    const notificationsAllowed = curSettings.general.notifications && curSettings.notifications.enabled;
    if (!notificationsAllowed && type !== 'error') {
      return;
    }
    const id = generateId('tst');
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    if (curSettings.notifications.soundChime && typeof window !== 'undefined' && typeof AudioContext !== 'undefined') {
      try {
        const ctx = new AudioContext();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = type === 'error' ? 320 : type === 'success' ? 660 : 520;
        gain.gain.setValueAtTime(0.04, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.14);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.15);
      } catch {
        // Ignore audio context autoplay restriction
      }
    }
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const askConfirm = useCallback((opts: ConfirmOptions) => {
    if (!settingsRef.current.general.confirmDialogs && !opts.destructive) {
      opts.onConfirm();
      return;
    }
    setConfirmDialog(opts);
  }, []);

  const closeConfirm = useCallback(() => setConfirmDialog(null), []);

  useEffect(() => {
    const onResize = () => setDeviceFormFactor(detectFormFactor());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    (async () => {
      const [loadedSettings, loadedProjects, loadedPresets, recovery] = await Promise.all([
        loadSettingsFromDb(),
        listProjectsFromDb(),
        listCustomPresetsFromDb(),
        loadAutosaveSnapshot(),
      ]);
      setSettings(loadedSettings);
      setSnapping(loadedSettings.editor.snapping);
      setTimelineZoom(loadedSettings.editor.defaultTimelineZoom);
      setRecentProjects(loadedProjects);
      setCustomPresets(loadedPresets);
      if (recovery && recovery.clips.length > 0) {
        const savedMatch = loadedProjects.find((p) => p.id === recovery.id);
        if (!savedMatch || recovery.updatedAt > savedMatch.updatedAt) {
          setRecoveryProject(recovery);
        }
      }
    })();
  }, []);

  useEffect(() => {
    // Capture optional Gumroad redirect sale_id (never trusts query params to unlock without server API check)
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const returnedSaleId = (params.get('sale_id') || params.get('order_id') || '').trim();
      if (returnedSaleId) {
        pendingSaleIdRef.current = returnedSaleId;
      }
      if (params.has('sale_id') || params.has('order_id') || params.has('purchased')) {
        params.delete('sale_id');
        params.delete('order_id');
        params.delete('purchased');
        const nextSearch = params.toString();
        const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
        window.history.replaceState({}, '', nextUrl);
      }
    }

    fetchPremiumConfig().then(setPremiumConfig).catch(() => {});
    const unsub = onAuthStateChanged(auth, async (u) => {
      setAuthUser(u);
      if (!u) {
        setPremiumStatus(FREE_PREMIUM_STATUS);
        return;
      }
      setPremiumLoading(true);
      try {
        const token = await u.getIdToken();
        const saleId = pendingSaleIdRef.current;
        pendingSaleIdRef.current = null;
        const st = saleId
          ? await verifyGumroadPurchase(token, saleId)
          : await fetchPremiumStatus(token);
        setPremiumStatus(st);
      } catch {
        setPremiumStatus(FREE_PREMIUM_STATUS);
      } finally {
        setPremiumLoading(false);
      }
    });
    return () => unsub();
  }, []);

  const openPremiumModal = useCallback((reason?: string) => {
    setPremiumTriggerReason(reason || null);
    setPremiumModalOpen(true);
  }, []);

  const closePremiumModal = useCallback(() => {
    setPremiumModalOpen(false);
    setPremiumTriggerReason(null);
  }, []);

  const signInForPremium = useCallback(async () => {
    try {
      await signInWithGoogleForCommunity();
      notify('Signed in! Verifying VEXORA Premium Pass status...', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Google Sign-In cancelled.', 'error');
    }
  }, [notify]);

  const verifyPurchaseAutomatically = useCallback(async (options?: { saleId?: string; silent?: boolean }): Promise<PremiumStatus> => {
    const user = auth.currentUser;
    if (!user) {
      if (!options?.silent) {
        notify('Please sign in with Google to verify your Gumroad purchase.', 'info');
      }
      return FREE_PREMIUM_STATUS;
    }
    setPremiumLoading(true);
    try {
      const token = await user.getIdToken();
      const st = await verifyGumroadPurchase(token, options?.saleId);
      setPremiumStatus(st);
      if (st.unlocked && !options?.silent) {
        notify('VEXORA Premium Pass verified and unlocked!', 'success');
      }
      return st;
    } finally {
      setPremiumLoading(false);
    }
  }, [notify]);

  const refreshPremiumStatus = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) {
      setPremiumStatus(FREE_PREMIUM_STATUS);
      return;
    }
    setPremiumLoading(true);
    try {
      const token = await user.getIdToken(true);
      const st = await verifyGumroadPurchase(token);
      setPremiumStatus(st);
      if (st.unlocked) {
        notify('VEXORA Premium Pass is active on your account.', 'success');
      } else if (!st.message) {
        notify('No active Gumroad purchase found yet for this email.', 'info');
      }
    } finally {
      setPremiumLoading(false);
    }
  }, [notify]);

  const verifyAndUnlockPremium = useCallback(async (licenseKey: string) => {
    const user = auth.currentUser;
    if (!user) {
      throw new Error('Please sign in with Google before verifying your license key.');
    }
    setPremiumLoading(true);
    try {
      const token = await user.getIdToken();
      const st = await verifyPremiumLicense(token, licenseKey);
      setPremiumStatus(st);
      if (st.unlocked) {
        notify('VEXORA Premium Pass unlocked!', 'success');
      }
    } finally {
      setPremiumLoading(false);
    }
  }, [notify]);

  const ensurePremiumAccess = useCallback((featureLabel?: string) => {
    if (premiumStatusRef.current.unlocked) return true;
    openPremiumModal(featureLabel);
    return false;
  }, [openPremiumModal]);

  useEffect(() => {
    const root = document.documentElement;
    if (settings.general.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    if (settings.general.reduceMotion) {
      root.classList.add('vx-reduce-motion');
    } else {
      root.classList.remove('vx-reduce-motion');
    }
    root.lang = settings.general.language || 'en';
    const accent = ACCENT_MAP[settings.general.accentColor] || ACCENT_MAP['purple-blue'];
    root.style.setProperty('--vx-accent', accent.a);
    root.style.setProperty('--vx-accent-blue', accent.b);
    const scale = clamp(settings.general.interfaceScale || 1, 0.85, 1.15);
    root.style.setProperty('--vx-ui-scale', String(scale));
    root.style.fontSize = `${Math.round(16 * scale)}px`;
  }, [
    settings.general.theme,
    settings.general.accentColor,
    settings.general.interfaceScale,
    settings.general.reduceMotion,
    settings.general.language,
  ]);

  useEffect(() => {
    if (!settings.general.autosave || !settings.privacy.crashRecoverySnapshots) return;
    const intervalMs = Math.max(5, settings.general.autosaveIntervalSec || 20) * 1000;
    const timer = setInterval(() => {
      if (projectRef.current) {
        saveAutosaveSnapshot(projectRef.current).catch(() => {});
      }
    }, intervalMs);
    return () => clearInterval(timer);
  }, [settings.general.autosave, settings.general.autosaveIntervalSec, settings.privacy.crashRecoverySnapshots]);

  const updateSettings = useCallback((updater: (prev: VexoraSettings) => VexoraSettings) => {
    setSettings((prev) => {
      const next = updater(prev);
      saveSettingsToDb(next).catch(() => {});
      if (next.editor.snapping !== prev.editor.snapping) {
        setSnapping(next.editor.snapping);
      }
      if (next.editor.defaultTimelineZoom !== prev.editor.defaultTimelineZoom) {
        setTimelineZoom(next.editor.defaultTimelineZoom);
      }
      return next;
    });
  }, []);

  const resetAllSettings = useCallback(() => {
    const def = createDefaultSettings();
    setSettings(def);
    setSnapping(def.editor.snapping);
    setTimelineZoom(def.editor.defaultTimelineZoom);
    saveSettingsToDb(def).catch(() => {});
    notify('All VEXORA settings restored to defaults.', 'success');
  }, [notify]);

  const commitProjectChange = useCallback((updater: (cur: Project) => Project, recordHistory = true) => {
    setProject((prev) => {
      if (!prev) return prev;
      if (recordHistory) {
        setUndoStack((u) => [...u.slice(-59), prev]);
        setRedoStack([]);
      }
      const next = updater(prev);
      return { ...next, updatedAt: Date.now() };
    });
  }, []);

  const pushUndoSnapshot = useCallback((snapshotBeforeDrag: Project) => {
    setUndoStack((u) => [...u.slice(-59), snapshotBeforeDrag]);
    setRedoStack([]);
  }, []);

  const undo = useCallback(() => {
    setUndoStack((u) => {
      if (u.length === 0 || !projectRef.current) return u;
      const previous = u[u.length - 1];
      setRedoStack((r) => [...r, projectRef.current!]);
      setProject(previous);
      return u.slice(0, -1);
    });
  }, []);

  const redo = useCallback(() => {
    setRedoStack((r) => {
      if (r.length === 0 || !projectRef.current) return r;
      const next = r[r.length - 1];
      setUndoStack((u) => [...u, projectRef.current!]);
      setProject(next);
      return r.slice(0, -1);
    });
  }, []);

  const createNewProject = useCallback(async (overrides: Partial<ProjectSettings>) => {
    const basePrj = createEmptyProject({
      width: settings.editor.defaultWidth,
      height: settings.editor.defaultHeight,
      fps: settings.editor.defaultFps,
      aspectRatio: settings.editor.defaultAspectRatio,
      previewQuality: settings.editor.defaultPreviewQuality,
      audioSampleRate: settings.editor.defaultAudioSampleRate,
      location: settings.general.defaultLocation,
      ...overrides,
    });
    const vidCount = Math.max(1, settings.editor.defaultVideoTracks || 2);
    const audCount = Math.max(1, settings.editor.defaultAudioTracks || 1);
    const trackH = clamp(settings.editor.defaultTrackHeight || 58, 38, 120);
    const builtTracks: Track[] = [
      { ...createDefaultTrack('text', 1), height: trackH },
      { ...createDefaultTrack('overlay', 1), height: trackH },
      { ...createDefaultTrack('effect', 1), height: trackH },
      { ...createDefaultTrack('filter', 1), height: trackH },
      { ...createDefaultTrack('adjustment', 1), height: trackH },
      ...Array.from({ length: vidCount }, (_, idx) => ({
        ...createDefaultTrack('video', vidCount - idx),
        height: trackH,
      })),
      ...Array.from({ length: audCount }, (_, idx) => ({
        ...createDefaultTrack('audio', idx + 1),
        height: Math.max(44, trackH - 4),
      })),
    ];
    const prj: Project = { ...basePrj, tracks: builtTracks };
    const saved = await saveProjectToDb(prj);
    setProject(saved);
    setRecentProjects(await listProjectsFromDb());
    setUndoStack([]);
    setRedoStack([]);
    setSelectedClipId(null);
    setSelectedEffectId(null);
    setCurrentTime(0);
    setIsPlaying(false);
    setScreenState('editor');
    notify(`Created project "${saved.settings.name}"`, 'success');
    return saved;
  }, [settings, notify, setSelectedClipId]);

  const openExistingProject = useCallback(async (prj: Project) => {
    setIsPlaying(false);
    setCurrentTime(0);
    setSelectedClipId(prj.clips[0]?.id || null);
    setSelectedEffectId(null);
    setUndoStack([]);
    setRedoStack([]);
    setProject(prj);
    setScreenState('editor');
    for (const m of prj.media) {
      if (m.kind === 'video' || m.kind === 'image' || m.kind === 'audio') {
        await ensureMediaLoaded(m.id, m.kind);
      }
    }
  }, [setSelectedClipId]);

  const saveCurrentProject = useCallback(async (asNewName?: string) => {
    if (!projectRef.current) return;
    let toSave = projectRef.current;
    if (asNewName && asNewName.trim()) {
      toSave = {
        ...toSave,
        id: generateId('prj'),
        settings: { ...toSave.settings, name: asNewName.trim() },
      };
      setProject(toSave);
    }
    const saved = await saveProjectToDb(toSave);
    await clearAutosaveSnapshot();
    setRecoveryProject(null);
    setRecentProjects(await listProjectsFromDb());
    notify(`Saved "${saved.settings.name}"`, 'success');
  }, [notify]);

  const renameProjectById = useCallback(async (id: string, name: string) => {
    const clean = name.trim();
    if (!clean) return;
    const found = recentProjects.find((p) => p.id === id);
    if (!found) return;
    const updated = await saveProjectToDb({
      ...found,
      settings: { ...found.settings, name: clean },
    });
    if (projectRef.current?.id === id) {
      setProject(updated);
    }
    setRecentProjects(await listProjectsFromDb());
    notify(`Renamed project to "${clean}"`, 'info');
  }, [recentProjects, notify]);

  const duplicateProjectById = useCallback(async (id: string) => {
    const found = recentProjects.find((p) => p.id === id);
    if (!found) return;
    const copy: Project = {
      ...structuredClone(found),
      id: generateId('prj'),
      createdAt: Date.now(),
      updatedAt: Date.now(),
      settings: { ...found.settings, name: `${found.settings.name} (Copy)` },
    };
    await saveProjectToDb(copy);
    setRecentProjects(await listProjectsFromDb());
    notify(`Duplicated "${found.settings.name}"`, 'success');
  }, [recentProjects, notify]);

  const deleteProjectById = useCallback(async (id: string) => {
    await deleteProjectFromDb(id);
    if (projectRef.current?.id === id) {
      setProject(null);
      setScreenState('home');
    }
    setRecentProjects(await listProjectsFromDb());
    notify('Project deleted.', 'info');
  }, [notify]);

  const exportProjectJson = useCallback(() => {
    if (!projectRef.current) return;
    const json = serializeProjectFile(projectRef.current);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${projectRef.current.settings.name.replace(/[^a-zA-Z0-9_-]/g, '_')}.vexora`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Exported .vexora project file.', 'success');
  }, [notify]);

  const importProjectJsonFile = useCallback(async (file: File) => {
    const text = await file.text();
    const res = parseProjectFile(text);
    if (!res.project) {
      notify(res.error || 'Invalid VEXORA project file.', 'error');
      return;
    }
    const imported: Project = {
      ...res.project,
      id: generateId('prj'),
      updatedAt: Date.now(),
    };
    await saveProjectToDb(imported);
    setRecentProjects(await listProjectsFromDb());
    await openExistingProject(imported);
    notify(`Imported project "${imported.settings.name}"`, 'success');
  }, [notify, openExistingProject]);

  const dismissRecovery = useCallback(() => {
    clearAutosaveSnapshot().catch(() => {});
    setRecoveryProject(null);
  }, []);

  const restoreRecovery = useCallback(() => {
    if (!recoveryProject) return;
    openExistingProject(recoveryProject);
    setRecoveryProject(null);
    notify('Recovered unsaved workspace snapshot.', 'success');
  }, [recoveryProject, openExistingProject, notify]);

  const importFiles = useCallback(async (files: FileList | File[]) => {
    const arr = Array.from(files);
    const added: MediaAsset[] = [];
    for (const file of arr) {
      const res = await importMediaFile(file);
      if (res.error) {
        if (settings.media.warnUnsupported) {
          notify(res.error, 'error');
        }
        continue;
      }
      if (res.asset) {
        added.push(res.asset);
      }
    }

    if (added.length > 0) {
      if (projectRef.current) {
        commitProjectChange((p) => ({ ...p, media: [...added, ...p.media] }));
      } else {
        const newPrj = await createNewProject({ name: 'Imported Media Project' });
        const withMedia = await saveProjectToDb({ ...newPrj, media: added });
        setProject(withMedia);
        setRecentProjects(await listProjectsFromDb());
      }
      notify(`Imported ${added.length} media file${added.length > 1 ? 's' : ''}.`, 'success');
    }
    return added;
  }, [settings.media.warnUnsupported, notify, commitProjectChange, createNewProject]);

  const renameMedia = useCallback((mediaId: string, name: string) => {
    const clean = name.trim();
    if (!clean) return;
    commitProjectChange((p) => ({
      ...p,
      media: p.media.map((m) => (m.id === mediaId ? { ...m, name: clean } : m)),
    }));
  }, [commitProjectChange]);

  const deleteMedia = useCallback((mediaId: string) => {
    releaseMediaFromMemory(mediaId);
    commitProjectChange((p) => ({
      ...p,
      media: p.media.filter((m) => m.id !== mediaId),
    }));
    notify('Removed media item from bin.', 'info');
  }, [commitProjectChange, notify]);

  const ensureTrackForType = (p: Project, type: TrackType): { track: Track; tracks: Track[] } => {
    const found = p.tracks.find((t) => t.type === type);
    if (found) return { track: found, tracks: p.tracks };
    const count = p.tracks.filter((t) => t.type === type).length + 1;
    const newTrack = createDefaultTrack(type, count);
    const tracks = type === 'audio' ? [...p.tracks, newTrack] : [newTrack, ...p.tracks];
    return { track: newTrack, tracks };
  };

  const addMediaToTimeline = useCallback((asset: MediaAsset, trackId?: string, atTime?: number) => {
    if (!projectRef.current) return;
    if (asset.kind === 'font') {
      notify(`Font "${asset.name}" is ready in the Text Editor font list.`, 'info');
      return;
    }
    if (asset.kind === 'lut' && asset.lutData) {
      if (selectedClipId) {
        commitProjectChange((p) => ({
          ...p,
          clips: p.clips.map((c) => {
            if (c.id !== selectedClipId) return c;
            const hasLutEff = c.effects.some((e) => e.effectId === 'lut-application');
            const def = getEffectDefinition('lut-application');
            const nextEffects =
              hasLutEff || !def
                ? c.effects
                : [...c.effects, { id: generateId('ef'), effectId: def.id, name: def.name, enabled: true, params: { ...createEffectDefaultParams(def), presetLut: 'custom' } }];
            return { ...c, lutData: asset.lutData, effects: nextEffects };
          }),
        }));
        notify(`Applied 3D LUT "${asset.name}" to selected clip.`, 'success');
      } else {
        notify('Select a clip first to apply a .cube LUT.', 'info');
      }
      return;
    }

    const prj = projectRef.current;
    let targetTrack = trackId ? prj.tracks.find((t) => t.id === trackId) : undefined;
    const preferredTrackType: TrackType =
      asset.kind === 'audio' ? 'audio' : asset.kind === 'image' ? 'image' : 'video';

    let createdTrack: Track | null = null;
    if (!targetTrack) {
      targetTrack =
        prj.tracks.find((t) => t.type === preferredTrackType) ||
        prj.tracks.find((t) => t.type === 'video') ||
        prj.tracks[0];
    }
    if (!targetTrack) {
      createdTrack = createDefaultTrack(preferredTrackType, 1);
      targetTrack = createdTrack;
    }

    const targetKind: ClipKind =
      targetTrack.type === 'overlay'
        ? 'overlay'
        : asset.kind === 'audio'
          ? 'audio'
          : asset.kind === 'image'
            ? 'image'
            : 'video';

    const existingOnTrack = prj.clips.filter((c) => c.trackId === targetTrack!.id);
    const defaultStart = existingOnTrack.length > 0
      ? Math.max(...existingOnTrack.map((c) => c.startTime + c.duration))
      : 0;
    const start = atTime !== undefined ? Math.max(0, atTime) : defaultStart;
    const dur = asset.duration > 0 ? asset.duration : 5;

    const clip = createDefaultClip({
      trackId: targetTrack.id,
      name: asset.name.replace(/\.[^.]+$/, ''),
      kind: targetKind,
      mediaId: asset.id,
      startTime: start,
      duration: dur,
      sourceDuration: dur,
    });
    if (targetKind === 'overlay') {
      clip.transform.scaleX = 0.65;
      clip.transform.scaleY = 0.65;
    }
    clip.audio.volume = settingsRef.current.audio.defaultVolume ?? 1;

    commitProjectChange((p) => ({
      ...p,
      tracks: createdTrack ? [createdTrack, ...p.tracks] : p.tracks,
      clips: [...p.clips, clip],
    }));
    setSelectedClipId(clip.id);
    ensureMediaLoaded(asset.id, asset.kind).catch(() => {});
  }, [commitProjectChange, notify, selectedClipId, setSelectedClipId]);

  const addProceduralClip = useCallback((
    kind: 'text' | 'shape' | 'adjustment' | 'generator' | 'overlay',
    label?: string,
    shapeType?: ShapeType,
    styleOverrides?: { textStyle?: Partial<TextStyle>; shapeStyle?: Partial<ShapeStyle>; generatorColor?: string }
  ) => {
    if (!projectRef.current) return;
    const trackType: TrackType =
      kind === 'text' ? 'text' : kind === 'adjustment' ? 'adjustment' : kind === 'overlay' ? 'overlay' : 'video';

    const createdId = generateId('clp');
    commitProjectChange((p) => {
      const { track, tracks } = ensureTrackForType(p, trackType);
      const clip = createDefaultClip({
        id: createdId,
        trackId: track.id,
        name:
          label ||
          (kind === 'text'
            ? 'New Text'
            : kind === 'overlay'
              ? 'Custom Overlay'
              : kind === 'shape'
                ? `Shape (${shapeType || 'rectangle'})`
                : kind === 'adjustment'
                  ? 'Adjustment Layer'
                  : 'Color Generator'),
        kind,
        startTime: currentTime,
        duration: 4,
        generatorColor: styleOverrides?.generatorColor,
        textStyle:
          kind === 'text'
            ? { ...createDefaultTextStyle(label || 'VEXORA MOTION'), ...(styleOverrides?.textStyle || {}) }
            : styleOverrides?.textStyle
              ? { ...createDefaultTextStyle(label || 'OVERLAY'), ...styleOverrides.textStyle }
              : undefined,
        shapeStyle:
          kind === 'shape' || (kind === 'overlay' && (shapeType || styleOverrides?.shapeStyle))
            ? { ...createDefaultShapeStyle(shapeType || 'rectangle'), ...(styleOverrides?.shapeStyle || {}) }
            : undefined,
      });
      return { ...p, tracks, clips: [...p.clips, clip] };
    });
    setSelectedClipId(createdId);
  }, [commitProjectChange, currentTime, setSelectedClipId]);

  const add3DObjectClip = useCallback((modelType: 'cube' | 'prism' | 'orb-rig' | 'rings', label?: string) => {
    if (!projectRef.current) return;
    const id = generateId('clp');
    commitProjectChange((p) => {
      const { track, tracks } = ensureTrackForType(p, '3d');
      const clip = createDefaultClip({
        id,
        trackId: track.id,
        name: label || `3D ${modelType.toUpperCase()}`,
        kind: '3d-object',
        startTime: currentTime,
        duration: 5,
      });
      clip.transform3d.enabled = true;
      clip.transform3d.modelType = modelType;
      clip.transform3d.rotateX = 14;
      clip.transform3d.rotateY = -22;
      return { ...p, tracks, clips: [...p.clips, clip] };
    });
    setSelectedClipId(id);
    notify(`Added 3D ${modelType} object to timeline.`, 'success');
  }, [commitProjectChange, currentTime, notify, setSelectedClipId]);

  const addMaskLayerClip = useCallback((maskType: MaskShapeType, label?: string) => {
    if (!projectRef.current) return;
    const id = generateId('clp');
    commitProjectChange((p) => {
      const { track, tracks } = ensureTrackForType(p, 'mask');
      const clip = createDefaultClip({
        id,
        trackId: track.id,
        name: label || `${maskType} Mask Layer`,
        kind: 'mask-layer',
        startTime: currentTime,
        duration: 4,
      });
      clip.mask.type = maskType === 'none' ? 'rectangle' : maskType;
      return { ...p, tracks, clips: [...p.clips, clip] };
    });
    setSelectedClipId(id);
    notify('Added Mask layer to timeline.', 'success');
  }, [commitProjectChange, currentTime, notify, setSelectedClipId]);

  const addTransitionTrackClip = useCallback((transitionId: string, atTime?: number) => {
    if (!projectRef.current) return;
    const def = getTransitionDefinition(transitionId);
    if (!def) return;
    if (def.isPremium && !ensurePremiumAccess(`Transition: ${def.name}`)) return;
    const id = generateId('clp');
    commitProjectChange((p) => {
      const { track, tracks } = ensureTrackForType(p, 'transition');
      const clip = createDefaultClip({
        id,
        trackId: track.id,
        name: def.name,
        kind: 'transition-clip',
        startTime: Math.max(0, atTime ?? currentTime),
        duration: def.defaultDuration,
        transitionConfig: {
          transitionId: def.id,
          duration: def.defaultDuration,
          direction: 'right',
          intensity: 1,
          easing: 'ease-in-out',
          startBehavior: 'fade',
          endBehavior: 'cut',
        },
      });
      return { ...p, tracks, clips: [...p.clips, clip] };
    });
    setSelectedClipId(id);
    notify(`Added "${def.name}" transition clip.`, 'success');
  }, [commitProjectChange, currentTime, ensurePremiumAccess, notify, setSelectedClipId]);

  const addTrack = useCallback((type: TrackType) => {
    commitProjectChange((p) => {
      const count = p.tracks.filter((t) => t.type === type).length + 1;
      const newTrack = createDefaultTrack(type, count);
      const tracks = type === 'audio' ? [...p.tracks, newTrack] : [newTrack, ...p.tracks];
      return { ...p, tracks };
    });
  }, [commitProjectChange]);

  const updateTrack = useCallback((trackId: string, patch: Partial<Track>) => {
    commitProjectChange((p) => ({
      ...p,
      tracks: p.tracks.map((t) => (t.id === trackId ? { ...t, ...patch } : t)),
    }));
  }, [commitProjectChange]);

  const renameTrack = useCallback((trackId: string, name: string) => {
    const clean = name.trim();
    if (!clean) return;
    updateTrack(trackId, { name: clean });
  }, [updateTrack]);

  const reorderTrack = useCallback((trackId: string, dir: -1 | 1) => {
    commitProjectChange((p) => {
      const idx = p.tracks.findIndex((t) => t.id === trackId);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= p.tracks.length) return p;
      const next = [...p.tracks];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return { ...p, tracks: next };
    });
  }, [commitProjectChange]);

  const deleteTrack = useCallback((trackId: string) => {
    commitProjectChange((p) => {
      if (p.tracks.length <= 1) return p;
      return {
        ...p,
        tracks: p.tracks.filter((t) => t.id !== trackId),
        clips: p.clips.filter((c) => c.trackId !== trackId),
      };
    });
  }, [commitProjectChange]);

  const updateClip = useCallback((clipId: string, updater: (clip: Clip) => Clip, recordHistory = true) => {
    commitProjectChange((p) => ({
      ...p,
      clips: p.clips.map((c) => (c.id === clipId ? updater(c) : c)),
    }), recordHistory);
  }, [commitProjectChange]);

  const batchMoveClips = useCallback(
    (moves: { clipId: string; startTime: number; trackId?: string }[], recordHistory = true) => {
      if (moves.length === 0) return;
      const moveMap = new Map(moves.map((m) => [m.clipId, m]));
      commitProjectChange((p) => ({
        ...p,
        clips: p.clips.map((c) => {
          const mv = moveMap.get(c.id);
          if (!mv) return c;
          return {
            ...c,
            startTime: Math.max(0, mv.startTime),
            trackId: mv.trackId !== undefined ? mv.trackId : c.trackId,
          };
        }),
      }), recordHistory);
    },
    [commitProjectChange]
  );

  const splitClipAtPlayhead = useCallback((clipId?: string) => {
    if (!projectRef.current) return;
    const playT = playheadTimeRef.current;
    const targetId = clipId || selectedClipId;
    const target = projectRef.current.clips.find((c) => c.id === targetId);
    if (!target) {
      notify('Select a clip under the playhead to split.', 'info');
      return;
    }
    if (target.locked) {
      notify('Unlock the clip before splitting.', 'info');
      return;
    }
    const splitLocal = playT - target.startTime;
    if (splitLocal <= 0.08 || splitLocal >= target.duration - 0.08) {
      notify('Move the playhead inside the selected clip to split it.', 'info');
      return;
    }

    const left: Clip = { ...target, duration: splitLocal };
    const right: Clip = {
      ...structuredClone(target),
      id: generateId('clp'),
      startTime: playT,
      duration: target.duration - splitLocal,
      sourceStart: target.sourceStart + splitLocal * (target.speed || 1),
    };

    commitProjectChange((p) => ({
      ...p,
      clips: [...p.clips.filter((c) => c.id !== target.id), left, right],
    }));
    setSelectedClipId(right.id);
    notify('Split clip at playhead.', 'success');
  }, [selectedClipId, commitProjectChange, notify, setSelectedClipId]);

  const deleteClipById = useCallback((clipId?: string, ripple = false) => {
    if (!projectRef.current) return;
    const idsToDelete = clipId
      ? [clipId]
      : selectedClipIds.length > 0
        ? selectedClipIds
        : selectedClipId
          ? [selectedClipId]
          : [];
    if (idsToDelete.length === 0) return;
    const delSet = new Set(idsToDelete);
    const targets = projectRef.current.clips.filter((c) => delSet.has(c.id));
    if (targets.length === 0) return;

    commitProjectChange((p) => {
      let nextClips = p.clips.filter((c) => !delSet.has(c.id));
      if (ripple) {
        // Compute total removed duration per track strictly ahead of downstream clips
        nextClips = nextClips.map((c) => {
          const shift = targets
            .filter((t) => t.trackId === c.trackId && c.startTime > t.startTime)
            .reduce((acc, t) => acc + t.duration, 0);
          return shift > 0 ? { ...c, startTime: Math.max(0, c.startTime - shift) } : c;
        });
      }
      return { ...p, clips: nextClips };
    });
    if (!clipId || delSet.has(selectedClipId || '')) {
      setSelectedClipId(null);
      setSelectedEffectId(null);
    }
  }, [selectedClipId, selectedClipIds, commitProjectChange, setSelectedClipId]);

  const duplicateClipById = useCallback((clipId?: string) => {
    const ids = clipId
      ? [clipId]
      : selectedClipIds.length > 0
        ? selectedClipIds
        : selectedClipId
          ? [selectedClipId]
          : [];
    if (ids.length === 0 || !projectRef.current) return;
    const origs = projectRef.current.clips.filter((c) => ids.includes(c.id));
    if (origs.length === 0) return;
    const copies: Clip[] = origs.map((orig) => ({
      ...structuredClone(orig),
      id: generateId('clp'),
      name: `${orig.name} Copy`,
      startTime: orig.startTime + orig.duration,
    }));
    commitProjectChange((p) => ({ ...p, clips: [...p.clips, ...copies] }));
    setSelectedClipIdState(copies[0].id);
    setSelectedClipIds(copies.map((c) => c.id));
  }, [selectedClipId, selectedClipIds, commitProjectChange]);

  const copySelectedClip = useCallback(() => {
    if (!projectRef.current) return;
    const ids = selectedClipIds.length > 0 ? selectedClipIds : selectedClipId ? [selectedClipId] : [];
    const clips = projectRef.current.clips.filter((c) => ids.includes(c.id));
    if (clips.length === 0) return;
    setCopiedClips(clips.map((c) => structuredClone(c)));
    notify(clips.length === 1 ? `Copied "${clips[0].name}"` : `Copied ${clips.length} clips`, 'info');
  }, [selectedClipId, selectedClipIds, notify]);

  const cutSelectedClip = useCallback(() => {
    if (!projectRef.current) return;
    const ids = selectedClipIds.length > 0 ? selectedClipIds : selectedClipId ? [selectedClipId] : [];
    const clips = projectRef.current.clips.filter((c) => ids.includes(c.id));
    if (clips.length === 0) return;
    setCopiedClips(clips.map((c) => structuredClone(c)));
    const delSet = new Set(ids);
    commitProjectChange((p) => ({
      ...p,
      clips: p.clips.filter((c) => !delSet.has(c.id)),
    }));
    setSelectedClipId(null);
    setSelectedEffectId(null);
    notify(clips.length === 1 ? `Cut "${clips[0].name}"` : `Cut ${clips.length} clips`, 'info');
  }, [selectedClipId, selectedClipIds, commitProjectChange, notify, setSelectedClipId]);

  const pasteCopiedClip = useCallback(() => {
    if (copiedClips.length === 0 || !projectRef.current) return;
    const minStart = Math.min(...copiedClips.map((c) => c.startTime));
    const anchorT = playheadTimeRef.current;
    const pastedList: Clip[] = copiedClips.map((c) => ({
      ...structuredClone(c),
      id: generateId('clp'),
      startTime: Math.max(0, anchorT + (c.startTime - minStart)),
    }));
    commitProjectChange((p) => ({ ...p, clips: [...p.clips, ...pastedList] }));
    setSelectedClipIdState(pastedList[0].id);
    setSelectedClipIds(pastedList.map((c) => c.id));
    notify(pastedList.length === 1 ? `Pasted "${pastedList[0].name}"` : `Pasted ${pastedList.length} clips`, 'info');
  }, [copiedClips, commitProjectChange, notify]);

  const freezeFrameAtPlayhead = useCallback((clipId?: string) => {
    const id = clipId || selectedClipId;
    if (!id || !projectRef.current) return;
    const clip = projectRef.current.clips.find((c) => c.id === id);
    if (!clip) return;
    const local = clamp(currentTime - clip.startTime, 0, clip.duration);
    updateClip(id, (c) => ({
      ...c,
      freezeFrame: !c.freezeFrame,
      freezeAt: local * (c.speed || 1),
    }));
    notify(clip.freezeFrame ? 'Unfroze frame.' : 'Froze frame at playhead.', 'info');
  }, [selectedClipId, currentTime, updateClip, notify]);

  const removeTimelineGaps = useCallback(() => {
    commitProjectChange((p) => {
      const nextClips: Clip[] = [];
      for (const track of p.tracks) {
        const trackClips = p.clips
          .filter((c) => c.trackId === track.id)
          .sort((a, b) => a.startTime - b.startTime);
        let cursor = 0;
        for (const c of trackClips) {
          nextClips.push({ ...c, startTime: cursor });
          cursor += c.duration;
        }
      }
      return { ...p, clips: nextClips };
    });
    notify('Removed all timeline gaps.', 'success');
  }, [commitProjectChange, notify]);

  // Effects (Clip Stack & Standalone Effect Tracks)
  const addEffectToClip = useCallback((clipId: string, effectId: string) => {
    const def = getEffectDefinition(effectId);
    if (!def) return;
    if (def.isPremium && !ensurePremiumAccess(`Effect: ${def.name}`)) return;
    const instance: EffectInstance = {
      id: generateId('ef'),
      effectId: def.id,
      name: def.name,
      enabled: true,
      params: createEffectDefaultParams(def),
    };
    updateClip(clipId, (c) => ({
      ...c,
      effects: [...c.effects, instance],
    }));
    setSelectedEffectId(instance.id);
    updateSettings((s) => {
      if (!s.privacy.saveRecentHistory) return s;
      return {
        ...s,
        recentEffects: [effectId, ...s.recentEffects.filter((x) => x !== effectId)].slice(0, 16),
      };
    });
  }, [ensurePremiumAccess, updateClip, updateSettings]);

  const addEffectLayer = useCallback((effectId: string, target?: EffectTargetConfig, duration?: number) => {
    if (!projectRef.current) return;
    const def = getEffectDefinition(effectId);
    if (!def) return;
    if (def.isPremium && !ensurePremiumAccess(`Effect Layer: ${def.name}`)) return;
    const clipId = generateId('clp');
    const effId = generateId('ef');
    const refClip = selectedClipId ? projectRef.current.clips.find((c) => c.id === selectedClipId) : undefined;
    const startT = refClip ? refClip.startTime : currentTime;
    const dur = duration ?? (refClip ? refClip.duration : 4);

    commitProjectChange((p) => {
      const { track, tracks } = ensureTrackForType(p, 'effect');
      const layerClip = createDefaultClip({
        id: clipId,
        trackId: track.id,
        name: `FX: ${def.name}`,
        kind: 'effect-layer',
        startTime: startT,
        duration: dur,
        effectTarget: target || {
          scope: selectedClipId ? 'selected-clip' : 'adjustment-layer',
          targetClipId: selectedClipId,
          targetClipIds: selectedClipIds,
        },
        effects: [
          {
            id: effId,
            effectId: def.id,
            name: def.name,
            enabled: true,
            params: createEffectDefaultParams(def),
          },
        ],
      });
      return { ...p, tracks, clips: [...p.clips, layerClip] };
    });
    setSelectedClipId(clipId);
    setSelectedEffectId(effId);
    updateSettings((s) =>
      s.privacy.saveRecentHistory
        ? { ...s, recentEffects: [effectId, ...s.recentEffects.filter((x) => x !== effectId)].slice(0, 16) }
        : s
    );
    notify(`Added separate "${def.name}" Effect track layer.`, 'success');
  }, [commitProjectChange, currentTime, ensurePremiumAccess, notify, selectedClipId, selectedClipIds, setSelectedClipId, updateSettings]);

  const updateEffectParam = useCallback((clipId: string, effectInstanceId: string, key: string, val: number | boolean | string) => {
    updateClip(clipId, (c) => ({
      ...c,
      effects: c.effects.map((e) =>
        e.id === effectInstanceId ? { ...e, params: { ...e.params, [key]: val } } : e
      ),
    }), false);
  }, [updateClip]);

  const toggleEffectEnabled = useCallback((clipId: string, effectInstanceId: string) => {
    updateClip(clipId, (c) => ({
      ...c,
      effects: c.effects.map((e) => (e.id === effectInstanceId ? { ...e, enabled: !e.enabled } : e)),
    }));
  }, [updateClip]);

  const reorderEffect = useCallback((clipId: string, effectInstanceId: string, dir: -1 | 1) => {
    updateClip(clipId, (c) => {
      const idx = c.effects.findIndex((e) => e.id === effectInstanceId);
      const targetIdx = idx + dir;
      if (idx < 0 || targetIdx < 0 || targetIdx >= c.effects.length) return c;
      const arr = [...c.effects];
      const [item] = arr.splice(idx, 1);
      arr.splice(targetIdx, 0, item);
      return { ...c, effects: arr };
    });
  }, [updateClip]);

  const removeEffectFromClip = useCallback((clipId: string, effectInstanceId: string) => {
    updateClip(clipId, (c) => ({
      ...c,
      effects: c.effects.filter((e) => e.id !== effectInstanceId),
    }));
    if (selectedEffectId === effectInstanceId) setSelectedEffectId(null);
  }, [updateClip, selectedEffectId]);

  const duplicateEffectOnClip = useCallback((clipId: string, effectInstanceId: string) => {
    updateClip(clipId, (c) => {
      const found = c.effects.find((e) => e.id === effectInstanceId);
      if (!found) return c;
      const copy: EffectInstance = {
        ...structuredClone(found),
        id: generateId('ef'),
        name: `${found.name} Copy`,
      };
      return { ...c, effects: [...c.effects, copy] };
    });
  }, [updateClip]);

  const resetSingleEffect = useCallback((clipId: string, effectInstanceId: string) => {
    updateClip(clipId, (c) => ({
      ...c,
      effects: c.effects.map((e) => {
        if (e.id !== effectInstanceId) return e;
        const def = getEffectDefinition(e.effectId);
        return def ? { ...e, params: createEffectDefaultParams(def) } : e;
      }),
    }));
  }, [updateClip]);

  const resetAllEffectsOnClip = useCallback((clipId: string) => {
    updateClip(clipId, (c) => ({ ...c, effects: [] }));
    setSelectedEffectId(null);
  }, [updateClip]);

  const copyEffectsFromClip = useCallback((clipId: string) => {
    const clip = projectRef.current?.clips.find((c) => c.id === clipId);
    if (!clip) return;
    setCopiedEffects(structuredClone(clip.effects));
    notify(`Copied ${clip.effects.length} effect(s).`, 'info');
  }, [notify]);

  const pasteEffectsToClip = useCallback((clipId: string) => {
    if (copiedEffects.length === 0) return;
    updateClip(clipId, (c) => ({
      ...c,
      effects: [
        ...c.effects,
        ...copiedEffects.map((e) => ({ ...structuredClone(e), id: generateId('ef') })),
      ],
    }));
    notify('Pasted effect stack.', 'success');
  }, [copiedEffects, updateClip, notify]);

  // Filters
  const makeFilterInstance = (filterId: string, intensityOverride?: number): FilterInstance | null => {
    const def = getFilterDefinition(filterId);
    if (!def) return null;
    return {
      id: generateId('flt'),
      filterId: def.id,
      name: def.name,
      enabled: true,
      intensity: intensityOverride ?? def.defaultIntensity ?? 85,
      opacity: 1,
      brightness: def.brightness,
      contrast: def.contrast,
      saturation: def.saturation,
      warmth: def.warmth,
      tint: def.tint,
      blendMode: 'source-over',
    };
  };

  const addFilterToClip = useCallback((clipId: string, filterId: string, intensityOverride?: number) => {
    const def = getFilterDefinition(filterId);
    if (def?.isPremium && !ensurePremiumAccess(`Filter: ${def.name}`)) return;
    const inst = makeFilterInstance(filterId, intensityOverride);
    if (!inst) return;
    updateClip(clipId, (c) => ({
      ...c,
      filters: [...(c.filters || []), inst],
    }));
    notify(`Applied filter "${inst.name}" (${inst.intensity}%) to clip.`, 'success');
  }, [ensurePremiumAccess, notify, updateClip]);

  const addFilterLayer = useCallback((filterId: string, target?: EffectTargetConfig, duration?: number, intensityOverride?: number) => {
    if (!projectRef.current) return;
    const def = getFilterDefinition(filterId);
    if (def?.isPremium && !ensurePremiumAccess(`Filter Layer: ${def.name}`)) return;
    const inst = makeFilterInstance(filterId, intensityOverride);
    if (!inst) return;
    const clipId = generateId('clp');
    const refClip = selectedClipId ? projectRef.current.clips.find((c) => c.id === selectedClipId) : undefined;
    const startT = refClip ? refClip.startTime : currentTime;
    const dur = duration ?? (refClip ? refClip.duration : 4);

    commitProjectChange((p) => {
      const { track, tracks } = ensureTrackForType(p, 'filter');
      const layerClip = createDefaultClip({
        id: clipId,
        trackId: track.id,
        name: `Filter: ${inst.name}`,
        kind: 'filter-layer',
        startTime: startT,
        duration: dur,
        effectTarget: target || {
          scope: selectedClipId ? 'selected-clip' : 'adjustment-layer',
          targetClipId: selectedClipId,
          targetClipIds: selectedClipIds,
        },
        filters: [inst],
      });
      return { ...p, tracks, clips: [...p.clips, layerClip] };
    });
    setSelectedClipId(clipId);
    notify(`Added separate "${inst.name}" Filter track layer.`, 'success');
  }, [commitProjectChange, currentTime, ensurePremiumAccess, notify, selectedClipId, selectedClipIds, setSelectedClipId]);

  const updateFilterOnClip = useCallback((clipId: string, filterInstanceId: string, patch: Partial<FilterInstance>) => {
    updateClip(clipId, (c) => ({
      ...c,
      filters: (c.filters || []).map((f) => (f.id === filterInstanceId ? { ...f, ...patch } : f)),
    }), false);
  }, [updateClip]);

  const removeFilterFromClip = useCallback((clipId: string, filterInstanceId: string) => {
    updateClip(clipId, (c) => ({
      ...c,
      filters: (c.filters || []).filter((f) => f.id !== filterInstanceId),
    }));
  }, [updateClip]);

  const resetFiltersOnClip = useCallback((clipId: string) => {
    updateClip(clipId, (c) => ({
      ...c,
      filters: [],
    }));
    notify('Cleared applied filters on clip.', 'info');
  }, [notify, updateClip]);

  const reorderFilterOnClip = useCallback((clipId: string, filterInstanceId: string, dir: -1 | 1) => {
    updateClip(clipId, (c) => {
      const list = [...(c.filters || [])];
      const idx = list.findIndex((f) => f.id === filterInstanceId);
      const targetIdx = idx + dir;
      if (idx < 0 || targetIdx < 0 || targetIdx >= list.length) return c;
      const [item] = list.splice(idx, 1);
      list.splice(targetIdx, 0, item);
      return { ...c, filters: list };
    });
  }, [updateClip]);

  const applyPresetToClip = useCallback((clipId: string, preset: EffectPreset) => {
    const usesPremium = preset.isPremium || preset.effects.some((e) => getEffectDefinition(e.effectId)?.isPremium);
    if (usesPremium && !ensurePremiumAccess(`Preset: ${preset.name}`)) return;
    updateClip(clipId, (c) => ({
      ...c,
      effects: [
        ...c.effects,
        ...preset.effects.map((e) => ({ ...structuredClone(e), id: generateId('ef') })),
      ],
    }));
    notify(`Applied preset "${preset.name}"`, 'success');
  }, [ensurePremiumAccess, updateClip, notify]);

  const saveClipEffectsAsPreset = useCallback(async (clipId: string, name: string, category: string) => {
    const clip = projectRef.current?.clips.find((c) => c.id === clipId);
    if (!clip || clip.effects.length === 0) return;
    const preset: EffectPreset = {
      id: generateId('prs'),
      name: name.trim() || 'Custom Preset',
      category: category || 'Custom',
      description: `${clip.effects.length} stacked effect(s) saved from "${clip.name}".`,
      effects: clip.effects.map(({ effectId, name: efName, enabled, params }) => ({
        effectId,
        name: efName,
        enabled,
        params: { ...params },
      })),
      createdAt: Date.now(),
    };
    await saveCustomPresetToDb(preset);
    setCustomPresets(await listCustomPresetsFromDb());
    notify(`Saved preset "${preset.name}"`, 'success');
  }, [notify]);

  const deleteCustomPreset = useCallback(async (presetId: string) => {
    await deleteCustomPresetFromDb(presetId);
    setCustomPresets(await listCustomPresetsFromDb());
  }, []);

  const toggleFavoriteEffect = useCallback((effectId: string) => {
    updateSettings((s) => {
      const exists = s.favorites.includes(effectId);
      return {
        ...s,
        favorites: exists ? s.favorites.filter((x) => x !== effectId) : [...s.favorites, effectId],
      };
    });
  }, [updateSettings]);

  const toggleFavoriteFilter = useCallback((filterId: string) => {
    updateSettings((s) => {
      const cur = s.favoriteFilters || [];
      const exists = cur.includes(filterId);
      return {
        ...s,
        favoriteFilters: exists ? cur.filter((x) => x !== filterId) : [...cur, filterId],
      };
    });
  }, [updateSettings]);

  const toggleFavoriteBlendMode = useCallback((mode: BlendMode) => {
    updateSettings((s) => {
      const cur = s.favoriteBlendModes || [];
      const exists = cur.includes(mode);
      return {
        ...s,
        favoriteBlendModes: exists ? cur.filter((x) => x !== mode) : [...cur, mode],
      };
    });
  }, [updateSettings]);

  const saveBlendPreset = useCallback((name: string, blendMode: BlendMode, opacity: number, blendStrength: number) => {
    const preset: BlendPreset = {
      id: generateId('blp'),
      name: name.trim() || `${blendMode} Mix`,
      blendMode,
      opacity,
      blendStrength,
      createdAt: Date.now(),
    };
    updateSettings((s) => ({
      ...s,
      blendPresets: [preset, ...(s.blendPresets || [])].slice(0, 30),
    }));
    notify(`Saved blend preset "${preset.name}".`, 'success');
  }, [notify, updateSettings]);

  const deleteBlendPreset = useCallback((presetId: string) => {
    updateSettings((s) => ({
      ...s,
      blendPresets: (s.blendPresets || []).filter((p) => p.id !== presetId),
    }));
  }, [updateSettings]);

  const extractAudioFromClip = useCallback((clipId?: string) => {
    if (!projectRef.current) return;
    const id = clipId || selectedClipId;
    const srcClip = projectRef.current.clips.find((c) => c.id === id);
    if (!srcClip || !srcClip.mediaId) {
      notify('Select a video clip with audio to extract its soundtrack.', 'info');
      return;
    }
    const audioClipId = generateId('clp');
    commitProjectChange((p) => {
      const { track, tracks } = ensureTrackForType(p, 'audio');
      const extracted = createDefaultClip({
        id: audioClipId,
        trackId: track.id,
        name: `${srcClip.name} (Audio)`,
        kind: 'audio',
        mediaId: srcClip.mediaId,
        startTime: srcClip.startTime,
        duration: srcClip.duration,
        sourceDuration: srcClip.sourceDuration,
      });
      extracted.sourceStart = srcClip.sourceStart;
      extracted.audio = { ...srcClip.audio, muted: false };
      return {
        ...p,
        tracks,
        clips: [
          ...p.clips.map((c) => (c.id === srcClip.id ? { ...c, audio: { ...c.audio, muted: true } } : c)),
          extracted,
        ],
      };
    });
    setSelectedClipId(audioClipId);
    notify(`Extracted audio track from "${srcClip.name}".`, 'success');
  }, [commitProjectChange, notify, selectedClipId, setSelectedClipId]);

  const replaceClipMedia = useCallback((clipId: string, asset: MediaAsset) => {
    updateClip(clipId, (c) => ({
      ...c,
      mediaId: asset.id,
      name: asset.name.replace(/\.[^.]+$/, ''),
      sourceDuration: asset.duration > 0 ? asset.duration : c.sourceDuration,
    }));
    ensureMediaLoaded(asset.id, asset.kind).catch(() => {});
    notify(`Replaced media with "${asset.name}" while preserving edits & keyframes.`, 'success');
  }, [notify, updateClip]);

  const applyAnimationPreset = useCallback((clipId: string, presetId: string) => {
    updateClip(clipId, (c) => {
      const generated = buildAnimationPresetKeyframes(presetId, c);
      return {
        ...c,
        keyframes: { ...c.keyframes, ...generated },
      };
    });
    notify('Applied animation keyframes (editable in Timeline & Graph Editor).', 'success');
  }, [notify, updateClip]);

  const toggleSelectKeyframe = useCallback((kfId: string, multi: boolean) => {
    setSelectedKeyframeIds((prev) => {
      if (!multi) return [kfId];
      return prev.includes(kfId) ? prev.filter((x) => x !== kfId) : [...prev, kfId];
    });
  }, []);

  const setAnimatedClipProp = useCallback((
    clipId: string,
    propKey: string,
    val: number,
    updater: (clip: Clip) => Clip,
    recordHistory = false
  ) => {
    commitProjectChange((p) => ({
      ...p,
      clips: p.clips.map((c) => {
        if (c.id !== clipId) return c;
        const updated = updater(c);
        const existingList = updated.keyframes[propKey];
        if (existingList && existingList.length > 0) {
          const localTime = clamp(currentTime - updated.startTime, 0, updated.duration);
          const near = existingList.find((k) => Math.abs(k.time - localTime) < 0.02);
          const kf: Keyframe = near
            ? { ...near, value: val }
            : { id: generateId('kf'), time: localTime, value: val, easing: 'ease-in-out' };
          return {
            ...updated,
            keyframes: upsertKeyframe(updated.keyframes, propKey, kf),
          };
        }
        return updated;
      }),
    }), recordHistory);
  }, [commitProjectChange, currentTime]);

  const addOrUpdateKeyframe = useCallback((clipId: string, propKey: string, kf: Keyframe) => {
    updateClip(clipId, (c) => ({
      ...c,
      keyframes: upsertKeyframe(c.keyframes, propKey, kf),
    }));
  }, [updateClip]);

  const deleteKeyframeFromClip = useCallback((clipId: string, propKey: string, kfId: string) => {
    updateClip(clipId, (c) => ({
      ...c,
      keyframes: removeKeyframe(c.keyframes, propKey, kfId),
    }));
    setSelectedKeyframeIds((prev) => prev.filter((id) => id !== kfId));
  }, [updateClip]);

  const duplicateKeyframes = useCallback((clipId: string, items: { propKey: string; kfId: string }[]) => {
    if (items.length === 0) return;
    updateClip(clipId, (c) => {
      let nextKf = { ...c.keyframes };
      for (const { propKey, kfId } of items) {
        const list = nextKf[propKey] || [];
        const src = list.find((k) => k.id === kfId);
        if (!src) continue;
        const nextTime = clamp(src.time + 0.25, 0, c.duration);
        nextKf = upsertKeyframe(nextKf, propKey, {
          ...src,
          id: generateId('kf'),
          time: nextTime,
        });
      }
      return { ...c, keyframes: nextKf };
    });
    notify(`Duplicated ${items.length} keyframe(s).`, 'success');
  }, [notify, updateClip]);

  const deleteKeyframesBatch = useCallback((clipId: string, items: { propKey: string; kfId: string }[]) => {
    if (items.length === 0) return;
    updateClip(clipId, (c) => {
      let nextKf = { ...c.keyframes };
      for (const { propKey, kfId } of items) {
        nextKf = removeKeyframe(nextKf, propKey, kfId);
      }
      return { ...c, keyframes: nextKf };
    });
    const removedSet = new Set(items.map((x) => x.kfId));
    setSelectedKeyframeIds((prev) => prev.filter((id) => !removedSet.has(id)));
    notify(`Deleted ${items.length} keyframe(s).`, 'info');
  }, [notify, updateClip]);

  const moveKeyframesBatch = useCallback(
    (
      clipId: string,
      items: { propKey: string; kfId: string }[],
      deltaTimeSec: number,
      deltaValue = 0,
      recordHistory = false
    ) => {
      if (items.length === 0) return;
      const moveSet = new Set(items.map((x) => x.kfId));
      updateClip(
        clipId,
        (c) => {
          const nextMap = { ...c.keyframes };
          for (const pk of Object.keys(nextMap)) {
            const arr = nextMap[pk];
            if (!arr || !arr.some((k) => moveSet.has(k.id))) continue;
            nextMap[pk] = arr
              .map((k) =>
                moveSet.has(k.id)
                  ? {
                      ...k,
                      time: clamp(k.time + deltaTimeSec, 0, c.duration),
                      value: deltaValue !== 0 ? Number((k.value + deltaValue).toFixed(3)) : k.value,
                    }
                  : k
              )
              .sort((a, b) => a.time - b.time);
          }
          return { ...c, keyframes: nextMap };
        },
        recordHistory
      );
    },
    [updateClip]
  );

  const jumpToAdjacentKeyframe = useCallback((clipId: string, dir: 'prev' | 'next') => {
    const clip = projectRef.current?.clips.find((c) => c.id === clipId);
    if (!clip) return;
    const localTime = clamp(playheadTimeRef.current - clip.startTime, 0, clip.duration);
    const times = Array.from(
      new Set(
        Object.values(clip.keyframes)
          .flat()
          .map((k) => Number(k.time.toFixed(3)))
      )
    ).sort((a, b) => a - b);
    if (times.length === 0) return;
    setIsPlaying(false);
    if (dir === 'prev') {
      const prev = [...times].reverse().find((t) => t < localTime - 0.015);
      const target = prev ?? times[0];
      setCurrentTime(clip.startTime + target);
    } else {
      const next = times.find((t) => t > localTime + 0.015);
      const target = next ?? times[times.length - 1];
      setCurrentTime(clip.startTime + target);
    }
  }, [setCurrentTime]);

  const copyKeyframesFromClip = useCallback((clipId: string) => {
    const clip = projectRef.current?.clips.find((c) => c.id === clipId);
    if (!clip) return;
    setCopiedKeyframes(structuredClone(clip.keyframes));
    notify(`Copied keyframes from "${clip.name}".`, 'info');
  }, [notify]);

  const pasteKeyframesToClip = useCallback((clipId: string) => {
    if (!copiedKeyframes) return;
    const rebuilt: Record<string, Keyframe[]> = {};
    for (const [k, list] of Object.entries(copiedKeyframes)) {
      rebuilt[k] = list.map((kf) => ({ ...kf, id: generateId('kf') }));
    }
    updateClip(clipId, (c) => ({
      ...c,
      keyframes: { ...c.keyframes, ...rebuilt },
    }));
    notify('Pasted keyframes onto selected clip.', 'success');
  }, [copiedKeyframes, notify, updateClip]);

  const copyPropertyKeyframes = useCallback((clipId: string, propKey: string) => {
    const clip = projectRef.current?.clips.find((c) => c.id === clipId);
    if (!clip) return;
    const list = clip.keyframes[propKey];
    if (!list || list.length === 0) {
      notify('No keyframes on this property to copy.', 'info');
      return;
    }
    setCopiedPropKeyframes({
      sourceProp: propKey,
      keyframes: structuredClone(list),
    });
    notify(`Copied ${list.length} keyframe(s) from ${propKey}.`, 'info');
  }, [notify]);

  const pastePropertyKeyframes = useCallback((clipId: string, targetPropKey: string) => {
    if (!copiedPropKeyframes || !targetPropKey) return;
    updateClip(clipId, (c) => ({
      ...c,
      keyframes: {
        ...c.keyframes,
        [targetPropKey]: copiedPropKeyframes.keyframes
          .map((kf) => ({
            ...structuredClone(kf),
            id: generateId('kf'),
            time: clamp(kf.time, 0, c.duration),
          }))
          .sort((a, b) => a.time - b.time),
      },
    }));
    notify(`Pasted ${copiedPropKeyframes.keyframes.length} keyframe(s) onto ${targetPropKeyframes}.`, 'success');
  }, [copiedPropKeyframes, notify, updateClip]);

  // Free Beat Detection & Beat Sync Actions (100% Free — never gated by Premium)
  const addBeatMarkerAtPlayhead = useCallback((atTime?: number, isStrong = true) => {
    if (!projectRef.current) return;
    const targetT = Math.max(0, Number(((atTime ?? playheadTimeRef.current)).toFixed(4)));
    commitProjectChange((p) => {
      const existing = p.beatMarkers || [];
      const near = existing.find((m) => Math.abs(m.time - targetT) < 0.03);
      if (near) return p;
      const marker: BeatMarker = {
        id: generateId('beat'),
        time: targetT,
        strength: isStrong ? 1 : 0.65,
        source: 'manual',
        isStrong,
        color: p.beatSettings?.markerColor || '#f43f5e',
      };
      const next = [...existing, marker].sort((a, b) => a.time - b.time);
      return { ...p, beatMarkers: next };
    });
    notify(`Added beat marker at ${targetT.toFixed(2)}s.`, 'success');
  }, [commitProjectChange, notify]);

  const updateBeatMarker = useCallback((markerId: string, patch: Partial<BeatMarker>, recordHistory = true) => {
    commitProjectChange((p) => {
      const next = (p.beatMarkers || [])
        .map((m) => (m.id === markerId ? { ...m, ...patch } : m))
        .sort((a, b) => a.time - b.time);
      return { ...p, beatMarkers: next };
    }, recordHistory);
  }, [commitProjectChange]);

  const deleteBeatMarker = useCallback((markerId: string) => {
    commitProjectChange((p) => ({
      ...p,
      beatMarkers: (p.beatMarkers || []).filter((m) => m.id !== markerId),
    }));
  }, [commitProjectChange]);

  const clearBeatMarkers = useCallback((sourceOnly?: 'auto' | 'manual') => {
    commitProjectChange((p) => ({
      ...p,
      beatMarkers: sourceOnly
        ? (p.beatMarkers || []).filter((m) => m.source !== sourceOnly)
        : [],
    }));
    notify(sourceOnly ? `Cleared ${sourceOnly} beat markers.` : 'Cleared all beat markers.', 'info');
  }, [commitProjectChange, notify]);

  const updateBeatSettings = useCallback((patch: Partial<BeatDetectionSettings>) => {
    commitProjectChange((p) => {
      const nextSettings = { ...(p.beatSettings || createDefaultBeatSettings()), ...patch };
      const nextMarkers = patch.markerColor
        ? (p.beatMarkers || []).map((m) => (m.source === 'auto' ? { ...m, color: patch.markerColor! } : m))
        : p.beatMarkers;
      return {
        ...p,
        beatSettings: nextSettings,
        beatMarkers: nextMarkers,
      };
    }, false);
  }, [commitProjectChange]);

  const toggleBeatSnapping = useCallback(() => {
    commitProjectChange((p) => ({
      ...p,
      beatSnapping: !(p.beatSnapping ?? true),
    }), false);
  }, [commitProjectChange]);

  const runAutoBeatDetection = useCallback(async (onProgress?: (pct: number) => void): Promise<{ count: number; bpm: number }> => {
    const cur = projectRef.current;
    if (!cur) return { count: 0, bpm: 0 };
    const cfg = cur.beatSettings || createDefaultBeatSettings();
    const res = await analyzeProjectAudioForBeats(cur, cfg, onProgress);
    if (res.trackClipCount === 0) {
      notify('Add an audio clip or video with audio track first to detect beats.', 'info');
      return { count: 0, bpm: 0 };
    }
    if (res.markers.length === 0) {
      notify('No clear beats detected — try increasing Sensitivity or lowering Min Strength.', 'info');
      return { count: 0, bpm: 0 };
    }
    commitProjectChange((p) => {
      const manualMarkers = (p.beatMarkers || []).filter((m) => m.source === 'manual');
      const merged = [...manualMarkers, ...res.markers].sort((a, b) => a.time - b.time);
      return {
        ...p,
        beatMarkers: merged,
        beatSettings: { ...(p.beatSettings || createDefaultBeatSettings()), estimatedBpm: res.estimatedBpm },
      };
    });
    notify(
      `Detected ${res.markers.length} beats${res.estimatedBpm > 0 ? ` (~${res.estimatedBpm} BPM)` : ''}!`,
      'success'
    );
    return { count: res.markers.length, bpm: res.estimatedBpm };
  }, [commitProjectChange, notify]);

  const autoCutClipAtBeats = useCallback((clipId?: string, strongOnly = false) => {
    const cur = projectRef.current;
    if (!cur) return;
    const id = clipId || selectedClipId;
    const target = cur.clips.find((c) => c.id === id);
    if (!target) {
      notify('Select a clip on the timeline first to cut on beats.', 'info');
      return;
    }
    if (target.locked) {
      notify('Unlock this clip before auto-cutting on beats.', 'info');
      return;
    }
    const markers = (cur.beatMarkers || []).filter((m) => (!strongOnly || m.isStrong));
    const cutPoints = markers
      .map((m) => m.time)
      .filter((t) => t > target.startTime + 0.12 && t < target.startTime + target.duration - 0.12)
      .sort((a, b) => a - b);

    // Filter out cuts closer than 0.12s
    const filteredCuts: number[] = [];
    let lastCut = target.startTime;
    for (const t of cutPoints) {
      if (t - lastCut >= 0.12 && target.startTime + target.duration - t >= 0.12) {
        filteredCuts.push(t);
        lastCut = t;
      }
    }
    if (filteredCuts.length === 0) {
      notify('No beat markers inside this clip bounds to cut at.', 'info');
      return;
    }

    const bounds = [target.startTime, ...filteredCuts, target.startTime + target.duration];
    const pieces: Clip[] = [];
    for (let i = 0; i < bounds.length - 1; i++) {
      const s = bounds[i];
      const e = bounds[i + 1];
      const offsetFromOrig = s - target.startTime;
      pieces.push({
        ...structuredClone(target),
        id: i === 0 ? target.id : generateId('clp'),
        startTime: s,
        duration: Math.max(0.08, e - s),
        sourceStart: target.sourceStart + offsetFromOrig * (target.speed || 1),
      });
    }

    commitProjectChange((p) => ({
      ...p,
      clips: [...p.clips.filter((c) => c.id !== target.id), ...pieces],
    }));
    setSelectedClipId(pieces[0].id);
    notify(`Auto-cut "${target.name}" into ${pieces.length} beat-synced segments!`, 'success');
  }, [commitProjectChange, notify, selectedClipId, setSelectedClipId]);

  const snapSelectedKeyframesToBeats = useCallback((clipId?: string, strongOnly = false) => {
    const cur = projectRef.current;
    if (!cur) return;
    const id = clipId || selectedClipId;
    const target = cur.clips.find((c) => c.id === id);
    if (!target) {
      notify('Select a clip with keyframes to snap to beats.', 'info');
      return;
    }
    const markers = (cur.beatMarkers || []).filter((m) => !strongOnly || m.isStrong);
    if (markers.length === 0) {
      notify('Detect or add beat markers first.', 'info');
      return;
    }
    let snappedCount = 0;
    const nextKf: Record<string, Keyframe[]> = {};
    for (const [propKey, list] of Object.entries(target.keyframes || {})) {
      nextKf[propKey] = list
        .map((kf) => {
          const absTime = target.startTime + kf.time;
          const nearest = findNearestBeatTime(markers, absTime, 1.5);
          if (!nearest) return kf;
          const rel = clamp(nearest.time - target.startTime, 0, target.duration);
          if (Math.abs(rel - kf.time) > 0.002) snappedCount++;
          return { ...kf, time: Number(rel.toFixed(4)) };
        })
        .sort((a, b) => a.time - b.time);
    }
    updateClip(target.id, (c) => ({ ...c, keyframes: nextKf }));
    notify(`Snapped ${snappedCount} keyframe(s) to nearby beats.`, 'success');
  }, [notify, selectedClipId, updateClip]);

  const snapClipTransitionsToBeats = useCallback((clipId?: string) => {
    const cur = projectRef.current;
    if (!cur) return;
    const id = clipId || selectedClipId;
    const target = cur.clips.find((c) => c.id === id);
    const markers = cur.beatMarkers || [];
    if (!target || markers.length === 0) {
      notify('Select a clip and ensure beat markers exist first.', 'info');
      return;
    }
    const nearestStart = findNearestBeatTime(markers, target.startTime, 1.5);
    const nextStart = nearestStart ? nearestStart.time : target.startTime;
    const nearestEnd = findNearestBeatTime(markers, nextStart + target.duration, 1.5);
    const nextDur = nearestEnd && nearestEnd.time > nextStart + 0.15 ? nearestEnd.time - nextStart : target.duration;

    updateClip(target.id, (c) => ({
      ...c,
      startTime: Number(nextStart.toFixed(4)),
      duration: Number(nextDur.toFixed(4)),
      beatSync: { ...(c.beatSync || createDefaultBeatSyncConfig()), transitionOnBeat: true },
    }));
    notify('Aligned clip boundaries & transitions to beats.', 'success');
  }, [notify, selectedClipId, updateClip]);

  const applyBeatPulseToClip = useCallback((clipId: string, patch: Partial<BeatSyncConfig>) => {
    updateClip(clipId, (c) => ({
      ...c,
      beatSync: { ...(c.beatSync || createDefaultBeatSyncConfig()), ...patch },
    }), false);
  }, [updateClip]);

  const allPresets = useMemo(() => [...customPresets, ...BUILTIN_PRESETS], [customPresets]);

  const value = useMemo<VexoraContextValue>(() => ({
    screen,
    previousScreen,
    setScreen,
    openSettings,
    goBackFromSettings,
    deviceFormFactor,
    settings,
    updateSettings,
    resetAllSettings,
    recentProjects,
    project,
    recoveryProject,
    dismissRecovery,
    restoreRecovery,
    customPresets,
    allPresets,
    selectedClipId,
    setSelectedClipId,
    selectedClipIds,
    setSelectedClipIds,
    toggleSelectClip,
    selectedEffectId,
    setSelectedEffectId,
    selectedTrackId,
    setSelectedTrackId,
    currentTime,
    setCurrentTime,
    subscribePlayhead,
    emitPlayheadTime,
    getPlayheadTime,
    isPlaying,
    setIsPlaying,
    playbackRate,
    setPlaybackRate,
    timelineZoom,
    setTimelineZoom,
    snapping,
    setSnapping,
    beforeAfterCompare,
    setBeforeAfterCompare,
    splitRatio,
    setSplitRatio,
    activeTutorialId,
    tutorialStepIndex,
    startTutorial,
    setTutorialStepIndex,
    stopTutorial,
    requestedLeftTab,
    openEditorLeftTab,
    requestedRightTab,
    openEditorRightTab,
    canUndo: undoStack.length > 0,
    canRedo: redoStack.length > 0,
    undo,
    redo,
    pushUndoSnapshot,
    toasts,
    notify,
    dismissToast,
    confirmDialog,
    askConfirm,
    closeConfirm,
    createNewProject,
    openExistingProject,
    saveCurrentProject,
    renameProjectById,
    duplicateProjectById,
    deleteProjectById,
    exportProjectJson,
    importProjectJsonFile,
    importFiles,
    renameMedia,
    deleteMedia,
    addMediaToTimeline,
    addProceduralClip,
    add3DObjectClip,
    addMaskLayerClip,
    addTransitionTrackClip,
    addTrack,
    updateTrack,
    renameTrack,
    reorderTrack,
    deleteTrack,
    updateClip,
    batchMoveClips,
    splitClipAtPlayhead,
    deleteClipById,
    duplicateClipById,
    copySelectedClip,
    cutSelectedClip,
    pasteCopiedClip,
    hasCopiedClips: copiedClips.length > 0,
    freezeFrameAtPlayhead,
    removeTimelineGaps,
    addEffectToClip,
    addEffectLayer,
    updateEffectParam,
    toggleEffectEnabled,
    reorderEffect,
    removeEffectFromClip,
    duplicateEffectOnClip,
    resetSingleEffect,
    resetAllEffectsOnClip,
    copyEffectsFromClip,
    pasteEffectsToClip,
    addFilterToClip,
    addFilterLayer,
    updateFilterOnClip,
    removeFilterFromClip,
    resetFiltersOnClip,
    reorderFilterOnClip,
    applyPresetToClip,
    saveClipEffectsAsPreset,
    deleteCustomPreset,
    toggleFavoriteEffect,
    toggleFavoriteFilter,
    toggleFavoriteBlendMode,
    saveBlendPreset,
    deleteBlendPreset,
    extractAudioFromClip,
    replaceClipMedia,
    applyAnimationPreset,
    selectedKeyframeIds,
    setSelectedKeyframeIds,
    toggleSelectKeyframe,
    setAnimatedClipProp,
    addOrUpdateKeyframe,
    deleteKeyframeFromClip,
    duplicateKeyframes,
    deleteKeyframesBatch,
    moveKeyframesBatch,
    jumpToAdjacentKeyframe,
    copyKeyframesFromClip,
    pasteKeyframesToClip,
    hasCopiedKeyframes: Boolean(copiedKeyframes),
    copyPropertyKeyframes,
    pastePropertyKeyframes,
    hasCopiedPropertyKeyframes: Boolean(copiedPropKeyframes),
    copiedPropertySource: copiedPropKeyframes?.sourceProp || null,
    addBeatMarkerAtPlayhead,
    updateBeatMarker,
    deleteBeatMarker,
    clearBeatMarkers,
    updateBeatSettings,
    toggleBeatSnapping,
    runAutoBeatDetection,
    autoCutClipAtBeats,
    snapSelectedKeyframesToBeats,
    snapClipTransitionsToBeats,
    applyBeatPulseToClip,
    authUser,
    premiumStatus,
    premiumConfig,
    premiumLoading,
    premiumModalOpen,
    premiumTriggerReason,
    openPremiumModal,
    closePremiumModal,
    signInForPremium,
    refreshPremiumStatus,
    verifyPurchaseAutomatically,
    verifyAndUnlockPremium,
    ensurePremiumAccess,
  }), [
    screen,
    previousScreen,
    setScreen,
    openSettings,
    goBackFromSettings,
    deviceFormFactor,
    settings,
    updateSettings,
    resetAllSettings,
    recentProjects,
    project,
    recoveryProject,
    dismissRecovery,
    restoreRecovery,
    customPresets,
    allPresets,
    selectedClipId,
    setSelectedClipId,
    selectedClipIds,
    toggleSelectClip,
    selectedEffectId,
    selectedTrackId,
    currentTime,
    setCurrentTime,
    subscribePlayhead,
    emitPlayheadTime,
    getPlayheadTime,
    isPlaying,
    playbackRate,
    timelineZoom,
    snapping,
    beforeAfterCompare,
    splitRatio,
    activeTutorialId,
    tutorialStepIndex,
    startTutorial,
    stopTutorial,
    requestedLeftTab,
    openEditorLeftTab,
    requestedRightTab,
    openEditorRightTab,
    undoStack.length,
    redoStack.length,
    undo,
    redo,
    pushUndoSnapshot,
    toasts,
    notify,
    dismissToast,
    confirmDialog,
    askConfirm,
    closeConfirm,
    createNewProject,
    openExistingProject,
    saveCurrentProject,
    renameProjectById,
    duplicateProjectById,
    deleteProjectById,
    exportProjectJson,
    importProjectJsonFile,
    importFiles,
    renameMedia,
    deleteMedia,
    addMediaToTimeline,
    addProceduralClip,
    add3DObjectClip,
    addMaskLayerClip,
    addTransitionTrackClip,
    addTrack,
    updateTrack,
    renameTrack,
    reorderTrack,
    deleteTrack,
    updateClip,
    batchMoveClips,
    splitClipAtPlayhead,
    deleteClipById,
    duplicateClipById,
    copySelectedClip,
    cutSelectedClip,
    pasteCopiedClip,
    copiedClips.length,
    freezeFrameAtPlayhead,
    removeTimelineGaps,
    addEffectToClip,
    addEffectLayer,
    updateEffectParam,
    toggleEffectEnabled,
    reorderEffect,
    removeEffectFromClip,
    duplicateEffectOnClip,
    resetSingleEffect,
    resetAllEffectsOnClip,
    copyEffectsFromClip,
    pasteEffectsToClip,
    addFilterToClip,
    addFilterLayer,
    updateFilterOnClip,
    removeFilterFromClip,
    resetFiltersOnClip,
    reorderFilterOnClip,
    applyPresetToClip,
    saveClipEffectsAsPreset,
    deleteCustomPreset,
    toggleFavoriteEffect,
    toggleFavoriteFilter,
    toggleFavoriteBlendMode,
    saveBlendPreset,
    deleteBlendPreset,
    extractAudioFromClip,
    replaceClipMedia,
    applyAnimationPreset,
    selectedKeyframeIds,
    toggleSelectKeyframe,
    setAnimatedClipProp,
    addOrUpdateKeyframe,
    deleteKeyframeFromClip,
    duplicateKeyframes,
    deleteKeyframesBatch,
    moveKeyframesBatch,
    jumpToAdjacentKeyframe,
    copyKeyframesFromClip,
    pasteKeyframesToClip,
    copiedKeyframes,
    copyPropertyKeyframes,
    pastePropertyKeyframes,
    copiedPropKeyframes,
    addBeatMarkerAtPlayhead,
    updateBeatMarker,
    deleteBeatMarker,
    clearBeatMarkers,
    updateBeatSettings,
    toggleBeatSnapping,
    runAutoBeatDetection,
    autoCutClipAtBeats,
    snapSelectedKeyframesToBeats,
    snapClipTransitionsToBeats,
    applyBeatPulseToClip,
    authUser,
    premiumStatus,
    premiumConfig,
    premiumLoading,
    premiumModalOpen,
    premiumTriggerReason,
    openPremiumModal,
    closePremiumModal,
    signInForPremium,
    refreshPremiumStatus,
    verifyPurchaseAutomatically,
    verifyAndUnlockPremium,
    ensurePremiumAccess,
  ]);

  return <VexoraContext.Provider value={value}>{children}</VexoraContext.Provider>;
};

export function useVexora(): VexoraContextValue {
  const ctx = useContext(VexoraContext);
  if (!ctx) throw new Error('useVexora must be used inside VexoraProvider');
  return ctx;
}
