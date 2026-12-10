import {
  AdjustSettings,
  AudioSettings,
  BeatDetectionSettings,
  BeatSyncConfig,
  BorderShadowStyle,
  Clip,
  ClipKind,
  EffectInstance,
  FilterInstance,
  MaskConfig,
  Project,
  ProjectSettings,
  ShapeStyle,
  TextStyle,
  Track,
  TrackType,
  Transform3DProps,
  TransformProps,
  TransitionInstance,
  VexoraSettings,
} from '../types/vexora';
import { generateId } from './math';

export function createDefaultSettings(): VexoraSettings {
  return {
    general: {
      language: 'en',
      theme: 'dark',
      accentColor: 'purple-blue',
      startupScreen: 'home',
      defaultLocation: 'Local Studio Workspace',
      defaultProjectName: 'Untitled Project',
      autosave: true,
      autosaveIntervalSec: 20,
      confirmDialogs: true,
      notifications: true,
      interfaceScale: 1,
      reduceMotion: false,
    },
    editor: {
      defaultWidth: 1920,
      defaultHeight: 1080,
      defaultFps: 30,
      defaultAspectRatio: '16:9',
      defaultPreviewQuality: 'full',
      defaultTimelineZoom: 60,
      defaultTrackHeight: 56,
      snapping: true,
      playbackQuality: 'high',
      defaultVideoTracks: 2,
      defaultAudioTracks: 2,
      defaultAudioSampleRate: 48000,
    },
    performance: {
      previewResolutionScale: 1,
      renderingQuality: 'high',
      maxCacheMb: 512,
      hardwareAcceleration: true,
      gpuProcessing: true,
      backgroundRendering: false,
      proxyMedia: false,
      performanceMode: 'quality',
    },
    media: {
      defaultImportLocation: 'Project Media Bin',
      thumbnailQuality: 'high',
      thumbnailSize: 'medium',
      autoWaveform: true,
      warnUnsupported: true,
    },
    audio: {
      sampleRate: 48000,
      defaultVolume: 1,
      showWaveforms: true,
      audioMonitoring: true,
      bufferSize: 512,
    },
    exportDefaults: {
      format: 'mp4',
      width: 1920,
      height: 1080,
      fps: 30,
      bitrateMbps: 12,
      codec: 'avc1',
      audioQualityKbps: 192,
      defaultExportLocation: 'Browser Downloads',
    },
    interfacePrefs: {
      showLeftPanel: true,
      showRightPanel: true,
      showTimeline: true,
      compactMode: false,
      showTooltips: true,
      showSafeZones: false,
      showGrid: false,
      showCanvasGuides: false,
      showCheckerboard: false,
      workspacePreset: 'standard',
      editorMode: 'advanced',
    },
    shortcuts: {
      playPause: 'Space',
      stepBack: 'ArrowLeft',
      stepForward: 'ArrowRight',
      split: 'KeyS',
      deleteClip: 'Delete',
      undo: 'Mod+KeyZ',
      redo: 'Mod+Shift+KeyZ',
      copy: 'Mod+KeyC',
      paste: 'Mod+KeyV',
      duplicate: 'Mod+KeyD',
      save: 'Mod+KeyS',
      fullscreen: 'KeyF',
      exportVideo: 'Mod+KeyE',
    },
    storage: {
      storageWarningMb: 1024,
      autoBackup: true,
    },
    notifications: {
      enabled: true,
      exportComplete: true,
      autosaveAlerts: false,
      storageWarnings: true,
      projectActivity: true,
      soundChime: false,
    },
    account: {
      displayName: 'Studio Creator',
      username: 'vexora_creator',
      email: '',
      bio: 'Motion designer & video editor.',
      workspaceRole: 'Creator',
      syncStatus: 'local-only',
    },
    privacy: {
      saveRecentHistory: true,
      crashRecoverySnapshots: true,
      rememberWindowLayout: true,
      analyticsTelemetry: false,
      showUsernameInExports: false,
    },
    favorites: ['gaussian-blur', 'glow', 'rgb-split', 'camera-shake', 'vhs', 'cinematic-grade'],
    favoriteFilters: ['cinema-teal-orange', 'golden-hour', 'kodak-2383', 'anime-sky'],
    favoriteBlendModes: ['multiply', 'screen', 'overlay', 'soft-light'],
    blendPresets: [],
    recentEffects: [],
  };
}

