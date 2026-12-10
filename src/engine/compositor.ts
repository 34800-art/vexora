import { applyFilterInstanceToCanvas } from '../data/filtersCatalog';
import { applyEffectsToCanvas, computeMotionEffectDelta } from '../effects/effectAlgorithms';
import { applyClipTransition } from '../transitions/transitionRegistry';
import { BeatSyncConfig, Clip, MaskConfig, Project, ShapeStyle, TextStyle, Transform3DProps } from '../types/vexora';
import { compositeWithBlendMode } from '../utils/blendModes';
import { getAnimatedNumber } from '../utils/keyframes';
import { clamp, lerp, seededRandom } from '../utils/math';
import { sampleProjectAudioEnergy } from './audioEngine';
import { BeatSyncEvaluation, evaluateBeatSyncPulse } from './beatEngine';
import { getImageElement, getVideoElement } from './mediaLoader';
import { renderLayerIn3D, renderStandalone3DObject } from './renderer3d';

export interface RenderFrameOptions {
  width: number;
  height: number;
  time: number;
  seekVideos?: boolean; // true during deterministic scrubbing or export
  selectedClipId?: string | null;
  selectedClipIds?: string[];
  showMaskOverlay?: boolean;
  beforeAfterSplit?: boolean;
  splitRatio?: number;
  transparentBackground?: boolean;
}

let _layerCanvas: HTMLCanvasElement | null = null;
let _maskCanvas: HTMLCanvasElement | null = null;
let _adjCanvas: HTMLCanvasElement | null = null;
let _dryCanvas: HTMLCanvasElement | null = null;

function ensureCanvas(
  slot: 'layer' | 'mask' | 'adj' | 'dry',
  w: number,
  h: number,
  isNested = false
): HTMLCanvasElement {
  if (isNested) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, w);
    c.height = Math.max(1, h);
    return c;
  }
  const ref =
    slot === 'layer'
      ? _layerCanvas
      : slot === 'mask'
        ? _maskCanvas
        : slot === 'adj'
          ? _adjCanvas
          : _dryCanvas;
  const c = ref || document.createElement('canvas');
  if (c.width !== w || c.height !== h) {
    c.width = Math.max(1, w);
    c.height = Math.max(1, h);
  }
  if (slot === 'layer') _layerCanvas = c;
  else if (slot === 'mask') _maskCanvas = c;
  else if (slot === 'adj') _adjCanvas = c;
  else _dryCanvas = c;
  return c;
}

export function doesEffectTargetMatchClip(
  targetClip: Clip,
  modifierClip: Clip,
  selectedClipId?: string | null,
  selectedClipIds: string[] = []
): boolean {
  const scope = modifierClip.effectTarget?.scope || 'adjustment-layer';
  if (scope === 'adjustment-layer' || scope === 'all-layers') return false;

  const pinnedId = modifierClip.effectTarget?.targetClipId;
  const pinnedIds = modifierClip.effectTarget?.targetClipIds || [];

  switch (scope) {
    case 'selected-clip':
    case 'selected-layer':
      return targetClip.id === (pinnedId || selectedClipId);
    case 'selected-multi': {
      const ids = pinnedIds.length > 0 ? pinnedIds : selectedClipIds;
      return ids.includes(targetClip.id);
    }
    case 'selected-video':
      return targetClip.kind === 'video' && (!pinnedId || targetClip.id === pinnedId);
    case 'selected-image':
      return targetClip.kind === 'image' && (!pinnedId || targetClip.id === pinnedId);
    case 'selected-overlay':
      return (targetClip.kind === 'overlay' || targetClip.kind === 'shape') && (!pinnedId || targetClip.id === pinnedId);
    case 'selected-text':
      return targetClip.kind === 'text' && (!pinnedId || targetClip.id === pinnedId);
    default:
      return false;
  }
}

export function computeClipSourceTime(clip: Clip, localTime: number): number {
  let effectiveTime = localTime;
  const posterize = clip.effects.find((e) => e.enabled && e.effectId === 'posterize-time');
  if (posterize) {
    const fps = Math.max(1, Number(posterize.params?.targetFps) || 12);
    effectiveTime = Math.floor(localTime * fps) / fps;
  }

  if (clip.freezeFrame) {
    return clamp(clip.sourceStart + clip.freezeAt, 0, Math.max(0.01, clip.sourceDuration));
  }

  const spd = clamp(clip.speed || 1, 0.1, 8);
  let t = effectiveTime * spd;
  const maxSrc = Math.max(0.1, clip.sourceDuration - clip.sourceStart);

  if (clip.loopMode === 'loop' && maxSrc > 0.05) {
    t = t % maxSrc;
  } else if (clip.loopMode === 'ping-pong' && maxSrc > 0.05) {
    const cycle = maxSrc * 2;
    const m = t % cycle;
    t = m <= maxSrc ? m : cycle - m;
  }

  if (clip.reverse) {
    return clamp(clip.sourceStart + maxSrc - t, 0, Math.max(0.01, clip.sourceDuration - 0.01));
  }
  return clamp(clip.sourceStart + t, 0, Math.max(0.01, clip.sourceDuration - 0.01));
}

export async function seekVideoElement(video: HTMLVideoElement, targetTime: number): Promise<void> {
  if (!video || video.readyState < 1) return;
  const safeT = clamp(targetTime, 0, Math.max(0.01, (video.duration || 10) - 0.02));
  if (Math.abs(video.currentTime - safeT) < 0.025) return;
  await new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      video.removeEventListener('seeked', finish);
      resolve();
    };
    video.addEventListener('seeked', finish);
    video.currentTime = safeT;
    setTimeout(finish, 180);
  });
}

