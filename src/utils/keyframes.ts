import { BezierControlPoints, Clip, EasingType, Keyframe, KeyframeMap } from '../types/vexora';
import { clamp, generateId, lerp } from './math';

export interface EasingDefinition {
  id: EasingType;
  label: string;
  shortDesc: string;
  tooltip: string;
}

export const EASING_DEFINITIONS: EasingDefinition[] = [
  {
    id: 'linear',
    label: 'Linear',
    shortDesc: 'Constant even speed',
    tooltip: 'Moves smoothly from start to finish at a constant speed with no acceleration or deceleration.',
  },
  {
    id: 'ease-in',
    label: 'Ease In',
    shortDesc: 'Starts slow, speeds up',
    tooltip: 'Begins gently from rest and accelerates toward the next keyframe.',
  },
  {
    id: 'ease-out',
    label: 'Ease Out',
    shortDesc: 'Starts fast, lands softly',
    tooltip: 'Moves quickly at the start and smoothly decelerates into a gentle landing.',
  },
  {
    id: 'ease-in-out',
    label: 'Ease In & Out',
    shortDesc: 'Smooth S-curve flow',
    tooltip: 'Accelerates out of the first keyframe and decelerates smoothly into the next keyframe.',
  },
  {
    id: 'bezier',
    label: 'Bezier Curve',
    shortDesc: 'Custom tangent handles',
    tooltip: 'Drag Bezier handles in the Graph Editor for custom snappy or elastic timing.',
  },
  {
    id: 'hold',
    label: 'Hold',
    shortDesc: 'Instant step snap',
    tooltip: 'Keeps the current value unchanged until the playhead reaches the next keyframe, then snaps.',
  },
];

export interface AnimationPresetDef {
  id: string;
  name: string;
  category: 'Basic' | 'Slide' | 'Dynamic' | 'Motion';
  description: string;
}

export const KEYFRAME_PRESETS: AnimationPresetDef[] = [
  { id: 'fade-in', name: 'Fade In', category: 'Basic', description: 'Smoothly fades layer opacity from 0% to 100%.' },
  { id: 'fade-out', name: 'Fade Out', category: 'Basic', description: 'Fades layer opacity down cleanly to 0% before ending.' },
  { id: 'slide-left', name: 'Slide Left', category: 'Slide', description: 'Enters smoothly from the right moving left into center.' },
  { id: 'slide-right', name: 'Slide Right', category: 'Slide', description: 'Enters smoothly from the left moving right into center.' },
  { id: 'slide-up', name: 'Slide Up', category: 'Slide', description: 'Rises upward cleanly into frame with ease-out motion.' },
  { id: 'slide-down', name: 'Slide Down', category: 'Slide', description: 'Drops into frame from above with smooth deceleration.' },
  { id: 'zoom-in', name: 'Zoom In', category: 'Motion', description: 'Smoothly enlarges from 65% scale up to full frame.' },
  { id: 'zoom-out', name: 'Zoom Out', category: 'Motion', description: 'Pulls back cleanly from 140% scale down to 100%.' },
  { id: 'rotate-in', name: 'Rotate In', category: 'Motion', description: 'Spins gently from -35° into crisp horizontal alignment.' },
  { id: 'bounce', name: 'Bounce', category: 'Dynamic', description: 'Vertical multi-bounce drop landing energetically in frame.' },
  { id: 'pop', name: 'Pop', category: 'Dynamic', description: 'Quick scale overshoot pop from 20% to 114% and back to 100%.' },
  { id: 'shake', name: 'Shake', category: 'Dynamic', description: 'Rapid alternating positional burst keyframes for impact.' },
  { id: 'pulse', name: 'Pulse', category: 'Dynamic', description: 'Rhythmic heartbeat scale swell and return.' },
  { id: 'smooth-movement', name: 'Smooth Movement', category: 'Motion', description: 'Gentle cinematic horizontal drift across duration.' },
  { id: 'elastic', name: 'Elastic', category: 'Dynamic', description: 'Spring-like scale oscillation settling cleanly to rest.' },
  { id: 'overshoot', name: 'Overshoot', category: 'Dynamic', description: 'Pushes past the target X/scale slightly before settling back.' },
];

