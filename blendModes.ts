import { BlendMode } from '../types/vexora';
import { clamp } from './math';

export interface BlendModeMeta {
  value: BlendMode;
  label: string;
  group: 'Basic' | 'Darken' | 'Lighten' | 'Contrast' | 'Inversion' | 'Component';
  description: string;
}

export const BLEND_MODE_CATALOG: BlendModeMeta[] = [
  { value: 'source-over', label: 'Normal', group: 'Basic', description: 'Displays the layer normally.' },
  { value: 'darken', label: 'Darken', group: 'Darken', description: 'Combines layers while keeping darker colors.' },
  { value: 'multiply', label: 'Multiply', group: 'Darken', description: 'Darkens the result by multiplying color values.' },
  { value: 'color-burn', label: 'Color Burn', group: 'Darken', description: 'Creates darker colors with stronger contrast.' },
  { value: 'linear-burn', label: 'Linear Burn', group: 'Darken', description: 'Darkens colors by subtracting brightness.' },
  { value: 'darker-color', label: 'Darker Color', group: 'Darken', description: 'Selects the darker color between the layers.' },
  { value: 'lighten', label: 'Lighten', group: 'Lighten', description: 'Keeps lighter colors.' },
  { value: 'screen', label: 'Screen', group: 'Lighten', description: 'Brightens the image.' },
  { value: 'color-dodge', label: 'Color Dodge', group: 'Lighten', description: 'Brightens colors with an intense effect.' },
  { value: 'lighter', label: 'Linear Dodge (Add)', group: 'Lighten', description: 'Adds brightness from both layers.' },
  { value: 'lighter-color', label: 'Lighter Color', group: 'Lighten', description: 'Selects the lighter color between layers.' },
  { value: 'overlay', label: 'Overlay', group: 'Contrast', description: 'Combines darkening and brightening to increase contrast.' },
  { value: 'soft-light', label: 'Soft Light', group: 'Contrast', description: 'Creates gentle contrast and softer lighting.' },
  { value: 'hard-light', label: 'Hard Light', group: 'Contrast', description: 'Creates stronger contrast and more intense lighting.' },
  { value: 'vivid-light', label: 'Vivid Light', group: 'Contrast', description: 'Produces strong highlights and shadows.' },
  { value: 'linear-light', label: 'Linear Light', group: 'Contrast', description: 'Changes brightness and contrast aggressively.' },
  { value: 'pin-light', label: 'Pin Light', group: 'Contrast', description: 'Replaces colors depending on their brightness.' },
  { value: 'hard-mix', label: 'Hard Mix', group: 'Contrast', description: 'Creates a strong posterized color effect.' },
  { value: 'difference', label: 'Difference', group: 'Inversion', description: 'Compares the colors of both layers.' },
  { value: 'exclusion', label: 'Exclusion', group: 'Inversion', description: 'Creates a softer difference effect.' },
  { value: 'subtract', label: 'Subtract', group: 'Inversion', description: 'Subtracts color values to darken the result.' },
  { value: 'divide', label: 'Divide', group: 'Inversion', description: 'Divides color values to create a brighter result.' },
  { value: 'hue', label: 'Hue', group: 'Component', description: 'Uses the hue from the selected layer.' },
  { value: 'saturation', label: 'Saturation', group: 'Component', description: 'Uses the saturation from the selected layer.' },
  { value: 'color', label: 'Color', group: 'Component', description: 'Uses the hue and saturation from the selected layer.' },
  { value: 'luminosity', label: 'Luminosity', group: 'Component', description: 'Uses the brightness from the selected layer.' },
];

export function getBlendModeLabel(mode: BlendMode): string {
  return BLEND_MODE_CATALOG.find((m) => m.value === mode)?.label || 'Normal';
}

export function getBlendModeDescription(mode: BlendMode): string {
  return BLEND_MODE_CATALOG.find((m) => m.value === mode)?.description || 'Displays the layer normally.';
}

let _blendScratchA: HTMLCanvasElement | null = null;
let _blendScratchB: HTMLCanvasElement | null = null;

function getBlendCanvas(slot: 'A' | 'B', w: number, h: number): HTMLCanvasElement {
  const ref = slot === 'A' ? _blendScratchA : _blendScratchB;
  const c = ref || document.createElement('canvas');
  if (c.width !== w || c.height !== h) {
    c.width = Math.max(1, w);
    c.height = Math.max(1, h);
  }
  if (slot === 'A') _blendScratchA = c;
  else _blendScratchB = c;
  return c;
}

const CUSTOM_PIXEL_BLEND_MODES = new Set<BlendMode>([
  'linear-burn',
  'darker-color',
  'lighter-color',
  'vivid-light',
  'linear-light',
  'pin-light',
  'hard-mix',
  'subtract',
  'divide',
]);

