import React, { useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeftRight,
  Blend,
  ChevronLeft,
  ChevronRight,
  Contrast,
  Copy,
  CornerUpLeft,
  Crop,
  Diamond,
  Droplets,
  FlipHorizontal,
  Gauge,
  HelpCircle,
  Layers,
  Lock,
  Maximize2,
  Move,
  Music,
  Palette,
  Pause,
  Play,
  RefreshCw,
  RotateCw,
  Scissors,
  Shield,
  Sliders,
  Snowflake,
  Sparkles,
  Square,
  Sticker,
  Trash2,
  Type,
  Volume2,
  Wand2,
  Waves,
  X,
} from 'lucide-react';
import { useVexora } from '../state/useVexoraStore';
import { TRANSITION_CATALOG, getTransitionDefinition } from '../transitions/transitionRegistry';
import { BlendMode, Clip, EasingType, MaskShapeType, TextAnimationPreset } from '../types/vexora';
import { BLEND_MODE_CATALOG, getBlendModeDescription } from '../utils/blendModes';
import { createDefaultAdjust, createDefaultBorderShadow } from '../utils/defaults';
import { EASING_DEFINITIONS, KEYFRAME_PRESETS } from '../utils/keyframes';
import { clamp, generateId } from '../utils/math';

type DrawerId =
  | null
  | 'trim'
  | 'speed'
  | 'animation'
  | 'adjust'
  | 'blend'
  | 'opacity'
  | 'keyframes'
  | 'crop'
  | 'transform'
  | 'rotate'
  | 'mask'
  | 'stabilize'
  | 'replace'
  | 'border'
  | 'shadow'
  | 'cornerRadius'
  | 'textEdit'
  | 'textStyle'
  | 'textFont'
  | 'textSize'
  | 'textColor'
  | 'textStroke'
  | 'textBg'
  | 'textShadow'
  | 'audioVol'
  | 'audioFade'
  | 'audioPitch'
  | 'audioEq'
  | 'audioNoise'
  | 'audioComp'
  | 'audioEcho'
  | 'audioReverb'
  | 'audioPan'
  | 'audioWidth'
  | 'audioDuck'
  | 'audioEnvelope'
  | 'audioGate'
  | 'audioPanAuto'
  | 'audioLimiter'
  | 'audioReverseRange'
  | 'beatSync'
  | 'targetClip'
  | 'transDuration'
  | 'transPicker'
  | 'transEasing'
  | 'keyframeGuide';

interface ToolBtn {
  id: string;
  label: string;
  desc: string;
  icon: React.ReactNode;
  active?: boolean;
  danger?: boolean;
  onClick: () => void;
}

const BEGINNER_KF_GUIDE_STEPS = [
  {
    step: 1,
    title: 'Select a clip',
    desc: 'Click any video, image, overlay, text, audio, or effect clip on the timeline.',
  },
  {
    step: 2,
    title: 'Move the playhead',
    desc: 'Scrub the playhead to the exact start moment where you want an animation or change to begin.',
  },
  {
    step: 3,
    title: 'Add a keyframe',
    desc: 'Click the diamond icon beside Position, Scale, Rotation, Opacity, Adjust, Blend, or Audio.',
  },
  {
    step: 4,
    title: 'Adjust a setting',
    desc: 'Move the playhead forward in time and drag any slider—VEXORA auto-keyframes animated properties!',
  },
  {
    step: 5,
    title: 'Change the value later',
    desc: 'Click < Prev or Next > to jump cleanly onto any diamond and refine its exact value.',
  },
  {
    step: 6,
    title: 'Smooth motion with curves',
    desc: 'Open the Graph Editor in the Timeline to choose Linear, Ease In/Out, Hold, or drag Bezier handles.',
  },
  {
    step: 7,
    title: 'Preview the animation',
    desc: 'Press Space to watch VEXORA interpolate frames smoothly in real time.',
  },
];

