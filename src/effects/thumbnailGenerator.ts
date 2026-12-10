import { EffectDefinition } from '../types/vexora';
import { createEffectDefaultParams } from './effectRegistry';
import { applyEffectsToCanvas, computeMotionEffectDelta } from './effectAlgorithms';

const thumbnailCache = new Map<string, string>();
let baseSampleCanvas: HTMLCanvasElement | null = null;

function createStudioSampleCanvas(w = 160, h = 96): HTMLCanvasElement {
  if (baseSampleCanvas && baseSampleCanvas.width === w && baseSampleCanvas.height === h) {
    return baseSampleCanvas;
  }
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  // Rich atmospheric backdrop
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#0f172a');
  bg.addColorStop(0.5, '#1e1b4b');
  bg.addColorStop(1, '#312e81');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Horizon grid & architectural blocks for blur/distortion/perspective clarity
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.lineWidth = 1;
  for (let x = 16; x < w; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 16; y < h; y += 24) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Luminous sun / specular highlight orb
  const sun = ctx.createRadialGradient(w * 0.28, h * 0.3, 2, w * 0.28, h * 0.3, 30);
  sun.addColorStop(0, '#ffffff');
  sun.addColorStop(0.35, '#fbbf24');
  sun.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, w, h);

  // Foreground geometric prism + high-contrast portrait/subject silhouette
  ctx.fillStyle = '#09090b';
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, h * 0.68);
  ctx.lineTo(w * 0.32, h * 0.56);
  ctx.lineTo(w * 0.62, h * 0.72);
  ctx.lineTo(w, h * 0.52);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // Sharp neon prism diamond subject in center-right
  ctx.save();
  ctx.translate(w * 0.64, h * 0.44);
  const prism = ctx.createLinearGradient(-22, -22, 22, 22);
  prism.addColorStop(0, '#f43f5e');
  prism.addColorStop(0.5, '#a855f7');
  prism.addColorStop(1, '#38bdf8');
  ctx.fillStyle = prism;
  ctx.beginPath();
  ctx.moveTo(0, -24);
  ctx.lineTo(24, 0);
  ctx.lineTo(0, 24);
  ctx.lineTo(-24, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  // Crisp text line for sharpness/blur/chromatic testing
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('VX', w * 0.14, h * 0.84);

  baseSampleCanvas = c;
  return c;
}

function createGreenScreenSample(w = 160, h = 96): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#16a34a';
  ctx.fillRect(0, 0, w, h);
  // Checkerboard underneath hint after key? No, actual green background + foreground subject
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.4, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8b5cf6';
  ctx.beginPath();
  ctx.roundRect(w * 0.34, h * 0.58, w * 0.32, h * 0.36, 12);
  ctx.fill();
  return c;
}

function createTransparentLogoSample(w = 160, h = 96): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  // Clean glowing emblem + bold display text on transparent alpha background
  const ring = ctx.createLinearGradient(w * 0.2, h * 0.2, w * 0.8, h * 0.8);
  ring.addColorStop(0, '#a855f7');
  ring.addColorStop(0.5, '#38bdf8');
  ring.addColorStop(1, '#f43f5e');

  ctx.save();
  ctx.strokeStyle = ring;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(w * 0.14, h * 0.18, w * 0.72, h * 0.64, 14);
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 22px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('VEX', w * 0.5, h * 0.5);
  ctx.restore();
  return c;
}

function createSecondaryLayerSample(w = 160, h = 96): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#ec4899');
  grad.addColorStop(0.5, '#6366f1');
  grad.addColorStop(1, '#06b6d4');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const orb = ctx.createRadialGradient(w * 0.72, h * 0.35, 4, w * 0.72, h * 0.35, 36);
  orb.addColorStop(0, 'rgba(255,255,255,0.95)');
  orb.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = orb;
  ctx.fillRect(0, 0, w, h);
  return c;
}

const ALPHA_GRAPHIC_THUMB_IDS = new Set([
  'alpha-glow',
  'text-outline-animation',
  'animated-gradient-text',
  '3d-extruded-text',
  'shape-morph-typography',
  'animated-border',
  'edge-wrap',
  'luma-matte',
  'alpha-matte',
]);

