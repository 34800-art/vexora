import { createEffectDefaultParams, getEffectDefinition } from '../effects/effectRegistry';
import { EffectPreset, FeatureStatusItem, Project } from '../types/vexora';
import { createDefaultClip, createDefaultShapeStyle, createDefaultTextStyle, createEmptyProject } from '../utils/defaults';
import { generateId } from '../utils/math';

function makePresetEffect(effectId: string, overrides: Record<string, number | boolean | string> = {}) {
  const def = getEffectDefinition(effectId);
  const base = def ? createEffectDefaultParams(def) : {};
  return {
    effectId,
    name: def?.name || effectId,
    enabled: true,
    params: { ...base, ...overrides },
  };
}

export const BUILTIN_PRESETS: EffectPreset[] = [
  {
    id: 'preset-cinematic-anamorphic',
    name: 'Anamorphic Cinema',
    category: 'Cinematic',
    description: 'Teal & orange color grade, subtle bloom, widescreen bars, and vignette.',
    effects: [
      makePresetEffect('teal-orange', { intensity: 65 }),
      makePresetEffect('bloom', { threshold: 185, radius: 22, intensity: 60 }),
      makePresetEffect('vignette', { amount: 45 }),
      makePresetEffect('crop-effect', { barHeight: 11 }),
    ],
    createdAt: 1700000000000,
    isBuiltIn: true,
    isPremium: true,
  },
  {
    id: 'preset-viral-rgb-shake',
    name: 'Beat Impact Shake',
    category: 'Viral',
    description: 'High-impact camera shake combined with crisp RGB channel separation.',
    effects: [
      makePresetEffect('impact-shake', { impactForce: 40, damping: 55 }),
      makePresetEffect('rgb-split', { redX: 10, blueX: -10, intensity: 85 }),
      makePresetEffect('glow', { radius: 18, intensity: 70 }),
    ],
    createdAt: 1700000000001,
    isBuiltIn: true,
    isPremium: true,
  },
  {
    id: 'preset-vhs-98',
    name: '1998 Camcorder Tape',
    category: 'Retro',
    description: 'Authentic VHS wear, tracking bands, vintage fade, and date imprint.',
    effects: [
      makePresetEffect('vhs', { intensity: 62, chromaShift: 10, scanlines: 38, dateStamp: true }),
      makePresetEffect('vintage-fade', { fade: 24 }),
    ],
    createdAt: 1700000000002,
    isBuiltIn: true,
    isPremium: true,
  },
  {
    id: 'preset-anime-glow',
    name: 'Anime Neon Dream',
    category: 'Anime-style',
    description: 'High vibrance color boost with dreamy soft glow and edge sparkle.',
    effects: [
      makePresetEffect('vibrance', { amount: 55 }),
      makePresetEffect('neon-glow', { intensity: 115, radius: 24, color: '#a855f7' }),
      makePresetEffect('dream-blur', { radius: 18, mix: 35 }),
    ],
    createdAt: 1700000000003,
    isBuiltIn: true,
    isPremium: true,
  },
  {
    id: 'preset-cyber-glitch',
    name: 'Cyberpunk Signal',
    category: 'Glitch',
    description: 'Digital slice glitch, chromatic aberration, and cool neon grade.',
    effects: [
      makePresetEffect('digital-glitch', { intensity: 50, rgbSeparation: 16 }),
      makePresetEffect('chromatic-aberration', { redShift: 12, blueShift: -12 }),
      makePresetEffect('cool-grade', { amount: 40 }),
    ],
    createdAt: 1700000000004,
    isBuiltIn: true,
    isPremium: true,
  },
  {
    id: 'preset-music-video',
    name: 'Music Video Pulse',
    category: 'Music Video',
    description: 'Audio-reactive zoom pulse paired with subtle film grain and directional glow.',
    effects: [
      makePresetEffect('audio-reactive-pulse', { sensitivity: 75, maxZoom: 14 }),
      makePresetEffect('cinematic-grade', { contrast: 22, saturation: 18 }),
      makePresetEffect('film-grain', { amount: 22 }),
    ],
    createdAt: 1700000000005,
    isBuiltIn: true,
    isPremium: true,
  },
  {
    id: 'preset-capcut-velocity',
    name: 'Smooth Velocity Glow',
    category: 'CapCut-inspired',
    description: 'Motion blur feel with crisp contrast and edge highlights.',
    effects: [
      makePresetEffect('directional-blur', { length: 14, angle: 12 }),
      makePresetEffect('contrast', { amount: 22 }),
      makePresetEffect('sharpen', { amount: 45 }),
    ],
    createdAt: 1700000000006,
    isBuiltIn: true,
    isPremium: true,
  },
  {
    id: 'preset-am-3d-card',
    name: '3D Tilted Showcase',
    category: 'Alight Motion-inspired',
    description: 'Tilted 3D perspective card with deep drop shadow.',
    effects: [
      makePresetEffect('3d-rotation', { rotateX: 14, rotateY: -22, perspective: 42 }),
      makePresetEffect('drop-shadow', { distance: 26, blur: 24, opacity: 80 }),
    ],
    createdAt: 1700000000007,
    isBuiltIn: true,
    isPremium: true,
  },
];

