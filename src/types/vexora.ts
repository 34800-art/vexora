export type DeviceFormFactor = 'desktop' | 'tablet' | 'mobile';

export type TrackType =
  | 'video'
  | 'image'
  | 'overlay'
  | 'text'
  | 'audio'
  | 'effect'
  | 'filter'
  | 'transition'
  | 'adjustment'
  | 'mask'
  | '3d';

export type MediaKind = 'video' | 'image' | 'audio' | 'font' | 'lut';

export type BlendMode =
  | 'source-over'
  | 'darken'
  | 'multiply'
  | 'color-burn'
  | 'linear-burn'
  | 'darker-color'
  | 'lighten'
  | 'screen'
  | 'color-dodge'
  | 'lighter'
  | 'lighter-color'
  | 'overlay'
  | 'soft-light'
  | 'hard-light'
  | 'vivid-light'
  | 'linear-light'
  | 'pin-light'
  | 'hard-mix'
  | 'difference'
  | 'exclusion'
  | 'subtract'
  | 'divide'
  | 'hue'
  | 'saturation'
  | 'color'
  | 'luminosity';

export type FitMode = 'fit' | 'fill' | 'stretch';

export type EasingType = 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out' | 'bezier' | 'hold';

export interface AdjustSettings {
  exposure: number; // -100..100
  brightness: number; // -100..100
  contrast: number; // -100..100
  saturation: number; // -100..100
  temperature: number; // -100..100
  tint: number; // -100..100
  highlights: number; // -100..100
  shadows: number; // -100..100
}

export interface BorderShadowStyle {
  borderWidth: number; // 0..40 px
  borderColor: string;
  cornerRadius: number; // 0..240 px
  shadowBlur: number; // 0..80 px
  shadowColor: string;
  shadowOffsetX: number; // -100..100
  shadowOffsetY: number; // -100..100
}