export function renderEffectPreviewCanvas(
  def: EffectDefinition,
  time = 0.65,
  width = 160,
  height = 96
): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = width;
  out.height = height;
  const ctx = out.getContext('2d')!;

  const useAlphaSample = ALPHA_GRAPHIC_THUMB_IDS.has(def.id);
  const sample = (def.id === 'chroma-key' || def.id === 'green-screen')
    ? createGreenScreenSample(width, height)
    : useAlphaSample
      ? createTransparentLogoSample(width, height)
      : createStudioSampleCanvas(width, height);
  const secondary = createSecondaryLayerSample(width, height);

  const instance = {
    id: 'preview',
    effectId: def.id,
    name: def.name,
    enabled: true,
    params: createEffectDefaultParams(def),
  };

  // For Blur split-comparison style or motion effects, draw with genuine transform/algorithm
  const motion = computeMotionEffectDelta([instance], time, 2.0, 0.75);

  if (def.id === 'chroma-key' || def.id === 'green-screen' || def.id === 'luma-matte' || def.id === 'alpha-matte') {
    const work = document.createElement('canvas');
    work.width = width;
    work.height = height;
    work.getContext('2d')!.drawImage(def.id === 'luma-matte' ? createStudioSampleCanvas(width, height) : sample, 0, 0);
    applyEffectsToCanvas(work, [instance], {
      time,
      duration: 2.0,
      audioEnergy: 0.75,
      beatPulse: 0.72,
      backgroundCanvas: secondary,
      resolveLayerCanvas: () => secondary,
    });

    for (let y = 0; y < height; y += 10) {
      for (let x = 0; x < width; x += 10) {
        ctx.fillStyle = ((x / 10 + y / 10) % 2 === 0) ? '#1f2937' : '#374151';
        ctx.fillRect(x, y, 10, 10);
      }
    }
    ctx.drawImage(work, 0, 0);
    return out;
  }

  // Handle 3D effects visually in thumbnail
  if (def.id === '3d-rotation' || def.id === '3d-transform') {
    ctx.fillStyle = '#09090d';
    ctx.fillRect(0, 0, width, height);
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.transform(0.78, -0.14, 0.08, 0.86, 0, 0);
    ctx.drawImage(sample, -width * 0.42, -height * 0.42, width * 0.84, height * 0.84);
    ctx.strokeStyle = '#8b5cf6';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-width * 0.42, -height * 0.42, width * 0.84, height * 0.84);
    ctx.restore();
    return out;
  }

  if (motion.trailsCount > 0 || motion.echoCount > 0 || motion.layerEchoCount > 0) {
    ctx.fillStyle = '#09090d';
    ctx.fillRect(0, 0, width, height);
    const copies = motion.trailsCount || motion.echoCount || motion.layerEchoCount;
    for (let i = copies; i >= 0; i--) {
      ctx.save();
      ctx.globalAlpha = i === 0 ? 1 : Math.max(0.14, 0.58 - i * 0.1);
      ctx.translate(-i * 6, -i * 2);
      const sc = 1 + i * (motion.layerEchoScaleStep || 0);
      ctx.translate(width / 2, height / 2);
      ctx.scale(sc, sc);
      ctx.drawImage(sample, -width / 2, -height / 2);
      ctx.restore();
    }
    return out;
  }

  if (useAlphaSample) {
    ctx.fillStyle = '#09090d';
    ctx.fillRect(0, 0, width, height);
  }

  // Apply motion transform delta (for Shake/Bounce/Wiggle/Orbit/Spiral/Zoom thumbnails)
  ctx.save();
  ctx.translate(width / 2 + motion.dx * 0.45, height / 2 + motion.dy * 0.45);
  ctx.rotate((motion.dRotation * Math.PI) / 180);
  ctx.scale(motion.dScale, motion.dScale);
  ctx.drawImage(sample, -width / 2, -height / 2);
  ctx.restore();

  // Apply pixel/canvas effect algorithm directly
  applyEffectsToCanvas(out, [instance], {
    time,
    duration: 2.0,
    audioEnergy: 0.78,
    beatPulse: 0.72,
    backgroundCanvas: secondary,
    resolveLayerCanvas: () => secondary,
  });

  // For Blur category, render sharp left / blurred right split line so comparison is unmistakable
  if (def.category === 'Blur' && def.id !== 'focus-blur' && def.id !== 'tilt-shift') {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, width * 0.36, height);
    ctx.clip();
    ctx.drawImage(sample, 0, 0);
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(width * 0.36, 0);
    ctx.lineTo(width * 0.36, height);
    ctx.stroke();
  }

  return out;
}

export function getEffectThumbnailUrl(def: EffectDefinition): string {
  const cached = thumbnailCache.get(def.id);
  if (cached) return cached;
  try {
    const canvas = renderEffectPreviewCanvas(def, 0.65, 160, 96);
    const url = canvas.toDataURL('image/jpeg', 0.82);
    thumbnailCache.set(def.id, url);
    return url;
  } catch {
    return '';
  }
}