function blendChannel(b: number, s: number, mode: BlendMode): number {
  const bn = b / 255;
  const sn = s / 255;
  let out = sn;
  switch (mode) {
    case 'linear-burn':
      out = clamp(bn + sn - 1, 0, 1);
      break;
    case 'vivid-light':
      if (sn <= 0.5) {
        out = sn <= 0.001 ? 0 : clamp(1 - (1 - bn) / (2 * sn), 0, 1);
      } else {
        out = sn >= 0.999 ? 1 : clamp(bn / (2 * (1 - sn)), 0, 1);
      }
      break;
    case 'linear-light':
      out = clamp(bn + 2 * sn - 1, 0, 1);
      break;
    case 'pin-light':
      if (sn < 0.5) out = Math.min(bn, 2 * sn);
      else out = Math.max(bn, 2 * sn - 1);
      break;
    case 'hard-mix':
      out = bn + sn >= 1 ? 1 : 0;
      break;
    case 'subtract':
      out = clamp(bn - sn, 0, 1);
      break;
    case 'divide':
      out = sn <= 0.002 ? 1 : clamp(bn / sn, 0, 1);
      break;
    default:
      out = sn;
  }
  return Math.round(clamp(out, 0, 1) * 255);
}

export function blendPixelTriplet(
  br: number,
  bg: number,
  bb: number,
  sr: number,
  sg: number,
  sb: number,
  mode: BlendMode
): [number, number, number] {
  if (mode === 'darker-color') {
    const lumB = 0.299 * br + 0.587 * bg + 0.114 * bb;
    const lumS = 0.299 * sr + 0.587 * sg + 0.114 * sb;
    return lumS < lumB ? [sr, sg, sb] : [br, bg, bb];
  }
  if (mode === 'lighter-color') {
    const lumB = 0.299 * br + 0.587 * bg + 0.114 * bb;
    const lumS = 0.299 * sr + 0.587 * sg + 0.114 * sb;
    return lumS > lumB ? [sr, sg, sb] : [br, bg, bb];
  }
  return [
    blendChannel(br, sr, mode),
    blendChannel(bg, sg, mode),
    blendChannel(bb, sb, mode),
  ];
}

/**
 * Computes custom mathematical pixel blend modes not built into native Canvas2D globalCompositeOperation
 * with full alpha compositing and blendStrength mixing.
 */
export function compositeCustomPixelBlend(
  destCtx: CanvasRenderingContext2D,
  drawSourceFn: (ctx: CanvasRenderingContext2D) => void,
  mode: BlendMode,
  w: number,
  h: number,
  alpha: number,
  strength: number
): void {
  const srcCanvas = getBlendCanvas('A', w, h);
  const sctx = srcCanvas.getContext('2d')!;
  sctx.clearRect(0, 0, w, h);
  drawSourceFn(sctx);

  const dstImg = destCtx.getImageData(0, 0, w, h);
  const srcImg = sctx.getImageData(0, 0, w, h);
  const dd = dstImg.data;
  const sd = srcImg.data;
  const aScale = clamp(alpha, 0, 1);
  const str = clamp(strength, 0, 1);

  for (let i = 0; i < dd.length; i += 4) {
    const sa = (sd[i + 3] / 255) * aScale;
    if (sa <= 0.001) continue;
    const da = dd[i + 3] / 255;
    const br = dd[i];
    const bg = dd[i + 1];
    const bb = dd[i + 2];
    const sr = sd[i];
    const sg = sd[i + 1];
    const sb = sd[i + 2];

    const [mr, mg, mb] = blendPixelTriplet(br, bg, bb, sr, sg, sb, mode);
    const rr = sr + (mr - sr) * str;
    const rg = sg + (mg - sg) * str;
    const rb = sb + (mb - sb) * str;

    const inv = 1 - sa;
    dd[i] = Math.round(br * inv + rr * sa);
    dd[i + 1] = Math.round(bg * inv + rg * sa);
    dd[i + 2] = Math.round(bb * inv + rb * sa);
    dd[i + 3] = Math.round(clamp(da + sa * (1 - da), 0, 1) * 255);
  }

  destCtx.putImageData(dstImg, 0, 0);
}

/**
 * Composites a drawing callback onto destCtx honoring all 26 blend modes
 * (native Canvas2D + exact per-pixel mathematical modes) and blendStrength (0..1).
 */