export function createDefaultAdjust(): AdjustSettings {
  return {
    exposure: 0,
    brightness: 0,
    contrast: 0,
    saturation: 0,
    temperature: 0,
    tint: 0,
    highlights: 0,
    shadows: 0,
  };
}

export function createDefaultBorderShadow(): BorderShadowStyle {
  return {
    borderWidth: 0,
    borderColor: '#ffffff',
    cornerRadius: 0,
    shadowBlur: 0,
    shadowColor: 'rgba(0,0,0,0.65)',
    shadowOffsetX: 0,
    shadowOffsetY: 8,
  };
}

export function createDefaultTransform(): TransformProps {
  return {
    x: 0,
    y: 0,
    scaleX: 1,
    scaleY: 1,
    uniformScale: true,
    rotation: 0,
    anchorX: 0,
    anchorY: 0,
    opacity: 1,
    flipH: false,
    flipV: false,
    fitMode: 'fit',
    cropTop: 0,
    cropBottom: 0,
    cropLeft: 0,
    cropRight: 0,
    skewX: 0,
    skewY: 0,
    perspectiveSkewX: 0,
    perspectiveSkewY: 0,
  };
}

export function createDefaultTransform3D(): Transform3DProps {
  return {
    enabled: false,
    positionX: 0,
    positionY: 0,
    positionZ: 0,
    rotateX: 0,
    rotateY: 0,
    rotateZ: 0,
    scaleX: 1,
    scaleY: 1,
    scaleZ: 1,
    perspective: 45,
    extrudeDepth: 12,
    castShadow: false,
    lightAngle: 35,
    lightIntensity: 1.4,
    orbitAngle: 0,
    tiltAngle: 0,
    dolly: 0,
    dofEnabled: false,
    dofFocusZ: 0,
    dofBlur: 8,
    modelType: 'plane',
    modelColor: '#7c3aed',
  };
}

export function createDefaultMask(): MaskConfig {
  return {
    type: 'none',
    feather: 8,
    expansion: 0,
    opacity: 1,
    invert: false,
    x: 0,
    y: 0,
    scaleX: 0.7,
    scaleY: 0.7,
    rotation: 0,
    points: [
      { x: -0.35, y: -0.35 },
      { x: 0.35, y: -0.35 },
      { x: 0.35, y: 0.35 },
      { x: -0.35, y: 0.35 },
    ],
    polygonSides: 6,
  };
}

export function createDefaultAudio(): AudioSettings {
  return {
    volume: 1,
    gainDb: 0,
    fadeIn: 0,
    fadeOut: 0,
    pan: 0,
    muted: false,
    speed: 1,
    pitchSemitones: 0,
    pitchCents: 0,
    reverse: false,
    reverseStart: 0,
    reverseEnd: 1,
    eqLow: 0,
    eqMid: 0,
    eqHigh: 0,
    compressorThreshold: -18,
    compressorRatio: 1,
    limiterEnabled: true,
    limiterCeilingDb: -0.5,
    limiterInputGainDb: 0,
    limiterReleaseMs: 90,
    reverbMix: 0,
    delayTime: 0,
    delayFeedback: 0,
    echoMix: 0,
    distortion: 0,
    noiseReduction: 0,
    stereoWidth: 100,
    stereoBalance: 0,
    monoBlend: 0,
    duckingEnabled: false,
    duckingSourceTrackId: '',
    duckingAmount: 55,
    duckingThreshold: -22,
    duckingAttackMs: 45,
    duckingReleaseMs: 280,
    volumeEnvelope: [],
    gateEnabled: false,
    gateThresholdDb: -42,
    gateRangeDb: -32,
    gateHoldMs: 80,
    panAutoEnabled: false,
    panStart: -0.6,
    panEnd: 0.6,
    panCurve: 'linear',
    fadeCurve: 'linear',
    fadeStartVol: 0,
    fadeEndVol: 0,
  };
}

