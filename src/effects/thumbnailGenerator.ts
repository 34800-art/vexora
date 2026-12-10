import { EffectDefinition } from '../types/vexora';
import { createEffectDefaultParams } from './effectRegistry';
import { applyEffectsToCanvas, computeMotionEffectDelta } from './effectAlgorithms';

const thumbnailCache = new Map<string, string>();
const baseSampleCache = new Map<string, HTMLCanvasElement>();

function createStudioSampleCanvas(w = 160, h = 96): HTMLCanvasElement {
  const key = `${w}x${h}`;
  const cached = baseSampleCache.get(key);
  if (cached) return cached;

  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const sx = w / 160;
  const sy = h / 96;
  const s = Math.min(sx, sy);

  // Rich atmospheric backdrop
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#0f172a');
  bg.addColorStop(0.5, '#1e1b4b');
  bg.addColorStop(1, '#312e81');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Horizon grid & architectural blocks for blur/distortion/perspective clarity
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
  ctx.lineWidth = Math.max(1, s * 0.8);
  for (let x = 16 * sx; x < w; x += 24 * sx) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 16 * sy; y < h; y += 24 * sy) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Luminous sun / specular highlight orb
  const sun = ctx.createRadialGradient(w * 0.28, h * 0.3, 2 * s, w * 0.28, h * 0.3, 30 * s);
  sun.addColorStop(0, '#ffffff');
  sun.addColorStop(0.35, '#fbbf24');
  sun.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, w, h);

  // Foreground geometric prism + high-contrast silhouette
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
  const dSize = 24 * s;
  const prism = ctx.createLinearGradient(-dSize, -dSize, dSize, dSize);
  prism.addColorStop(0, '#f43f5e');
  prism.addColorStop(0.5, '#a855f7');
  prism.addColorStop(1, '#38bdf8');
  ctx.fillStyle = prism;
  ctx.beginPath();
  ctx.moveTo(0, -dSize);
  ctx.lineTo(dSize, 0);
  ctx.lineTo(0, dSize);
  ctx.lineTo(-dSize, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1.5, 2 * s);
  ctx.stroke();
  ctx.restore();

  // Crisp text line for sharpness/blur/chromatic testing
  ctx.fillStyle = '#f8fafc';
  ctx.font = `bold ${Math.round(12 * s)}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillText('VX', w * 0.14, h * 0.84);

  baseSampleCache.set(key, c);
  return c;
}

function createGreenScreenSample(w = 160, h = 96): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const s = Math.min(w / 160, h / 96);
  ctx.fillStyle = '#16a34a';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.4, 16 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8b5cf6';
  ctx.beginPath();
  ctx.roundRect(w * 0.34, h * 0.58, w * 0.32, h * 0.36, 12 * s);
  ctx.fill();
  return c;
}

function createTransparentLogoSample(w = 160, h = 96): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const s = Math.min(w / 160, h / 96);

  const ring = ctx.createLinearGradient(w * 0.2, h * 0.2, w * 0.8, h * 0.8);
  ring.addColorStop(0, '#a855f7');
  ring.addColorStop(0.5, '#38bdf8');
  ring.addColorStop(1, '#f43f5e');

  ctx.save();
  ctx.strokeStyle = ring;
  ctx.lineWidth = Math.max(2, 4 * s);
  ctx.beginPath();
  ctx.roundRect(w * 0.14, h * 0.18, w * 0.72, h * 0.64, 14 * s);
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = `800 ${Math.round(22 * s)}px "Plus Jakarta Sans", sans-serif`;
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
  const s = Math.min(w / 160, h / 96);
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#ec4899');
  grad.addColorStop(0.5, '#6366f1');
  grad.addColorStop(1, '#06b6d4');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const orb = ctx.createRadialGradient(w * 0.72, h * 0.35, 4 * s, w * 0.72, h * 0.35, 36 * s);
  orb.addColorStop(0, 'rgba(255,255,255,0.95)');
  orb.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = orb;
  ctx.fillRect(0, 0, w, h);
  return c;
}

function createPortraitSampleCanvas(w = 160, h = 96): HTMLCanvasElement {
  const key = `portrait:${w}x${h}`;
  const cached = baseSampleCache.get(key);
  if (cached) return cached;

  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const s = Math.min(w / 160, h / 96);

  // Dark studio backdrop for clean hair/background separation
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#0f172a');
  bg.addColorStop(1, '#1e293b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = h * 0.49;

  // Back hair volume & flowing shoulder locks
  ctx.save();
  const hairBase = ctx.createLinearGradient(cx, h * 0.08, cx, h * 0.98);
  hairBase.addColorStop(0, '#5a321c');
  hairBase.addColorStop(0.55, '#422313');
  hairBase.addColorStop(1, '#29150b');
  ctx.fillStyle = hairBase;
  ctx.beginPath();
  ctx.ellipse(cx, cy - 2 * s, 32 * s, 38 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx - 31 * s, cy - 4 * s);
  ctx.quadraticCurveTo(cx - 38 * s, cy + 26 * s, cx - 33 * s, h);
  ctx.lineTo(cx + 33 * s, h);
  ctx.quadraticCurveTo(cx + 38 * s, cy + 26 * s, cx + 31 * s, cy - 4 * s);
  ctx.closePath();
  ctx.fill();

  // Flowing hair strand texture highlights
  for (let i = -9; i <= 9; i++) {
    const ox = i * 3.1 * s;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(176, 108, 58, 0.55)' : 'rgba(28, 13, 6, 0.52)';
    ctx.lineWidth = Math.max(1, 1.3 * s);
    ctx.beginPath();
    ctx.moveTo(cx + ox * 0.65, h * 0.11);
    ctx.quadraticCurveTo(cx + ox * 1.18, cy + 4 * s, cx + ox * 1.05, h * 0.95);
    ctx.stroke();
  }
  ctx.restore();

  // Neck & jacket collar (dark neutral clothing distinct from hair)
  ctx.fillStyle = '#090d16';
  ctx.beginPath();
  ctx.roundRect(cx - 30 * s, h * 0.82, 60 * s, h * 0.22, 8 * s);
  ctx.fill();
  ctx.fillStyle = '#d99e78';
  ctx.fillRect(cx - 9 * s, h * 0.72, 18 * s, 16 * s);

  // Face contour with natural warm skin shading
  const faceGrad = ctx.createRadialGradient(cx, cy - 2 * s, 4 * s, cx, cy + 2 * s, 26 * s);
  faceGrad.addColorStop(0, '#f3c6a5');
  faceGrad.addColorStop(0.75, '#e2ac87');
  faceGrad.addColorStop(1, '#c98e6b');
  ctx.fillStyle = faceGrad;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 3 * s, 21 * s, 26 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  // Top bangs framing forehead
  ctx.fillStyle = '#4a2816';
  ctx.beginPath();
  ctx.moveTo(cx - 23 * s, cy - 12 * s);
  ctx.quadraticCurveTo(cx - 5 * s, cy - 26 * s, cx + 4 * s, cy - 16 * s);
  ctx.quadraticCurveTo(cx + 18 * s, cy - 22 * s, cx + 24 * s, cy - 10 * s);
  ctx.quadraticCurveTo(cx + 18 * s, cy - 31 * s, cx, cy - 32 * s);
  ctx.quadraticCurveTo(cx - 20 * s, cy - 31 * s, cx - 23 * s, cy - 12 * s);
  ctx.closePath();
  ctx.fill();

  // Eyebrows
  ctx.strokeStyle = '#3b1e10';
  ctx.lineWidth = Math.max(1.2, 1.8 * s);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 14.5 * s, cy - 5.5 * s);
  ctx.quadraticCurveTo(cx - 9.5 * s, cy - 8 * s, cx - 4.5 * s, cy - 5.8 * s);
  ctx.moveTo(cx + 4.5 * s, cy - 5.8 * s);
  ctx.quadraticCurveTo(cx + 9.5 * s, cy - 8 * s, cx + 14.5 * s, cy - 5.5 * s);
  ctx.stroke();

  // Left & Right Eyes (white sclera + vivid blue iris + dark pupil + specular catchlight)
  const eyeY = cy - 0.5 * s;
  for (const side of [-1, 1]) {
    const ex = cx + side * 9.5 * s;
    const ew = 6.2 * s;
    const eh = 3.6 * s;

    // Sclera white almond shape
    ctx.save();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(ex - ew, eyeY);
    ctx.quadraticCurveTo(ex, eyeY - eh * 1.35, ex + ew, eyeY);
    ctx.quadraticCurveTo(ex, eyeY + eh * 1.2, ex - ew, eyeY);
    ctx.closePath();
    ctx.fill();
    ctx.clip();

    // Iris (natural blue iris)
    const rIris = 3.2 * s;
    const irisGrad = ctx.createRadialGradient(ex, eyeY, rIris * 0.25, ex, eyeY, rIris);
    irisGrad.addColorStop(0, '#60a5fa');
    irisGrad.addColorStop(0.65, '#2563eb');
    irisGrad.addColorStop(1, '#1e3a8a');
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.arc(ex, eyeY, rIris, 0, Math.PI * 2);
    ctx.fill();

    // Dark pupil
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.arc(ex, eyeY, rIris * 0.44, 0, Math.PI * 2);
    ctx.fill();

    // Catchlight
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - rIris * 0.34, eyeY - rIris * 0.34, Math.max(0.7, 0.75 * s), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Upper lash line
    ctx.strokeStyle = '#1f120b';
    ctx.lineWidth = Math.max(1, 1.3 * s);
    ctx.beginPath();
    ctx.moveTo(ex - ew, eyeY);
    ctx.quadraticCurveTo(ex, eyeY - eh * 1.35, ex + ew, eyeY);
    ctx.stroke();
  }

  // Subtle nose & lips
  ctx.strokeStyle = 'rgba(155, 98, 68, 0.55)';
  ctx.lineWidth = Math.max(0.9, 1.1 * s);
  ctx.beginPath();
  ctx.moveTo(cx, cy + 2 * s);
  ctx.lineTo(cx - 1.5 * s, cy + 9 * s);
  ctx.lineTo(cx + 1.5 * s, cy + 9.4 * s);
  ctx.stroke();

  ctx.fillStyle = '#c06c66';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 16 * s, 6.2 * s, 2.3 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  baseSampleCache.set(key, c);
  return c;
}

const PORTRAIT_THUMB_IDS = new Set([
  'eye-glow',
  'hair-glow',
]);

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
  height = 96,
  customParams?: Record<string, number | boolean | string>
): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = width;
  out.height = height;
  const ctx = out.getContext('2d')!;

  const useAlphaSample = ALPHA_GRAPHIC_THUMB_IDS.has(def.id);
  const usePortraitSample = PORTRAIT_THUMB_IDS.has(def.id);
  const sample = (def.id === 'chroma-key' || def.id === 'green-screen')
    ? createGreenScreenSample(width, height)
    : usePortraitSample
      ? createPortraitSampleCanvas(width, height)
      : useAlphaSample
        ? createTransparentLogoSample(width, height)
        : createStudioSampleCanvas(width, height);
  const secondary = createSecondaryLayerSample(width, height);

  const instance = {
    id: 'preview',
    effectId: def.id,
    name: def.name,
    enabled: true,
    params: customParams ? { ...createEffectDefaultParams(def), ...customParams } : createEffectDefaultParams(def),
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

    const cell = Math.max(8, Math.round(width / 16));
    for (let y = 0; y < height; y += cell) {
      for (let x = 0; x < width; x += cell) {
        ctx.fillStyle = ((Math.floor(x / cell) + Math.floor(y / cell)) % 2 === 0) ? '#1f2937' : '#374151';
        ctx.fillRect(x, y, cell, cell);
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
    ctx.lineWidth = Math.max(1.5, width / 110);
    ctx.strokeRect(-width * 0.42, -height * 0.42, width * 0.84, height * 0.84);
    ctx.restore();
    return out;
  }

  if (motion.trailsCount > 0 || motion.echoCount > 0 || motion.layerEchoCount > 0) {
    ctx.fillStyle = '#09090d';
    ctx.fillRect(0, 0, width, height);
    const copies = motion.trailsCount || motion.echoCount || motion.layerEchoCount;
    const stepX = 6 * (width / 160);
    const stepY = 2 * (height / 96);
    for (let i = copies; i >= 0; i--) {
      ctx.save();
      ctx.globalAlpha = i === 0 ? 1 : Math.max(0.14, 0.58 - i * 0.1);
      ctx.translate(-i * stepX, -i * stepY);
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
  if ((def.category === 'Blur' || def.category === 'BLUR') && def.id !== 'focus-blur' && def.id !== 'tilt-shift' && def.id !== 'iris-blur' && def.id !== 'depth-blur') {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, width * 0.36, height);
    ctx.clip();
    ctx.drawImage(sample, 0, 0);
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = Math.max(1, width / 160);
    ctx.beginPath();
    ctx.moveTo(width * 0.36, 0);
    ctx.lineTo(width * 0.36, height);
    ctx.stroke();
  }

  return out;
}

export function getEffectThumbnailUrl(def: EffectDefinition, size: 'sm' | 'hd' = 'sm'): string {
  const key = size === 'hd' ? `${def.id}:hd` : def.id;
  const cached = thumbnailCache.get(key);
  if (cached) return cached;
  try {
    const w = size === 'hd' ? 320 : 160;
    const h = size === 'hd' ? 200 : 96;
    const canvas = renderEffectPreviewCanvas(def, 0.65, w, h);
    const url = canvas.toDataURL('image/jpeg', size === 'hd' ? 0.86 : 0.82);
    thumbnailCache.set(key, url);
    return url;
  } catch {
    return '';
  }
}