export interface ProjectTemplate {
  id: string;
  name: string;
  category: string;
  description: string;
  resolution: string;
  fps: number;
  aspectRatio: string;
  build: () => Project;
}

export const PROJECT_TEMPLATES: ProjectTemplate[] = [
  {
    id: 'tpl-cinema-opener',
    name: 'Cinematic Title Opener',
    category: 'Cinematic',
    description: '1920×1080 widescreen motion title with animated gradient backdrop, glowing typography, and cinema bars.',
    resolution: '1920 × 1080',
    fps: 24,
    aspectRatio: '16:9',
    build: () => {
      const p = createEmptyProject({
        name: 'Cinematic Title Opener',
        width: 1920,
        height: 1080,
        fps: 24,
        aspectRatio: '16:9',
      });
      const textTrack = p.tracks.find((t) => t.type === 'text')!;
      const adjTrack = p.tracks.find((t) => t.type === 'adjustment')!;
      const vidTrack = p.tracks.find((t) => t.type === 'video')!;

      const bg = createDefaultClip({
        trackId: vidTrack.id,
        name: 'Atmospheric Backdrop',
        kind: 'generator',
        startTime: 0,
        duration: 6,
      });
      bg.effects = [
        { id: generateId('ef'), ...makePresetEffect('gradient', { startColor: '#1e1b4b', endColor: '#09090d', angle: 135 }) },
        { id: generateId('ef'), ...makePresetEffect('particle-generator', { count: 65, size: 7, color: '#a78bfa' }) },
      ];

      const title = createDefaultClip({
        trackId: textTrack.id,
        name: 'Main Title',
        kind: 'text',
        startTime: 0.4,
        duration: 5.2,
        textStyle: {
          ...createDefaultTextStyle('VEXORA STUDIO'),
          fontSize: 104,
          letterSpacing: 10,
          animation: 'tracking',
          animationDuration: 1.4,
          useGradient: true,
          gradientStart: '#f8fafc',
          gradientEnd: '#c4b5fd',
        },
      });

      const adj = createDefaultClip({
        trackId: adjTrack.id,
        name: 'Cinema Grade & Bars',
        kind: 'adjustment',
        startTime: 0,
        duration: 6,
      });
      adj.effects = [
        { id: generateId('ef'), ...makePresetEffect('bloom', { radius: 24, intensity: 65 }) },
        { id: generateId('ef'), ...makePresetEffect('crop-effect', { barHeight: 11 }) },
      ];

      p.clips.push(bg, title, adj);
      return p;
    },
  },
  {
    id: 'tpl-vertical-reel',
    name: 'Vertical Social Reel (9:16)',
    category: 'Social Media',
    description: '1080×1920 mobile-ready vertical composition with 3D floating card, pop typography, and RGB energy.',
    resolution: '1080 × 1920',
    fps: 60,
    aspectRatio: '9:16',
    build: () => {
      const p = createEmptyProject({
        name: 'Vertical Social Reel',
        width: 1080,
        height: 1920,
        fps: 60,
        aspectRatio: '9:16',
      });
      const textTrack = p.tracks.find((t) => t.type === 'text')!;
      const vidTrack = p.tracks.find((t) => t.type === 'video')!;

      const card = createDefaultClip({
        trackId: vidTrack.id,
        name: '3D Neon Card',
        kind: 'shape',
        startTime: 0,
        duration: 5,
        shapeStyle: {
          ...createDefaultShapeStyle('rectangle'),
          width: 620,
          height: 840,
          cornerRadius: 48,
        },
      });
      card.transform3d.enabled = true;
      card.transform3d.rotateY = -16;
      card.transform3d.rotateX = 10;
      card.keyframes = {
        'transform3d.rotateY': [
          { id: generateId('kf'), time: 0, value: -24, easing: 'ease-in-out' },
          { id: generateId('kf'), time: 2.5, value: 24, easing: 'ease-in-out' },
          { id: generateId('kf'), time: 5, value: -24, easing: 'ease-in-out' },
        ],
      };

      const caption = createDefaultClip({
        trackId: textTrack.id,
        name: 'Pop Headline',
        kind: 'text',
        startTime: 0.2,
        duration: 4.6,
        textStyle: {
          ...createDefaultTextStyle('NEXT LEVEL\nMOTION'),
          fontSize: 92,
          animation: 'pop',
          animationDuration: 0.7,
        },
      });
      caption.transform.y = 480;

      p.clips.push(card, caption);
      return p;
    },
  },
  {
    id: 'tpl-retro-vhs',
    name: 'Retro 1998 VHS Edit',
    category: 'Retro',
    description: 'Nostalgic camcorder edit with tracking waves, grid horizon, and typewriter date title.',
    resolution: '1440 × 1080',
    fps: 30,
    aspectRatio: '4:3',
    build: () => {
      const p = createEmptyProject({
        name: 'Retro 1998 VHS Edit',
        width: 1440,
        height: 1080,
        fps: 30,
        aspectRatio: '4:3',
      });
      const textTrack = p.tracks.find((t) => t.type === 'text')!;
      const adjTrack = p.tracks.find((t) => t.type === 'adjustment')!;
      const vidTrack = p.tracks.find((t) => t.type === 'video')!;

      const bg = createDefaultClip({
        trackId: vidTrack.id,
        name: 'Synth Grid',
        kind: 'generator',
        startTime: 0,
        duration: 6,
      });
      bg.effects = [
        { id: generateId('ef'), ...makePresetEffect('gradient', { startColor: '#3b0764', endColor: '#020617', angle: 180 }) },
        { id: generateId('ef'), ...makePresetEffect('grid', { cellSize: 64, color: '#ec4899', opacity: 55 }) },
      ];

      const title = createDefaultClip({
        trackId: textTrack.id,
        name: 'Typewriter Subtitle',
        kind: 'text',
        startTime: 0.3,
        duration: 5.4,
        textStyle: {
          ...createDefaultTextStyle('SUMMER ARCHIVE // 1998'),
          fontFamily: 'JetBrains Mono',
          fontSize: 56,
          animation: 'typewriter',
          animationDuration: 1.8,
        },
      });

      const adj = createDefaultClip({
        trackId: adjTrack.id,
        name: 'VHS Tape Stack',
        kind: 'adjustment',
        startTime: 0,
        duration: 6,
      });
      adj.effects = [
        { id: generateId('ef'), ...makePresetEffect('vhs', { intensity: 58, dateStamp: true }) },
      ];

      p.clips.push(bg, title, adj);
      return p;
    },
  },
];