export const KEYFRAME_PROP_LABELS: Record<string, string> = {
  'transform.x': 'Position X',
  'transform.y': 'Position Y',
  'transform.scaleX': 'Scale X',
  'transform.scaleY': 'Scale Y',
  'transform.rotation': 'Rotation',
  'transform.opacity': 'Opacity',
  'transform.anchorX': 'Anchor Point X',
  'transform.anchorY': 'Anchor Point Y',
  'transform.skewX': 'Skew X',
  'transform.skewY': 'Skew Y',
  'transform.cropLeft': 'Crop Left',
  'transform.cropRight': 'Crop Right',
  'transform.cropTop': 'Crop Top',
  'transform.cropBottom': 'Crop Bottom',
  blendStrength: 'Blend Strength',
  'audio.volume': 'Audio Volume',
  'audio.pan': 'Stereo Pan',
  'adjust.exposure': 'Exposure',
  'adjust.brightness': 'Brightness',
  'adjust.contrast': 'Contrast',
  'adjust.saturation': 'Saturation',
  'adjust.temperature': 'Temperature',
  'adjust.tint': 'Tint',
  'adjust.highlights': 'Highlights',
  'adjust.shadows': 'Shadows',
  'mask.x': 'Mask X',
  'mask.y': 'Mask Y',
  'mask.scaleX': 'Mask Scale X',
  'mask.scaleY': 'Mask Scale Y',
  'mask.rotation': 'Mask Rotation',
  'mask.feather': 'Mask Feather',
  'mask.expansion': 'Mask Expansion',
  'mask.opacity': 'Mask Opacity',
  'transform3d.rotateX': '3D Rotate X',
  'transform3d.rotateY': '3D Rotate Y',
  'transform3d.rotateZ': '3D Rotate Z',
  'transform3d.positionZ': '3D Depth Z',
};

export function getKeyframePropertyLabel(key: string): string {
  if (KEYFRAME_PROP_LABELS[key]) return KEYFRAME_PROP_LABELS[key];
  if (key.startsWith('effect.')) {
    const parts = key.split('.');
    return `FX: ${parts[parts.length - 1] || key}`;
  }
  return key;
}

export function solveCubicBezier(t: number, p1x: number, p1y: number, p2x: number, p2y: number): number {
  const x = clamp(t, 0, 1);
  if (x <= 0) return 0;
  if (x >= 1) return 1;

  const sampleCurveX = (u: number) =>
    ((1 - 3 * p2x + 3 * p1x) * u * u * u) +
    ((3 * p2x - 6 * p1x) * u * u) +
    (3 * p1x * u);

  const sampleCurveY = (u: number) =>
    ((1 - 3 * p2y + 3 * p1y) * u * u * u) +
    ((3 * p2y - 6 * p1y) * u * u) +
    (3 * p1y * u);

  const sampleCurveDerivativeX = (u: number) =>
    (3 * (1 - 3 * p2x + 3 * p1x) * u * u) +
    (2 * (3 * p2x - 6 * p1x) * u) +
    (3 * p1x);

  let u = x;
  for (let i = 0; i < 8; i++) {
    const err = sampleCurveX(u) - x;
    if (Math.abs(err) < 1e-5) break;
    const d = sampleCurveDerivativeX(u);
    if (Math.abs(d) < 1e-6) break;
    u -= err / d;
  }
  u = clamp(u, 0, 1);
  return sampleCurveY(u);
}

export function defaultBezierForEasing(easing: EasingType): BezierControlPoints {
  switch (easing) {
    case 'linear':
      return { x1: 0, y1: 0, x2: 1, y2: 1 };
    case 'ease-in':
      return { x1: 0.42, y1: 0, x2: 1, y2: 1 };
    case 'ease-out':
      return { x1: 0, y1: 0, x2: 0.58, y2: 1 };
    case 'ease-in-out':
    case 'bezier':
    default:
      return { x1: 0.42, y1: 0, x2: 0.58, y2: 1 };
  }
}

export function applyEasing(t: number, easing: EasingType, bezier?: BezierControlPoints): number {
  const x = clamp(t, 0, 1);
  switch (easing) {
    case 'hold':
      return x >= 1 ? 1 : 0;
    case 'linear':
      return x;
    case 'ease-in':
      return x * x * x;
    case 'ease-out':
      return 1 - Math.pow(1 - x, 3);
    case 'ease-in-out':
      return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    case 'bezier': {
      const bp = bezier || { x1: 0.42, y1: 0, x2: 0.58, y2: 1 };
      return solveCubicBezier(x, bp.x1, bp.y1, bp.x2, bp.y2);
    }
    default:
      return x;
  }
}