export function compositeWithBlendMode(
  destCtx: CanvasRenderingContext2D,
  source: HTMLCanvasElement | ((ctx: CanvasRenderingContext2D) => void),
  blendMode: BlendMode,
  opacity: number,
  blendStrength = 1,
  width?: number,
  height?: number
): void {
  const w = width ?? destCtx.canvas.width;
  const h = height ?? destCtx.canvas.height;
  const drawSourceFn =
    typeof source === 'function' ? source : (ctx: CanvasRenderingContext2D) => ctx.drawImage(source, 0, 0);

  const strength = clamp(blendStrength ?? 1, 0, 1);
  const alpha = clamp(opacity, 0, 1);
  if (alpha <= 0.001) return;

  if (CUSTOM_PIXEL_BLEND_MODES.has(blendMode)) {
    compositeCustomPixelBlend(destCtx, drawSourceFn, blendMode, w, h, alpha, strength);
    return;
  }

  const nativeMode = blendMode as GlobalCompositeOperation;
  if (blendMode === 'source-over' || strength >= 0.999) {
    destCtx.save();
    destCtx.globalCompositeOperation = nativeMode;
    destCtx.globalAlpha = alpha;
    drawSourceFn(destCtx);
    destCtx.restore();
    return;
  }

  const blended = getBlendCanvas('B', w, h);
  const bctx = blended.getContext('2d')!;
  bctx.clearRect(0, 0, w, h);
  bctx.drawImage(destCtx.canvas, 0, 0);
  bctx.save();
  bctx.globalCompositeOperation = nativeMode;
  bctx.globalAlpha = alpha;
  drawSourceFn(bctx);
  bctx.restore();

  destCtx.save();
  destCtx.globalCompositeOperation = 'source-over';
  destCtx.globalAlpha = strength;
  destCtx.drawImage(blended, 0, 0);
  if (1 - strength > 0.001) {
    destCtx.globalAlpha = alpha * (1 - strength);
    drawSourceFn(destCtx);
  }
  destCtx.restore();
}

function drawBlendDemoBase(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const sky = ctx.createLinearGradient(0, 0, w, h);
  sky.addColorStop(0, '#0f172a');
  sky.addColorStop(0.5, '#1d4ed8');
  sky.addColorStop(1, '#f97316');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Midtone & shadow tonal bars to make Darken/Multiply/Lighten/Screen differences unmistakable
  const barGrad = ctx.createLinearGradient(0, h * 0.72, w, h * 0.72);
  barGrad.addColorStop(0, '#111827');
  barGrad.addColorStop(0.5, '#94a3b8');
  barGrad.addColorStop(1, '#f8fafc');
  ctx.fillStyle = barGrad;
  ctx.fillRect(0, h * 0.68, w, h * 0.32);
}

function drawBlendDemoTopLayer(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const orb = ctx.createRadialGradient(w * 0.56, h * 0.44, w * 0.04, w * 0.56, h * 0.44, w * 0.42);
  orb.addColorStop(0, '#fde047');
  orb.addColorStop(0.55, '#ec4899');
  orb.addColorStop(1, 'rgba(139, 92, 246, 0.25)');
  ctx.fillStyle = orb;
  ctx.beginPath();
  ctx.arc(w * 0.56, h * 0.44, w * 0.36, 0, Math.PI * 2);
  ctx.fill();

  const ribbon = ctx.createLinearGradient(0, 0, w, 0);
  ribbon.addColorStop(0, '#22d3ee');
  ribbon.addColorStop(1, '#a855f7');
  ctx.fillStyle = ribbon;
  ctx.fillRect(w * 0.12, h * 0.2, w * 0.5, h * 0.2);
}

const _blendThumbCache = new Map<string, string>();

export function renderBlendSampleCanvas(
  canvas: HTMLCanvasElement,
  mode: BlendMode,
  opacity = 1,
  blendStrength = 1,
  beforeAfterSplit = false
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const topCanvas = getBlendCanvas('B', w, h);
  const tctx = topCanvas.getContext('2d')!;
  tctx.clearRect(0, 0, w, h);
  drawBlendDemoTopLayer(tctx, w, h);

  if (beforeAfterSplit) {
    // Left half: Normal blend
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w / 2, h);
    ctx.clip();
    drawBlendDemoBase(ctx, w, h);
    ctx.globalAlpha = clamp(opacity, 0, 1);
    ctx.drawImage(topCanvas, 0, 0);
    ctx.restore();

    // Right half: Target Blend Mode
    const rightC = document.createElement('canvas');
    rightC.width = w;
    rightC.height = h;
    const rctx = rightC.getContext('2d')!;
    drawBlendDemoBase(rctx, w, h);
    compositeWithBlendMode(rctx, topCanvas, mode, opacity, blendStrength, w, h);

    ctx.save();
    ctx.beginPath();
    ctx.rect(w / 2, 0, w / 2, h);
    ctx.clip();
    ctx.drawImage(rightC, 0, 0);
    ctx.restore();

    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(Math.round(w / 2) - 1, 0, 2, h);
    return;
  }

  drawBlendDemoBase(ctx, w, h);
  compositeWithBlendMode(ctx, topCanvas, mode, opacity, blendStrength, w, h);
}

export function getBlendModeThumbnailUrl(mode: BlendMode): string {
  const cached = _blendThumbCache.get(mode);
  if (cached) return cached;
  try {
    const c = document.createElement('canvas');
    c.width = 132;
    c.height = 80;
    renderBlendSampleCanvas(c, mode, 1, 1, false);
    const url = c.toDataURL('image/jpeg', 0.85);
    _blendThumbCache.set(mode, url);
    return url;
  } catch {
    return '';
  }
}