export const ContextualToolbar: React.FC<{
  compact?: boolean;
  onOpenTimelineGraph?: () => void;
  onOpenTimelineDopeSheet?: () => void;
}> = ({ compact = false, onOpenTimelineGraph, onOpenTimelineDopeSheet }) => {
  const {
    activeProject: project,
    selectedClipId,
    currentTime,
    setCurrentTime,
    setIsPlaying,
    updateClip,
    setAnimatedClipProp,
    splitClipAtPlayhead,
    duplicateClipById,
    deleteClipById,
    freezeFrameAtPlayhead,
    extractAudioFromClip,
    replaceClipMedia,
    applyAnimationPreset,
    addOrUpdateKeyframe,
    deleteKeyframeFromClip,
    jumpToAdjacentKeyframe,
    openEditorLeftTab,
    openEditorRightTab,
    addProceduralClip,
    importFiles,
    notify,
    premiumStatus,
    ensurePremiumAccess,
  } = useVexora();

  const [drawer, setDrawer] = useState<DrawerId>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);

  const clip: Clip | undefined = useMemo(
    () => project?.clips.find((c) => c.id === selectedClipId),
    [project, selectedClipId]
  );

  const toggleDrawer = (id: Exclude<DrawerId, null>) => {
    setDrawer((cur) => (cur === id ? null : id));
  };

  if (!project) return null;

  if (!clip) {
    return (
      <div
        data-tutorial-target="contextual-toolbar"
        className="shrink-0 border-t border-[var(--vx-border)] bg-[var(--vx-surface)] px-3 py-1.5 flex items-center justify-between gap-2 overflow-x-auto"
      >
        <span className="text-[11px] text-[var(--vx-text-muted)] whitespace-nowrap">
          Select any clip on the timeline to open contextual quick tools, or quick-add:
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => addProceduralClip('text', 'New Title')}
            className="px-2.5 py-1 rounded-lg bg-[var(--vx-surface-2)] border border-[var(--vx-border)] hover:border-violet-500 text-[11px] font-semibold inline-flex items-center gap-1"
          >
            <Type className="w-3 h-3 text-amber-400" />
            <span>+ Text</span>
          </button>
          <button
            onClick={() => openEditorLeftTab('overlays')}
            className="px-2.5 py-1 rounded-lg bg-[var(--vx-surface-2)] border border-[var(--vx-border)] hover:border-teal-500 text-[11px] font-semibold inline-flex items-center gap-1"
          >
            <Sticker className="w-3 h-3 text-teal-400" />
            <span>Overlays</span>
          </button>
          <button
            onClick={() => openEditorLeftTab('effects')}
            className="px-2.5 py-1 rounded-lg bg-[var(--vx-surface-2)] border border-[var(--vx-border)] hover:border-violet-500 text-[11px] font-semibold inline-flex items-center gap-1"
          >
            <Sparkles className="w-3 h-3 text-violet-400" />
            <span>Effects</span>
          </button>
          <button
            onClick={() => openEditorLeftTab('filters')}
            className="px-2.5 py-1 rounded-lg bg-[var(--vx-surface-2)] border border-[var(--vx-border)] hover:border-rose-500 text-[11px] font-semibold inline-flex items-center gap-1"
          >
            <Palette className="w-3 h-3 text-rose-400" />
            <span>Filters</span>
          </button>
          <button
            onClick={() => openEditorLeftTab('blend')}
            className="px-2.5 py-1 rounded-lg bg-[var(--vx-surface-2)] border border-[var(--vx-border)] hover:border-blue-500 text-[11px] font-semibold inline-flex items-center gap-1"
          >
            <Blend className="w-3 h-3 text-blue-400" />
            <span>Blend</span>
          </button>
          <button
            onClick={() => openEditorLeftTab('beats')}
            className="px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-500/40 hover:border-rose-400 text-rose-200 text-[11px] font-semibold inline-flex items-center gap-1"
          >
            <Music className="w-3 h-3 text-rose-400" />
            <span>Beats (FREE)</span>
          </button>
        </div>
      </div>
    );
  }

  const localTime = clamp(currentTime - clip.startTime, 0, clip.duration);
  const adjust = clip.adjust || createDefaultAdjust();
  const bs = clip.borderShadow || createDefaultBorderShadow();

  const kfCount = Object.values(clip.keyframes || {}).reduce((acc, arr) => acc + arr.length, 0);
  const hasKfNear = (propKey: string) =>
    (clip.keyframes[propKey] || []).find((k) => Math.abs(k.time - localTime) < 0.05);

  const toggleKf = (propKey: string, value: number) => {
    const existing = hasKfNear(propKey);
    if (existing) {
      deleteKeyframeFromClip(clip.id, propKey, existing.id);
    } else {
      addOrUpdateKeyframe(clip.id, propKey, {
        id: generateId('kf'),
        time: localTime,
        value,
        easing: 'ease-in-out',
      });
    }
  };

  const isTransitionClip = clip.kind === 'transition-clip' || clip.kind === 'transition';
  const isEffectOrFilterClip =
    clip.kind === 'effect-layer' ||
    clip.kind === 'effect' ||
    clip.kind === 'filter-layer' ||
    clip.kind === 'filter' ||
    clip.kind === 'adjustment';
  const isAudioClip = clip.kind === 'audio';
  const isTextClip = clip.kind === 'text' || Boolean(clip.textStyle);
  const isVisualOverlayOrImage =
    clip.kind === 'image' || clip.kind === 'overlay' || clip.kind === 'shape' || clip.kind === '3d-object' || clip.kind === '3d';

  let tools: ToolBtn[] = [];

  if (isTransitionClip) {
    const activeTr = clip.transitionConfig || clip.transitionClip || clip.transitionIn;
    tools = [
      {
        id: 'transDuration',
        label: 'Duration',
        desc: 'Adjust how long this transition takes between scenes.',
        icon: <Sliders className="w-4 h-4 text-cyan-300" />,
        active: drawer === 'transDuration',
        onClick: () => toggleDrawer('transDuration'),
      },
      {
        id: 'transPicker',
        label: 'Change Transition',
        desc: 'Switch transition style (Fade, Wipe, Glitch, Zoom, Spin, 3D).',
        icon: <Wand2 className="w-4 h-4 text-violet-300" />,
        active: drawer === 'transPicker',
        onClick: () => toggleDrawer('transPicker'),
      },
      {
        id: 'previewTrans',
        label: 'Preview',
        desc: 'Jump to the start of this transition and play it immediately.',
        icon: <Play className="w-4 h-4 text-emerald-300" />,
        onClick: () => {
          setCurrentTime(clip.startTime);
          setIsPlaying(true);
        },
      },
      {
        id: 'reverseTrans',
        label: 'Reverse Dir',
        desc: 'Flip the transition direction (Left <-> Right, Up <-> Down).',
        icon: <ArrowLeftRight className="w-4 h-4 text-amber-300" />,
        active: Boolean(activeTr?.reversed),
        onClick: () => {
          updateClip(clip.id, (c) => {
            const cfg = c.transitionConfig || c.transitionClip || c.transitionIn;
            if (!cfg) return c;
            const nextCfg = { ...cfg, reversed: !cfg.reversed };
            return c.transitionConfig
              ? { ...c, transitionConfig: nextCfg }
              : c.transitionClip
                ? { ...c, transitionClip: nextCfg }
                : { ...c, transitionIn: nextCfg };
          });
          notify('Transition direction reversed.', 'info');
        },
      },
      {
        id: 'keyframes',
        label: `Keyframes${kfCount > 0 ? ` (${kfCount})` : ''}`,
        desc: 'Animate transition blend or transform over time.',
        icon: <Diamond className="w-4 h-4 text-amber-400" />,
        active: drawer === 'keyframes',
        onClick: () => toggleDrawer('keyframes'),
      },
      {
        id: 'transEasing',
        label: 'Easing',
        desc: 'Change easing curve (Linear, Ease In/Out, Bezier, Hold).',
        icon: <Activity className="w-4 h-4 text-blue-300" />,
        active: drawer === 'transEasing',
        onClick: () => toggleDrawer('transEasing'),
      },
      {
        id: 'applyAllTrans',
        label: 'Apply to All',
        desc: 'Apply this transition config as Transition In on all video clips.',
        icon: <Layers className="w-4 h-4 text-teal-300" />,
        onClick: () => {
          const cfg = clip.transitionConfig || clip.transitionClip || clip.transitionIn;
          if (!cfg) return;
          const def = getTransitionDefinition(cfg.transitionId);
          if (def?.isPremium && !ensurePremiumAccess(`Transition: ${def.name}`)) return;
          project.clips
            .filter((c) => c.kind === 'video')
            .forEach((vc) => {
              updateClip(vc.id, (c) => ({ ...c, transitionIn: { ...cfg } }));
            });
          notify('Applied transition to all video clips.', 'success');
        },
      },
      {
        id: 'delete',
        label: 'Delete',
        desc: 'Remove this transition from the timeline.',
        icon: <Trash2 className="w-4 h-4 text-rose-400" />,
        danger: true,
        onClick: () => deleteClipById(clip.id),
      },
    ];
  } else if (isEffectOrFilterClip) {
    tools = [
      {
        id: 'params',
        label: 'Parameters',
        desc: 'Adjust effect intensity, blur, glow, speed, and color controls.',
        icon: <Sliders className="w-4 h-4 text-violet-300" />,
        onClick: () => openEditorRightTab('effects'),
      },
      {
        id: 'targetClip',
        label: 'Target Clip',
        desc: 'Choose a specific clip or layer type to receive this effect.',
        icon: <Move className="w-4 h-4 text-cyan-300" />,
        active: drawer === 'targetClip',
        onClick: () => toggleDrawer('targetClip'),
      },
      {
        id: 'targetAll',
        label: 'All Below',
        desc: 'Apply across all lower timeline tracks like an Adjustment Layer.',
        icon: <Layers className="w-4 h-4 text-teal-300" />,
        active: clip.effectTarget?.scope === 'adjustment-layer' || clip.effectTarget?.scope === 'all-layers',
        onClick: () => {
          updateClip(clip.id, (c) => ({
            ...c,
            effectTarget: { scope: 'adjustment-layer', targetClipId: null, targetClipIds: [] },
          }));
          notify('Layer set to affect all layers below.', 'success');
        },
      },
      {
        id: 'blend',
        label: 'Blend',
        desc: 'Change how this effect layer blends with layers beneath it.',
        icon: <Blend className="w-4 h-4 text-blue-300" />,
        active: drawer === 'blend',
        onClick: () => {
          toggleDrawer('blend');
          openEditorLeftTab('blend');
        },
      },
      {
        id: 'opacity',
        label: 'Opacity',
        desc: 'Adjust effect layer opacity from 0% to 100%.',
        icon: <Droplets className="w-4 h-4 text-sky-300" />,
        active: drawer === 'opacity',
        onClick: () => toggleDrawer('opacity'),
      },
      {
        id: 'keyframes',
        label: `Keyframes${kfCount > 0 ? ` (${kfCount})` : ''}`,
        desc: 'Animate effect parameters and opacity over time.',
        icon: <Diamond className="w-4 h-4 text-amber-400" />,
        active: drawer === 'keyframes',
        onClick: () => toggleDrawer('keyframes'),
      },
      {
        id: 'replaceFx',
        label: 'Replace',
        desc: 'Open Effects & Filters library to pick another style.',
        icon: <RefreshCw className="w-4 h-4 text-emerald-300" />,
        onClick: () => openEditorLeftTab(clip.kind.includes('filter') ? 'filters' : 'effects'),
      },
      {
        id: 'split',
        label: 'Split',
        desc: 'Split this effect layer cleanly at the current playhead.',
        icon: <Scissors className="w-4 h-4 text-slate-200" />,
        onClick: () => splitClipAtPlayhead(clip.id),
      },
      {
        id: 'duplicate',
        label: 'Duplicate',
        desc: 'Create an identical copy of this effect layer.',
        icon: <Copy className="w-4 h-4 text-slate-200" />,
        onClick: () => duplicateClipById(clip.id),
      },
      {
        id: 'resetFx',
        label: 'Reset',
        desc: 'Reset blend mode, opacity, and target scope to defaults.',
        icon: <CornerUpLeft className="w-4 h-4 text-amber-300" />,
        onClick: () => {
          updateClip(clip.id, (c) => ({
            ...c,
            blendMode: 'source-over',
            blendStrength: 1,
            blendEnabled: true,
            transform: { ...c.transform, opacity: 1 },
          }));
          notify('Reset modifier layer blend & opacity.', 'info');
        },
      },
      {
        id: 'delete',
        label: 'Delete',
        desc: 'Delete this effect or filter layer.',
        icon: <Trash2 className="w-4 h-4 text-rose-400" />,
        danger: true,
        onClick: () => deleteClipById(clip.id),
      },
    ];
  } else if (isAudioClip) {
    tools = [
      {
        id: 'audioVol',
        label: 'Volume',
        desc: 'Adjust volume level and gain dB with keyframe support.',
        icon: <Volume2 className="w-4 h-4 text-emerald-300" />,
        active: drawer === 'audioVol',
        onClick: () => toggleDrawer('audioVol'),
      },
      {
        id: 'audioFade',
        label: 'Fade',
        desc: 'Smooth audio fade-in/out durations with Linear, Exponential, and S-Curve shapes.',
        icon: <Waves className="w-4 h-4 text-cyan-300" />,
        active: drawer === 'audioFade',
        onClick: () => toggleDrawer('audioFade'),
      },
      {
        id: 'speed',
        label: 'Speed',
        desc: 'Change audio playback tempo (0.25x to 4x).',
        icon: <Gauge className="w-4 h-4 text-violet-300" />,
        active: drawer === 'speed',
        onClick: () => toggleDrawer('speed'),
      },
      {
        id: 'audioPitch',
        label: 'Pitch & Cents',
        desc: 'Shift musical pitch in semitones plus +/- 100 fine tuning cents.',
        icon: <Music className="w-4 h-4 text-pink-300" />,
        active: drawer === 'audioPitch',
        onClick: () => toggleDrawer('audioPitch'),
      },
      {
        id: 'audioReverseRange',
        label: 'Reverse',
        desc: 'Reverse playback fully or across a chosen range window.',
        icon: <ArrowLeftRight className="w-4 h-4 text-amber-300" />,
        active: clip.audio.reverse || drawer === 'audioReverseRange',
        onClick: () => toggleDrawer('audioReverseRange'),
      },
      {
        id: 'audioWidth',
        label: 'Stereo Width',
        desc: 'Widen stereo field (0-200%), adjust balance, or blend to mono.',
        icon: <Maximize2 className="w-4 h-4 text-cyan-300" />,
        active: drawer === 'audioWidth',
        onClick: () => toggleDrawer('audioWidth'),
      },
      {
        id: 'audioDuck',
        label: 'Ducking',
        desc: 'Automatically duck audio volume when another voice or track speaks.',
        icon: <Volume2 className="w-4 h-4 text-amber-300" />,
        active: drawer === 'audioDuck' || Boolean(clip.audio.duckingEnabled),
        onClick: () => toggleDrawer('audioDuck'),
      },
      {
        id: 'audioEnvelope',
        label: 'Envelope',
        desc: 'Place and shape multi-point volume automation curves along the clip.',
        icon: <Activity className="w-4 h-4 text-emerald-300" />,
        active: drawer === 'audioEnvelope',
        onClick: () => toggleDrawer('audioEnvelope'),
      },
      {
        id: 'audioGate',
        label: 'Gate',
        desc: 'Silence room noise below a dB threshold cleanly.',
        icon: <Shield className="w-4 h-4 text-indigo-300" />,
        active: drawer === 'audioGate' || Boolean(clip.audio.gateEnabled),
        onClick: () => toggleDrawer('audioGate'),
      },
      {
        id: 'audioPanAuto',
        label: 'Auto-Pan',
        desc: 'Animate stereo panning automatically between start & end targets.',
        icon: <ArrowLeftRight className="w-4 h-4 text-violet-300" />,
        active: drawer === 'audioPanAuto' || Boolean(clip.audio.panAutoEnabled),
        onClick: () => toggleDrawer('audioPanAuto'),
      },
      {
        id: 'audioLimiter',
        label: 'Limiter',
        desc: 'Cap peak loudness with ceiling, drive gain, and release controls.',
        icon: <Gauge className="w-4 h-4 text-rose-300" />,
        active: drawer === 'audioLimiter' || Boolean(clip.audio.limiterEnabled),
        onClick: () => toggleDrawer('audioLimiter'),
      },
      {
        id: 'beatsEditor',
        label: 'Detect Beats',
        desc: 'Open free Auto Beat Detection & Beat Marker Editor.',
        icon: <Music className="w-4 h-4 text-rose-400" />,
        onClick: () => openEditorLeftTab('beats'),
      },
      {
        id: 'audioEq',
        label: 'EQ',
        desc: 'Shape Low, Mid, and High audio frequencies.',
        icon: <Sliders className="w-4 h-4 text-blue-300" />,
        active: drawer === 'audioEq',
        onClick: () => toggleDrawer('audioEq'),
      },
      {
        id: 'audioNoise',
        label: 'Noise Red.',
        desc: 'Reduce background hum and room hiss.',
        icon: <Shield className="w-4 h-4 text-teal-300" />,
        active: drawer === 'audioNoise',
        onClick: () => toggleDrawer('audioNoise'),
      },
      {
        id: 'audioComp',
        label: 'Compressor',
        desc: 'Smooth dynamic peaks and tighten loudness.',
        icon: <Activity className="w-4 h-4 text-indigo-300" />,
        active: drawer === 'audioComp',
        onClick: () => toggleDrawer('audioComp'),
      },
      {
        id: 'audioEcho',
        label: 'Echo',
        desc: 'Add delay echo repeats to audio.',
        icon: <Waves className="w-4 h-4 text-purple-300" />,
        active: drawer === 'audioEcho',
        onClick: () => toggleDrawer('audioEcho'),
      },
      {
        id: 'audioReverb',
        label: 'Reverb',
        desc: 'Add room space and reverberation depth.',
        icon: <Sparkles className="w-4 h-4 text-sky-300" />,
        active: drawer === 'audioReverb',
        onClick: () => toggleDrawer('audioReverb'),
      },
      {
        id: 'audioPan',
        label: 'Pan',
        desc: 'Move stereo balance Left (-100%) to Right (+100%) with keyframes.',
        icon: <ArrowLeftRight className="w-4 h-4 text-emerald-300" />,
        active: drawer === 'audioPan',
        onClick: () => toggleDrawer('audioPan'),
      },
      {
        id: 'keyframes',
        label: `Keyframes${kfCount > 0 ? ` (${kfCount})` : ''}`,
        desc: 'Animate audio volume and stereo panning over time.',
        icon: <Diamond className="w-4 h-4 text-amber-400" />,
        active: drawer === 'keyframes',
        onClick: () => toggleDrawer('keyframes'),
      },
      {
        id: 'split',
        label: 'Split',
        desc: 'Cut this audio clip at the playhead.',
        icon: <Scissors className="w-4 h-4 text-slate-200" />,
        onClick: () => splitClipAtPlayhead(clip.id),
      },
      {
        id: 'duplicate',
        label: 'Duplicate',
        desc: 'Duplicate this audio clip.',
        icon: <Copy className="w-4 h-4 text-slate-200" />,
        onClick: () => duplicateClipById(clip.id),
      },
      {
        id: 'delete',
        label: 'Delete',
        desc: 'Remove this audio clip from the timeline.',
        icon: <Trash2 className="w-4 h-4 text-rose-400" />,
        danger: true,
        onClick: () => deleteClipById(clip.id),
      },
    ];
  } else if (isTextClip) {
    tools = [
      {
        id: 'textEdit',
        label: 'Edit Text',
        desc: 'Edit the text wording and alignment directly.',
        icon: <Type className="w-4 h-4 text-amber-300" />,
        active: drawer === 'textEdit',
        onClick: () => toggleDrawer('textEdit'),
      },
      {
        id: 'textStyle',
        label: 'Style',
        desc: 'Switch gradient fill, weight, and styling presets.',
        icon: <Sparkles className="w-4 h-4 text-violet-300" />,
        active: drawer === 'textStyle',
        onClick: () => toggleDrawer('textStyle'),
      },
      {
        id: 'textFont',
        label: 'Font',
        desc: 'Choose font family and italic styling.',
        icon: <Type className="w-4 h-4 text-blue-300" />,
        active: drawer === 'textFont',
        onClick: () => toggleDrawer('textFont'),
      },
      {
        id: 'textSize',
        label: 'Size',
        desc: 'Scale font size, letter spacing, and line height.',
        icon: <Maximize2 className="w-4 h-4 text-cyan-300" />,
        active: drawer === 'textSize',
        onClick: () => toggleDrawer('textSize'),
      },
      {
        id: 'textColor',
        label: 'Color',
        desc: 'Change text color or dual-stop gradient colors.',
        icon: <Palette className="w-4 h-4 text-rose-300" />,
        active: drawer === 'textColor',
        onClick: () => toggleDrawer('textColor'),
      },
      {
        id: 'textStroke',
        label: 'Stroke',
        desc: 'Add crisp outline width and color around letters.',
        icon: <Square className="w-4 h-4 text-teal-300" />,
        active: drawer === 'textStroke',
        onClick: () => toggleDrawer('textStroke'),
      },
      {
        id: 'textBg',
        label: 'Background',
        desc: 'Add caption pill/box background color and opacity.',
        icon: <Layers className="w-4 h-4 text-indigo-300" />,
        active: drawer === 'textBg',
        onClick: () => toggleDrawer('textBg'),
      },
      {
        id: 'textShadow',
        label: 'Shadow',
        desc: 'Configure drop shadow blur, color, and offsets.',
        icon: <Contrast className="w-4 h-4 text-slate-300" />,
        active: drawer === 'textShadow',
        onClick: () => toggleDrawer('textShadow'),
      },
      {
        id: 'animation',
        label: 'Animation',
        desc: 'Apply text entrance/loop animations or 16 editable keyframe presets.',
        icon: <Wand2 className="w-4 h-4 text-violet-300" />,
        active: drawer === 'animation',
        onClick: () => toggleDrawer('animation'),
      },
      {
        id: 'keyframes',
        label: `Keyframes${kfCount > 0 ? ` (${kfCount})` : ''}`,
        desc: 'Animate text position, scale, rotation, and opacity.',
        icon: <Diamond className="w-4 h-4 text-amber-400" />,
        active: drawer === 'keyframes',
        onClick: () => toggleDrawer('keyframes'),
      },
      {
        id: 'blend',
        label: 'Blend',
        desc: 'Blend text layer creatively over video below.',
        icon: <Blend className="w-4 h-4 text-blue-300" />,
        active: drawer === 'blend',
        onClick: () => {
          toggleDrawer('blend');
          openEditorLeftTab('blend');
        },
      },
      {
        id: 'opacity',
        label: 'Opacity',
        desc: 'Adjust text transparency (0%–100%).',
        icon: <Droplets className="w-4 h-4 text-sky-300" />,
        active: drawer === 'opacity',
        onClick: () => toggleDrawer('opacity'),
      },
      {
        id: 'transform',
        label: 'Transform',
        desc: 'Move X/Y, scale, and rotate text precisely.',
        icon: <Move className="w-4 h-4 text-emerald-300" />,
        active: drawer === 'transform',
        onClick: () => toggleDrawer('transform'),
      },
      {
        id: 'mask',
        label: 'Mask',
        desc: 'Mask reveal text with rectangle, ellipse, or polygon.',
        icon: <Square className="w-4 h-4 text-purple-300" />,
        active: drawer === 'mask',
        onClick: () => toggleDrawer('mask'),
      },
      {
        id: 'split',
        label: 'Split',
        desc: 'Split text layer at the playhead.',
        icon: <Scissors className="w-4 h-4 text-slate-200" />,
        onClick: () => splitClipAtPlayhead(clip.id),
      },
      {
        id: 'duplicate',
        label: 'Duplicate',
        desc: 'Create a copy of this text layer.',
        icon: <Copy className="w-4 h-4 text-slate-200" />,
        onClick: () => duplicateClipById(clip.id),
      },
      {
        id: 'delete',
        label: 'Delete',
        desc: 'Delete this text clip.',
        icon: <Trash2 className="w-4 h-4 text-rose-400" />,
        danger: true,
        onClick: () => deleteClipById(clip.id),
      },
    ];
  } else if (isVisualOverlayOrImage) {
    tools = [
      {
        id: 'split',
        label: 'Split',
        desc: 'Split overlay or image layer at playhead.',
        icon: <Scissors className="w-4 h-4 text-slate-200" />,
        onClick: () => splitClipAtPlayhead(clip.id),
      },
      {
        id: 'animation',
        label: 'Animation',
        desc: 'Apply 16 editable motion presets (Fade, Slide, Pop, Bounce, Shake, Elastic).',
        icon: <Wand2 className="w-4 h-4 text-violet-300" />,
        active: drawer === 'animation',
        onClick: () => toggleDrawer('animation'),
      },
      {
        id: 'effects',
        label: 'Effects',
        desc: 'Add blur, glow, glitch, shake, or stylize effects.',
        icon: <Sparkles className="w-4 h-4 text-violet-300" />,
        onClick: () => openEditorLeftTab('effects'),
      },
      {
        id: 'filters',
        label: 'Filters',
        desc: 'Browse 22+ CapCut-style color filter categories.',
        icon: <Palette className="w-4 h-4 text-rose-300" />,
        onClick: () => openEditorLeftTab('filters'),
      },
      {
        id: 'adjust',
        label: 'Adjust',
        desc: 'Fine-tune Exposure, Brightness, Contrast, Saturation, Warmth, and Tint.',
        icon: <Contrast className="w-4 h-4 text-amber-300" />,
        active: drawer === 'adjust',
        onClick: () => toggleDrawer('adjust'),
      },
      {
        id: 'blend',
        label: 'Blend',
        desc: 'Composite with all 26 professional Photoshop-grade Blend Modes.',
        icon: <Blend className="w-4 h-4 text-blue-300" />,
        active: drawer === 'blend',
        onClick: () => {
          toggleDrawer('blend');
          openEditorLeftTab('blend');
        },
      },
      {
        id: 'opacity',
        label: 'Opacity',
        desc: 'Control visibility transparency from 0% to 100%.',
        icon: <Droplets className="w-4 h-4 text-sky-300" />,
        active: drawer === 'opacity',
        onClick: () => toggleDrawer('opacity'),
      },
      {
        id: 'keyframes',
        label: `Keyframes${kfCount > 0 ? ` (${kfCount})` : ''}`,
        desc: 'Add, jump, and animate keyframes with curves.',
        icon: <Diamond className="w-4 h-4 text-amber-400" />,
        active: drawer === 'keyframes',
        onClick: () => toggleDrawer('keyframes'),
      },
      {
        id: 'mask',
        label: 'Mask',
        desc: 'Crop cleanly using Circle, Rectangle, Polygon, or Pen masks.',
        icon: <Square className="w-4 h-4 text-purple-300" />,
        active: drawer === 'mask',
        onClick: () => toggleDrawer('mask'),
      },
      {
        id: 'transform',
        label: 'Transform',
        desc: 'Move X/Y, scale, and reset position.',
        icon: <Move className="w-4 h-4 text-emerald-300" />,
        active: drawer === 'transform',
        onClick: () => toggleDrawer('transform'),
      },
      {
        id: 'crop',
        label: 'Crop',
        desc: 'Trim Left, Right, Top, and Bottom edges.',
        icon: <Crop className="w-4 h-4 text-cyan-300" />,
        active: drawer === 'crop',
        onClick: () => toggleDrawer('crop'),
      },
      {
        id: 'flip',
        label: 'Flip',
        desc: 'Flip layer horizontally.',
        icon: <FlipHorizontal className="w-4 h-4 text-slate-200" />,
        active: clip.transform.flipH,
        onClick: () =>
          updateClip(clip.id, (c) => ({ ...c, transform: { ...c.transform, flipH: !c.transform.flipH } })),
      },
      {
        id: 'border',
        label: 'Border',
        desc: 'Add crisp colored border outline around layer.',
        icon: <Square className="w-4 h-4 text-teal-300" />,
        active: drawer === 'border',
        onClick: () => toggleDrawer('border'),
      },
      {
        id: 'shadow',
        label: 'Shadow',
        desc: 'Add soft drop shadow behind image/overlay.',
        icon: <Contrast className="w-4 h-4 text-indigo-300" />,
        active: drawer === 'shadow',
        onClick: () => toggleDrawer('shadow'),
      },
      {
        id: 'cornerRadius',
        label: 'Radius',
        desc: 'Round corners smoothly up to pill or circle.',
        icon: <CornerUpLeft className="w-4 h-4 text-pink-300" />,
        active: drawer === 'cornerRadius',
        onClick: () => toggleDrawer('cornerRadius'),
      },
      {
        id: 'replace',
        label: 'Replace',
        desc: 'Swap overlay or image media while preserving all animations and edits.',
        icon: <RefreshCw className="w-4 h-4 text-emerald-300" />,
        active: drawer === 'replace',
        onClick: () => toggleDrawer('replace'),
      },
      {
        id: 'delete',
        label: 'Delete',
        desc: 'Delete this layer from timeline.',
        icon: <Trash2 className="w-4 h-4 text-rose-400" />,
        danger: true,
        onClick: () => deleteClipById(clip.id),
      },
    ];
  } else {
    // Video (default rich 22-tool CapCut Mobile + AE set)
    tools = [
      {
        id: 'split',
        label: 'Split',
        desc: 'Split video clip at the exact playhead timestamp.',
        icon: <Scissors className="w-4 h-4 text-slate-200" />,
        onClick: () => splitClipAtPlayhead(clip.id),
      },
      {
        id: 'trim',
        label: 'Trim',
        desc: 'Nudge clip in/out timing and source offset cleanly.',
        icon: <Sliders className="w-4 h-4 text-cyan-300" />,
        active: drawer === 'trim',
        onClick: () => toggleDrawer('trim'),
      },
      {
        id: 'speed',
        label: 'Speed',
        desc: 'Adjust playback speed (0.25x slow-mo to 4x timelapse).',
        icon: <Gauge className="w-4 h-4 text-emerald-300" />,
        active: drawer === 'speed',
        onClick: () => toggleDrawer('speed'),
      },
      {
        id: 'animation',
        label: 'Animation',
        desc: 'Apply 16 editable animation presets (Fade, Slide, Zoom, Bounce, Shake, Elastic).',
        icon: <Wand2 className="w-4 h-4 text-violet-300" />,
        active: drawer === 'animation',
        onClick: () => toggleDrawer('animation'),
      },
      {
        id: 'effects',
        label: 'Effects',
        desc: 'Open visual FX library and add effects directly to this video.',
        icon: <Sparkles className="w-4 h-4 text-violet-300" />,
        onClick: () => openEditorLeftTab('effects'),
      },
      {
        id: 'filters',
        label: 'Filters',
        desc: 'Apply CapCut-style color filter presets with live split compare.',
        icon: <Palette className="w-4 h-4 text-rose-300" />,
        onClick: () => openEditorLeftTab('filters'),
      },
      {
        id: 'adjust',
        label: 'Adjust',
        desc: 'Tune Exposure, Brightness, Contrast, Saturation, Temperature, Tint, Highlights, and Shadows.',
        icon: <Contrast className="w-4 h-4 text-amber-300" />,
        active: drawer === 'adjust',
        onClick: () => toggleDrawer('adjust'),
      },
      {
        id: 'blend',
        label: 'Blend',
        desc: 'Open Blending Studio & adjust all 26 compositing modes.',
        icon: <Blend className="w-4 h-4 text-blue-300" />,
        active: drawer === 'blend',
        onClick: () => {
          toggleDrawer('blend');
          openEditorLeftTab('blend');
        },
      },
      {
        id: 'opacity',
        label: 'Opacity',
        desc: 'Change clip transparency and toggle opacity keyframes.',
        icon: <Droplets className="w-4 h-4 text-sky-300" />,
        active: drawer === 'opacity',
        onClick: () => toggleDrawer('opacity'),
      },
      {
        id: 'keyframes',
        label: `Keyframes${kfCount > 0 ? ` (${kfCount})` : ''}`,
        desc: 'Navigate, add, animate with presets, open Graph Editor, or read beginner guide.',
        icon: <Diamond className="w-4 h-4 text-amber-400" />,
        active: drawer === 'keyframes',
        onClick: () => toggleDrawer('keyframes'),
      },
      {
        id: 'crop',
        label: 'Crop',
        desc: 'Trim Left, Right, Top, and Bottom edges.',
        icon: <Crop className="w-4 h-4 text-teal-300" />,
        active: drawer === 'crop',
        onClick: () => toggleDrawer('crop'),
      },
      {
        id: 'transform',
        label: 'Transform',
        desc: 'Adjust X/Y position, uniform scale, and alignment.',
        icon: <Move className="w-4 h-4 text-emerald-300" />,
        active: drawer === 'transform',
        onClick: () => toggleDrawer('transform'),
      },
      {
        id: 'rotate',
        label: 'Rotate',
        desc: 'Rotate angle smoothly (-360° to +360°) or quick +90°.',
        icon: <RotateCw className="w-4 h-4 text-indigo-300" />,
        active: drawer === 'rotate',
        onClick: () => toggleDrawer('rotate'),
      },
      {
        id: 'flip',
        label: 'Flip',
        desc: 'Flip video horizontally.',
        icon: <FlipHorizontal className="w-4 h-4 text-slate-200" />,
        active: clip.transform.flipH,
        onClick: () =>
          updateClip(clip.id, (c) => ({ ...c, transform: { ...c.transform, flipH: !c.transform.flipH } })),
      },
      {
        id: 'mask',
        label: 'Mask',
        desc: 'Mask shape, feather, expansion, and invert.',
        icon: <Square className="w-4 h-4 text-purple-300" />,
        active: drawer === 'mask',
        onClick: () => toggleDrawer('mask'),
      },
      {
        id: 'stabilize',
        label: 'Stabilize',
        desc: 'Dampen handheld camera shake with smart crop compensation.',
        icon: <Shield className="w-4 h-4 text-teal-300" />,
        active: drawer === 'stabilize' || (clip.stabilizeAmount || 0) > 0,
        onClick: () => toggleDrawer('stabilize'),
      },
      {
        id: 'freeze',
        label: 'Freeze',
        desc: 'Freeze the current video frame on the timeline.',
        icon: <Snowflake className="w-4 h-4 text-cyan-300" />,
        active: clip.freezeFrame,
        onClick: () => freezeFrameAtPlayhead(clip.id),
      },
      {
        id: 'reverse',
        label: 'Reverse',
        desc: 'Play video frames backward in reverse.',
        icon: <ArrowLeftRight className="w-4 h-4 text-amber-300" />,
        active: clip.reverse,
        onClick: () => {
          updateClip(clip.id, (c) => ({ ...c, reverse: !c.reverse }));
          notify(!clip.reverse ? 'Video playback reversed.' : 'Video playback forward.', 'info');
        },
      },
      {
        id: 'extractAudio',
        label: 'Extract Audio',
        desc: 'Detach audio into its own editable Audio Track below.',
        icon: <Music className="w-4 h-4 text-emerald-400" />,
        onClick: () => extractAudioFromClip(clip.id),
      },
      {
        id: 'replace',
        label: 'Replace',
        desc: 'Replace video source while preserving effects, blend, and keyframes.',
        icon: <RefreshCw className="w-4 h-4 text-blue-300" />,
        active: drawer === 'replace',
        onClick: () => toggleDrawer('replace'),
      },
      {
        id: 'beatSync',
        label: 'Beat Sync',
        desc: 'Pulse scale, bounce, flash, and transitions automatically on audio beats (FREE).',
        icon: <Music className="w-4 h-4 text-rose-400" />,
        active: drawer === 'beatSync' || Boolean(clip.beatSync?.enabled),
        onClick: () => toggleDrawer('beatSync'),
      },
      {
        id: 'duplicate',
        label: 'Duplicate',
        desc: 'Duplicate this video clip.',
        icon: <Copy className="w-4 h-4 text-slate-200" />,
        onClick: () => duplicateClipById(clip.id),
      },
      {
        id: 'delete',
        label: 'Delete',
        desc: 'Remove this video clip from timeline.',
        icon: <Trash2 className="w-4 h-4 text-rose-400" />,
        danger: true,
        onClick: () => deleteClipById(clip.id),
      },
    ];
  }

  return (
    <div data-tutorial-target="contextual-toolbar" className="shrink-0 border-t border-[var(--vx-border)] bg-[var(--vx-surface)] relative z-20">
      <input
        ref={replaceInputRef}
        type="file"
        accept="video/*,image/*"
        className="hidden"
        onChange={async (e) => {
          if (e.target.files && e.target.files.length > 0) {
            const added = await importFiles(e.target.files);
            if (added[0]) {
              replaceClipMedia(clip.id, added[0]);
              setDrawer(null);
            }
            e.target.value = '';
          }
        }}
      />

      {/* Contextual Inline Settings Drawer */}
      {drawer && (
        <div className="border-b border-[var(--vx-border)] bg-[var(--vx-surface-2)] px-3 py-2.5 text-xs">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="font-bold text-violet-300 uppercase tracking-wide text-[11px]">
              {clip.name} · {drawer.replace(/([A-Z])/g, ' $1')}
            </span>
            <button onClick={() => setDrawer(null)} className="p-1 rounded hover:bg-[var(--vx-surface)] text-[var(--vx-text-muted)]">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {drawer === 'trim' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="space-y-1">
                <div className="flex justify-between"><span>Timeline Start</span><span className="font-mono-num">{clip.startTime.toFixed(2)}s</span></div>
                <input type="range" min={0} max={Math.max(30, clip.startTime + 15)} step={0.05} value={clip.startTime} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, startTime: Number(e.target.value) }), false)} className="vx-slider w-full" />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between"><span>Clip Duration</span><span className="font-mono-num">{clip.duration.toFixed(2)}s</span></div>
                <input type="range" min={0.2} max={Math.max(30, clip.sourceDuration || 30)} step={0.05} value={clip.duration} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, duration: Math.max(0.2, Number(e.target.value)) }), false)} className="vx-slider w-full" />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between"><span>In Trim Offset</span><span className="font-mono-num">{clip.sourceStart.toFixed(2)}s</span></div>
                <input type="range" min={0} max={Math.max(10, (clip.sourceDuration || 10) - 0.2)} step={0.05} value={clip.sourceStart} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, sourceStart: Number(e.target.value) }), false)} className="vx-slider w-full" />
              </label>
            </div>
          )}

          {drawer === 'speed' && (
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex-1 min-w-[180px] space-y-1">
                <div className="flex justify-between">
                  <span>Speed Multiplier</span>
                  <span className="font-mono-num">{(isAudioClip ? clip.audio.speed : clip.speed).toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min={0.25}
                  max={4}
                  step={0.05}
                  value={isAudioClip ? clip.audio.speed : clip.speed}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    updateClip(
                      clip.id,
                      (c) => (isAudioClip ? { ...c, audio: { ...c.audio, speed: v } } : { ...c, speed: v }),
                      false
                    );
                  }}
                  className="vx-slider w-full"
                />
              </div>
              <div className="flex items-center gap-1">
                {[0.5, 1, 1.5, 2, 3].map((preset) => (
                  <button
                    key={preset}
                    onClick={() =>
                      updateClip(clip.id, (c) =>
                        isAudioClip ? { ...c, audio: { ...c.audio, speed: preset } } : { ...c, speed: preset }
                      )
                    }
                    className="px-2 py-1 rounded bg-[var(--vx-surface)] border border-[var(--vx-border)] font-mono-num text-[11px]"
                  >
                    {preset}x
                  </button>
                ))}
                <button
                  onClick={() =>
                    updateClip(clip.id, (c) =>
                      isAudioClip ? { ...c, audio: { ...c.audio, speed: 1 } } : { ...c, speed: 1 }
                    )
                  }
                  className="px-2 py-1 rounded text-violet-400 hover:underline"
                >
                  Reset
                </button>
              </div>
            </div>
          )}

          {drawer === 'animation' && (
            <div className="space-y-2">
              {isTextClip && clip.textStyle && (
                <div className="flex items-center gap-2 pb-2 border-b border-[var(--vx-border)] overflow-x-auto">
                  <span className="text-[10px] font-bold uppercase text-amber-300 shrink-0">Text Preset:</span>
                  {(['none', 'fade', 'pop', 'bounce', 'slide-up', 'slide-left', 'typewriter', 'scale', 'rotate', 'glitch', 'wave'] as TextAnimationPreset[]).map((a) => (
                    <button
                      key={a}
                      onClick={() => updateClip(clip.id, (c) => ({ ...c, textStyle: { ...c.textStyle!, animation: a } }))}
                      className={`px-2 py-1 rounded text-[10px] font-semibold shrink-0 border ${
                        clip.textStyle?.animation === a
                          ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                          : 'border-[var(--vx-border)] bg-[var(--vx-surface)]'
                      }`}
                    >
                      {a}
                    </button>
                  ))}
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase text-violet-300">
                  Keyframe Animation Presets (Editable in Timeline & Graph Editor)
                </span>
                <button
                  onClick={() => updateClip(clip.id, (c) => ({ ...c, keyframes: {} }))}
                  className="text-[11px] text-rose-400 hover:underline"
                >
                  Reset Keyframes
                </button>
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {KEYFRAME_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    title={p.description}
                    onClick={() => applyAnimationPreset(clip.id, p.id)}
                    className="px-2.5 py-1.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface)] hover:border-violet-500 text-[11px] font-semibold whitespace-nowrap shrink-0"
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {drawer === 'adjust' && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {([
                  ['exposure', 'Exposure'],
                  ['brightness', 'Brightness'],
                  ['contrast', 'Contrast'],
                  ['saturation', 'Saturation'],
                  ['temperature', 'Temperature'],
                  ['tint', 'Tint'],
                  ['highlights', 'Highlights'],
                  ['shadows', 'Shadows'],
                ] as const).map(([key, label]) => (
                  <div key={key} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span>{label}</span>
                      <div className="flex items-center gap-1">
                        <span className="font-mono-num">{Math.round(adjust[key])}</span>
                        <button
                          onClick={() => toggleKf(`adjust.${key}`, adjust[key])}
                          title={`Keyframe ${label}`}
                          className={`p-0.5 rounded ${hasKfNear(`adjust.${key}`) ? 'text-amber-400' : 'text-[var(--vx-text-muted)]'}`}
                        >
                          <Diamond className="w-2.5 h-2.5" fill={hasKfNear(`adjust.${key}`) ? 'currentColor' : 'none'} />
                        </button>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={-100}
                      max={100}
                      step={1}
                      value={adjust[key]}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setAnimatedClipProp(clip.id, `adjust.${key}`, val, (c) => ({
                          ...c,
                          adjust: { ...(c.adjust || createDefaultAdjust()), [key]: val },
                        }));
                      }}
                      className="vx-slider w-full"
                    />
                  </div>
                ))}
              </div>
              <div className="flex justify-end">
                <button
                  onClick={() => updateClip(clip.id, (c) => ({ ...c, adjust: createDefaultAdjust() }))}
                  className="text-[11px] text-violet-400 hover:underline"
                >
                  Reset All Adjustments
                </button>
              </div>
            </div>
          )}

          {drawer === 'blend' && (
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={() => updateClip(clip.id, (c) => ({ ...c, blendEnabled: !(c.blendEnabled ?? true) }))}
                className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold ${
                  clip.blendEnabled !== false
                    ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                    : 'border-[var(--vx-border)] bg-[var(--vx-surface)] text-[var(--vx-text-muted)]'
                }`}
              >
                {clip.blendEnabled !== false ? 'Blend ON' : 'Blend OFF'}
              </button>
              <select
                value={clip.blendMode}
                onChange={(e) => updateClip(clip.id, (c) => ({ ...c, blendMode: e.target.value as BlendMode, blendEnabled: true }))}
                className="px-2.5 py-1.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface)] text-xs"
              >
                {BLEND_MODE_CATALOG.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label} ({m.group})
                  </option>
                ))}
              </select>
              <div className="flex-1 min-w-[160px] space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span>Strength {Math.round((clip.blendStrength ?? 1) * 100)}%</span>
                  <button
                    onClick={() => toggleKf('blendStrength', clip.blendStrength ?? 1)}
                    className={`p-0.5 rounded ${hasKfNear('blendStrength') ? 'text-amber-400' : 'text-[var(--vx-text-muted)]'}`}
                  >
                    <Diamond className="w-3 h-3" fill={hasKfNear('blendStrength') ? 'currentColor' : 'none'} />
                  </button>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round((clip.blendStrength ?? 1) * 100)}
                  onChange={(e) => {
                    const val = Number(e.target.value) / 100;
                    setAnimatedClipProp(clip.id, 'blendStrength', val, (c) => ({ ...c, blendStrength: val }));
                  }}
                  className="vx-slider w-full"
                />
              </div>
              <span className="text-[11px] text-[var(--vx-text-muted)] max-w-xs truncate">
                {getBlendModeDescription(clip.blendMode)}
              </span>
              <button
                onClick={() => updateClip(clip.id, (c) => ({ ...c, blendMode: 'source-over', blendStrength: 1, blendEnabled: true }))}
                className="text-[11px] text-violet-400 hover:underline"
              >
                Reset
              </button>
            </div>
          )}

          {drawer === 'opacity' && (
            <div className="flex items-center gap-3">
              <div className="flex-1 space-y-1">
                <div className="flex justify-between">
                  <span>Layer Opacity</span>
                  <span className="font-mono-num">{Math.round(clip.transform.opacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(clip.transform.opacity * 100)}
                  onChange={(e) => {
                    const val = Number(e.target.value) / 100;
                    setAnimatedClipProp(clip.id, 'transform.opacity', val, (c) => ({
                      ...c,
                      transform: { ...c.transform, opacity: val },
                    }));
                  }}
                  className="vx-slider w-full"
                />
              </div>
              <button
                onClick={() => toggleKf('transform.opacity', clip.transform.opacity)}
                className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 ${
                  hasKfNear('transform.opacity') ? 'border-amber-400 bg-amber-500/20 text-amber-300' : 'border-[var(--vx-border)] bg-[var(--vx-surface)]'
                }`}
              >
                <Diamond className="w-3 h-3" fill={hasKfNear('transform.opacity') ? 'currentColor' : 'none'} />
                <span>Keyframe</span>
              </button>
              <button
                onClick={() => updateClip(clip.id, (c) => ({ ...c, transform: { ...c.transform, opacity: 1 } }))}
                className="text-[11px] text-violet-400 hover:underline"
              >
                Reset
              </button>
            </div>
          )}

          {drawer === 'keyframes' && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  onClick={() => jumpToAdjacentKeyframe(clip.id, 'prev')}
                  className="px-2.5 py-1 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface)] hover:border-violet-500 inline-flex items-center gap-1"
                >
                  <ChevronLeft className="w-3 h-3" /> Prev
                </button>
                <button
                  onClick={() => toggleKf('transform.x', clip.transform.x)}
                  className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-300 font-semibold inline-flex items-center gap-1"
                >
                  <Diamond className="w-3 h-3" /> Keyframe Pos X
                </button>
                <button
                  onClick={() => toggleKf('transform.scaleX', clip.transform.scaleX)}
                  className="px-2.5 py-1 rounded-lg bg-violet-500/20 border border-violet-400/50 text-violet-200 font-semibold inline-flex items-center gap-1"
                >
                  <Diamond className="w-3 h-3" /> Keyframe Scale
                </button>
                <button
                  onClick={() => toggleKf('transform.opacity', clip.transform.opacity)}
                  className="px-2.5 py-1 rounded-lg bg-blue-500/20 border border-blue-400/50 text-blue-200 font-semibold inline-flex items-center gap-1"
                >
                  <Diamond className="w-3 h-3" /> Keyframe Opacity
                </button>
                <button
                  onClick={() => jumpToAdjacentKeyframe(clip.id, 'next')}
                  className="px-2.5 py-1 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface)] hover:border-violet-500 inline-flex items-center gap-1"
                >
                  Next <ChevronRight className="w-3 h-3" />
                </button>
                {onOpenTimelineDopeSheet && (
                  <button
                    onClick={onOpenTimelineDopeSheet}
                    className="px-2.5 py-1 rounded-lg bg-[var(--vx-surface)] border border-[var(--vx-border)] hover:border-violet-500 font-semibold"
                  >
                    Dope Sheet
                  </button>
                )}
                {onOpenTimelineGraph && (
                  <button
                    onClick={onOpenTimelineGraph}
                    className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 text-white font-semibold"
                  >
                    Graph Editor
                  </button>
                )}
                <button
                  onClick={() => setDrawer('keyframeGuide')}
                  className="px-2.5 py-1 rounded-lg border border-cyan-500/40 bg-cyan-500/10 text-cyan-300 font-semibold inline-flex items-center gap-1"
                >
                  <HelpCircle className="w-3 h-3" /> Beginner Guide
                </button>
                <button
                  onClick={() => updateClip(clip.id, (c) => ({ ...c, keyframes: {} }))}
                  className="ml-auto text-[11px] text-rose-400 hover:underline"
                >
                  Clear All
                </button>
              </div>
              <p className="text-[11px] text-[var(--vx-text-muted)]">
                Auto-Keyframing active: once any property has a keyframe, scrubbing the playhead and dragging its slider automatically adds or updates keyframes!
              </p>
            </div>
          )}

          {drawer === 'keyframeGuide' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-cyan-300">How Keyframes Work — 7 Beginner Steps</span>
                <button onClick={() => setDrawer('keyframes')} className="text-[11px] text-violet-400 hover:underline">
                  Back to Keyframe Controls
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 max-h-40 overflow-y-auto pr-1">
                {BEGINNER_KF_GUIDE_STEPS.map((st) => (
                  <div key={st.step} className="p-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface)] space-y-0.5">
                    <div className="text-[10px] font-bold text-violet-300">
                      Step {st.step}: {st.title}
                    </div>
                    <p className="text-[10px] text-[var(--vx-text-muted)] leading-snug">{st.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {drawer === 'transform' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="space-y-1">
                <div className="flex justify-between"><span>Position X</span><span className="font-mono-num">{Math.round(clip.transform.x)}px</span></div>
                <input type="range" min={-960} max={960} value={clip.transform.x} onChange={(e) => { const v = Number(e.target.value); setAnimatedClipProp(clip.id, 'transform.x', v, (c) => ({ ...c, transform: { ...c.transform, x: v } })); }} className="vx-slider w-full" />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between"><span>Position Y</span><span className="font-mono-num">{Math.round(clip.transform.y)}px</span></div>
                <input type="range" min={-540} max={540} value={clip.transform.y} onChange={(e) => { const v = Number(e.target.value); setAnimatedClipProp(clip.id, 'transform.y', v, (c) => ({ ...c, transform: { ...c.transform, y: v } })); }} className="vx-slider w-full" />
              </label>
              <div className="space-y-1">
                <div className="flex justify-between">
                  <span>Scale</span>
                  <button onClick={() => updateClip(clip.id, (c) => ({ ...c, transform: { ...c.transform, x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 } }))} className="text-violet-400 hover:underline">Reset</button>
                </div>
                <input type="range" min={10} max={300} value={Math.round(clip.transform.scaleX * 100)} onChange={(e) => { const v = Number(e.target.value) / 100; setAnimatedClipProp(clip.id, 'transform.scaleX', v, (c) => ({ ...c, transform: { ...c.transform, scaleX: v, scaleY: c.transform.uniformScale ? v : c.transform.scaleY } })); }} className="vx-slider w-full" />
              </div>
            </div>
          )}

          {drawer === 'rotate' && (
            <div className="flex items-center gap-3">
              <div className="flex-1 space-y-1">
                <div className="flex justify-between"><span>Rotation Angle</span><span className="font-mono-num">{clip.transform.rotation.toFixed(1)}°</span></div>
                <input type="range" min={-360} max={360} step={0.5} value={clip.transform.rotation} onChange={(e) => { const v = Number(e.target.value); setAnimatedClipProp(clip.id, 'transform.rotation', v, (c) => ({ ...c, transform: { ...c.transform, rotation: v } })); }} className="vx-slider w-full" />
              </div>
              <button onClick={() => updateClip(clip.id, (c) => ({ ...c, transform: { ...c.transform, rotation: (c.transform.rotation + 90) % 360 } }))} className="px-2.5 py-1.5 rounded-lg bg-[var(--vx-surface)] border border-[var(--vx-border)] font-semibold">+90°</button>
              <button onClick={() => updateClip(clip.id, (c) => ({ ...c, transform: { ...c.transform, rotation: 0 } }))} className="text-violet-400 hover:underline">Reset</button>
            </div>
          )}

          {drawer === 'crop' && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {([
                  ['cropLeft', 'Left'],
                  ['cropRight', 'Right'],
                  ['cropTop', 'Top'],
                  ['cropBottom', 'Bottom'],
                ] as const).map(([key, label]) => (
                  <label key={key} className="space-y-1">
                    <div className="flex justify-between"><span>{label}</span><span className="font-mono-num">{Math.round((clip.transform[key] || 0) * 100)}%</span></div>
                    <input type="range" min={0} max={45} value={Math.round((clip.transform[key] || 0) * 100)} onChange={(e) => { const val = Number(e.target.value) / 100; setAnimatedClipProp(clip.id, `transform.${key}`, val, (c) => ({ ...c, transform: { ...c.transform, [key]: val } })); }} className="vx-slider w-full" />
                  </label>
                ))}
              </div>
              <div className="flex justify-end">
                <button onClick={() => updateClip(clip.id, (c) => ({ ...c, transform: { ...c.transform, cropLeft: 0, cropRight: 0, cropTop: 0, cropBottom: 0 } }))} className="text-[11px] text-violet-400 hover:underline">Reset Crop</button>
              </div>
            </div>
          )}

          {drawer === 'mask' && (
            <div className="flex flex-wrap items-center gap-3">
              <select value={clip.mask.type} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, mask: { ...c.mask, type: e.target.value as MaskShapeType } }))} className="px-2.5 py-1.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface)]">
                <option value="none">No Mask</option>
                <option value="rectangle">Rectangle</option>
                <option value="ellipse">Circle / Ellipse</option>
                <option value="polygon">Polygon</option>
                <option value="pen">Pen Mask</option>
              </select>
              <label className="flex-1 min-w-[140px] space-y-1">
                <div className="flex justify-between"><span>Feather</span><span className="font-mono-num">{Math.round(clip.mask.feather)}px</span></div>
                <input type="range" min={0} max={100} value={clip.mask.feather} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, mask: { ...c.mask, feather: Number(e.target.value) } }), false)} className="vx-slider w-full" />
              </label>
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={clip.mask.invert} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, mask: { ...c.mask, invert: e.target.checked } }))} className="accent-violet-600" />
                <span>Invert</span>
              </label>
              <button onClick={() => updateClip(clip.id, (c) => ({ ...c, mask: { ...c.mask, type: 'none', feather: 0, invert: false } }))} className="text-violet-400 hover:underline">Reset</button>
            </div>
          )}

          {drawer === 'stabilize' && (
            <div className="flex items-center gap-3">
              <div className="flex-1 space-y-1">
                <div className="flex justify-between"><span>Stabilization Strength</span><span className="font-mono-num">{Math.round(clip.stabilizeAmount || 0)}%</span></div>
                <input type="range" min={0} max={100} value={clip.stabilizeAmount || 0} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, stabilizeAmount: Number(e.target.value) }), false)} className="vx-slider w-full" />
              </div>
              <button onClick={() => updateClip(clip.id, (c) => ({ ...c, stabilizeAmount: 0 }))} className="text-violet-400 hover:underline">Reset</button>
            </div>
          )}

          {drawer === 'border' && (
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex-1 min-w-[150px] space-y-1">
                <div className="flex justify-between"><span>Border Width</span><span className="font-mono-num">{bs.borderWidth}px</span></div>
                <input type="range" min={0} max={40} value={bs.borderWidth} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, borderShadow: { ...(c.borderShadow || createDefaultBorderShadow()), borderWidth: Number(e.target.value) } }), false)} className="vx-slider w-full" />
              </label>
              <label className="flex items-center gap-2">
                <span>Color</span>
                <input type="color" value={bs.borderColor} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, borderShadow: { ...(c.borderShadow || createDefaultBorderShadow()), borderColor: e.target.value } }))} className="w-8 h-6 bg-transparent" />
              </label>
              <button onClick={() => updateClip(clip.id, (c) => ({ ...c, borderShadow: { ...(c.borderShadow || createDefaultBorderShadow()), borderWidth: 0 } }))} className="text-violet-400 hover:underline">Reset</button>
            </div>
          )}

          {drawer === 'shadow' && (
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex-1 min-w-[140px] space-y-1">
                <div className="flex justify-between"><span>Shadow Blur</span><span className="font-mono-num">{bs.shadowBlur}px</span></div>
                <input type="range" min={0} max={80} value={bs.shadowBlur} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, borderShadow: { ...(c.borderShadow || createDefaultBorderShadow()), shadowBlur: Number(e.target.value) } }), false)} className="vx-slider w-full" />
              </label>
              <label className="w-28 space-y-1">
                <div className="flex justify-between"><span>Offset Y</span><span className="font-mono-num">{bs.shadowOffsetY}</span></div>
                <input type="range" min={-50} max={50} value={bs.shadowOffsetY} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, borderShadow: { ...(c.borderShadow || createDefaultBorderShadow()), shadowOffsetY: Number(e.target.value) } }), false)} className="vx-slider w-full" />
              </label>
              <button onClick={() => updateClip(clip.id, (c) => ({ ...c, borderShadow: { ...(c.borderShadow || createDefaultBorderShadow()), shadowBlur: 0, shadowOffsetX: 0, shadowOffsetY: 12 } }))} className="text-violet-400 hover:underline">Reset</button>
            </div>
          )}

          {drawer === 'cornerRadius' && (
            <div className="flex items-center gap-3">
              <label className="flex-1 space-y-1">
                <div className="flex justify-between"><span>Corner Radius</span><span className="font-mono-num">{bs.cornerRadius}px</span></div>
                <input type="range" min={0} max={240} value={bs.cornerRadius} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, borderShadow: { ...(c.borderShadow || createDefaultBorderShadow()), cornerRadius: Number(e.target.value) } }), false)} className="vx-slider w-full" />
              </label>
              <button onClick={() => updateClip(clip.id, (c) => ({ ...c, borderShadow: { ...(c.borderShadow || createDefaultBorderShadow()), cornerRadius: 0 } }))} className="text-violet-400 hover:underline">Reset</button>
            </div>
          )}

          {drawer === 'replace' && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => replaceInputRef.current?.click()}
                className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 text-white font-semibold"
              >
                Upload Replacement File...
              </button>
              <div className="flex items-center gap-1.5 overflow-x-auto">
                {project.media
                  .filter((m) => m.kind === 'video' || m.kind === 'image')
                  .map((m) => (
                    <button
                      key={m.id}
                      onClick={() => {
                        replaceClipMedia(clip.id, m);
                        setDrawer(null);
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface)] hover:border-violet-500 whitespace-nowrap"
                    >
                      {m.name}
                    </button>
                  ))}
              </div>
            </div>
          )}

          {/* TEXT DRAWERS */}
          {drawer === 'textEdit' && clip.textStyle && (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={clip.textStyle.content}
                onChange={(e) => updateClip(clip.id, (c) => ({ ...c, textStyle: { ...c.textStyle!, content: e.target.value } }), false)}
                className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface)] text-xs"
              />
              {(['left', 'center', 'right'] as const).map((al) => (
                <button
                  key={al}
                  onClick={() => updateClip(clip.id, (c) => ({ ...c, textStyle: { ...c.textStyle!, align: al } }))}
                  className={`px-2 py-1.5 rounded border capitalize ${clip.textStyle?.align === al ? 'border-violet-500 bg-violet-600/20' : 'border-[var(--vx-border)] bg-[var(--vx-surface)]'}`}
                >
                  {al}
                </button>
              ))}
            </div>
          )}

          {drawer === 'textStyle' && clip.textStyle && (
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={clip.textStyle.useGradient} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, textStyle: { ...c.textStyle!, useGradient: e.target.checked } }))} className="accent-violet-600" />
                <span>Gradient Fill</span>
              </label>
              <label className="flex items-center gap-1.5">
                <span>Weight</span>
                <select value={clip.textStyle.fontWeight} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, textStyle: { ...c.textStyle!, fontWeight: Number(e.target.value) } }))} className="px-2 py-1 rounded border border-[var(--vx-border)] bg-[var(--vx-surface)]">
                  {[400, 600, 700, 800, 900].map((w) => <option key={w} value={w}>{w}</option>)}
                </select>
              </label>
              <button onClick={() => openEditorRightTab('style')} className="text-violet-400 hover:underline">Full Text Inspector</button>
            </div>
          )}

          {drawer === 'textFont' && clip.textStyle && (
            <div className="flex flex-wrap items-center gap-2">
              {['Plus Jakarta Sans', 'Manrope', 'JetBrains Mono', 'Georgia', 'Impact', 'Arial'].map((f) => (
                <button
                  key={f}
                  onClick={() => updateClip(clip.id, (c) => ({ ...c, textStyle: { ...c.textStyle!, fontFamily: f } }))}
                  className={`px-2.5 py-1 rounded border ${clip.textStyle?.fontFamily === f ? 'border-violet-500 bg-violet-600/20' : 'border-[var(--vx-border)] bg-[var(--vx-surface)]'}`}
                >
                  {f}
                </button>
              ))}
            </div>
          )}

          {drawer === 'textSize' && clip.textStyle && (
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <div className="flex justify-between"><span>Font Size</span><span>{clip.textStyle.fontSize}px</span></div>
                <input type="range" min={18} max={220} value={clip.textStyle.fontSize} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, textStyle: { ...c.textStyle!, fontSize: Number(e.target.value) } }), false)} className="vx-slider w-full" />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between"><span>Letter Spacing</span><span>{clip.textStyle.letterSpacing}px</span></div>
                <input type="range" min={-10} max={50} value={clip.textStyle.letterSpacing} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, textStyle: { ...c.textStyle!, letterSpacing: Number(e.target.value) } }), false)} className="vx-slider w-full" />
              </label>
            </div>
          )}

          {drawer === 'textColor' && clip.textStyle && (
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2">
                <span>Fill Color</span>
                <input type="color" value={clip.textStyle.color} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, textStyle: { ...c.textStyle!, color: e.target.value } }))} className="w-8 h-6 bg-transparent" />
              </label>
              {['#ffffff', '#a855f7', '#3b82f6', '#f43f5e', '#facc15', '#10b981'].map((hex) => (
                <button key={hex} onClick={() => updateClip(clip.id, (c) => ({ ...c, textStyle: { ...c.textStyle!, color: hex, useGradient: false } }))} style={{ backgroundColor: hex }} className="w-5 h-5 rounded-full border border-white/30" />
              ))}
            </div>
          )}

          {drawer === 'textStroke' && clip.textStyle && (
            <div className="flex items-center gap-3">
              <label className="flex-1 space-y-1">
                <div className="flex justify-between"><span>Stroke Width</span><span>{clip.textStyle.outlineWidth}px</span></div>
                <input type="range" min={0} max={24} value={clip.textStyle.outlineWidth} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, textStyle: { ...c.textStyle!, outlineWidth: Number(e.target.value) } }), false)} className="vx-slider w-full" />
              </label>
              <input type="color" value={clip.textStyle.outlineColor} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, textStyle: { ...c.textStyle!, outlineColor: e.target.value } }))} className="w-8 h-6 bg-transparent" />
            </div>
          )}

          {drawer === 'textBg' && clip.textStyle && (
            <div className="flex items-center gap-3">
              <label className="flex-1 space-y-1">
                <div className="flex justify-between"><span>Box Opacity</span><span>{Math.round(clip.textStyle.backgroundOpacity * 100)}%</span></div>
                <input type="range" min={0} max={100} value={Math.round(clip.textStyle.backgroundOpacity * 100)} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, textStyle: { ...c.textStyle!, backgroundOpacity: Number(e.target.value) / 100 } }), false)} className="vx-slider w-full" />
              </label>
              <input type="color" value={clip.textStyle.backgroundColor} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, textStyle: { ...c.textStyle!, backgroundColor: e.target.value } }))} className="w-8 h-6 bg-transparent" />
            </div>
          )}

          {drawer === 'textShadow' && clip.textStyle && (
            <div className="flex items-center gap-3">
              <label className="flex-1 space-y-1">
                <div className="flex justify-between"><span>Shadow Blur</span><span>{clip.textStyle.shadowBlur}px</span></div>
                <input type="range" min={0} max={40} value={clip.textStyle.shadowBlur} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, textStyle: { ...c.textStyle!, shadowBlur: Number(e.target.value) } }), false)} className="vx-slider w-full" />
              </label>
            </div>
          )}

          {/* AUDIO DRAWERS */}
          {drawer === 'audioVol' && (
            <div className="flex items-center gap-3">
              <label className="flex-1 space-y-1">
                <div className="flex justify-between"><span>Volume</span><span>{Math.round(clip.audio.volume * 100)}%</span></div>
                <input type="range" min={0} max={200} value={Math.round(clip.audio.volume * 100)} onChange={(e) => { const v = Number(e.target.value) / 100; setAnimatedClipProp(clip.id, 'audio.volume', v, (c) => ({ ...c, audio: { ...c.audio, volume: v } })); }} className="vx-slider w-full" />
              </label>
              <button onClick={() => toggleKf('audio.volume', clip.audio.volume)} className="px-2 py-1 rounded border border-[var(--vx-border)] bg-[var(--vx-surface)] inline-flex items-center gap-1">
                <Diamond className="w-3 h-3 text-amber-400" /> Keyframe
              </button>
              <button onClick={() => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, volume: 1, gainDb: 0 } }))} className="text-violet-400 hover:underline">Reset</button>
            </div>
          )}

          {drawer === 'audioFade' && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="space-y-1">
                  <div className="flex justify-between"><span>Fade In</span><span>{clip.audio.fadeIn.toFixed(1)}s</span></div>
                  <input type="range" min={0} max={5} step={0.1} value={clip.audio.fadeIn} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, fadeIn: Number(e.target.value) } }), false)} className="vx-slider w-full" />
                </label>
                <label className="space-y-1">
                  <div className="flex justify-between"><span>Fade Out</span><span>{clip.audio.fadeOut.toFixed(1)}s</span></div>
                  <input type="range" min={0} max={5} step={0.1} value={clip.audio.fadeOut} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, fadeOut: Number(e.target.value) } }), false)} className="vx-slider w-full" />
                </label>
                <label className="space-y-1">
                  <span>Curve Shape</span>
                  <select value={clip.audio.fadeCurve || 'linear'} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, fadeCurve: e.target.value as 'linear' | 'exponential' | 's-curve' } }))} className="w-full px-2 py-1 rounded border border-[var(--vx-border)] bg-[var(--vx-surface)]">
                    <option value="linear">Linear</option>
                    <option value="exponential">Exponential</option>
                    <option value="s-curve">Smooth S-Curve</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <div className="flex justify-between"><span>Start / End Vol</span><span>{Math.round((clip.audio.fadeStartVol ?? 0) * 100)}%</span></div>
                  <input type="range" min={0} max={100} value={Math.round((clip.audio.fadeStartVol ?? 0) * 100)} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, fadeStartVol: Number(e.target.value) / 100 } }), false)} className="vx-slider w-full" />
                </label>
              </div>
            </div>
          )}

          {drawer === 'audioPitch' && (
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex-1 min-w-[150px] space-y-1">
                <div className="flex justify-between"><span>Pitch Semitones</span><span>{clip.audio.pitchSemitones} st</span></div>
                <input type="range" min={-12} max={12} step={0.5} value={clip.audio.pitchSemitones} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, pitchSemitones: Number(e.target.value) } }), false)} className="vx-slider w-full" />
              </label>
              <label className="flex-1 min-w-[150px] space-y-1">
                <div className="flex justify-between"><span>Fine Cents</span><span>{clip.audio.pitchCents ?? 0} ct</span></div>
                <input type="range" min={-100} max={100} step={1} value={clip.audio.pitchCents ?? 0} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, pitchCents: Number(e.target.value) } }), false)} className="vx-slider w-full" />
              </label>
              <button onClick={() => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, pitchSemitones: 0, pitchCents: 0 } }))} className="text-violet-400 hover:underline">Reset</button>
            </div>
          )}

          {drawer === 'audioReverseRange' && (
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-1.5 font-semibold">
                <input type="checkbox" checked={clip.audio.reverse} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, reverse: e.target.checked } }))} className="accent-violet-600" />
                <span>Reverse Audio</span>
              </label>
              <label className="flex-1 min-w-[120px] space-y-1">
                <div className="flex justify-between"><span>Range Start</span><span>{Math.round((clip.audio.reverseStart ?? 0) * 100)}%</span></div>
                <input type="range" min={0} max={95} value={Math.round((clip.audio.reverseStart ?? 0) * 100)} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, reverse: true, reverseStart: Number(e.target.value) / 100 } }), false)} className="vx-slider w-full" />
              </label>
              <label className="flex-1 min-w-[120px] space-y-1">
                <div className="flex justify-between"><span>Range End</span><span>{Math.round((clip.audio.reverseEnd ?? 1) * 100)}%</span></div>
                <input type="range" min={5} max={100} value={Math.round((clip.audio.reverseEnd ?? 1) * 100)} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, reverse: true, reverseEnd: Number(e.target.value) / 100 } }), false)} className="vx-slider w-full" />
              </label>
            </div>
          )}

          {drawer === 'audioWidth' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="space-y-1">
                <div className="flex justify-between"><span>Stereo Width</span><span>{Math.round(clip.audio.stereoWidth ?? 100)}%</span></div>
                <input type="range" min={0} max={200} value={clip.audio.stereoWidth ?? 100} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, stereoWidth: Number(e.target.value) } }), false)} className="vx-slider w-full" />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between"><span>Balance</span><span>{Math.round(clip.audio.stereoBalance ?? 0)}%</span></div>
                <input type="range" min={-100} max={100} value={clip.audio.stereoBalance ?? 0} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, stereoBalance: Number(e.target.value) } }), false)} className="vx-slider w-full" />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between"><span>Mono Blend</span><span>{Math.round(clip.audio.monoBlend ?? 0)}%</span></div>
                <input type="range" min={0} max={100} value={clip.audio.monoBlend ?? 0} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, monoBlend: Number(e.target.value) } }), false)} className="vx-slider w-full" />
              </label>
            </div>
          )}

          {drawer === 'audioDuck' && (
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-1.5 font-semibold">
                <input type="checkbox" checked={Boolean(clip.audio.duckingEnabled)} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, duckingEnabled: e.target.checked } }))} className="accent-violet-600" />
                <span>Enable Ducking</span>
              </label>
              <select
                value={clip.audio.duckingSourceTrackId || 'all'}
                onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, duckingSourceTrackId: e.target.value } }))}
                className="px-2 py-1 rounded border border-[var(--vx-border)] bg-[var(--vx-surface)]"
              >
                <option value="all">Trigger: All Other Tracks</option>
                {project.tracks.filter((t) => t.id !== clip.trackId).map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
              <label className="flex-1 min-w-[130px] space-y-1">
                <div className="flex justify-between"><span>Duck Amount</span><span>{clip.audio.duckingAmount ?? 55}%</span></div>
                <input type="range" min={5} max={95} value={clip.audio.duckingAmount ?? 55} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, duckingAmount: Number(e.target.value) } }), false)} className="vx-slider w-full" />
              </label>
              <label className="flex-1 min-w-[130px] space-y-1">
                <div className="flex justify-between"><span>Threshold</span><span>{clip.audio.duckingThreshold ?? -24}dB</span></div>
                <input type="range" min={-40} max={-3} value={clip.audio.duckingThreshold ?? -24} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, duckingThreshold: Number(e.target.value) } }), false)} className="vx-slider w-full" />
              </label>
            </div>
          )}

          {drawer === 'audioEnvelope' && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => {
                  const pt = { time: Number(localTime.toFixed(2)), value: 1 };
                  const next = [...(clip.audio.volumeEnvelope || []), pt].sort((a, b) => a.time - b.time);
                  updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, volumeEnvelope: next } }));
                }}
                className="px-2.5 py-1 rounded-lg bg-emerald-600/25 border border-emerald-500/40 text-emerald-200 font-semibold"
              >
                + Add Point ({localTime.toFixed(2)}s)
              </button>
              <span className="text-[11px] text-[var(--vx-text-muted)]">
                {(clip.audio.volumeEnvelope || []).length} envelope point(s) — edit levels in Audio Inspector
              </span>
              {(clip.audio.volumeEnvelope || []).length > 0 && (
                <button
                  onClick={() => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, volumeEnvelope: [] } }))}
                  className="ml-auto text-rose-400 hover:underline"
                >
                  Clear Envelope
                </button>
              )}
            </div>
          )}

          {drawer === 'audioGate' && (
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-1.5 font-semibold">
                <input type="checkbox" checked={Boolean(clip.audio.gateEnabled)} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, gateEnabled: e.target.checked } }))} className="accent-violet-600" />
                <span>Enable Gate</span>
              </label>
              <label className="flex-1 min-w-[130px] space-y-1">
                <div className="flex justify-between"><span>Threshold</span><span>{clip.audio.gateThresholdDb ?? -42}dB</span></div>
                <input type="range" min={-70} max={-10} value={clip.audio.gateThresholdDb ?? -42} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, gateThresholdDb: Number(e.target.value) } }), false)} className="vx-slider w-full" />
              </label>
              <label className="flex-1 min-w-[130px] space-y-1">
                <div className="flex justify-between"><span>Hold</span><span>{clip.audio.gateHoldMs ?? 80}ms</span></div>
                <input type="range" min={10} max={500} value={clip.audio.gateHoldMs ?? 80} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, gateHoldMs: Number(e.target.value) } }), false)} className="vx-slider w-full" />
              </label>
            </div>
          )}

          {drawer === 'audioPanAuto' && (
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-1.5 font-semibold">
                <input type="checkbox" checked={Boolean(clip.audio.panAutoEnabled)} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, panAutoEnabled: e.target.checked } }))} className="accent-violet-600" />
                <span>Auto-Pan</span>
              </label>
              <label className="flex-1 min-w-[110px] space-y-1">
                <div className="flex justify-between"><span>Start</span><span>{Math.round((clip.audio.panStart ?? -0.8) * 100)}%</span></div>
                <input type="range" min={-100} max={100} value={Math.round((clip.audio.panStart ?? -0.8) * 100)} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, panStart: Number(e.target.value) / 100 } }), false)} className="vx-slider w-full" />
              </label>
              <label className="flex-1 min-w-[110px] space-y-1">
                <div className="flex justify-between"><span>End</span><span>{Math.round((clip.audio.panEnd ?? 0.8) * 100)}%</span></div>
                <input type="range" min={-100} max={100} value={Math.round((clip.audio.panEnd ?? 0.8) * 100)} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, panEnd: Number(e.target.value) / 100 } }), false)} className="vx-slider w-full" />
              </label>
              <select
                value={clip.audio.panCurve || 'linear'}
                onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, panCurve: e.target.value as 'linear' | 'sine' | 'ease-in-out' } }))}
                className="px-2 py-1 rounded border border-[var(--vx-border)] bg-[var(--vx-surface)]"
              >
                <option value="linear">Linear</option>
                <option value="sine">Sine LFO</option>
                <option value="ease-in-out">Ease In-Out</option>
              </select>
            </div>
          )}

          {drawer === 'audioLimiter' && (
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-1.5 font-semibold">
                <input type="checkbox" checked={Boolean(clip.audio.limiterEnabled)} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, limiterEnabled: e.target.checked } }))} className="accent-violet-600" />
                <span>Limiter ON</span>
              </label>
              <label className="flex-1 min-w-[120px] space-y-1">
                <div className="flex justify-between"><span>Ceiling</span><span>{clip.audio.limiterCeilingDb ?? -1}dB</span></div>
                <input type="range" min={-12} max={0} step={0.5} value={clip.audio.limiterCeilingDb ?? -1} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, limiterCeilingDb: Number(e.target.value) } }), false)} className="vx-slider w-full" />
              </label>
              <label className="flex-1 min-w-[120px] space-y-1">
                <div className="flex justify-between"><span>Drive</span><span>{clip.audio.limiterInputGainDb ?? 0}dB</span></div>
                <input type="range" min={0} max={18} step={0.5} value={clip.audio.limiterInputGainDb ?? 0} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, limiterInputGainDb: Number(e.target.value) } }), false)} className="vx-slider w-full" />
              </label>
            </div>
          )}

          {drawer === 'beatSync' && (
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-1.5 font-semibold text-rose-300">
                <input
                  type="checkbox"
                  checked={Boolean(clip.beatSync?.enabled)}
                  onChange={(e) =>
                    updateClip(clip.id, (c) => ({
                      ...c,
                      beatSync: {
                        enabled: e.target.checked,
                        beatFilter: c.beatSync?.beatFilter || 'all',
                        intensity: c.beatSync?.intensity ?? 100,
                        decayMs: c.beatSync?.decayMs ?? 220,
                        scalePulse: c.beatSync?.scalePulse ?? 12,
                        brightnessFlash: c.beatSync?.brightnessFlash ?? 20,
                        textAppear: c.beatSync?.textAppear ?? false,
                        shapeBounce: c.beatSync?.shapeBounce ?? 0,
                        imageZoom: c.beatSync?.imageZoom ?? 0,
                        transitionOnBeat: c.beatSync?.transitionOnBeat ?? false,
                        particleReact: c.beatSync?.particleReact ?? 100,
                        rotationStep: c.beatSync?.rotationStep ?? 0,
                        opacityPulse: c.beatSync?.opacityPulse ?? 0,
                      },
                    }))
                  }
                  className="accent-rose-500"
                />
                <span>Beat Sync ON</span>
              </label>
              <label className="flex-1 min-w-[120px] space-y-1">
                <div className="flex justify-between"><span>Scale Pulse</span><span>{clip.beatSync?.scalePulse ?? 12}%</span></div>
                <input
                  type="range"
                  min={0}
                  max={60}
                  value={clip.beatSync?.scalePulse ?? 12}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    updateClip(clip.id, (c) => ({
                      ...c,
                      beatSync: { ...(c.beatSync || { enabled: true, beatFilter: 'all', intensity: 100, decayMs: 220, scalePulse: v, brightnessFlash: 0, textAppear: false, shapeBounce: 0, imageZoom: 0, transitionOnBeat: false, particleReact: 100, rotationStep: 0, opacityPulse: 0 }), enabled: true, scalePulse: v },
                    }), false);
                  }}
                  className="vx-slider w-full"
                />
              </label>
              <label className="flex-1 min-w-[120px] space-y-1">
                <div className="flex justify-between"><span>Flash</span><span>{clip.beatSync?.brightnessFlash ?? 20}%</span></div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={clip.beatSync?.brightnessFlash ?? 20}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    updateClip(clip.id, (c) => ({
                      ...c,
                      beatSync: { ...(c.beatSync || { enabled: true, beatFilter: 'all', intensity: 100, decayMs: 220, scalePulse: 12, brightnessFlash: v, textAppear: false, shapeBounce: 0, imageZoom: 0, transitionOnBeat: false, particleReact: 100, rotationStep: 0, opacityPulse: 0 }), enabled: true, brightnessFlash: v },
                    }), false);
                  }}
                  className="vx-slider w-full"
                />
              </label>
              <button onClick={() => openEditorLeftTab('beats')} className="px-2.5 py-1 rounded bg-rose-500/20 text-rose-200 font-semibold">
                Beat Editor
              </button>
            </div>
          )}

          {drawer === 'audioEq' && (
            <div className="grid grid-cols-3 gap-2.5">
              {(['eqLow', 'eqMid', 'eqHigh'] as const).map((k) => (
                <label key={k} className="space-y-1">
                  <div className="flex justify-between"><span>{k.replace('eq', 'EQ ')}</span><span>{clip.audio[k]}dB</span></div>
                  <input type="range" min={-12} max={12} step={0.5} value={clip.audio[k]} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, [k]: Number(e.target.value) } }), false)} className="vx-slider w-full" />
                </label>
              ))}
            </div>
          )}

          {drawer === 'audioNoise' && (
            <div className="flex items-center gap-3">
              <label className="flex-1 space-y-1">
                <div className="flex justify-between"><span>Noise Reduction</span><span>{Math.round((clip.audio.noiseReduction || 0) * 100)}%</span></div>
                <input type="range" min={0} max={100} value={Math.round((clip.audio.noiseReduction || 0) * 100)} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, noiseReduction: Number(e.target.value) / 100 } }), false)} className="vx-slider w-full" />
              </label>
              <button onClick={() => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, noiseReduction: 0 } }))} className="text-violet-400 hover:underline">Reset</button>
            </div>
          )}

          {drawer === 'audioComp' && (
            <div className="flex items-center gap-3">
              <label className="flex-1 space-y-1">
                <div className="flex justify-between"><span>Compressor Ratio</span><span>{clip.audio.compressorRatio}:1</span></div>
                <input type="range" min={1} max={16} step={0.5} value={clip.audio.compressorRatio} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, compressorRatio: Number(e.target.value) } }), false)} className="vx-slider w-full" />
              </label>
              <button onClick={() => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, compressorRatio: 1 } }))} className="text-violet-400 hover:underline">Reset</button>
            </div>
          )}

          {drawer === 'audioEcho' && (
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <div className="flex justify-between"><span>Echo Wet Mix</span><span>{Math.round((clip.audio.echoMix || 0) * 100)}%</span></div>
                <input type="range" min={0} max={100} value={Math.round((clip.audio.echoMix || 0) * 100)} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, echoMix: Number(e.target.value) / 100, delayTime: Math.max(0.18, c.audio.delayTime) } }), false)} className="vx-slider w-full" />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between"><span>Delay Time</span><span>{clip.audio.delayTime.toFixed(2)}s</span></div>
                <input type="range" min={0.05} max={1} step={0.05} value={clip.audio.delayTime} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, delayTime: Number(e.target.value) } }), false)} className="vx-slider w-full" />
              </label>
            </div>
          )}

          {drawer === 'audioReverb' && (
            <div className="flex items-center gap-3">
              <label className="flex-1 space-y-1">
                <div className="flex justify-between"><span>Reverb Mix</span><span>{Math.round(clip.audio.reverbMix * 100)}%</span></div>
                <input type="range" min={0} max={100} value={Math.round(clip.audio.reverbMix * 100)} onChange={(e) => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, reverbMix: Number(e.target.value) / 100 } }), false)} className="vx-slider w-full" />
              </label>
              <button onClick={() => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, reverbMix: 0 } }))} className="text-violet-400 hover:underline">Reset</button>
            </div>
          )}

          {drawer === 'audioPan' && (
            <div className="flex items-center gap-3">
              <label className="flex-1 space-y-1">
                <div className="flex justify-between"><span>Stereo Pan</span><span>{Math.round(clip.audio.pan * 100)}%</span></div>
                <input type="range" min={-100} max={100} value={Math.round(clip.audio.pan * 100)} onChange={(e) => { const v = Number(e.target.value) / 100; setAnimatedClipProp(clip.id, 'audio.pan', v, (c) => ({ ...c, audio: { ...c.audio, pan: v } })); }} className="vx-slider w-full" />
              </label>
              <button onClick={() => toggleKf('audio.pan', clip.audio.pan)} className="px-2 py-1 rounded border border-[var(--vx-border)] bg-[var(--vx-surface)] inline-flex items-center gap-1">
                <Diamond className="w-3 h-3 text-amber-400" /> Keyframe
              </button>
              <button onClick={() => updateClip(clip.id, (c) => ({ ...c, audio: { ...c.audio, pan: 0 } }))} className="text-violet-400 hover:underline">Center</button>
            </div>
          )}

          {/* EFFECT / FILTER TARGET CLIP DRAWER */}
          {drawer === 'targetClip' && (
            <div className="flex items-center gap-2 overflow-x-auto">
              {project.clips
                .filter((other) => other.id !== clip.id && other.kind !== 'effect-layer' && other.kind !== 'filter-layer' && other.kind !== 'audio')
                .map((other) => (
                  <button
                    key={other.id}
                    onClick={() => {
                      updateClip(clip.id, (c) => ({
                        ...c,
                        effectTarget: { scope: 'selected-clip', targetClipId: other.id, targetClipIds: [] },
                      }));
                      notify(`Effect layer targeted to "${other.name}".`, 'success');
                    }}
                    className={`px-2.5 py-1 rounded border whitespace-nowrap ${
                      clip.effectTarget?.targetClipId === other.id ? 'border-violet-500 bg-violet-600/20' : 'border-[var(--vx-border)] bg-[var(--vx-surface)]'
                    }`}
                  >
                    {other.name}
                  </button>
                ))}
            </div>
          )}

          {/* TRANSITION DRAWERS */}
          {drawer === 'transDuration' && (
            <div className="flex items-center gap-3">
              <label className="flex-1 space-y-1">
                <div className="flex justify-between"><span>Transition Duration</span><span>{clip.duration.toFixed(2)}s</span></div>
                <input type="range" min={0.15} max={4} step={0.05} value={clip.duration} onChange={(e) => { const d = Number(e.target.value); updateClip(clip.id, (c) => ({ ...c, duration: d, transitionConfig: c.transitionConfig ? { ...c.transitionConfig, duration: d } : c.transitionConfig }), false); }} className="vx-slider w-full" />
              </label>
            </div>
          )}

          {drawer === 'transPicker' && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {TRANSITION_CATALOG.map((tr) => {
                const locked = Boolean(tr.isPremium && !premiumStatus.unlocked);
                return (
                  <button
                    key={tr.id}
                    onClick={() => {
                      if (tr.isPremium && !ensurePremiumAccess(`Transition: ${tr.name}`)) return;
                      updateClip(clip.id, (c) => ({
                        ...c,
                        name: tr.name,
                        transitionConfig: {
                          ...(c.transitionConfig || { duration: c.duration, direction: 'left', intensity: 1, easing: 'ease-in-out' }),
                          transitionId: tr.id,
                        },
                      }));
                    }}
                    className="px-2.5 py-1 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface)] hover:border-violet-500 whitespace-nowrap inline-flex items-center gap-1"
                  >
                    {locked && <Lock className="w-3 h-3 text-amber-400" />}
                    <span>{tr.name}</span>
                  </button>
                );
              })}
            </div>
          )}

          {drawer === 'transEasing' && (
            <div className="flex items-center gap-1.5 overflow-x-auto">
              {EASING_DEFINITIONS.map((ed) => (
                <button
                  key={ed.id}
                  title={ed.tooltip}
                  onClick={() => updateClip(clip.id, (c) => ({
                    ...c,
                    transitionConfig: c.transitionConfig ? { ...c.transitionConfig, easing: ed.id as EasingType } : c.transitionConfig,
                    transitionIn: c.transitionIn ? { ...c.transitionIn, easing: ed.id as EasingType } : c.transitionIn,
                  }))}
                  className="px-2.5 py-1 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface)] hover:border-violet-500 whitespace-nowrap"
                >
                  {ed.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Horizontal Scrollable CapCut Mobile-Style Tool Bar */}
      <div className={`flex items-center gap-1 overflow-x-auto px-2 ${compact ? 'py-1' : 'py-1.5'}`}>
        <div className="hidden md:flex items-center gap-1.5 pr-2 mr-1 border-r border-[var(--vx-border)] shrink-0">
          <span className="px-1.5 py-0.5 rounded bg-violet-600/20 text-violet-300 text-[10px] font-bold uppercase">
            {clip.kind}
          </span>
          <span className="text-[11px] font-semibold max-w-[100px] truncate text-[var(--vx-text)]">
            {clip.name}
          </span>
        </div>

        {tools.map((t) => (
          <button
            key={t.id}
            onClick={t.onClick}
            title={t.desc}
            className={`min-w-[54px] px-2 py-1 rounded-lg flex flex-col items-center justify-center gap-0.5 shrink-0 transition-colors ${
              t.active
                ? 'bg-gradient-to-b from-violet-600/30 to-blue-600/25 border border-violet-500/60 text-white'
                : t.danger
                  ? 'hover:bg-rose-500/15 text-rose-300 border border-transparent'
                  : 'hover:bg-[var(--vx-surface-2)] text-[var(--vx-text)] border border-transparent'
            }`}
          >
            {t.icon}
            <span className="text-[10px] font-semibold whitespace-nowrap leading-none">{t.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
};