export function createDefaultBeatSettings(): BeatDetectionSettings {
  return {
    audioTrackId: 'all',
    sensitivity: 62,
    minBeatStrength: 28,
    startTime: 0,
    endTime: 0,
    detailMode: 'strong',
    markerColor: '#f59e0b',
    markerSize: 'md',
    estimatedBpm: 0,
    bpmOverride: 0,
    beatOffset: 0,
    timeSignature: '4/4',
    showBeatGrid: true,
    beatPattern: 'none',
    customPatternSteps: [true, false, false, false, true, false, false, false],
  };
}

export function createDefaultBeatSyncConfig(): BeatSyncConfig {
  return {
    enabled: false,
    preset: 'beat-zoom',
    audioTrackId: 'all',
    beatFilter: 'all',
    intensity: 100,
    decayMs: 220,
    scalePulse: 12,
    brightnessFlash: 20,
    flashColor: '#ffffff',
    blurAmount: 0,
    rgbSplitAmount: 0,
    glitchAmount: 0,
    velocityBoost: 0,
    impactForce: 0,
    strobeRate: 0,
    textAppear: false,
    shapeBounce: 0,
    imageZoom: 0,
    transitionOnBeat: false,
    particleReact: 60,
    rotationStep: 0,
    opacityPulse: 0,
  };
}

export function createDefaultTextStyle(content = 'VEXORA TITLE'): TextStyle {
  return {
    content,
    fontFamily: 'Plus Jakarta Sans',
    fontSize: 84,
    fontWeight: 700,
    fontStyle: 'normal',
    color: '#ffffff',
    useGradient: false,
    gradientStart: '#a855f7',
    gradientEnd: '#3b82f6',
    gradientAngle: 45,
    outlineWidth: 0,
    outlineColor: '#000000',
    shadowBlur: 12,
    shadowColor: 'rgba(0,0,0,0.65)',
    shadowOffsetX: 0,
    shadowOffsetY: 4,
    backgroundColor: '#000000',
    backgroundPadding: 16,
    backgroundOpacity: 0,
    align: 'center',
    letterSpacing: 0,
    lineHeight: 1.15,
    animation: 'none',
    animationDuration: 0.8,
  };
}

export function createDefaultShapeStyle(shapeType: ShapeStyle['shapeType'] = 'rectangle'): ShapeStyle {
  return {
    shapeType,
    width: 360,
    height: 220,
    fillColor: '#7c3aed',
    useGradient: true,
    gradientStart: '#8b5cf6',
    gradientEnd: '#3b82f6',
    strokeColor: '#ffffff',
    strokeWidth: 4,
    cornerRadius: 24,
    points: 5,
    innerRadiusRatio: 0.45,
    shadowBlur: 16,
    shadowColor: 'rgba(0,0,0,0.5)',
    customPath: 'M -100 -60 L 100 -60 L 60 80 L -60 80 Z',
  };
}

export function createDefaultTrack(type: TrackType, index: number): Track {
  const labels: Record<TrackType, string> = {
    video: `Video ${index}`,
    image: `Image ${index}`,
    overlay: `Overlay ${index}`,
    text: `Text ${index}`,
    audio: `Audio ${index}`,
    effect: `Effects ${index}`,
    filter: `Filters ${index}`,
    transition: `Transitions ${index}`,
    adjustment: `Adjustment ${index}`,
    mask: `Mask ${index}`,
    '3d': `3D Objects ${index}`,
  };
  return {
    id: generateId('trk'),
    name: labels[type] || `Track ${index}`,
    type,
    locked: false,
    hidden: false,
    muted: false,
    solo: false,
    height: type === 'audio' ? 52 : type === 'effect' || type === 'filter' || type === 'transition' ? 48 : 58,
  };
}