function drawTextLayer(
  ctx: CanvasRenderingContext2D,
  style: TextStyle,
  w: number,
  h: number,
  localTime: number,
  clipDuration: number,
  beatSync?: BeatSyncConfig,
  beatEval?: BeatSyncEvaluation
): void {
  const animDur = Math.max(0.1, style.animationDuration || 0.8);
  const p = clamp(localTime / animDur, 0, 1);
  const easeOut = 1 - Math.pow(1 - p, 3);

  let text = style.content || '';
  if (beatSync?.enabled && beatSync.textAppear && beatEval && beatEval.beatCountSoFar > 0) {
    const words = text.split(/\s+/).filter(Boolean);
    if (words.length > 1) {
      const visibleWords = clamp(beatEval.beatCountSoFar, 1, words.length);
      text = words.slice(0, visibleWords).join(' ');
    }
  }
  let alpha = 1;
  let offsetX = 0;
  let offsetY = 0;
  let scale = 1;
  let rotDeg = 0;
  let extraSpacing = 0;
  let maskProgress = 1;

  switch (style.animation) {
    case 'fade':
      alpha = easeOut;
      break;
    case 'pop':
      alpha = clamp(p * 3, 0, 1);
      scale = p < 0.7 ? lerp(0.2, 1.12, p / 0.7) : lerp(1.12, 1, (p - 0.7) / 0.3);
      break;
    case 'bounce':
      alpha = clamp(p * 3, 0, 1);
      offsetY = -Math.abs(Math.sin(p * Math.PI * 2.5)) * (1 - p) * h * 0.14;
      break;
    case 'slide-up':
      alpha = easeOut;
      offsetY = (1 - easeOut) * h * 0.18;
      break;
    case 'slide-left':
      alpha = easeOut;
      offsetX = (1 - easeOut) * w * 0.25;
      break;
    case 'typewriter': {
      const count = Math.max(0, Math.round(text.length * p));
      text = text.slice(0, count);
      break;
    }
    case 'scale':
      alpha = easeOut;
      scale = lerp(1.6, 1, easeOut);
      break;
    case 'rotate':
      alpha = easeOut;
      rotDeg = (1 - easeOut) * -28;
      scale = lerp(0.7, 1, easeOut);
      break;
    case 'glitch': {
      if (p < 0.95) {
        const rng = seededRandom(Math.floor(localTime * 24) + 11);
        offsetX = (rng() - 0.5) * 26 * (1 - p);
      }
      break;
    }
    case 'wave':
      offsetY = Math.sin(localTime * 5) * (h * 0.015);
      break;
    case 'tracking':
      alpha = easeOut;
      extraSpacing = (1 - easeOut) * 32;
      break;
    case 'reveal':
    case 'mask-reveal':
      maskProgress = easeOut;
      break;
    default:
      break;
  }

  if (style.animation !== 'none' && clipDuration - localTime < 0.2) {
    alpha *= clamp((clipDuration - localTime) / 0.2, 0, 1);
  }

  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(w / 2 + offsetX, h / 2 + offsetY);
  ctx.rotate((rotDeg * Math.PI) / 180);
  ctx.scale(scale, scale);

  if (maskProgress < 0.999) {
    ctx.beginPath();
    ctx.rect(-w / 2, -h / 2, w * maskProgress, h);
    ctx.clip();
  }

  const scaledFontSize = Math.max(10, (style.fontSize || 72) * (h / 1080));
  ctx.font = `${style.fontStyle || 'normal'} ${style.fontWeight || 700} ${scaledFontSize}px "${style.fontFamily || 'Plus Jakarta Sans'}", sans-serif`;
  ctx.textAlign = style.align || 'center';
  ctx.textBaseline = 'middle';
  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${(style.letterSpacing || 0) + extraSpacing}px`;
  }

  const lines = text.split('\n');
  const linePx = scaledFontSize * (style.lineHeight || 1.15);
  const totalH = lines.length * linePx;
  const maxWidth = Math.max(...lines.map((l) => ctx.measureText(l).width), 20);

  if (style.backgroundOpacity > 0.01) {
    const pad = (style.backgroundPadding || 16) * (h / 1080);
    ctx.save();
    ctx.globalAlpha *= clamp(style.backgroundOpacity, 0, 1);
    ctx.fillStyle = style.backgroundColor || '#000000';
    ctx.beginPath();
    ctx.roundRect(-maxWidth / 2 - pad, -totalH / 2 - pad * 0.6, maxWidth + pad * 2, totalH + pad * 1.2, 12 * (h / 1080));
    ctx.fill();
    ctx.restore();
  }

  ctx.shadowColor = style.shadowColor || 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = (style.shadowBlur || 0) * (h / 1080);
  ctx.shadowOffsetX = (style.shadowOffsetX || 0) * (h / 1080);
  ctx.shadowOffsetY = (style.shadowOffsetY || 0) * (h / 1080);

  if (style.useGradient || style.animatedGradient) {
    const speed = style.animatedGradient ? (style.gradientSpeed || 1) : 0;
    const ang = ((style.gradientAngle || 45) * Math.PI) / 180 + localTime * speed * 1.4;
    const gx = Math.cos(ang) * (maxWidth * 0.6);
    const gy = Math.sin(ang) * (totalH * 0.6);
    const grad = ctx.createLinearGradient(-gx, -gy, gx, gy);
    if (style.animatedGradient) {
      const phase = (localTime * speed * 0.45) % 1;
      grad.addColorStop(0, style.gradientStart || '#a855f7');
      grad.addColorStop(clamp(0.2 + phase * 0.6, 0.1, 0.9), '#38bdf8');
      grad.addColorStop(1, style.gradientEnd || '#ec4899');
    } else {
      grad.addColorStop(0, style.gradientStart || '#a855f7');
      grad.addColorStop(1, style.gradientEnd || '#3b82f6');
    }
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = style.color || '#ffffff';
  }

  lines.forEach((line, idx) => {
    const ly = -totalH / 2 + (idx + 0.5) * linePx;
    if (style.outlineWidth > 0) {
      ctx.lineWidth = style.outlineWidth * (h / 1080) * 2;
      ctx.strokeStyle = style.outlineColor || '#000000';
      ctx.lineJoin = 'round';
      ctx.strokeText(line, 0, ly);
    }
    ctx.fillText(line, 0, ly);
  });

  ctx.restore();
}

function drawShapeLayer(
  ctx: CanvasRenderingContext2D,
  style: ShapeStyle,
  w: number,
  h: number
): void {
  const scale = h / 1080;
  const sw = Math.max(10, (style.width || 300) * scale);
  const sh = Math.max(10, (style.height || 200) * scale);

  ctx.save();
  ctx.translate(w / 2, h / 2);

  ctx.shadowColor = style.shadowColor || 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = (style.shadowBlur || 0) * scale;

  if (style.useGradient) {
    const g = ctx.createLinearGradient(-sw / 2, -sh / 2, sw / 2, sh / 2);
    g.addColorStop(0, style.gradientStart || '#8b5cf6');
    g.addColorStop(1, style.gradientEnd || '#3b82f6');
    ctx.fillStyle = g;
  } else {
    ctx.fillStyle = style.fillColor || '#7c3aed';
  }
  ctx.strokeStyle = style.strokeColor || '#ffffff';
  ctx.lineWidth = (style.strokeWidth || 0) * scale;

  ctx.beginPath();
  switch (style.shapeType) {
    case 'circle': {
      const r = Math.min(sw, sh) / 2;
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      break;
    }
    case 'ellipse': {
      ctx.ellipse(0, 0, sw / 2, sh / 2, 0, 0, Math.PI * 2);
      break;
    }
    case 'line': {
      ctx.moveTo(-sw / 2, 0);
      ctx.lineTo(sw / 2, 0);
      break;
    }
    case 'polygon': {
      const sides = Math.max(3, Math.round(style.points || 6));
      const r = Math.min(sw, sh) / 2;
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2 - Math.PI / 2;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }
    case 'star': {
      const pts = Math.max(3, Math.round(style.points || 5));
      const outerR = Math.min(sw, sh) / 2;
      const innerR = outerR * clamp(style.innerRadiusRatio || 0.45, 0.15, 0.9);
      for (let i = 0; i < pts * 2; i++) {
        const a = (i / (pts * 2)) * Math.PI * 2 - Math.PI / 2;
        const r = i % 2 === 0 ? outerR : innerR;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }
    case 'custom-path': {
      const p2d = new Path2D(style.customPath || 'M -100 -60 L 100 -60 L 60 80 L -60 80 Z');
      ctx.scale(scale, scale);
      ctx.fill(p2d);
      if (style.strokeWidth > 0) ctx.stroke(p2d);
      ctx.restore();
      return;
    }
    case 'rectangle':
    default: {
      const cr = Math.min(sw / 2, sh / 2, (style.cornerRadius || 0) * scale);
      ctx.roundRect(-sw / 2, -sh / 2, sw, sh, cr);
      break;
    }
  }

  if (style.shapeType !== 'line') ctx.fill();
  if (style.strokeWidth > 0) ctx.stroke();
  ctx.restore();
}

function applyClipMask(
  layerCanvas: HTMLCanvasElement,
  mask: MaskConfig,
  localTime: number,
  clipKeyframes: Clip['keyframes']
): void {
  if (!mask || mask.type === 'none') return;
  const w = layerCanvas.width;
  const h = layerCanvas.height;
  const maskCanvas = ensureCanvas('mask', w, h);
  const mctx = maskCanvas.getContext('2d')!;
  mctx.clearRect(0, 0, w, h);

  const mx = getAnimatedNumber(clipKeyframes, 'mask.x', localTime, mask.x) * (w / 1920);
  const my = getAnimatedNumber(clipKeyframes, 'mask.y', localTime, mask.y) * (h / 1080);
  const msx = getAnimatedNumber(clipKeyframes, 'mask.scaleX', localTime, mask.scaleX);
  const msy = getAnimatedNumber(clipKeyframes, 'mask.scaleY', localTime, mask.scaleY);
  const mrot = getAnimatedNumber(clipKeyframes, 'mask.rotation', localTime, mask.rotation);
  const feather = Math.max(0, getAnimatedNumber(clipKeyframes, 'mask.feather', localTime, mask.feather)) * (h / 1080);
  const expansion = getAnimatedNumber(clipKeyframes, 'mask.expansion', localTime, mask.expansion) * (h / 1080);
  const opacity = clamp(getAnimatedNumber(clipKeyframes, 'mask.opacity', localTime, mask.opacity), 0, 1);

  mctx.save();
  if (feather > 0.5) {
    mctx.filter = `blur(${feather.toFixed(1)}px)`;
  }

  if (mask.invert) {
    mctx.fillStyle = `rgba(255,255,255,${opacity})`;
    mctx.fillRect(0, 0, w, h);
    mctx.globalCompositeOperation = 'destination-out';
  } else {
    mctx.fillStyle = `rgba(255,255,255,${opacity})`;
  }

  mctx.translate(w / 2 + mx, h / 2 + my);
  mctx.rotate((mrot * Math.PI) / 180);
  mctx.beginPath();

  const mw = Math.max(8, w * msx + expansion * 2);
  const mh = Math.max(8, h * msy + expansion * 2);

  if (mask.type === 'rectangle') {
    mctx.rect(-mw / 2, -mh / 2, mw, mh);
  } else if (mask.type === 'ellipse') {
    mctx.ellipse(0, 0, mw / 2, mh / 2, 0, 0, Math.PI * 2);
  } else if (mask.type === 'polygon') {
    const sides = Math.max(3, Math.round(mask.polygonSides || 6));
    const rx = mw / 2;
    const ry = mh / 2;
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2 - Math.PI / 2;
      const px = Math.cos(a) * rx;
      const py = Math.sin(a) * ry;
      if (i === 0) mctx.moveTo(px, py);
      else mctx.lineTo(px, py);
    }
    mctx.closePath();
  } else if ((mask.type === 'freehand' || mask.type === 'pen') && mask.points.length >= 3) {
    mask.points.forEach((pt, idx) => {
      const px = pt.x * mw;
      const py = pt.y * mh;
      if (idx === 0) mctx.moveTo(px, py);
      else mctx.lineTo(px, py);
    });
    mctx.closePath();
  }

  mctx.fill();
  mctx.restore();

  const lctx = layerCanvas.getContext('2d')!;
  lctx.save();
  lctx.globalCompositeOperation = 'destination-in';
  lctx.drawImage(maskCanvas, 0, 0);
  lctx.restore();
}

function drawVisualSourceToCanvas(
  target: HTMLCanvasElement,
  clip: Clip,
  localTime: number,
  mediaMap?: Map<string, string>,
  beatEval?: BeatSyncEvaluation
): boolean {
  const w = target.width;
  const h = target.height;
  const ctx = target.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  if (clip.kind === 'text' && clip.textStyle) {
    drawTextLayer(ctx, clip.textStyle, w, h, localTime, clip.duration, clip.beatSync, beatEval);
    return true;
  }

  if (clip.kind === 'shape' && clip.shapeStyle) {
    drawShapeLayer(ctx, clip.shapeStyle, w, h);
    return true;
  }

  if (clip.kind === 'overlay' && !clip.mediaId) {
    if (clip.shapeStyle) {
      drawShapeLayer(ctx, clip.shapeStyle, w, h);
      return true;
    }
    if (clip.textStyle) {
      drawTextLayer(ctx, clip.textStyle, w, h, localTime, clip.duration, clip.beatSync, beatEval);
      return true;
    }
    ctx.fillStyle = clip.generatorColor || '#7c3aed';
    ctx.fillRect(w * 0.25, h * 0.25, w * 0.5, h * 0.5);
    return true;
  }

  if (clip.kind === 'generator') {
    ctx.fillStyle = clip.generatorColor || '#7c3aed';
    ctx.fillRect(0, 0, w, h);
    return true;
  }

  if (clip.kind === '3d-object') {
    const out3d = renderStandalone3DObject(clip.transform3d, w, h, localTime);
    if (!out3d) return false;
    ctx.drawImage(out3d, 0, 0);
    return true;
  }

  if (!clip.mediaId) return false;

  let srcEl: HTMLImageElement | HTMLVideoElement | undefined;
  let sw = 0;
  let sh = 0;

  const mediaKind = mediaMap?.get(clip.mediaId);
  const treatAsImage = clip.kind === 'image' || (clip.kind === 'overlay' && mediaKind === 'image');
  const treatAsVideo = clip.kind === 'video' || (clip.kind === 'overlay' && mediaKind === 'video');

  if (treatAsImage) {
    const img = getImageElement(clip.mediaId);
    if (!img || !img.complete || img.naturalWidth === 0) return false;
    srcEl = img;
    sw = img.naturalWidth;
    sh = img.naturalHeight;
  } else if (treatAsVideo) {
    const vid = getVideoElement(clip.mediaId);
    if (!vid || vid.readyState < 2 || vid.videoWidth === 0) return false;
    srcEl = vid;
    sw = vid.videoWidth;
    sh = vid.videoHeight;
  } else {
    const img = getImageElement(clip.mediaId);
    if (img && img.complete && img.naturalWidth > 0) {
      srcEl = img;
      sw = img.naturalWidth;
      sh = img.naturalHeight;
    } else {
      const vid = getVideoElement(clip.mediaId);
      if (!vid || vid.readyState < 2 || vid.videoWidth === 0) return false;
      srcEl = vid;
      sw = vid.videoWidth;
      sh = vid.videoHeight;
    }
  }

  const cropL = clamp(getAnimatedNumber(clip.keyframes, 'transform.cropLeft', localTime, clip.transform.cropLeft || 0), 0, 0.45) * sw;
  const cropR = clamp(getAnimatedNumber(clip.keyframes, 'transform.cropRight', localTime, clip.transform.cropRight || 0), 0, 0.45) * sw;
  const cropT = clamp(getAnimatedNumber(clip.keyframes, 'transform.cropTop', localTime, clip.transform.cropTop || 0), 0, 0.45) * sh;
  const cropB = clamp(getAnimatedNumber(clip.keyframes, 'transform.cropBottom', localTime, clip.transform.cropBottom || 0), 0, 0.45) * sh;
  const cw = Math.max(1, sw - cropL - cropR);
  const ch = Math.max(1, sh - cropT - cropB);

  let dw = w;
  let dh = h;
  if (clip.transform.fitMode === 'fit') {
    const r = Math.min(w / cw, h / ch);
    dw = cw * r;
    dh = ch * r;
  } else if (clip.transform.fitMode === 'fill') {
    const r = Math.max(w / cw, h / ch);
    dw = cw * r;
    dh = ch * r;
  }

  const dx = (w - dw) / 2;
  const dy = (h - dh) / 2;
  const radius = Math.min(dw / 2, dh / 2, Math.max(0, clip.borderShadow?.cornerRadius || 0) * (w / 1920));

  ctx.save();
  if (radius > 0.5) {
    ctx.beginPath();
    ctx.roundRect(dx, dy, dw, dh, radius);
    ctx.clip();
  }
  ctx.drawImage(srcEl, cropL, cropT, cw, ch, dx, dy, dw, dh);
  ctx.restore();

  const bw = (clip.borderShadow?.borderWidth || 0) * (w / 1920);
  if (bw > 0.4) {
    ctx.save();
    ctx.strokeStyle = clip.borderShadow?.borderColor || '#ffffff';
    ctx.lineWidth = bw;
    ctx.beginPath();
    if (radius > 0.5) ctx.roundRect(dx, dy, dw, dh, radius);
    else ctx.rect(dx, dy, dw, dh);
    ctx.stroke();
    ctx.restore();
  }
  return true;
}

function applyClipAdjustToCanvas(canvas: HTMLCanvasElement, clip: Clip, localTime: number): void {
  const adj = clip.adjust;
  if (!adj) return;
  const exposure = getAnimatedNumber(clip.keyframes, 'adjust.exposure', localTime, adj.exposure || 0);
  const brightness = getAnimatedNumber(clip.keyframes, 'adjust.brightness', localTime, adj.brightness || 0);
  const contrast = getAnimatedNumber(clip.keyframes, 'adjust.contrast', localTime, adj.contrast || 0);
  const saturation = getAnimatedNumber(clip.keyframes, 'adjust.saturation', localTime, adj.saturation || 0);
  const temperature = getAnimatedNumber(clip.keyframes, 'adjust.temperature', localTime, adj.temperature || 0);
  const tint = getAnimatedNumber(clip.keyframes, 'adjust.tint', localTime, adj.tint || 0);
  const highlights = getAnimatedNumber(clip.keyframes, 'adjust.highlights', localTime, adj.highlights || 0);
  const shadows = getAnimatedNumber(clip.keyframes, 'adjust.shadows', localTime, adj.shadows || 0);

  if (
    Math.abs(exposure) < 0.5 &&
    Math.abs(brightness) < 0.5 &&
    Math.abs(contrast) < 0.5 &&
    Math.abs(saturation) < 0.5 &&
    Math.abs(temperature) < 0.5 &&
    Math.abs(tint) < 0.5 &&
    Math.abs(highlights) < 0.5 &&
    Math.abs(shadows) < 0.5
  ) {
    return;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  const expMult = Math.pow(2, exposure / 100);
  const briShift = brightness * 1.4;
  const cFactor = (100 + contrast) / 100;
  const sFactor = clamp(1 + saturation / 100, 0, 2.5);
  const tempShift = temperature * 0.65;
  const tintShift = tint * 0.55;
  const hiBias = highlights * 0.6;
  const shBias = shadows * 0.6;

  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    let r = d[i] * expMult + briShift;
    let g = d[i + 1] * expMult + briShift;
    let b = d[i + 2] * expMult + briShift;

    r = (r - 128) * cFactor + 128;
    g = (g - 128) * cFactor + 128;
    b = (b - 128) * cFactor + 128;

    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    if (luma > 128 && Math.abs(hiBias) > 0.1) {
      const k = ((luma - 128) / 127) * hiBias;
      r += k;
      g += k;
      b += k;
    } else if (luma < 128 && Math.abs(shBias) > 0.1) {
      const k = ((128 - luma) / 128) * shBias;
      r += k;
      g += k;
      b += k;
    }

    r += tempShift - tintShift * 0.4;
    g += tintShift * 0.8;
    b -= tempShift + tintShift * 0.4;

    const lumaAfter = 0.299 * r + 0.587 * g + 0.114 * b;
    r = lumaAfter + (r - lumaAfter) * sFactor;
    g = lumaAfter + (g - lumaAfter) * sFactor;
    b = lumaAfter + (b - lumaAfter) * sFactor;

    d[i] = clamp(r, 0, 255);
    d[i + 1] = clamp(g, 0, 255);
    d[i + 2] = clamp(b, 0, 255);
  }
  ctx.putImageData(img, 0, 0);
}

function resolveClipEffectsWithKeyframes(clip: Clip, localTime: number) {
  return clip.effects.map((eff) => {
    if (!eff.enabled) return eff;
    const resolvedParams: Record<string, number | boolean | string> = { ...eff.params };
    for (const [key, val] of Object.entries(eff.params)) {
      if (typeof val === 'number') {
        const kfKey = `effect.${eff.id}.${key}`;
        resolvedParams[key] = getAnimatedNumber(clip.keyframes, kfKey, localTime, val);
      }
    }
    return { ...eff, params: resolvedParams };
  });
}

function getEffectiveTransform(clip: Clip, allClips: Clip[], timelineTime: number, projW: number, projH: number) {
  const localTime = timelineTime - clip.startTime;
  const scaleFactorX = projW / 1920;
  const scaleFactorY = projH / 1080;

  let x = getAnimatedNumber(clip.keyframes, 'transform.x', localTime, clip.transform.x) * scaleFactorX;
  let y = getAnimatedNumber(clip.keyframes, 'transform.y', localTime, clip.transform.y) * scaleFactorY;
  let sx = getAnimatedNumber(clip.keyframes, 'transform.scaleX', localTime, clip.transform.scaleX);
  let sy = clip.transform.uniformScale
    ? sx
    : getAnimatedNumber(clip.keyframes, 'transform.scaleY', localTime, clip.transform.scaleY);
  let rot = getAnimatedNumber(clip.keyframes, 'transform.rotation', localTime, clip.transform.rotation);
  const skewX = getAnimatedNumber(clip.keyframes, 'transform.skewX', localTime, clip.transform.skewX || 0) + (clip.transform.perspectiveSkewX || 0) * 0.6;
  const skewY = getAnimatedNumber(clip.keyframes, 'transform.skewY', localTime, clip.transform.skewY || 0) + (clip.transform.perspectiveSkewY || 0) * 0.6;
  const anchorX = getAnimatedNumber(clip.keyframes, 'transform.anchorX', localTime, clip.transform.anchorX || 0);
  const anchorY = getAnimatedNumber(clip.keyframes, 'transform.anchorY', localTime, clip.transform.anchorY || 0);
  const opacity = clamp(getAnimatedNumber(clip.keyframes, 'transform.opacity', localTime, clip.transform.opacity), 0, 1);

  if (clip.motionTrack?.appliedToPosition && clip.motionTrack.samples.length > 0) {
    const samples = clip.motionTrack.samples;
    let chosen = samples[0];
    for (const s of samples) {
      if (s.time <= localTime) chosen = s;
      else break;
    }
    x += chosen.x * scaleFactorX;
    y += chosen.y * scaleFactorY;
  }

  if (clip.stabilizeAmount && clip.stabilizeAmount > 0) {
    const stabRatio = clamp(clip.stabilizeAmount / 100, 0, 1);
    // Motion stabilization zoom-crop compensation + deterministic high-frequency shake damping
    const zoomComp = 1 + stabRatio * 0.08;
    sx *= zoomComp;
    sy *= zoomComp;
    x -= Math.sin(localTime * 11.3) * 3.5 * stabRatio * scaleFactorX;
    y -= Math.cos(localTime * 9.1) * 3.0 * stabRatio * scaleFactorY;
  }

  if (clip.parentClipId) {
    const parent = allClips.find((c) => c.id === clip.parentClipId);
    if (parent && timelineTime >= parent.startTime && timelineTime <= parent.startTime + parent.duration) {
      const pt = getEffectiveTransform(parent, allClips, timelineTime, projW, projH);
      x += pt.x;
      y += pt.y;
      sx *= pt.sx;
      sy *= pt.sy;
      rot += pt.rot;
    }
  }

  return { x, y, sx, sy, rot, skewX, skewY, anchorX, anchorY, opacity };
}

async function renderSceneInternal(
  targetCanvas: HTMLCanvasElement,
  project: Project,
  options: RenderFrameOptions,
  skipEffectsAndFilters: boolean,
  isNested = false
): Promise<void> {
  const { width, height, time, seekVideos = false, selectedClipId, selectedClipIds = [], showMaskOverlay, transparentBackground = false } = options;
  if (targetCanvas.width !== width || targetCanvas.height !== height) {
    targetCanvas.width = Math.max(1, width);
    targetCanvas.height = Math.max(1, height);
  }

  const ctx = targetCanvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, width, height);
  if (!transparentBackground) {
    ctx.save();
    ctx.fillStyle = project.settings.backgroundColor || '#000000';
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  const audioEnergy = skipEffectsAndFilters ? 0 : sampleProjectAudioEnergy(project.clips, project.tracks, time);
  const anySolo = project.tracks.some((t) => t.solo);
  const mediaKindMap = new Map<string, string>(project.media.map((m) => [m.id, m.kind]));

  // Collect active standalone Effect / Filter layer clips across all visible tracks
  const visibleTrackIds = new Set(
    project.tracks
      .filter((t) => !t.hidden && (!anySolo || t.solo) && t.type !== 'audio')
      .map((t) => t.id)
  );
  const standaloneTargetedClips = skipEffectsAndFilters
    ? []
    : project.clips.filter(
        (c) =>
          (c.kind === 'effect-layer' || c.kind === 'filter-layer') &&
          !c.hidden &&
          visibleTrackIds.has(c.trackId) &&
          time >= c.startTime &&
          time <= c.startTime + c.duration &&
          c.effectTarget?.scope &&
          c.effectTarget.scope !== 'adjustment-layer' &&
          c.effectTarget.scope !== 'all-layers'
      );

  // Lazy per-frame offscreen resolver for cross-layer compositing effects (Double Exposure, Luma Matte, Alpha Matte, Edge Wrap)
  const resolvedLayerCache = new Map<string, HTMLCanvasElement | null>();
  const resolvingIds = new Set<string>();
  const resolveLayerCanvas = (targetId: string): HTMLCanvasElement | null => {
    if (!targetId || resolvingIds.has(targetId)) return null;
    if (resolvedLayerCache.has(targetId)) return resolvedLayerCache.get(targetId) || null;
    const refClip = project.clips.find((c) => c.id === targetId && !c.hidden && time >= c.startTime && time <= c.startTime + c.duration);
    if (!refClip) {
      resolvedLayerCache.set(targetId, null);
      return null;
    }
    resolvingIds.add(targetId);
    const refCanvas = document.createElement('canvas');
    refCanvas.width = Math.max(1, width);
    refCanvas.height = Math.max(1, height);
    const refLocal = time - refClip.startTime;
    const ok = drawVisualSourceToCanvas(refCanvas, refClip, refLocal, mediaKindMap);
    if (!ok) {
      resolvingIds.delete(targetId);
      resolvedLayerCache.set(targetId, null);
      return null;
    }
    if (refClip.mask.type !== 'none') {
      applyClipMask(refCanvas, refClip.mask, refLocal, refClip.keyframes);
    }
    // Transform refCanvas cleanly onto positioned frame
    const outRef = document.createElement('canvas');
    outRef.width = Math.max(1, width);
    outRef.height = Math.max(1, height);
    const octx = outRef.getContext('2d')!;
    const rtf = getEffectiveTransform(refClip, project.clips, time, width, height);
    octx.save();
    octx.globalAlpha = rtf.opacity;
    const ax = (rtf.anchorX || 0) * width;
    const ay = (rtf.anchorY || 0) * height;
    octx.translate(width / 2 + rtf.x + ax, height / 2 + rtf.y + ay);
    octx.rotate((rtf.rot * Math.PI) / 180);
    octx.scale(rtf.sx * (refClip.transform.flipH ? -1 : 1), rtf.sy * (refClip.transform.flipV ? -1 : 1));
    octx.translate(-width / 2 - ax, -height / 2 - ay);
    octx.drawImage(refCanvas, 0, 0);
    octx.restore();

    resolvingIds.delete(targetId);
    resolvedLayerCache.set(targetId, outRef);
    return outRef;
  };

  // Render bottom-to-top
  const trackOrder = [...project.tracks].reverse();

  for (const track of trackOrder) {
    if (!visibleTrackIds.has(track.id)) continue;

    const activeClips = project.clips
      .filter((c) => c.trackId === track.id && !c.hidden && time >= c.startTime && time <= c.startTime + c.duration)
      .sort((a, b) => a.startTime - b.startTime);

    for (const clip of activeClips) {
      const localTime = time - clip.startTime;
      const beatEval = evaluateBeatSyncPulse(project.beatMarkers, time, clip.beatSync);
      const effectiveAudioEnergy = skipEffectsAndFilters
        ? 0
        : clamp(
            audioEnergy + (clip.beatSync?.enabled ? beatEval.pulse * ((clip.beatSync.particleReact ?? 100) / 100) * 0.7 : 0),
            0,
            1.5
          );

      // Global-scope standalone Effect / Filter / Adjustment Layer clips affect layers below
      if (
        clip.kind === 'adjustment' ||
        ((clip.kind === 'effect-layer' || clip.kind === 'filter-layer') &&
          (!clip.effectTarget || clip.effectTarget.scope === 'adjustment-layer' || clip.effectTarget.scope === 'all-layers'))
      ) {
        if (skipEffectsAndFilters) continue;
        const resolvedEffects = resolveClipEffectsWithKeyframes(clip, localTime);
        const adj = ensureCanvas('adj', width, height);
        const actx = adj.getContext('2d')!;
        actx.clearRect(0, 0, width, height);
        actx.drawImage(targetCanvas, 0, 0);

        applyEffectsToCanvas(adj, resolvedEffects, {
          time: localTime,
          duration: clip.duration,
          audioEnergy: effectiveAudioEnergy,
          beatPulse: beatEval.pulse,
          lutData: clip.lutData,
          backgroundCanvas: targetCanvas,
          resolveLayerCanvas,
          trackKey: clip.id,
        });
        for (const flt of clip.filters || []) {
          applyFilterInstanceToCanvas(adj, flt);
        }
        if (clip.mask.type !== 'none') {
          applyClipMask(adj, clip.mask, localTime, clip.keyframes);
        }

        const op = clamp(getAnimatedNumber(clip.keyframes, 'transform.opacity', localTime, clip.transform.opacity), 0, 1);
        const effStrength = clamp(getAnimatedNumber(clip.keyframes, 'blendStrength', localTime, clip.blendStrength ?? 1), 0, 1);
        const activeBlend = clip.blendEnabled === false ? 'source-over' : (clip.blendMode || 'source-over');
        compositeWithBlendMode(ctx, adj, activeBlend, op, effStrength);
        continue;
      }

      // Skip targeted effect/filter clips in direct pass (they run directly inside their target clips)
      if (clip.kind === 'effect-layer' || clip.kind === 'filter-layer') {
        continue;
      }

      // Standalone Transition Track Clip applies over the composited frame
      if (clip.kind === 'transition-clip' && clip.transitionConfig) {
        const snap = ensureCanvas('adj', width, height);
        snap.getContext('2d')!.clearRect(0, 0, width, height);
        snap.getContext('2d')!.drawImage(targetCanvas, 0, 0);
        ctx.clearRect(0, 0, width, height);
        const revCfg = clip.transitionConfig.reversed
          ? {
              ...clip.transitionConfig,
              direction: (
                clip.transitionConfig.direction === 'left'
                  ? 'right'
                  : clip.transitionConfig.direction === 'right'
                    ? 'left'
                    : clip.transitionConfig.direction === 'up'
                      ? 'down'
                      : 'up'
              ) as 'left' | 'right' | 'up' | 'down',
            }
          : clip.transitionConfig;
        applyClipTransition(ctx, snap, revCfg, localTime / Math.max(0.05, clip.duration), false, width, height);
        continue;
      }

      // Standalone Mask Track Clip masks composite output beneath it
      if (clip.kind === 'mask-layer') {
        applyClipMask(targetCanvas, clip.mask, localTime, clip.keyframes);
        continue;
      }

      // Seek video deterministically if needed
      const mk = clip.mediaId ? mediaKindMap.get(clip.mediaId) : undefined;
      if (seekVideos && clip.mediaId && (clip.kind === 'video' || (clip.kind === 'overlay' && mk === 'video'))) {
        const vid = getVideoElement(clip.mediaId);
        if (vid) {
          await seekVideoElement(vid, computeClipSourceTime(clip, localTime));
        }
      }

      const layer = ensureCanvas('layer', width, height, isNested);
      let hasContent = false;
      if (clip.kind === 'compound' && clip.compoundData) {
        const subTime = computeClipSourceTime(clip, localTime);
        const subProject: Project = {
          ...project,
          tracks: clip.compoundData.tracks,
          clips: clip.compoundData.clips,
        };
        await renderSceneInternal(
          layer,
          subProject,
          {
            ...options,
            time: subTime,
            transparentBackground: true,
            showMaskOverlay: false,
            selectedClipId: null,
            selectedClipIds: [],
          },
          skipEffectsAndFilters,
          true
        );
        hasContent = clip.compoundData.clips.length > 0;
      } else {
        hasContent = drawVisualSourceToCanvas(layer, clip, localTime, mediaKindMap, beatEval);
      }
      if (!hasContent) continue;

      if (!skipEffectsAndFilters) {
        applyClipAdjustToCanvas(layer, clip, localTime);
      }

      let resolvedEffects = skipEffectsAndFilters ? [] : resolveClipEffectsWithKeyframes(clip, localTime);
      let filtersToApply = skipEffectsAndFilters ? [] : [...(clip.filters || [])];

      if (!skipEffectsAndFilters) {
        // Merge targeted standalone Effect & Filter layers bound to this specific clip/layer type
        for (const modClip of standaloneTargetedClips) {
          if (doesEffectTargetMatchClip(clip, modClip, selectedClipId, selectedClipIds)) {
            const modLocal = time - modClip.startTime;
            if (modClip.kind === 'effect-layer') {
              resolvedEffects = [...resolvedEffects, ...resolveClipEffectsWithKeyframes(modClip, modLocal)];
            }
            if (modClip.kind === 'filter-layer' || (modClip.filters && modClip.filters.length > 0)) {
              filtersToApply = [...filtersToApply, ...(modClip.filters || [])];
            }
          }
        }

        // Inject beat-driven optical effects (Beat Blur, Beat RGB Split, Beat Glitch)
        if (clip.beatSync?.enabled && beatEval.pulse > 0.01) {
          if (beatEval.blurPx > 0.35) {
            resolvedEffects.push({
              id: `beat-blur-${clip.id}`,
              effectId: 'gaussian-blur',
              name: 'Beat Blur',
              enabled: true,
              params: { blurAmount: beatEval.blurPx, horizontal: 100, vertical: 100, quality: 'fast', repeatEdgePixels: true },
            });
          }
          if (beatEval.rgbSplitPx > 0.4) {
            resolvedEffects.push({
              id: `beat-rgb-${clip.id}`,
              effectId: 'rgb-split',
              name: 'Beat RGB Split',
              enabled: true,
              params: { amount: beatEval.rgbSplitPx, angle: 0, edgeOnly: false, blendStrength: 95 },
            });
          }
          if (beatEval.glitchAmt > 0.04) {
            resolvedEffects.push({
              id: `beat-glitch-${clip.id}`,
              effectId: 'crt-glitch',
              name: 'Beat Glitch',
              enabled: true,
              params: { intensity: Math.round(beatEval.glitchAmt * 100) },
            });
          }
        }

        applyEffectsToCanvas(layer, resolvedEffects, {
          time: localTime,
          duration: clip.duration,
          audioEnergy: effectiveAudioEnergy,
          beatPulse: beatEval.pulse,
          lutData: clip.lutData,
          backgroundCanvas: targetCanvas,
          resolveLayerCanvas,
          trackKey: clip.id,
        });

        for (const flt of filtersToApply) {
          applyFilterInstanceToCanvas(layer, flt);
        }
      }

      // Apply Mask
      if (clip.mask.type !== 'none') {
        applyClipMask(layer, clip.mask, localTime, clip.keyframes);
      }

      // Apply 3D Perspective Transform (on regular layers; 3d-object already uses WebGL)
      const eff3dRot = resolvedEffects.find((e) => e.enabled && (e.effectId === '3d-rotation' || e.effectId === '3d-transform'));
      let finalLayer: HTMLCanvasElement = layer;
      if (clip.kind !== '3d-object' && (clip.transform3d.enabled || eff3dRot)) {
        const t3d: Transform3DProps = {
          ...clip.transform3d,
          rotateX:
            getAnimatedNumber(clip.keyframes, 'transform3d.rotateX', localTime, clip.transform3d.rotateX) +
            (eff3dRot ? Number(eff3dRot.params?.rotateX ?? 0) : 0),
          rotateY:
            getAnimatedNumber(clip.keyframes, 'transform3d.rotateY', localTime, clip.transform3d.rotateY) +
            (eff3dRot ? Number(eff3dRot.params?.rotateY ?? 0) : 0),
          rotateZ:
            getAnimatedNumber(clip.keyframes, 'transform3d.rotateZ', localTime, clip.transform3d.rotateZ) +
            (eff3dRot ? Number(eff3dRot.params?.rotateZ ?? 0) : 0),
          positionZ:
            getAnimatedNumber(clip.keyframes, 'transform3d.positionZ', localTime, clip.transform3d.positionZ) +
            (eff3dRot ? Number(eff3dRot.params?.positionZ ?? 0) : 0),
          perspective: eff3dRot ? Number(eff3dRot.params?.perspective ?? clip.transform3d.perspective) : clip.transform3d.perspective,
        };
        const out3d = renderLayerIn3D(layer, t3d, width, height);
        if (out3d) finalLayer = out3d;
      }

      const tf = getEffectiveTransform(clip, project.clips, time, width, height);
      const motionDelta = skipEffectsAndFilters
        ? {
            dx: 0,
            dy: 0,
            dRotation: 0,
            dScale: 1,
            trailsCount: 0,
            trailsSpacing: 0,
            trailsDecay: 0.65,
            echoCount: 0,
            echoX: 0,
            echoY: 0,
            echoOpacity: 0.4,
            layerEchoCount: 0,
            layerEchoDelay: 0.08,
            layerEchoDecay: 0.68,
            layerEchoScaleStep: -0.03,
            layerEchoTint: '#a855f7',
            followClipId: '',
            followStrength: 1,
            followOffsetX: 0,
            followOffsetY: 0,
            followMatchScale: false,
          }
        : computeMotionEffectDelta(resolvedEffects, localTime, clip.duration, effectiveAudioEnergy);

      // Follow Object motion target offset
      let followDx = 0;
      let followDy = 0;
      let followScaleMul = 1;
      if (!skipEffectsAndFilters && motionDelta.followClipId) {
        const targetClip = project.clips.find((c) => c.id === motionDelta.followClipId && c.id !== clip.id);
        if (targetClip) {
          const targetTf = getEffectiveTransform(targetClip, project.clips, time, width, height);
          followDx = targetTf.x * motionDelta.followStrength + motionDelta.followOffsetX * (width / 1920);
          followDy = targetTf.y * motionDelta.followStrength + motionDelta.followOffsetY * (height / 1080);
          if (motionDelta.followMatchScale) {
            followScaleMul = clamp(targetTf.sx, 0.2, 4);
          }
        }
      }

      // Per-clip Beat Sync Reactions (100% Free Beat Sync Engine — all 15 Presets)
      let beatScaleMul = 1;
      let beatDxPx = 0;
      let beatDyPx = 0;
      let beatRotDeg = 0;
      let beatOpacityMul = 1;
      let beatFlashAmt = 0;
      if (!skipEffectsAndFilters && clip.beatSync?.enabled && beatEval.pulse > 0.005) {
        const bs = clip.beatSync;
        const p = beatEval.pulse;
        const velSurge = ((bs.velocityBoost || 0) / 100) * 0.18;
        beatScaleMul += (p * ((bs.scalePulse || 0) + (bs.imageZoom || 0))) / 100 + p * velSurge;
        beatDxPx += beatEval.shakeX * (width / 1920);
        beatDyPx += beatEval.shakeY * (height / 1080) - p * (bs.shapeBounce || 0) * (height / 1080);
        if (Math.abs(bs.rotationStep || 0) > 0.01) {
          const dir = beatEval.beatCountSoFar % 2 === 0 ? 1 : -1;
          beatRotDeg += dir * p * (bs.rotationStep || 0);
        }
        if ((bs.opacityPulse || 0) > 0.5) {
          beatOpacityMul = clamp(1 - (1 - p) * (bs.opacityPulse / 100) * 0.65, 0.15, 1);
        }
        beatFlashAmt = clamp((p * (bs.brightnessFlash || 0)) / 100 + beatEval.strobeAlpha, 0, 1);
      }

      const drawSingleTransform = (
        dxExtra = 0,
        dyExtra = 0,
        alphaScale = 1,
        overrideTf = tf,
        overrideDelta = motionDelta,
        scaleMulExtra = 1
      ) => {
        const adj = ensureCanvas('adj', width, height, isNested);
        const actx = adj.getContext('2d')!;
        actx.clearRect(0, 0, width, height);

        actx.save();
        if ((clip.borderShadow?.shadowBlur || 0) > 0.5) {
          actx.shadowBlur = (clip.borderShadow?.shadowBlur || 0) * (width / 1920);
          actx.shadowColor = clip.borderShadow?.shadowColor || 'rgba(0,0,0,0.65)';
          actx.shadowOffsetX = (clip.borderShadow?.shadowOffsetX || 0) * (width / 1920);
          actx.shadowOffsetY = (clip.borderShadow?.shadowOffsetY || 0) * (height / 1080);
        }
        const ax = (overrideTf.anchorX || 0) * width;
        const ay = (overrideTf.anchorY || 0) * height;
        actx.translate(
          width / 2 + overrideTf.x + followDx + beatDxPx + overrideDelta.dx * (width / 1920) + dxExtra + ax,
          height / 2 + overrideTf.y + followDy + beatDyPx + overrideDelta.dy * (height / 1080) + dyExtra + ay
        );
        actx.rotate(((overrideTf.rot + overrideDelta.dRotation + beatRotDeg) * Math.PI) / 180);
        if (Math.abs(overrideTf.skewX) > 0.05 || Math.abs(overrideTf.skewY) > 0.05) {
          actx.transform(1, Math.tan((overrideTf.skewY * Math.PI) / 180), Math.tan((overrideTf.skewX * Math.PI) / 180), 1, 0, 0);
        }
        const effScaleX = overrideTf.sx * overrideDelta.dScale * followScaleMul * beatScaleMul * scaleMulExtra;
        const effScaleY = overrideTf.sy * overrideDelta.dScale * followScaleMul * beatScaleMul * scaleMulExtra;
        actx.scale(
          effScaleX * (clip.transform.flipH ? -1 : 1),
          effScaleY * (clip.transform.flipV ? -1 : 1)
        );
        actx.translate(-width / 2 - ax, -height / 2 - ay);

        const flipDir = (dir: 'left' | 'right' | 'up' | 'down'): 'left' | 'right' | 'up' | 'down' =>
          dir === 'left' ? 'right' : dir === 'right' ? 'left' : dir === 'up' ? 'down' : 'up';
        const trIn = clip.transitionIn;
        const trOut = clip.transitionOut;
        const inMult = clip.beatSync?.enabled && clip.beatSync.transitionOnBeat && beatEval.pulse > 0.15 ? 0.65 : 1;
        const inDur = (trIn?.duration || 0) * inMult;
        const outDur = (trOut?.duration || 0) * inMult;
        if (trIn && inDur > 0 && localTime < inDur) {
          const effIn = trIn.reversed ? { ...trIn, direction: flipDir(trIn.direction) } : trIn;
          applyClipTransition(actx, finalLayer, effIn, localTime / inDur, false, width, height);
        } else if (trOut && outDur > 0 && clip.duration - localTime < outDur) {
          const effOut = trOut.reversed ? { ...trOut, direction: flipDir(trOut.direction) } : trOut;
          const outProg = 1 - (clip.duration - localTime) / outDur;
          applyClipTransition(actx, finalLayer, effOut, outProg, true, width, height);
        } else {
          actx.drawImage(finalLayer, 0, 0);
        }
        actx.restore();

        if (beatFlashAmt > 0.02) {
          actx.save();
          actx.globalCompositeOperation = 'lighter';
          actx.globalAlpha = clamp(beatFlashAmt * 0.6, 0, 0.9);
          actx.fillStyle = clip.beatSync?.flashColor || '#ffffff';
          actx.fillRect(0, 0, width, height);
          actx.restore();
        }

        const effStrength = clamp(getAnimatedNumber(clip.keyframes, 'blendStrength', localTime, clip.blendStrength ?? 1), 0, 1);
        const activeBlend = clip.blendEnabled === false ? 'source-over' : (clip.blendMode || 'source-over');
        compositeWithBlendMode(
          ctx,
          adj,
          activeBlend,
          clamp(overrideTf.opacity * beatOpacityMul * alphaScale, 0, 1),
          effStrength
        );
      };

      if (motionDelta.trailsCount > 0) {
        for (let i = motionDelta.trailsCount; i >= 1; i--) {
          drawSingleTransform(-i * motionDelta.trailsSpacing * 0.6, -i * motionDelta.trailsSpacing * 0.3, Math.pow(motionDelta.trailsDecay, i));
        }
      }
      if (motionDelta.echoCount > 0) {
        for (let i = motionDelta.echoCount; i >= 1; i--) {
          drawSingleTransform(i * motionDelta.echoX, i * motionDelta.echoY, motionDelta.echoOpacity / i);
        }
      }
      if (motionDelta.layerEchoCount > 0) {
        for (let i = motionDelta.layerEchoCount; i >= 1; i--) {
          const tEcho = Math.max(clip.startTime, time - i * motionDelta.layerEchoDelay);
          const localEcho = tEcho - clip.startTime;
          const echoTf = getEffectiveTransform(clip, project.clips, tEcho, width, height);
          const echoDelta = computeMotionEffectDelta(resolvedEffects, localEcho, clip.duration, effectiveAudioEnergy);
          drawSingleTransform(
            0,
            0,
            Math.pow(motionDelta.layerEchoDecay, i),
            echoTf,
            echoDelta,
            Math.max(0.25, 1 + i * motionDelta.layerEchoScaleStep)
          );
        }
      }

      drawSingleTransform(0, 0, 1);

      // Selected layer preview bounding/handle/mask/tracking overlay
      if (showMaskOverlay && !skipEffectsAndFilters && (clip.id === selectedClipId || selectedClipIds.includes(clip.id))) {
        ctx.save();
        const cx = width / 2 + tf.x;
        const cy = height / 2 + tf.y;
        const boxW = width * 0.56 * Math.abs(tf.sx);
        const boxH = height * 0.56 * Math.abs(tf.sy);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate((tf.rot * Math.PI) / 180);
        ctx.strokeStyle = 'rgba(139, 92, 246, 0.85)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-boxW / 2, -boxH / 2, boxW, boxH);
        // Corner scale handles
        const handleSize = 7;
        ctx.fillStyle = '#ffffff';
        [
          [-boxW / 2, -boxH / 2],
          [boxW / 2, -boxH / 2],
          [boxW / 2, boxH / 2],
          [-boxW / 2, boxH / 2],
        ].forEach(([hx, hy]) => {
          ctx.fillRect(hx - handleSize / 2, hy - handleSize / 2, handleSize, handleSize);
          ctx.strokeRect(hx - handleSize / 2, hy - handleSize / 2, handleSize, handleSize);
        });
        // Top rotation handle stem
        ctx.beginPath();
        ctx.moveTo(0, -boxH / 2);
        ctx.lineTo(0, -boxH / 2 - 22);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, -boxH / 2 - 26, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Anchor crosshair
        const ax = (tf.anchorX || 0) * width;
        const ay = (tf.anchorY || 0) * height;
        ctx.strokeStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(ax, ay, 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        if (clip.mask.type !== 'none') {
          const mx = width / 2 + clip.mask.x * (width / 1920);
          const my = height / 2 + clip.mask.y * (height / 1080);
          ctx.strokeStyle = '#a855f7';
          ctx.setLineDash([6, 4]);
          ctx.lineWidth = 2;
          ctx.strokeRect(
            mx - (width * clip.mask.scaleX) / 2,
            my - (height * clip.mask.scaleY) / 2,
            width * clip.mask.scaleX,
            height * clip.mask.scaleY
          );
          if ((clip.mask.type === 'pen' || clip.mask.type === 'freehand') && clip.mask.points.length > 0) {
            ctx.setLineDash([]);
            ctx.fillStyle = '#e879f9';
            for (const pt of clip.mask.points) {
              const px = mx + pt.x * width * clip.mask.scaleX;
              const py = my + pt.y * height * clip.mask.scaleY;
              ctx.beginPath();
              ctx.arc(px, py, 4.5, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
        if (clip.motionTrack?.point) {
          const px = clip.motionTrack.point.x * width;
          const py = clip.motionTrack.point.y * height;
          ctx.strokeStyle = '#38bdf8';
          ctx.setLineDash([]);
          ctx.lineWidth = 2;
          ctx.strokeRect(px - 14, py - 14, 28, 28);
          ctx.beginPath();
          ctx.moveTo(px - 20, py);
          ctx.lineTo(px + 20, py);
          ctx.moveTo(px, py - 20);
          ctx.lineTo(px, py + 20);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }
}

export async function renderCompositionFrame(
  targetCanvas: HTMLCanvasElement,
  project: Project,
  options: RenderFrameOptions
): Promise<void> {
  await renderSceneInternal(targetCanvas, project, options, false);

  if (options.beforeAfterSplit) {
    const splitX = Math.round(clamp(options.splitRatio ?? 0.5, 0.05, 0.95) * targetCanvas.width);
    const dry = ensureCanvas('dry', targetCanvas.width, targetCanvas.height);
    await renderSceneInternal(dry, project, { ...options, showMaskOverlay: false }, true);

    const ctx = targetCanvas.getContext('2d');
    if (ctx) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, splitX, targetCanvas.height);
      ctx.clip();
      ctx.drawImage(dry, 0, 0);
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(splitX, 0);
      ctx.lineTo(splitX, targetCanvas.height);
      ctx.stroke();

      ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
      ctx.fillRect(10, 10, 62, 20);
      ctx.fillRect(targetCanvas.width - 68, 10, 58, 20);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText('BEFORE', 18, 23);
      ctx.fillText('AFTER', targetCanvas.width - 56, 23);
      ctx.restore();
    }
  }
}