export interface BezierControlPoints {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface Keyframe {
  id: string;
  time: number; // seconds relative to clip start
  value: number;
  easing: EasingType;
  bezier?: BezierControlPoints;
}

export type KeyframeMap = Record<string, Keyframe[]>;

export interface TransformProps {
  x: number; // offset from canvas center in project px
  y: number;
  scaleX: number; // 1 = 100%
  scaleY: number;
  uniformScale: boolean;
  rotation: number; // degrees
  anchorX: number; // -0.5 to 0.5 normalized
  anchorY: number;
  opacity: number; // 0 to 1
  flipH: boolean;
  flipV: boolean;
  fitMode: FitMode;
  cropTop: number; // 0..0.49
  cropBottom: number;
  cropLeft: number;
  cropRight: number;
  skewX: number; // degrees -60..60
  skewY: number; // degrees -60..60
  perspectiveSkewX: number; // -0.6..0.6
  perspectiveSkewY: number; // -0.6..0.6
}

export type Object3DModelType = 'plane' | 'cube' | 'prism' | 'orb-rig' | 'rings';

export interface Transform3DProps {
  enabled: boolean;
  positionX: number;
  positionY: number;
  positionZ: number;
  rotateX: number; // degrees
  rotateY: number;
  rotateZ: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  perspective: number; // FOV degrees
  extrudeDepth: number; // for 3D text/planes
  castShadow: boolean;
  lightAngle: number;
  lightIntensity: number; // 0..3
  orbitAngle: number;
  tiltAngle: number;
  dolly: number;
  dofEnabled: boolean;
  dofFocusZ: number; // -200..200
  dofBlur: number; // 0..24 px
  modelType: Object3DModelType;
  modelColor: string;
}

export type MaskShapeType = 'none' | 'rectangle' | 'ellipse' | 'polygon' | 'freehand' | 'pen';

export interface MaskPoint {
  x: number; // normalized -0.5..0.5
  y: number;
}

export interface MaskConfig {
  type: MaskShapeType;
  feather: number; // px
  expansion: number; // px
  opacity: number; // 0..1
  invert: boolean;
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
  points: MaskPoint[]; // for polygon / freehand / pen
  polygonSides: number;
}

export type TextAnimationPreset =
  | 'none'
  | 'fade'
  | 'pop'
  | 'bounce'
  | 'slide-up'
  | 'slide-left'
  | 'typewriter'
  | 'scale'
  | 'rotate'
  | 'glitch'
  | 'wave'
  | 'tracking'
  | 'reveal'
  | 'mask-reveal';

export interface TextStyle {
  content: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  fontStyle: 'normal' | 'italic';
  color: string;
  useGradient: boolean;
  gradientStart: string;
  gradientEnd: string;
  gradientAngle: number;
  outlineWidth: number;
  outlineColor: string;
  shadowBlur: number;
  shadowColor: string;
  shadowOffsetX: number;
  shadowOffsetY: number;
  backgroundColor: string;
  backgroundPadding: number;
  backgroundOpacity: number;
  align: 'left' | 'center' | 'right';
  letterSpacing: number;
  lineHeight: number;
  animation: TextAnimationPreset;
  animationDuration: number;
  animatedGradient?: boolean;
  gradientSpeed?: number;
}

export type ShapeType = 'rectangle' | 'circle' | 'ellipse' | 'line' | 'polygon' | 'star' | 'custom-path';

export interface ShapeStyle {
  shapeType: ShapeType;
  width: number;
  height: number;
  fillColor: string;
  useGradient: boolean;
  gradientStart: string;
  gradientEnd: string;
  strokeColor: string;
  strokeWidth: number;
  cornerRadius: number;
  points: number; // polygon / star vertices
  innerRadiusRatio: number; // star inner ratio
  shadowBlur: number;
  shadowColor: string;
  customPath: string;
}

export interface AudioVolumeEnvelopePoint {
  time: number; // seconds relative to clip start
  value: number; // 0..2 linear gain multiplier
}

export interface AudioSettings {
  volume: number; // 0..2
  gainDb: number; // -24..+24
  fadeIn: number; // seconds
  fadeOut: number; // seconds
  pan: number; // -1..1
  muted: boolean;
  speed: number; // 0.25..4
  pitchSemitones: number; // -12..12
  pitchCents?: number; // -100..100 fine detune
  reverse: boolean;
  reverseStart?: number; // 0..1 normalized source window start
  reverseEnd?: number; // 0..1 normalized source window end
  eqLow: number; // -12..12 dB
  eqMid: number;
  eqHigh: number;
  compressorThreshold: number; // -60..0 dB
  compressorRatio: number; // 1..20
  limiterEnabled: boolean;
  limiterCeilingDb?: number; // -12..0 dB
  limiterInputGainDb?: number; // 0..18 dB
  limiterReleaseMs?: number; // 20..500 ms
  reverbMix: number; // 0..1
  delayTime: number; // 0..1 s
  delayFeedback: number; // 0..0.85
  echoMix: number; // 0..1
  distortion: number; // 0..1
  noiseReduction: number; // 0..1
  stereoWidth?: number; // 0..200 (%)
  stereoBalance?: number; // -100..100
  monoBlend?: number; // 0..100 (%)
  duckingEnabled?: boolean;
  duckingSourceTrackId?: string;
  duckingAmount?: number; // 0..100 (%)
  duckingThreshold?: number; // -40..-3 dB
  duckingAttackMs?: number; // 10..300 ms
  duckingReleaseMs?: number; // 50..1200 ms
  volumeEnvelope?: AudioVolumeEnvelopePoint[];
  gateEnabled?: boolean;
  gateThresholdDb?: number; // -70..-10 dB
  gateRangeDb?: number; // -60..0 dB
  gateHoldMs?: number; // 10..500 ms
  panAutoEnabled?: boolean;
  panStart?: number; // -1..1
  panEnd?: number; // -1..1
  panCurve?: 'linear' | 'sine' | 'ease-in-out';
  fadeCurve?: 'linear' | 'exponential' | 's-curve';
  fadeStartVol?: number; // 0..1
  fadeEndVol?: number; // 0..1
}

export type EffectParamType =
  | 'number'
  | 'boolean'
  | 'color'
  | 'select'
  | 'layer-select'
  | 'curves'
  | 'liquify-pad'
  | 'corner-pin-pad';

export interface EffectParameterSchema {
  key: string;
  label: string;
  type: EffectParamType;
  defaultValue: number | boolean | string;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  options?: { label: string; value: string }[];
  tooltip: string;
  keyframable?: boolean;
}

export type EffectCategory =
  | 'Blur'
  | 'Shake'
  | 'Motion'
  | 'Glitch'
  | 'Distortion'
  | '3D Effects'
  | 'Color Correction'
  | 'Color Grading'
  | 'Lighting'
  | 'Environment'
  | 'Glow'
  | 'Lens Effects'
  | 'Retro'
  | 'VHS'
  | 'RGB'
  | 'Film'
  | 'Noise'
  | 'Texture'
  | 'Outline'
  | 'Text & Graphics'
  | 'Compositing'
  | 'Stylize'
  | 'Artistic'
  | 'Keying'
  | 'Masking'
  | 'Generate'
  | 'Particles'
  | 'Time Effects'
  | 'Audio Reactive'
  | 'Cinematic'
  | 'Transitions and Movement'
  | 'FREE EFFECTS'
  | 'BLUR'
  | 'DISTORTION'
  | 'LIGHTING'
  | 'COLOR'
  | 'STYLIZATION'
  | 'MOTION'
  | 'GLITCH'
  | 'TEXT EFFECTS'
  | 'SHADOWS AND GLOW'
  | 'SHARPENING'
  | 'NOISE AND TEXTURE'
  | 'MASKING'
  | 'COMPOSITING'
  | 'CHROMATIC EFFECTS'
  | 'CAMERA EFFECTS'
  | 'ATMOSPHERIC EFFECTS'
  | 'GEOMETRIC EFFECTS'
  | 'AUDIO REACTIVE EFFECTS'
  | 'CUSTOM EFFECTS';

export type EffectStyleTag =
  | 'After Effects Style'
  | 'CapCut Style'
  | 'Alight Motion Style'
  | 'Free Studio FX'
  | EffectCategory;

export interface EffectDefinition {
  id: string;
  name: string;
  description: string;
  category: EffectCategory;
  styleTags: EffectStyleTag[];
  animatedPreview?: boolean;
  isPremium?: boolean;
  params: EffectParameterSchema[];
}

export interface EffectInstance {
  id: string;
  effectId: string;
  name: string;
  enabled: boolean;
  params: Record<string, number | boolean | string>;
}

export type EffectTargetScope =
  | 'selected-clip'
  | 'selected-video'
  | 'selected-image'
  | 'selected-overlay'
  | 'selected-text'
  | 'selected-layer'
  | 'selected-multi'
  | 'adjustment-layer'
  | 'all-layers';

export interface EffectTargetConfig {
  scope: EffectTargetScope;
  targetClipId?: string | null;
  targetClipIds?: string[];
}

export type FilterCategory =
  | 'Portrait'
  | 'Life'
  | 'Food'
  | 'Landscape'
  | 'Movie'
  | 'Retro'
  | 'Vintage'
  | 'Black and White'
  | 'Nature'
  | 'Warm'
  | 'Cool'
  | 'Aesthetic'
  | 'Cinematic'
  | 'Night'
  | 'Wedding'
  | 'Travel'
  | 'Fashion'
  | 'Anime'
  | 'Moody'
  | 'Film'
  | 'Colorful'
  | 'Social Media'
  | 'Custom';

export interface FilterDefinition {
  id: string;
  name: string;
  category: FilterCategory;
  description: string;
  brightness: number; // -100..100
  contrast: number; // -100..100
  saturation: number; // -100..100
  warmth: number; // -100..100
  tint: number; // -100..100
  fade: number; // 0..60
  vignette: number; // 0..100
  hueRotate?: number;
  shadowTint?: [number, number, number];
  highlightTint?: [number, number, number];
  sepia?: number;
  defaultIntensity?: number;
  isPremium?: boolean;
}

export interface FilterInstance {
  id: string;
  filterId: string;
  name: string;
  enabled: boolean;
  intensity: number; // 0..100
  opacity: number; // 0..1
  brightness: number;
  contrast: number;
  saturation: number;
  warmth: number;
  tint: number;
  blendMode: BlendMode;
}

export type TransitionCategory =
  | 'Basic'
  | 'Zoom'
  | 'Blur'
  | 'Spin'
  | 'Glitch'
  | 'RGB'
  | 'Wipe'
  | 'Slide'
  | 'Push'
  | 'Rotate'
  | 'Light'
  | 'Flash'
  | 'Distortion'
  | 'Cinematic'
  | 'Retro'
  | '3D'
  | 'Mask';

export interface TransitionDefinition {
  id: string;
  name: string;
  description: string;
  category: TransitionCategory;
  defaultDuration: number;
  supportsDirection: boolean;
  isPremium?: boolean;
}

export interface TransitionInstance {
  transitionId: string;
  duration: number;
  direction: 'left' | 'right' | 'up' | 'down';
  reversed?: boolean;
  intensity: number;
  easing: EasingType;
  startBehavior?: 'overlap' | 'cut-in' | 'ease-in' | 'fade';
  endBehavior?: 'fade-out' | 'hold' | 'smooth-cut' | 'cut';
}

export interface BlendPreset {
  id: string;
  name: string;
  blendMode: BlendMode;
  opacity: number;
  blendStrength: number;
  createdAt: number;
}

export interface TemplateSlotSpec {
  clipId: string;
  name: string;
  kind: 'video' | 'image' | 'any';
  duration: number;
  aspectRatio: string;
}

export interface MotionTrackPoint {
  id: string;
  label: string;
  x: number; // normalized 0..1 in frame
  y: number;
  searchRadius: number;
  patchSize: number;
}

export interface MotionTrackSample {
  time: number;
  x: number;
  y: number;
  confidence: number;
}

export interface MotionTrackData {
  status: 'idle' | 'tracking' | 'completed' | 'error';
  message?: string;
  point: MotionTrackPoint;
  samples: MotionTrackSample[];
  appliedToPosition: boolean;
}

export type ClipKind =
  | 'video'
  | 'image'
  | 'overlay'
  | 'text'
  | 'shape'
  | 'audio'
  | 'effect'
  | 'effect-layer'
  | 'filter'
  | 'filter-layer'
  | 'transition'
  | 'transition-clip'
  | 'adjustment'
  | 'mask'
  | 'mask-layer'
  | '3d'
  | '3d-object'
  | 'generator'
  | 'compound';

export type OverlayCategoryType =
  | 'video'
  | 'image'
  | 'png'
  | 'gif'
  | 'sticker'
  | 'shape'
  | 'logo'
  | 'custom'
  | 'text';

export type BeatType = 'kick' | 'snare' | 'peak' | 'manual' | 'bar';
export type BeatTimeSignature = '4/4' | '3/4' | '6/8';
export type BeatPatternId = 'none' | 'four-on-floor' | 'trap-kick-snare' | 'halftime' | 'buildup-ramp' | 'custom';
export type BeatAnimationPresetId =
  | 'beat-zoom'
  | 'beat-shake'
  | 'beat-flash'
  | 'beat-blur'
  | 'beat-rotation'
  | 'beat-pulse'
  | 'beat-bounce'
  | 'beat-rgb-split'
  | 'beat-glitch'
  | 'beat-velocity'
  | 'beat-strobe'
  | 'beat-scale'
  | 'beat-spin'
  | 'beat-impact'
  | 'beat-transition';

export interface BeatMarker {
  id: string;
  time: number; // timeline seconds
  strength: number; // 0..1 onset energy
  source: 'auto' | 'manual';
  isStrong: boolean;
  color: string;
  label?: string;
  beatType?: BeatType;
  locked?: boolean;
}

export interface BeatDetectionSettings {
  audioTrackId: string | 'all';
  sensitivity: number; // 0..100
  minBeatStrength: number; // 0..100
  startTime: number; // seconds
  endTime: number; // seconds (0 = full track)
  detailMode: 'strong' | 'detailed';
  markerColor: string;
  markerSize: 'sm' | 'md' | 'lg';
  estimatedBpm: number;
  bpmOverride?: number; // 0 = use detected/default
  beatOffset?: number; // seconds
  timeSignature?: BeatTimeSignature;
  showBeatGrid?: boolean;
  beatPattern?: BeatPatternId;
  customPatternSteps?: boolean[];
}

export interface BeatSyncConfig {
  enabled: boolean;
  preset?: BeatAnimationPresetId | 'custom';
  audioTrackId?: string | 'all';
  beatFilter: 'all' | 'strong';
  intensity: number; // 0..200%
  decayMs: number; // 80..600ms
  scalePulse: number; // 0..60%
  brightnessFlash: number; // 0..100%
  flashColor?: string;
  blurAmount?: number; // 0..40 px
  rgbSplitAmount?: number; // 0..35 px
  glitchAmount?: number; // 0..100%
  velocityBoost?: number; // 0..150%
  impactForce?: number; // 0..100%
  strobeRate?: number; // 0..100%
  textAppear: boolean;
  shapeBounce: number; // 0..80px
  imageZoom: number; // 0..50%
  transitionOnBeat: boolean;
  particleReact: number; // 0..200%
  rotationStep: number; // -45..45 deg
  opacityPulse: number; // 0..60%
}

export interface CompoundClipData {
  tracks: Track[];
  clips: Clip[];
}

export interface Clip {
  id: string;
  trackId: string;
  name: string;
  kind: ClipKind;
  overlayType?: OverlayCategoryType;
  mediaId?: string;
  startTime: number; // seconds on timeline
  duration: number; // seconds on timeline
  sourceStart: number; // trim in source media
  sourceDuration: number; // total source media duration
  speed: number;
  reverse: boolean;
  freezeFrame: boolean;
  freezeAt: number;
  loopMode: 'none' | 'loop' | 'ping-pong';
  locked: boolean;
  hidden: boolean;
  blendMode: BlendMode;
  blendEnabled?: boolean;
  blendStrength: number; // 0..1
  stabilizeAmount?: number; // 0..100
  adjust?: AdjustSettings;
  borderShadow?: BorderShadowStyle;
  parentClipId?: string | null;
  groupId?: string | null;
  transform: TransformProps;
  transform3d: Transform3DProps;
  mask: MaskConfig;
  textStyle?: TextStyle;
  shapeStyle?: ShapeStyle;
  audio: AudioSettings;
  effects: EffectInstance[];
  filters: FilterInstance[];
  effectTarget?: EffectTargetConfig | null;
  transitionClip?: TransitionInstance | null;
  transitionConfig?: TransitionInstance | null;
  keyframes: KeyframeMap;
  transitionIn?: TransitionInstance | null;
  transitionOut?: TransitionInstance | null;
  motionTrack?: MotionTrackData | null;
  lutData?: Lut3D | null;
  generatorColor?: string;
  beatSync?: BeatSyncConfig;
  compoundData?: CompoundClipData | null;
}

export interface Track {
  id: string;
  name: string;
  type: TrackType;
  locked: boolean;
  hidden: boolean;
  muted: boolean;
  solo: boolean;
  height: number;
}

export interface MediaAsset {
  id: string;
  name: string;
  kind: MediaKind;
  mimeType: string;
  size: number;
  duration: number; // seconds (0 for images)
  width: number;
  height: number;
  fps?: number;
  hasAudio?: boolean;
  audioChannels?: number;
  sampleRate?: number;
  thumbnailUrl: string;
  waveform?: number[]; // normalized 0..1 peaks
  createdAt: number;
  lutData?: Lut3D;
  isOverlay?: boolean;
}

export interface Lut3D {
  title: string;
  size: number;
  table: number[]; // flattened RGB triplets
}

export interface ProjectSettings {
  name: string;
  location: string;
  width: number;
  height: number;
  aspectRatio: string;
  fps: number;
  backgroundColor: string;
  audioSampleRate: 44100 | 48000 | 96000;
  previewQuality: 'full' | 'half' | 'quarter';
  format: 'vexora';
}

export interface Project {
  id: string;
  settings: ProjectSettings;
  tracks: Track[];
  clips: Clip[];
  media: MediaAsset[];
  beatMarkers?: BeatMarker[];
  beatSettings?: BeatDetectionSettings;
  beatSnapping?: boolean;
  loopEnabled?: boolean;
  loopStart?: number;
  loopEnd?: number;
  thumbnailUrl?: string;
  createdAt: number;
  updatedAt: number;
  version: string;
}

export type ImportFolderId =
  | 'SHAKES'
  | 'PRESETS'
  | 'LUTS'
  | 'OVERLAYS'
  | 'TRANSITIONS'
  | 'TEXTURES'
  | 'AUDIO'
  | 'FONTS'
  | 'ASSETS';

export type ImportedAssetKind =
  | 'shake'
  | 'preset'
  | 'lut'
  | 'overlay'
  | 'transition'
  | 'texture'
  | 'audio'
  | 'font'
  | 'image'
  | 'video'
  | 'other';

export interface AECompatibilityReport {
  detectedAeFiles: string[];
  blockedScripts: string[];
  importedCount: number;
  skippedCount: number;
  notes: string[];
}

export interface ImportedPackRecord {
  id: string;
  name: string;
  sourceType: 'zip' | 'after-effects-pack' | 'assets' | 'presets' | 'lut' | 'overlays' | 'audio';
  importedAt: number;
  assetCount: number;
  categories: ImportFolderId[];
  thumbnailUrl?: string;
  aeReport?: AECompatibilityReport;
}

export interface ImportedAssetItem {
  id: string;
  packId: string;
  name: string;
  folder: ImportFolderId;
  assetKind: ImportedAssetKind;
  mimeType: string;
  size: number;
  ext: string;
  blobKey?: string;
  thumbnailUrl?: string;
  lutData?: Lut3D;
  presetEffects?: Omit<EffectInstance, 'id'>[];
  fontFamily?: string;
  duration?: number;
  width?: number;
  height?: number;
  description?: string;
  createdAt: number;
}

export interface EffectPreset {
  id: string;
  name: string;
  category: string;
  description: string;
  effects: Omit<EffectInstance, 'id'>[];
  createdAt: number;
  isBuiltIn?: boolean;
  isPremium?: boolean;
}

export interface ShortcutMap {
  playPause: string;
  stepBack: string;
  stepForward: string;
  split: string;
  deleteClip: string;
  undo: string;
  redo: string;
  copy: string;
  paste: string;
  duplicate: string;
  save: string;
  fullscreen: string;
  exportVideo: string;
}

export interface VexoraSettings {
  general: {
    language: 'en' | 'es' | 'fr' | 'de' | 'nl' | 'ja';
    theme: 'dark' | 'light';
    accentColor: 'purple-blue' | 'electric-blue' | 'violet-rose' | 'cyan-indigo';
    startupScreen: 'home' | 'last-project';
    defaultLocation: string;
    defaultProjectName: string;
    autosave: boolean;
    autosaveIntervalSec: number;
    confirmDialogs: boolean;
    notifications: boolean;
    interfaceScale: number; // 0.85..1.15
    reduceMotion: boolean;
  };
  editor: {
    defaultWidth: number;
    defaultHeight: number;
    defaultFps: number;
    defaultAspectRatio: string;
    defaultPreviewQuality: 'full' | 'half' | 'quarter';
    defaultTimelineZoom: number;
    defaultTrackHeight: number;
    snapping: boolean;
    playbackQuality: 'high' | 'balanced' | 'fast';
    defaultVideoTracks: number;
    defaultAudioTracks: number;
    defaultAudioSampleRate: 44100 | 48000 | 96000;
  };
  performance: {
    previewResolutionScale: number; // 0.25, 0.5, 1
    renderingQuality: 'high' | 'medium' | 'draft';
    maxCacheMb: number;
    hardwareAcceleration: boolean;
    gpuProcessing: boolean;
    backgroundRendering: boolean;
    proxyMedia: boolean;
    performanceMode: 'quality' | 'balanced' | 'battery';
  };
  media: {
    defaultImportLocation: string;
    thumbnailQuality: 'high' | 'medium' | 'low';
    thumbnailSize: 'small' | 'medium' | 'large';
    autoWaveform: boolean;
    warnUnsupported: boolean;
  };
  audio: {
    sampleRate: 44100 | 48000 | 96000;
    defaultVolume: number;
    showWaveforms: boolean;
    audioMonitoring: boolean;
    bufferSize: 256 | 512 | 1024 | 2048;
  };
  exportDefaults: {
    format: 'mp4' | 'webm' | 'png-sequence' | 'wav';
    width: number;
    height: number;
    fps: number;
    bitrateMbps: number;
    codec: 'avc1' | 'vp9' | 'vp8' | 'png' | 'pcm';
    audioQualityKbps: 128 | 192 | 256 | 320;
    defaultExportLocation: string;
  };
  interfacePrefs: {
    showLeftPanel: boolean;
    showRightPanel: boolean;
    showTimeline: boolean;
    compactMode: boolean;
    showTooltips: boolean;
    showSafeZones: boolean;
    showGrid?: boolean;
    showCanvasGuides?: boolean;
    showCheckerboard?: boolean;
    workspacePreset: 'standard' | 'color' | 'motion' | 'audio';
    editorMode: 'basic' | 'advanced';
  };
  shortcuts: ShortcutMap;
  storage: {
    storageWarningMb: number;
    autoBackup: boolean;
  };
  notifications: {
    enabled: boolean;
    exportComplete: boolean;
    autosaveAlerts: boolean;
    storageWarnings: boolean;
    projectActivity: boolean;
    soundChime: boolean;
  };
  account: {
    displayName: string;
    username: string;
    email: string;
    bio: string;
    workspaceRole: 'Creator' | 'Editor' | 'Motion Designer' | 'Studio';
    syncStatus: 'local-only' | 'signed-in';
  };
  privacy: {
    saveRecentHistory: boolean;
    crashRecoverySnapshots: boolean;
    rememberWindowLayout: boolean;
    analyticsTelemetry: boolean;
    showUsernameInExports: boolean;
  };
  favorites: string[]; // effect IDs
  favoriteFilters?: string[]; // filter IDs
  favoriteBlendModes?: BlendMode[];
  blendPresets?: BlendPreset[];
  recentEffects: string[];
}

export interface FeatureStatusItem {
  area: string;
  feature: string;
  status: 'IMPLEMENTED AND TESTED' | 'IMPLEMENTED BUT NOT FULLY TESTED' | 'NOT YET IMPLEMENTED';
  notes: string;
}