export function createDefaultClip(params: {
  id?: string;
  trackId: string;
  name: string;
  kind: ClipKind;
  startTime: number;
  duration: number;
  mediaId?: string;
  sourceDuration?: number;
  textStyle?: TextStyle;
  shapeStyle?: ShapeStyle;
  generatorColor?: string;
  overlayType?: Clip['overlayType'];
  effects?: EffectInstance[];
  filters?: FilterInstance[];
  transitionClip?: TransitionInstance | null;
  transitionConfig?: TransitionInstance | null;
  transform3d?: Partial<Transform3DProps>;
  mask?: Partial<MaskConfig>;
  effectTarget?: Clip['effectTarget'];
  compoundData?: Clip['compoundData'];
}): Clip {
  return {
    id: params.id || generateId('clp'),
    trackId: params.trackId,
    name: params.name,
    kind: params.kind,
    overlayType: params.overlayType,
    mediaId: params.mediaId,
    startTime: Math.max(0, params.startTime),
    duration: Math.max(0.1, params.duration),
    sourceStart: 0,
    sourceDuration: params.sourceDuration ?? params.duration,
    speed: 1,
    reverse: false,
    freezeFrame: false,
    freezeAt: 0,
    loopMode: 'none',
    locked: false,
    hidden: false,
    blendMode: 'source-over',
    blendEnabled: true,
    blendStrength: 1,
    stabilizeAmount: 0,
    adjust: createDefaultAdjust(),
    borderShadow: createDefaultBorderShadow(),
    parentClipId: null,
    groupId: null,
    transform: createDefaultTransform(),
    transform3d: {
      ...createDefaultTransform3D(),
      enabled: params.kind === '3d' || params.kind === '3d-object',
      modelType: params.kind === '3d' || params.kind === '3d-object' ? 'cube' : 'plane',
      ...(params.transform3d || {}),
    },
    mask: {
      ...createDefaultMask(),
      type: params.kind === 'mask' || params.kind === 'mask-layer' ? 'rectangle' : 'none',
      ...(params.mask || {}),
    },
    textStyle: params.kind === 'text' ? (params.textStyle || createDefaultTextStyle(params.name)) : undefined,
    shapeStyle: params.kind === 'shape' ? (params.shapeStyle || createDefaultShapeStyle()) : undefined,
    audio: createDefaultAudio(),
    effects: params.effects || [],
    filters: params.filters || [],
    effectTarget: params.effectTarget ?? (
      params.kind === 'effect' ||
      params.kind === 'effect-layer' ||
      params.kind === 'filter' ||
      params.kind === 'filter-layer' ||
      params.kind === 'mask' ||
      params.kind === 'mask-layer'
        ? { scope: 'all-layers', targetClipIds: [] }
        : null
    ),
    transitionClip: params.transitionClip || null,
    transitionConfig: params.transitionConfig || null,
    keyframes: {},
    transitionIn: null,
    transitionOut: null,
    motionTrack: null,
    lutData: null,
    generatorColor: params.generatorColor || '#7c3aed',
    beatSync: createDefaultBeatSyncConfig(),
    compoundData: params.compoundData || null,
  };
}

export function createEmptyProject(overrides?: Partial<ProjectSettings>): Project {
  const settings: ProjectSettings = {
    name: 'Untitled Project',
    location: 'Local Studio Workspace',
    width: 1920,
    height: 1080,
    aspectRatio: '16:9',
    fps: 30,
    backgroundColor: '#000000',
    audioSampleRate: 48000,
    previewQuality: 'full',
    format: 'vexora',
    ...overrides,
  };

  const tracks: Track[] = [
    createDefaultTrack('text', 1),
    createDefaultTrack('overlay', 1),
    createDefaultTrack('adjustment', 1),
    createDefaultTrack('effect', 1),
    createDefaultTrack('filter', 1),
    createDefaultTrack('video', 2),
    createDefaultTrack('video', 1),
    createDefaultTrack('audio', 1),
  ];

  return {
    id: generateId('prj'),
    settings,
    tracks,
    clips: [],
    media: [],
    beatMarkers: [],
    beatSettings: createDefaultBeatSettings(),
    beatSnapping: true,
    loopEnabled: false,
    loopStart: 0,
    loopEnd: 4,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    version: '1.0.0',
  };
}