export function evaluateKeyframes(
  keyframes: Keyframe[] | undefined,
  localTime: number,
  fallbackValue: number
): number {
  if (!keyframes || keyframes.length === 0) return fallbackValue;
  if (keyframes.length === 1) return keyframes[0].value;

  let isSorted = true;
  for (let i = 1; i < keyframes.length; i++) {
    if (keyframes[i].time < keyframes[i - 1].time) {
      isSorted = false;
      break;
    }
  }
  const sorted = isSorted ? keyframes : [...keyframes].sort((a, b) => a.time - b.time);

  if (localTime <= sorted[0].time) return sorted[0].value;
  if (localTime >= sorted[sorted.length - 1].time) return sorted[sorted.length - 1].value;

  for (let i = 0; i < sorted.length - 1; i++) {
    const k0 = sorted[i];
    const k1 = sorted[i + 1];
    if (localTime >= k0.time && localTime <= k1.time) {
      if (k0.easing === 'hold') {
        return localTime >= k1.time ? k1.value : k0.value;
      }
      const span = k1.time - k0.time;
      if (span <= 1e-6) return k1.value;
      const rawT = (localTime - k0.time) / span;
      const easedT = applyEasing(rawT, k0.easing, k0.bezier);
      return lerp(k0.value, k1.value, easedT);
    }
  }
  return fallbackValue;
}

export function getAnimatedNumber(
  keyframes: KeyframeMap | undefined,
  propertyKey: string,
  localTime: number,
  baseValue: number
): number {
  if (!keyframes) return baseValue;
  return evaluateKeyframes(keyframes[propertyKey], localTime, baseValue);
}

export function upsertKeyframe(
  keyframes: KeyframeMap,
  propertyKey: string,
  kf: Keyframe
): KeyframeMap {
  const existing = [...(keyframes[propertyKey] || [])];
  const idx = existing.findIndex((item) => Math.abs(item.time - kf.time) < 0.02);
  if (idx >= 0) {
    existing[idx] = { ...existing[idx], ...kf, id: existing[idx].id };
  } else {
    existing.push(kf);
  }
  existing.sort((a, b) => a.time - b.time);
  return {
    ...keyframes,
    [propertyKey]: existing,
  };
}

export function removeKeyframe(
  keyframes: KeyframeMap,
  propertyKey: string,
  keyframeId: string
): KeyframeMap {
  const existing = (keyframes[propertyKey] || []).filter((k) => k.id !== keyframeId);
  const next = { ...keyframes };
  if (existing.length === 0) {
    delete next[propertyKey];
  } else {
    next[propertyKey] = existing;
  }
  return next;
}