export const TUTORIAL_GUIDES = [
  {
    id: 'tut-basics',
    title: '01. Timeline & Multitrack Editing',
    duration: '3 min read',
    steps: [
      'Create a project or drag media files from your device into the Media tab.',
      'Drag video, image, or audio items onto any matching track on the multitrack timeline.',
      'Drag clip edges to trim, drag clips horizontally to reposition, or press S to split at the playhead.',
      'Use Adjustment tracks above video tracks to apply global color grades and effects across multiple layers.',
    ],
  },
  {
    id: 'tut-effects',
    title: '02. Stacking Effects & Custom Presets',
    duration: '4 min read',
    steps: [
      'Select any clip on the timeline and open the Effects tab to browse categorized visual thumbnails.',
      'Click Apply on multiple effects (e.g., Camera Shake + RGB Split + Glow) to build a real-time stack.',
      'Adjust unique per-effect settings in the Right Inspector, reorder effects up/down, or toggle them on/off.',
      'Click Save as Preset in the Effect Stack header to reuse your combination in future projects.',
    ],
  },
  {
    id: 'tut-keyframes',
    title: '03. Keyframes & Bezier Graph Editor',
    duration: '4 min read',
    steps: [
      'Move the playhead to a timestamp inside a selected clip and click the diamond icon next to Position, Scale, Rotation, Opacity, or any effect slider.',
      'Scrub to a new time and adjust the value to automatically create an animated transition.',
      'Open the Graph Editor in the timeline bar to switch between Linear, Ease In/Out, and draggable Cubic Bezier curves.',
    ],
  },
  {
    id: 'tut-export',
    title: '04. Exporting Real MP4, WebM & PNG Sequences',
    duration: '2 min read',
    steps: [
      'Click Export in the top toolbar to inspect your browser hardware codec support.',
      'Choose MP4 (H.264), WebM (VP9/VP8), PNG Sequence ZIP, or WAV Audio-Only.',
      'VEXORA renders every frame deterministically with all effects, 3D layers, masks, transitions, and mixed audio.',
    ],
  },
];