function sanitizeClipItem(c: Partial<Clip>, fallbackTrackId: string): Clip {
  return {
    ...createDefaultClip({
      trackId: c.trackId || fallbackTrackId,
      name: c.name || 'Clip',
      kind: c.kind || 'video',
      startTime: Number(c.startTime) || 0,
      duration: Math.max(0.1, Number(c.duration) || 3),
    }),
    ...c,
    blendMode: c.blendMode || 'source-over',
    blendEnabled: c.blendEnabled !== false,
    blendStrength: typeof c.blendStrength === 'number' ? c.blendStrength : 1,
    stabilizeAmount: typeof c.stabilizeAmount === 'number' ? c.stabilizeAmount : 0,
    adjust: { ...createDefaultAdjust(), ...(c.adjust || {}) },
    borderShadow: { ...createDefaultBorderShadow(), ...(c.borderShadow || {}) },
    transform: { ...createDefaultTransform(), ...(c.transform || {}) },
    transform3d: { ...createDefaultTransform3D(), ...(c.transform3d || {}) },
    mask: { ...createDefaultMask(), ...(c.mask || {}) },
    audio: { ...createDefaultAudio(), ...(c.audio || {}) },
    effects: Array.isArray(c.effects) ? c.effects : [],
    filters: Array.isArray(c.filters) ? c.filters : [],
    keyframes: c.keyframes && typeof c.keyframes === 'object' ? c.keyframes : {},
    beatSync: c.beatSync ? { ...createDefaultBeatSyncConfig(), ...c.beatSync } : createDefaultBeatSyncConfig(),
    compoundData: c.compoundData && Array.isArray(c.compoundData.tracks) && Array.isArray(c.compoundData.clips)
      ? {
          tracks: c.compoundData.tracks.map((t, idx) => ({
            ...createDefaultTrack(t.type || 'video', idx + 1),
            ...t,
          })),
          clips: c.compoundData.clips.map((inner) =>
            sanitizeClipItem(inner, c.compoundData!.tracks[0]?.id || fallbackTrackId)
          ),
        }
      : null,
  };
}

export function sanitizeProject(raw: unknown): Project | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<Project>;
  if (!obj.id || !obj.settings || !Array.isArray(obj.tracks) || !Array.isArray(obj.clips)) {
    return null;
  }

  const base = createEmptyProject(obj.settings);
  const fallbackTrackId = obj.tracks?.[0]?.id || base.tracks[0].id;
  return {
    ...base,
    ...obj,
    settings: {
      ...base.settings,
      ...obj.settings,
      width: Math.max(120, Math.min(7680, Number(obj.settings.width) || 1920)),
      height: Math.max(120, Math.min(4320, Number(obj.settings.height) || 1080)),
      fps: Math.max(1, Math.min(240, Number(obj.settings.fps) || 30)),
    },
    tracks: obj.tracks.map((t, i) => ({
      ...createDefaultTrack(t.type || 'video', i + 1),
      ...t,
    })),
    clips: obj.clips.map((c) => sanitizeClipItem(c, fallbackTrackId)),
    media: Array.isArray(obj.media) ? obj.media : [],
    beatMarkers: Array.isArray(obj.beatMarkers)
      ? obj.beatMarkers.map((bm) => ({
          id: bm.id || generateId('beat'),
          time: Math.max(0, Number(bm.time) || 0),
          strength: Math.max(0, Math.min(1, Number(bm.strength) || 0.7)),
          source: bm.source === 'manual' ? 'manual' : 'auto',
          isStrong: Boolean(bm.isStrong),
          color: bm.color || '#f59e0b',
          label: bm.label,
          beatType: bm.beatType,
          locked: Boolean(bm.locked),
        }))
      : [],
    beatSettings: { ...createDefaultBeatSettings(), ...(obj.beatSettings || {}) },
    beatSnapping: obj.beatSnapping !== false,
    loopEnabled: Boolean(obj.loopEnabled),
    loopStart: Math.max(0, Number(obj.loopStart) || 0),
    loopEnd: Math.max(0.2, Number(obj.loopEnd) || 4),
  };
}