export function buildAnimationPresetKeyframes(presetId: string, clip: Clip): KeyframeMap {
  const dur = Math.max(0.4, clip.duration);
  const intro = Math.min(0.85, dur * 0.45);
  const baseX = clip.transform.x || 0;
  const baseY = clip.transform.y || 0;
  const baseSx = clip.transform.scaleX || 1;
  const baseRot = clip.transform.rotation || 0;
  const baseOp = clip.transform.opacity ?? 1;

  const mk = (time: number, value: number, easing: EasingType = 'ease-out', bezier?: BezierControlPoints): Keyframe => ({
    id: generateId('kf'),
    time: clamp(Number(time.toFixed(3)), 0, dur),
    value,
    easing,
    bezier,
  });

  switch (presetId) {
    case 'fade-in':
      return { 'transform.opacity': [mk(0, 0, 'ease-out'), mk(intro, baseOp, 'linear')] };
    case 'fade-out':
      return {
        'transform.opacity': [mk(Math.max(0, dur - intro), baseOp, 'ease-in'), mk(dur, 0, 'linear')],
      };
    case 'slide-left':
      return {
        'transform.x': [mk(0, baseX + 540, 'ease-out'), mk(intro, baseX, 'linear')],
        'transform.opacity': [mk(0, 0, 'ease-out'), mk(intro * 0.4, baseOp, 'linear')],
      };
    case 'slide-right':
      return {
        'transform.x': [mk(0, baseX - 540, 'ease-out'), mk(intro, baseX, 'linear')],
        'transform.opacity': [mk(0, 0, 'ease-out'), mk(intro * 0.4, baseOp, 'linear')],
      };
    case 'slide-up':
      return {
        'transform.y': [mk(0, baseY + 380, 'ease-out'), mk(intro, baseY, 'linear')],
        'transform.opacity': [mk(0, 0, 'ease-out'), mk(intro * 0.4, baseOp, 'linear')],
      };
    case 'slide-down':
      return {
        'transform.y': [mk(0, baseY - 380, 'ease-out'), mk(intro, baseY, 'linear')],
        'transform.opacity': [mk(0, 0, 'ease-out'), mk(intro * 0.4, baseOp, 'linear')],
      };
    case 'zoom-in':
      return {
        'transform.scaleX': [mk(0, baseSx * 0.65, 'ease-in-out'), mk(dur, baseSx * 1.12, 'linear')],
      };
    case 'zoom-out':
      return {
        'transform.scaleX': [mk(0, baseSx * 1.38, 'ease-out'), mk(dur, baseSx, 'linear')],
      };
    case 'rotate-in':
      return {
        'transform.rotation': [mk(0, baseRot - 35, 'ease-out'), mk(intro, baseRot, 'linear')],
        'transform.scaleX': [mk(0, baseSx * 0.8, 'ease-out'), mk(intro, baseSx, 'linear')],
      };
    case 'bounce':
      return {
        'transform.y': [
          mk(0, baseY - 260, 'ease-in'),
          mk(intro * 0.45, baseY + 12, 'ease-out'),
          mk(intro * 0.68, baseY - 68, 'ease-in'),
          mk(intro * 0.85, baseY + 4, 'ease-out'),
          mk(intro, baseY, 'linear'),
        ],
      };
    case 'pop':
      return {
        'transform.scaleX': [
          mk(0, baseSx * 0.2, 'ease-out'),
          mk(intro * 0.65, baseSx * 1.15, 'ease-in-out'),
          mk(intro, baseSx, 'linear'),
        ],
        'transform.opacity': [mk(0, 0, 'ease-out'), mk(intro * 0.25, baseOp, 'linear')],
      };
    case 'shake':
      return {
        'transform.x': [
          mk(0, baseX, 'linear'),
          mk(0.08, baseX - 28, 'linear'),
          mk(0.16, baseX + 26, 'linear'),
          mk(0.24, baseX - 18, 'linear'),
          mk(0.32, baseX + 12, 'linear'),
          mk(0.42, baseX, 'linear'),
        ],
      };
    case 'pulse':
      return {
        'transform.scaleX': [
          mk(0, baseSx, 'ease-out'),
          mk(dur * 0.25, baseSx * 1.1, 'ease-in-out'),
          mk(dur * 0.5, baseSx, 'ease-out'),
          mk(dur * 0.75, baseSx * 1.1, 'ease-in-out'),
          mk(dur, baseSx, 'linear'),
        ],
      };
    case 'smooth-movement':
      return {
        'transform.x': [mk(0, baseX - 70, 'ease-in-out'), mk(dur, baseX + 70, 'linear')],
      };
    case 'elastic':
      return {
        'transform.scaleX': [
          mk(0, baseSx * 0.4, 'bezier', { x1: 0.2, y1: 1.35, x2: 0.4, y2: 1 }),
          mk(intro * 0.55, baseSx * 1.16, 'ease-in-out'),
          mk(intro * 0.8, baseSx * 0.94, 'ease-in-out'),
          mk(intro, baseSx, 'linear'),
        ],
      };
    case 'overshoot':
      return {
        'transform.x': [
          mk(0, baseX - 320, 'bezier', { x1: 0.22, y1: 1.28, x2: 0.36, y2: 1 }),
          mk(intro * 0.72, baseX + 28, 'ease-in-out'),
          mk(intro, baseX, 'linear'),
        ],
        'transform.scaleX': [
          mk(0, baseSx * 0.82, 'ease-out'),
          mk(intro * 0.72, baseSx * 1.07, 'ease-in-out'),
          mk(intro, baseSx, 'linear'),
        ],
      };
    default:
      return {};
  }
}