export const FEATURE_STATUS_MATRIX: FeatureStatusItem[] = [
  { area: 'Home & Projects', feature: 'Home Screen, New Project Modal, Recent Projects, Templates', status: 'IMPLEMENTED AND TESTED', notes: 'Persistent IndexedDB storage + .vexora JSON file export/import + autosave recovery.' },
  { area: 'Responsive UI', feature: 'Desktop, Tablet & Mobile Touch Interfaces', status: 'IMPLEMENTED AND TESTED', notes: 'Dedicated layouts for Desktop (>=1024px), Tablet (768-1023px), and Mobile (<768px) with pinch-zoom & bottom sheets.' },
  { area: 'Timeline', feature: 'Multitrack Video, Image, Text, Audio, Adjustment Layers', status: 'IMPLEMENTED AND TESTED', notes: 'Move, edge trim, split, snap, ripple delete, lock/hide/mute/solo, waveforms, undo/redo.' },
  { area: 'Effects Library', feature: '95+ Real Effects with Visual Thumbnails & Unique Params', status: 'IMPLEMENTED AND TESTED', notes: 'Every thumbnail is rendered by running the real effect algorithm on studio sample graphics.' },
  { area: 'Color & LUTs', feature: 'Color Correction, Grading & .cube 3D LUT Parser', status: 'IMPLEMENTED AND TESTED', notes: 'Supports trilinear 3D LUT interpolation from imported .cube files.' },
  { area: 'Animation', feature: 'Keyframe Interpolation & Interactive Bezier Graph Editor', status: 'IMPLEMENTED AND TESTED', notes: 'Animates Transform, 3D, Mask, Audio Volume, and numeric Effect parameters.' },
  { area: 'Transitions', feature: '21 Clip In/Out Transitions with Easing & Direction', status: 'IMPLEMENTED AND TESTED', notes: 'Dissolve, Zoom, Spin, Blur, Wipe, Slide, Push, Glitch, RGB, Flash, Light Leak, 3D Turn.' },
  { area: '3D Engine', feature: 'Three.js WebGL 3D Rotation, Perspective, Orbit & Extrusion', status: 'IMPLEMENTED AND TESTED', notes: 'Real WebGL 3D scene rendering composited seamlessly into preview and export.' },
  { area: 'Masks & Tracking', feature: 'Shape/Freehand Masks + SAD Block-Matching Motion Tracker', status: 'IMPLEMENTED BUT NOT FULLY TESTED', notes: 'Masks work on all layers; motion tracker tracks real video frames via SAD patch matching.' },
  { area: 'Audio Studio', feature: 'Web Audio Playback, Offline Mix, 3-Band EQ, Reverb, Delay, Comp', status: 'IMPLEMENTED AND TESTED', notes: 'Real-time DSP audio chain + waveform generation + audio-reactive energy sampling.' },
  { area: 'Export Pipeline', feature: 'MP4 (H.264), WebM (VP9/VP8), PNG ZIP Sequence, WAV Audio', status: 'IMPLEMENTED BUT NOT FULLY TESTED', notes: 'MP4 H.264/HEVC requires browser WebCodecs support; WebM & PNG ZIP & WAV work broadly.' },
  { area: 'Packaging', feature: 'Native App Store Binaries (iOS IPA / Android APK / EXE)', status: 'NOT YET IMPLEMENTED', notes: 'Runs as a cross-platform web app; native mobile/desktop binaries require Capacitor/Electron build outside browser.' },
];
