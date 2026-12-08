import { EffectInstance, Lut3D } from '../types/vexora';
import { clamp, fbm2D, hexToRgb, lerp, rgbToHsv, seededRandom, smoothNoise2D } from '../utils/math';

export interface EffectRenderContext {
  time: number; // local clip time in seconds
  duration: number;
  audioEnergy: number; // 0..1 normalized audio amplitude
  lutData?: Lut3D | null;
}

export interface MotionTransformDelta {
  dx: number;
  dy: number;
  dRotation: number;
  dScale: number;
  trailsCount: number;
  trailsSpacing: number;
  trailsDecay: number;
  echoCount: number;
  echoX: number;
  echoY: number;
  echoOpacity: number;
}

let _scratchA: HTMLCanvasElement | null = null;
let _scratchB: HTMLCanvasElement | null = null;

function getScratch(slot: 'A' | 'B', w: number, h: number): HTMLCanvasElement {
  const existing = slot === 'A' ? _scratchA : _scratchB;
  const c = existing || document.createElement('canvas');
  if (c.width !== w || c.height !== h) {
    c.width = Math.max(1, w);
    c.height = Math.max(1, h);
  }
  if (slot === 'A') _scratchA = c;
  else _scratchB = c;
  return c;
}

function numParam(p: Record<string, number | boolean | string>, key: string, fallback: number): number {
  const v = Number(p?.[key]);
  return Number.isFinite(v) ? v : fallback;
}

function boolParam(p: Record<string, number | boolean | string>, key: string, fallback: boolean): boolean {
  if (typeof p?.[key] === 'boolean') return p[key] as boolean;
  return fallback;
}

function strParam(p: Record<string, number | boolean | string>, key: string, fallback: string): string {
  return typeof p?.[key] === 'string' ? (p[key] as string) : fallback;
}

export function computeMotionEffectDelta(
  effects: EffectInstance[],
  time: number,
  duration: number,
  audioEnergy = 0
): MotionTransformDelta {
  const delta: MotionTransformDelta = {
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
    echoOpacity: 0.45,
  };

  for (const eff of effects) {
    if (!eff.enabled) continue;
    const p = eff.params || {};
    const id = eff.effectId;

    if (id === 'camera-shake') {
      const intensity = numParam(p, 'intensity', 35) / 100;
      const speed = numParam(p, 'speed', 1.2);
      const freq = numParam(p, 'frequency', 14);
      const hAmt = numParam(p, 'horizontal', 24);
      const vAmt = numParam(p, 'vertical', 18);
      const rAmt = numParam(p, 'rotation', 3.5);
      const zoomAmt = numParam(p, 'zoomAmount', 8) / 100;
      const randMix = numParam(p, 'randomness', 65) / 100;
      const damping = numParam(p, 'damping', 0) / 100;
      const seed = numParam(p, 'seed', 42);

      const t = time * speed;
      const dampFactor = damping > 0 ? Math.exp((-damping * 4 * time) / Math.max(0.5, duration)) : 1;
      const nx = smoothNoise2D(t * freq * 0.45, seed, seed) * 2 - 1;
      const ny = smoothNoise2D(seed, t * freq * 0.45 + 19.3, seed + 5) * 2 - 1;
      const nr = smoothNoise2D(t * freq * 0.35 + 7.1, seed * 2, seed + 11) * 2 - 1;

      const sx = Math.sin(t * freq * Math.PI * 0.5);
      const sy = Math.cos(t * freq * Math.PI * 0.43 + 1.1);
      const sr = Math.sin(t * freq * Math.PI * 0.31 + 2.3);

      const waveX = lerp(sx, nx, randMix);
      const waveY = lerp(sy, ny, randMix);
      const waveR = lerp(sr, nr, randMix);

      delta.dx += waveX * hAmt * intensity * dampFactor;
      delta.dy += waveY * vAmt * intensity * dampFactor;
      delta.dRotation += waveR * rAmt * intensity * dampFactor;
      delta.dScale *= 1 + zoomAmt * intensity;
    } else if (id === 'handheld-shake') {
      const amt = numParam(p, 'swayAmount', 18);
      const freq = numParam(p, 'frequency', 2.2);
      const rot = numParam(p, 'rotation', 1.8);
      const seed = numParam(p, 'seed', 7);
      delta.dx += (smoothNoise2D(time * freq, seed, 1) * 2 - 1) * amt;
      delta.dy += (smoothNoise2D(seed, time * freq + 12, 2) * 2 - 1) * amt;
      delta.dRotation += Math.sin(time * freq * 1.4) * rot;
      delta.dScale *= 1.04;
    } else if (id === 'directional-shake') {
      const amt = numParam(p, 'amount', 28);
      const angle = (numParam(p, 'angle', 0) * Math.PI) / 180;
      const freq = numParam(p, 'frequency', 16);
      const osc = Math.sin(time * freq * Math.PI * 2);
      delta.dx += Math.cos(angle) * osc * amt;
      delta.dy += Math.sin(angle) * osc * amt;
      delta.dScale *= 1.05;
    } else if (id === 'random-shake') {
      const amt = numParam(p, 'amount', 22);
      const freq = numParam(p, 'frequency', 24);
      const seed = numParam(p, 'seed', 101);
      const step = Math.floor(time * freq);
      const rng = seededRandom(seed + step * 73);
      delta.dx += (rng() * 2 - 1) * amt;
      delta.dy += (rng() * 2 - 1) * amt;
      delta.dScale *= 1.05;
    } else if (id === 'smooth-shake') {
      const amp = numParam(p, 'amplitude', 20);
      const freq = numParam(p, 'frequency', 4);
      const rot = numParam(p, 'rotation', 2.5);
      delta.dx += Math.sin(time * freq * 2.1) * amp;
      delta.dy += Math.cos(time * freq * 1.7) * amp * 0.7;
      delta.dRotation += Math.sin(time * freq * 1.3) * rot;
      delta.dScale *= 1.05;
    } else if (id === 'rotation-shake') {
      const angle = numParam(p, 'angle', 8);
      const freq = numParam(p, 'frequency', 10);
      const zoomComp = numParam(p, 'zoomComp', 12) / 100;
      delta.dRotation += Math.sin(time * freq * Math.PI) * angle;
      delta.dScale *= 1 + zoomComp;
    } else if (id === 'position-shake') {
      const xAmt = numParam(p, 'xAmount', 24);
      const yAmt = numParam(p, 'yAmount', 12);
      const freq = numParam(p, 'frequency', 18);
      delta.dx += Math.sin(time * freq * 2.3) * xAmt;
      delta.dy += Math.cos(time * freq * 2.9) * yAmt;
      delta.dScale *= 1.04;
    } else if (id === 'zoom-shake') {
      const depth = numParam(p, 'zoomDepth', 18) / 100;
      const freq = numParam(p, 'frequency', 6);
      delta.dScale *= 1 + Math.abs(Math.sin(time * freq * Math.PI)) * depth;
    } else if (id === 'impact-shake') {
      const force = numParam(p, 'impactForce', 45);
      const damping = numParam(p, 'damping', 70) / 10;
      const freq = numParam(p, 'frequency', 26);
      const env = Math.exp(-time * Math.max(0.5, damping));
      delta.dx += Math.sin(time * freq * Math.PI * 2) * force * env;
      delta.dy += Math.cos(time * freq * Math.PI * 1.7) * force * 0.75 * env;
      delta.dScale *= 1 + 0.08 * env;
    } else if (id === 'earthquake') {
      const mag = numParam(p, 'magnitude', 55) / 100;
      const freq = numParam(p, 'frequency', 28);
      const seed = numParam(p, 'seed', 88);
      const step = Math.floor(time * freq);
      const rng = seededRandom(seed + step * 37);
      delta.dx += (rng() * 2 - 1) * 48 * mag;
      delta.dy += (rng() * 2 - 1) * 42 * mag;
      delta.dRotation += (rng() * 2 - 1) * 5 * mag;
      delta.dScale *= 1 + 0.1 * mag;
    } else if (id === 'micro-shake') {
      const amt = numParam(p, 'amount', 6);
      const freq = numParam(p, 'frequency', 32);
      delta.dx += Math.sin(time * freq * 5.1) * amt;
      delta.dy += Math.cos(time * freq * 4.3) * amt;
    } else if (id === 'cinematic-camera') {
      const prog = clamp(time / Math.max(0.5, duration), 0, 1);
      const z = numParam(p, 'zoomScale', 15) / 100;
      const px = numParam(p, 'panX', 20);
      const py = numParam(p, 'panY', -10);
      delta.dScale *= 1 + z * prog;
      delta.dx += px * prog;
      delta.dy += py * prog;
    } else if (id === 'bounce') {
      const h = numParam(p, 'height', 32);
      const f = numParam(p, 'frequency', 3);
      delta.dy -= Math.abs(Math.sin(time * f * Math.PI)) * h;
    } else if (id === 'wiggle') {
      const f = numParam(p, 'frequency', 3);
      const a = numParam(p, 'amplitude', 24);
      const r = numParam(p, 'rotation', 4);
      const s = numParam(p, 'seed', 19);
      delta.dx += (smoothNoise2D(time * f, s, 1) * 2 - 1) * a;
      delta.dy += (smoothNoise2D(s + 9, time * f, 2) * 2 - 1) * a;
      delta.dRotation += (smoothNoise2D(time * f, s + 21, 3) * 2 - 1) * r;
    } else if (id === 'jitter') {
      const amt = numParam(p, 'amount', 12);
      const rate = numParam(p, 'stepRate', 12);
      const step = Math.floor(time * rate);
      const rng = seededRandom(55 + step * 19);
      delta.dx += (rng() * 2 - 1) * amt;
      delta.dy += (rng() * 2 - 1) * amt;
    } else if (id === 'smooth-zoom') {
      const target = numParam(p, 'targetZoom', 128) / 100;
      const prog = clamp(time / Math.max(0.5, duration), 0, 1);
      const eased = prog * prog * (3 - 2 * prog);
      delta.dScale *= lerp(1, target, eased);
    } else if (id === 'dynamic-zoom') {
      const peak = numParam(p, 'zoomAmount', 135) / 100;
      const speed = numParam(p, 'speed', 1.5);
      const wave = 0.5 - 0.5 * Math.cos(time * speed * Math.PI);
      delta.dScale *= lerp(1, peak, wave);
    } else if (id === 'motion-trails') {
      delta.trailsCount = Math.round(numParam(p, 'trails', 5));
      delta.trailsSpacing = numParam(p, 'spacing', 14);
      delta.trailsDecay = numParam(p, 'decay', 65) / 100;
    } else if (id === 'motion-echo') {
      delta.echoCount = Math.round(numParam(p, 'echoes', 4));
      delta.echoX = numParam(p, 'offsetX', 16);
      delta.echoY = numParam(p, 'offsetY', 8);
      delta.echoOpacity = numParam(p, 'opacity', 45) / 100;
    } else if (id === 'audio-reactive-pulse') {
      const sens = numParam(p, 'sensitivity', 65) / 100;
      const maxZoom = numParam(p, 'maxZoom', 18) / 100;
      const beat = clamp(audioEnergy * sens, 0, 1);
      delta.dScale *= 1 + beat * maxZoom;
    }
  }

  return delta;
}

function apply3DLutPixel(
  r: number,
  g: number,
  b: number,
  lut: Lut3D
): [number, number, number] {
  const s = lut.size;
  const maxIdx = s - 1;
  const ri = clamp((r / 255) * maxIdx, 0, maxIdx);
  const gi = clamp((g / 255) * maxIdx, 0, maxIdx);
  const bi = clamp((b / 255) * maxIdx, 0, maxIdx);

  const r0 = Math.floor(ri);
  const g0 = Math.floor(gi);
  const b0 = Math.floor(bi);
  const r1 = Math.min(maxIdx, r0 + 1);
  const g1 = Math.min(maxIdx, g0 + 1);
  const b1 = Math.min(maxIdx, b0 + 1);

  const dr = ri - r0;
  const dg = gi - g0;
  const db = bi - b0;

  const sample = (rr: number, gg: number, bb: number, ch: number) => {
    const idx = ((bb * s * s) + (gg * s) + rr) * 3 + ch;
    return lut.table[idx] ?? 0;
  };

  const out: [number, number, number] = [0, 0, 0];
  for (let ch = 0; ch < 3; ch++) {
    const c000 = sample(r0, g0, b0, ch);
    const c100 = sample(r1, g0, b0, ch);
    const c010 = sample(r0, g1, b0, ch);
    const c110 = sample(r1, g1, b0, ch);
    const c001 = sample(r0, g0, b1, ch);
    const c101 = sample(r1, g0, b1, ch);
    const c011 = sample(r0, g1, b1, ch);
    const c111 = sample(r1, g1, b1, ch);

    const c00 = lerp(c000, c100, dr);
    const c10 = lerp(c010, c110, dr);
    const c01 = lerp(c001, c101, dr);
    const c11 = lerp(c011, c111, dr);

    const c0 = lerp(c00, c10, dg);
    const c1 = lerp(c01, c11, dg);
    out[ch] = clamp(lerp(c0, c1, db) * 255, 0, 255);
  }
  return out;
}

export function applyEffectsToCanvas(
  canvas: HTMLCanvasElement,
  effects: EffectInstance[],
  ctxInfo: EffectRenderContext
): void {
  if (!effects || effects.length === 0) return;
  const w = canvas.width;
  const h = canvas.height;
  if (w < 2 || h < 2) return;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  for (const eff of effects) {
    if (!eff.enabled) continue;
    const id = eff.effectId;
    const p = eff.params || {};

    // Skip pure motion-transform effects (handled in computeMotionEffectDelta)
    if (
      [
        'camera-shake', 'handheld-shake', 'directional-shake', 'random-shake',
        'smooth-shake', 'rotation-shake', 'position-shake', 'zoom-shake',
        'impact-shake', 'earthquake', 'micro-shake', 'cinematic-camera',
        'bounce', 'wiggle', 'jitter', 'motion-trails', 'motion-echo',
        'smooth-zoom', '3d-rotation', '3d-transform', 'posterize-time',
        'audio-reactive-pulse',
      ].includes(id)
    ) {
      continue;
    }

    // ============= BLUR EFFECTS =============
    if (id === 'gaussian-blur' || id === 'fast-blur' || id === 'box-blur') {
      const amt = id === 'box-blur'
        ? numParam(p, 'radius', 8) * (numParam(p, 'iterations', 2) * 0.65)
        : numParam(p, id === 'fast-blur' ? 'amount' : 'blurAmount', 12);
      if (amt <= 0.2) continue;
      const scale = Math.min(w, h) / 720;
      const px = Math.max(0.5, amt * Math.max(0.35, scale));
      const scratch = getScratch('A', w, h);
      const sctx = scratch.getContext('2d')!;
      sctx.clearRect(0, 0, w, h);
      sctx.drawImage(canvas, 0, 0);
      ctx.save();
      ctx.clearRect(0, 0, w, h);
      ctx.filter = `blur(${px.toFixed(1)}px)`;
      ctx.drawImage(scratch, 0, 0);
      ctx.restore();
      continue;
    }

    if (id === 'directional-blur' || id === 'motion-blur' || id === 'pixel-motion-blur') {
      const length = numParam(p, id === 'directional-blur' ? 'length' : id === 'motion-blur' ? 'blurAmount' : 'strength', 20);
      const angle = (numParam(p, id === 'directional-blur' ? 'angle' : id === 'motion-blur' ? 'direction' : 'angle', 0) * Math.PI) / 180;
      const samples = clamp(Math.round(numParam(p, id === 'pixel-motion-blur' ? 'shutterSamples' : 'samples', 10)), 4, 24);
      if (length <= 0.5) continue;
      const scratch = getScratch('A', w, h);
      const sctx = scratch.getContext('2d')!;
      sctx.clearRect(0, 0, w, h);
      sctx.drawImage(canvas, 0, 0);
      ctx.save();
      ctx.clearRect(0, 0, w, h);
      ctx.globalAlpha = 1 / samples;
      const dx = Math.cos(angle) * length * 0.5;
      const dy = Math.sin(angle) * length * 0.5;
      for (let i = 0; i < samples; i++) {
        const t = samples === 1 ? 0 : (i / (samples - 1)) * 2 - 1;
        ctx.drawImage(scratch, t * dx, t * dy);
      }
      ctx.restore();
      continue;
    }

    if (id === 'radial-blur' || id === 'zoom-blur' || id === 'radial-zoom' || id === 'spin-blur' || id === 'dynamic-zoom') {
      const strength = numParam(p, id === 'radial-blur' ? 'amount' : id === 'spin-blur' ? 'angle' : id === 'dynamic-zoom' ? 'blurAmount' : 'strength', 22);
      const cx = (numParam(p, 'centerX', 50) / 100) * w;
      const cy = (numParam(p, 'centerY', 50) / 100) * h;
      const isSpin = id === 'spin-blur' || (id === 'radial-blur' && strParam(p, 'mode', 'spin') === 'spin');
      const samples = 10;
      const scratch = getScratch('A', w, h);
      const sctx = scratch.getContext('2d')!;
      sctx.clearRect(0, 0, w, h);
      sctx.drawImage(canvas, 0, 0);
      ctx.save();
      ctx.clearRect(0, 0, w, h);
      ctx.globalAlpha = 1 / samples;
      for (let i = 0; i < samples; i++) {
        const f = i / (samples - 1) - 0.5;
        ctx.save();
        ctx.translate(cx, cy);
        if (isSpin) {
          ctx.rotate((f * strength * Math.PI) / 180);
        } else {
          const s = 1 + (i / samples) * (strength / 160);
          ctx.scale(s, s);
        }
        ctx.drawImage(scratch, -cx, -cy);
        ctx.restore();
      }
      ctx.restore();
      continue;
    }

    if (id === 'focus-blur' || id === 'background-blur' || id === 'tilt-shift' || id === 'depth-of-field') {
      const blurAmt = numParam(p, 'blurAmount', 18);
      const scratch = getScratch('A', w, h);
      const blurred = getScratch('B', w, h);
      scratch.getContext('2d')!.clearRect(0, 0, w, h);
      scratch.getContext('2d')!.drawImage(canvas, 0, 0);
      const bctx = blurred.getContext('2d')!;
      bctx.save();
      bctx.clearRect(0, 0, w, h);
      bctx.filter = `blur(${Math.max(1, blurAmt * 0.6)}px)`;
      bctx.drawImage(scratch, 0, 0);
      bctx.restore();

      // Mask sharp center over blurred background
      bctx.save();
      bctx.globalCompositeOperation = 'destination-over';
      bctx.restore();

      ctx.save();
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(blurred, 0, 0);
      ctx.beginPath();
      if (id === 'tilt-shift' || id === 'depth-of-field') {
        const bandY = (numParam(p, id === 'tilt-shift' ? 'bandPosition' : 'focusPlane', 50) / 100) * h;
        const bandH = (numParam(p, 'bandWidth', 26) / 100) * h;
        const ang = (numParam(p, 'angle', 0) * Math.PI) / 180;
        ctx.translate(w / 2, bandY);
        ctx.rotate(ang);
        ctx.rect(-w, -bandH / 2, w * 2, bandH);
      } else {
        const cx = (numParam(p, 'centerX', 50) / 100) * w;
        const cy = (numParam(p, 'centerY', 50) / 100) * h;
        const rad = (numParam(p, id === 'focus-blur' ? 'focusSize' : 'centerClear', 40) / 100) * Math.min(w, h) * 0.65;
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      }
      ctx.clip();
      ctx.drawImage(scratch, 0, 0);
      ctx.restore();
      continue;
    }

    if (id === 'dream-blur' || id === 'lens-blur' || id === 'bokeh-blur') {
      const radius = numParam(p, 'radius', 18);
      const mix = numParam(p, id === 'dream-blur' ? 'mix' : id === 'bokeh-blur' ? 'bokehIntensity' : 'highlightBoost', 45) / 100;
      const scratch = getScratch('A', w, h);
      const sctx = scratch.getContext('2d')!;
      sctx.save();
      sctx.clearRect(0, 0, w, h);
      sctx.filter = `blur(${Math.max(1, radius * 0.6)}px) brightness(${id === 'dream-blur' ? 1.15 : 1.25})`;
      sctx.drawImage(canvas, 0, 0);
      sctx.restore();
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = clamp(mix, 0, 1);
      ctx.drawImage(scratch, 0, 0);
      ctx.restore();
      continue;
    }

    // ============= GLOW & LIGHTING EFFECTS =============
    if (
      id === 'glow' || id === 'advanced-glow' || id === 'neon-glow' ||
      id === 'outer-glow' || id === 'bloom' || id === 'audio-reactive-glow'
    ) {
      const radius = numParam(p, id === 'advanced-glow' ? 'haloRadius' : 'radius', 22);
      let intensity = numParam(p, 'intensity', 90) / 100;
      if (id === 'audio-reactive-glow') {
        const sens = numParam(p, 'sensitivity', 80) / 100;
        intensity = clamp(0.3 + ctxInfo.audioEnergy * sens * 1.4, 0, 2.2);
      }
      const tint = strParam(p, 'color', '');
      const blend = strParam(p, 'blendMode', 'screen') as GlobalCompositeOperation;

      const scratch = getScratch('A', w, h);
      const sctx = scratch.getContext('2d')!;
      sctx.save();
      sctx.clearRect(0, 0, w, h);
      sctx.filter = `blur(${Math.max(1, radius * 0.65)}px) brightness(1.35) saturate(1.4)`;
      sctx.drawImage(canvas, 0, 0);
      if (tint && id !== 'bloom') {
        sctx.globalCompositeOperation = 'source-atop';
        sctx.globalAlpha = 0.45;
        sctx.fillStyle = tint;
        sctx.fillRect(0, 0, w, h);
      }
      sctx.restore();

      ctx.save();
      ctx.globalCompositeOperation = blend || 'screen';
      ctx.globalAlpha = clamp(intensity, 0, 1);
      ctx.drawImage(scratch, 0, 0);
      if (intensity > 1) {
        ctx.globalAlpha = clamp(intensity - 1, 0, 1);
        ctx.drawImage(scratch, 0, 0);
      }
      ctx.restore();
      continue;
    }

    if (id === 'inner-glow') {
      const size = numParam(p, 'size', 25) / 100;
      const intensity = numParam(p, 'intensity', 60) / 100;
      const color = strParam(p, 'color', '#60a5fa');
      const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * (0.5 - size * 0.45), w / 2, h / 2, Math.max(w, h) * 0.7);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, color);
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = clamp(intensity, 0, 1);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
      continue;
    }

    if (id === 'light-rays' || id === 'god-rays' || id === 'volumetric-lighting') {
      const cx = (numParam(p, 'centerX', 45) / 100) * w;
      const cy = (numParam(p, 'centerY', 20) / 100) * h;
      const intensity = numParam(p, id === 'god-rays' ? 'density' : id === 'volumetric-lighting' ? 'haze' : 'intensity', 65) / 100;
      const color = strParam(p, 'color', '#fde68a');
      const rgb = hexToRgb(color);
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < 7; i++) {
        const ang = (i / 7) * Math.PI * 0.9 + 0.2;
        const len = Math.max(w, h) * 1.2;
        const grad = ctx.createLinearGradient(cx, cy, cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
        grad.addColorStop(0, `rgba(${rgb.r},${rgb.g},${rgb.b},${(0.28 * intensity).toFixed(2)})`);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(ang - 0.08) * len, cy + Math.sin(ang - 0.08) * len);
        ctx.lineTo(cx + Math.cos(ang + 0.08) * len, cy + Math.sin(ang + 0.08) * len);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      continue;
    }

    if (id === 'lens-flare') {
      const fx = (numParam(p, 'posX', 28) / 100) * w;
      const fy = (numParam(p, 'posY', 25) / 100) * h;
      const intensity = numParam(p, 'intensity', 80) / 100;
      const streak = numParam(p, 'anamorphicStreak', 60) / 100;
      const rgb = hexToRgb(strParam(p, 'color', '#60a5fa'));
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const core = ctx.createRadialGradient(fx, fy, 1, fx, fy, Math.min(w, h) * 0.35);
      core.addColorStop(0, `rgba(255,255,255,${clamp(intensity, 0, 1)})`);
      core.addColorStop(0.2, `rgba(${rgb.r},${rgb.g},${rgb.b},${clamp(intensity * 0.6, 0, 1)})`);
      core.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = core;
      ctx.fillRect(0, 0, w, h);

      if (streak > 0.05) {
        const sg = ctx.createLinearGradient(fx - w * 0.5 * streak, fy, fx + w * 0.5 * streak, fy);
        sg.addColorStop(0, 'rgba(0,0,0,0)');
        sg.addColorStop(0.5, `rgba(${rgb.r},${rgb.g},${rgb.b},${(0.75 * intensity).toFixed(2)})`);
        sg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = sg;
        ctx.fillRect(0, fy - Math.max(2, h * 0.012), w, Math.max(4, h * 0.024));
      }
      // Secondary ghost rings along axis through center
      const dx = w / 2 - fx;
      const dy = h / 2 - fy;
      for (const mult of [0.6, 1.35, 1.8]) {
        const gx = fx + dx * mult;
        const gy = fy + dy * mult;
        ctx.fillStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},${(0.14 * intensity).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(gx, gy, Math.min(w, h) * (0.04 * mult), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      continue;
    }

    if (id === 'light-leaks') {
      const intensity = numParam(p, 'intensity', 65) / 100;
      const pos = (numParam(p, 'position', 30) / 100) * w;
      const rgb = hexToRgb(strParam(p, 'color', '#f97316'));
      const grad = ctx.createRadialGradient(pos, h * 0.25, 4, pos, h * 0.35, Math.max(w, h) * 0.65);
      grad.addColorStop(0, `rgba(255,220,160,${(0.75 * intensity).toFixed(2)})`);
      grad.addColorStop(0.35, `rgba(${rgb.r},${rgb.g},${rgb.b},${(0.55 * intensity).toFixed(2)})`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
      continue;
    }

    if (id === 'light-sweep') {
      const auto = boolParam(p, 'animate', true);
      const centerPct = auto ? ((ctxInfo.time * 45) % 140) - 20 : numParam(p, 'center', 50);
      const bw = (numParam(p, 'width', 18) / 100) * w;
      const ang = (numParam(p, 'angle', 30) * Math.PI) / 180;
      const intensity = numParam(p, 'intensity', 85) / 100;
      const cx = (centerPct / 100) * w;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.translate(cx, h / 2);
      ctx.rotate(ang);
      const g = ctx.createLinearGradient(-bw, 0, bw, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.5, `rgba(255,255,255,${clamp(intensity * 0.75, 0, 1)})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(-bw, -h, bw * 2, h * 2);
      ctx.restore();
      continue;
    }

    if (id === 'spotlight') {
      const tx = (numParam(p, 'posX', 50) / 100) * w;
      const ty = (numParam(p, 'posY', 50) / 100) * h;
      const rad = (numParam(p, 'radius', 36) / 100) * Math.max(w, h);
      const dim = numParam(p, 'ambientDim', 75) / 100;
      const g = ctx.createRadialGradient(tx, ty, rad * 0.25, tx, ty, rad);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, `rgba(0,0,0,${clamp(dim, 0, 0.96)})`);
      ctx.save();
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
      continue;
    }

    if (id === 'flash' || id === 'flicker' || id === 'strobe' || id === 'exposure-flash' || id === 'film-flicker') {
      if (id === 'flash') {
        const power = numParam(p, 'intensity', 70) / 100;
        const pulse = Math.max(0, Math.sin(ctxInfo.time * Math.PI * 4)) * power;
        ctx.save();
        ctx.globalAlpha = clamp(pulse, 0, 1);
        ctx.fillStyle = strParam(p, 'color', '#ffffff');
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      } else if (id === 'strobe') {
        const rate = numParam(p, 'rate', 8);
        const duty = numParam(p, 'duty', 35) / 100;
        const phase = (ctxInfo.time * rate) % 1;
        if (phase < duty) {
          ctx.save();
          ctx.fillStyle = 'rgba(255,255,255,0.65)';
          ctx.globalCompositeOperation = 'screen';
          ctx.fillRect(0, 0, w, h);
          ctx.restore();
        }
      } else {
        const amt = numParam(p, id === 'exposure-flash' ? 'boost' : 'intensity', 35);
        const spd = numParam(p, id === 'exposure-flash' ? 'rate' : 'speed', 16);
        const delta = Math.sin(ctxInfo.time * spd * Math.PI) * (id === 'exposure-flash' ? amt * 0.25 : amt / 200);
        if (delta > 0) {
          ctx.save();
          ctx.fillStyle = `rgba(255,255,255,${clamp(delta, 0, 0.7)})`;
          ctx.globalCompositeOperation = 'screen';
          ctx.fillRect(0, 0, w, h);
          ctx.restore();
        } else {
          ctx.save();
          ctx.fillStyle = `rgba(0,0,0,${clamp(-delta, 0, 0.7)})`;
          ctx.fillRect(0, 0, w, h);
          ctx.restore();
        }
      }
      continue;
    }

    if (id === 'drop-shadow') {
      const col = strParam(p, 'color', '#000000');
      const opacity = numParam(p, 'opacity', 75) / 100;
      const dist = numParam(p, 'distance', 18);
      const ang = (numParam(p, 'angle', 135) * Math.PI) / 180;
      const blur = numParam(p, 'blur', 16);
      const scratch = getScratch('A', w, h);
      scratch.getContext('2d')!.clearRect(0, 0, w, h);
      scratch.getContext('2d')!.drawImage(canvas, 0, 0);
      ctx.save();
      ctx.clearRect(0, 0, w, h);
      ctx.shadowColor = col;
      ctx.shadowBlur = blur;
      ctx.shadowOffsetX = Math.cos(ang) * dist;
      ctx.shadowOffsetY = Math.sin(ang) * dist;
      ctx.globalAlpha = clamp(opacity, 0, 1);
      ctx.drawImage(scratch, 0, 0);
      ctx.shadowColor = 'transparent';
      ctx.globalAlpha = 1;
      ctx.drawImage(scratch, 0, 0);
      ctx.restore();
      continue;
    }

    // ============= GENERATE / MATTE / OVERLAY EFFECTS =============
    if (id === 'vignette') {
      const amt = numParam(p, 'amount', 55) / 100;
      const size = numParam(p, 'size', 62) / 100;
      const feather = Math.max(0.05, numParam(p, 'feather', 55) / 100);
      const rgb = hexToRgb(strParam(p, 'color', '#000000'));
      const outer = Math.hypot(w / 2, h / 2);
      const inner = outer * size * (1 - feather * 0.5);
      const g = ctx.createRadialGradient(w / 2, h / 2, Math.max(1, inner), w / 2, h / 2, outer);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, `rgba(${rgb.r},${rgb.g},${rgb.b},${clamp(amt, 0, 1)})`);
      ctx.save();
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
      continue;
    }

    if (id === 'crop-effect') {
      const barH = (numParam(p, 'barHeight', 12) / 100) * h;
      ctx.save();
      ctx.fillStyle = strParam(p, 'color', '#000000');
      ctx.fillRect(0, 0, w, barH);
      ctx.fillRect(0, h - barH, w, barH);
      ctx.restore();
      continue;
    }

    if (id === 'stroke-outline') {
      const sw = numParam(p, 'width', 8);
      ctx.save();
      ctx.strokeStyle = strParam(p, 'color', '#ffffff');
      ctx.lineWidth = sw;
      ctx.strokeRect(sw / 2, sw / 2, w - sw, h - sw);
      ctx.restore();
      continue;
    }

    if (id === 'bevel-emboss') {
      const size = numParam(p, 'size', 10);
      const int = numParam(p, 'intensity', 70) / 100;
      ctx.save();
      ctx.fillStyle = `rgba(255,255,255,${0.35 * int})`;
      ctx.fillRect(0, 0, w, size);
      ctx.fillRect(0, 0, size, h);
      ctx.fillStyle = `rgba(0,0,0,${0.45 * int})`;
      ctx.fillRect(0, h - size, w, size);
      ctx.fillRect(w - size, 0, size, h);
      ctx.restore();
      continue;
    }

    if (id === 'solid-color') {
      ctx.save();
      ctx.globalAlpha = numParam(p, 'opacity', 100) / 100;
      ctx.fillStyle = strParam(p, 'color', '#7c3aed');
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
      continue;
    }

    if (id === 'gradient') {
      const ang = (numParam(p, 'angle', 45) * Math.PI) / 180;
      const g = ctx.createLinearGradient(
        w / 2 - Math.cos(ang) * w * 0.5,
        h / 2 - Math.sin(ang) * h * 0.5,
        w / 2 + Math.cos(ang) * w * 0.5,
        h / 2 + Math.sin(ang) * h * 0.5
      );
      g.addColorStop(0, strParam(p, 'startColor', '#7c3aed'));
      g.addColorStop(1, strParam(p, 'endColor', '#2563eb'));
      ctx.save();
      ctx.globalAlpha = numParam(p, 'opacity', 100) / 100;
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
      continue;
    }

    if (id === 'grid') {
      const step = Math.max(8, numParam(p, 'cellSize', 48));
      ctx.save();
      ctx.globalAlpha = numParam(p, 'opacity', 65) / 100;
      ctx.strokeStyle = strParam(p, 'color', '#8b5cf6');
      ctx.lineWidth = numParam(p, 'lineWidth', 2);
      ctx.beginPath();
      for (let x = 0; x <= w; x += step) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
      }
      for (let y = 0; y <= h; y += step) {
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
      }
      ctx.stroke();
      ctx.restore();
      continue;
    }

    if (id === 'checkerboard') {
      const size = Math.max(6, numParam(p, 'size', 32));
      const cA = strParam(p, 'colorA', '#1e1b4b');
      const cB = strParam(p, 'colorB', '#3b82f6');
      ctx.save();
      ctx.globalAlpha = numParam(p, 'opacity', 80) / 100;
      for (let y = 0; y < h; y += size) {
        for (let x = 0; x < w; x += size) {
          ctx.fillStyle = (Math.floor(x / size) + Math.floor(y / size)) % 2 === 0 ? cA : cB;
          ctx.fillRect(x, y, size, size);
        }
      }
      ctx.restore();
      continue;
    }

    if (id === 'color-bars') {
      const bars = ['#ffffff', '#facc15', '#22d3ee', '#4ade80', '#e879f9', '#ef4444', '#3b82f6'];
      ctx.save();
      ctx.globalAlpha = numParam(p, 'opacity', 100) / 100;
      const bw = w / bars.length;
      bars.forEach((c, idx) => {
        ctx.fillStyle = c;
        ctx.fillRect(idx * bw, 0, bw + 1, h);
      });
      ctx.restore();
      continue;
    }

    if (id === 'particle-generator') {
      const count = clamp(Math.round(numParam(p, 'count', 45)), 5, 160);
      const size = numParam(p, 'size', 6);
      const speed = numParam(p, 'speed', 1.2);
      const col = strParam(p, 'color', '#c4b5fd');
      const rng = seededRandom(404);
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < count; i++) {
        const bx = rng() * w;
        const by = rng() * h;
        const vx = (rng() - 0.5) * 40 * speed;
        const vy = -(18 + rng() * 45) * speed;
        const px = ((bx + vx * ctxInfo.time) % w + w) % w;
        const py = ((by + vy * ctxInfo.time) % h + h) % h;
        const r = Math.max(1.5, size * (0.4 + rng() * 0.8) * (w / 640));
        ctx.globalAlpha = 0.25 + rng() * 0.6;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      continue;
    }

    if (id === 'date-stamp' || (id === 'vhs' && boolParam(p, 'dateStamp', true))) {
      const stampText = id === 'date-stamp' ? strParam(p, 'format', '1998-07-14') : 'PLAY  1998-07-14  08:42 PM';
      // Continue into pixel loop if VHS, only draw stamp right here if date-stamp
      if (id === 'date-stamp') {
        ctx.save();
        ctx.font = `bold ${Math.max(12, Math.round(h * 0.045))}px "JetBrains Mono", monospace`;
        ctx.fillStyle = '#fb923c';
        ctx.shadowColor = 'rgba(0,0,0,0.85)';
        ctx.shadowBlur = 4;
        ctx.fillText(stampText, w * 0.06, h * 0.9);
        ctx.restore();
        continue;
      }
    }

    // ============= PIXEL-BUFFER ALGORITHMS (ImageData) =============
    const imgData = ctx.getImageData(0, 0, w, h);
    const src = new Uint8ClampedArray(imgData.data);
    const dst = imgData.data;
    const totalPixels = w * h;

    if (id === 'rgb-split' || id === 'rgb-offset') {
      const rx = Math.round(numParam(p, id === 'rgb-split' ? 'redX' : 'offsetX', 12));
      const ry = Math.round(numParam(p, id === 'rgb-split' ? 'redY' : 'offsetY', 0));
      const gx = Math.round(numParam(p, 'greenX', 0));
      const gy = Math.round(numParam(p, 'greenY', 0));
      const bx = Math.round(numParam(p, id === 'rgb-split' ? 'blueX' : 'offsetX', -12) * (id === 'rgb-offset' ? -1 : 1));
      const by = Math.round(numParam(p, id === 'rgb-split' ? 'blueY' : 'offsetY', 0) * (id === 'rgb-offset' ? -1 : 1));
      const mix = numParam(p, 'intensity', 100) / 100;

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          const rIdx = (clamp(y + ry, 0, h - 1) * w + clamp(x + rx, 0, w - 1)) * 4;
          const gIdx = (clamp(y + gy, 0, h - 1) * w + clamp(x + gx, 0, w - 1)) * 4;
          const bIdx = (clamp(y + by, 0, h - 1) * w + clamp(x + bx, 0, w - 1)) * 4;
          dst[i] = lerp(src[i], src[rIdx], mix);
          dst[i + 1] = lerp(src[i + 1], src[gIdx + 1], mix);
          dst[i + 2] = lerp(src[i + 2], src[bIdx + 2], mix);
        }
      }
      ctx.putImageData(imgData, 0, 0);
      continue;
    }

    if (id === 'chromatic-aberration') {
      const rShift = numParam(p, 'redShift', 10) / 100;
      const bShift = numParam(p, 'blueShift', -10) / 100;
      const cx = (numParam(p, 'centerX', 50) / 100) * w;
      const cy = (numParam(p, 'centerY', 50) / 100) * h;
      const mix = numParam(p, 'intensity', 85) / 100;

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const dx = x - cx;
          const dy = y - cy;
          const rx = clamp(Math.round(cx + dx * (1 - rShift)), 0, w - 1);
          const ry = clamp(Math.round(cy + dy * (1 - rShift)), 0, h - 1);
          const bx = clamp(Math.round(cx + dx * (1 - bShift)), 0, w - 1);
          const by = clamp(Math.round(cy + dy * (1 - bShift)), 0, h - 1);
          const i = (y * w + x) * 4;
          dst[i] = lerp(src[i], src[(ry * w + rx) * 4], mix);
          dst[i + 2] = lerp(src[i + 2], src[(by * w + bx) * 4 + 2], mix);
        }
      }
      ctx.putImageData(imgData, 0, 0);
      continue;
    }

    if (
      id === 'digital-glitch' || id === 'vhs-glitch' || id === 'signal-glitch' ||
      id === 'scanline-glitch' || id === 'datamosh' || id === 'screen-tear' ||
      id === 'displacement-glitch' || id === 'digital-corruption' || id === 'interference' ||
      id === 'vhs' || id === 'vhs-tracking' || id === 'tape-distortion' || id === 'crt-screen' ||
      id === 'old-tv' || id === 'scanlines'
    ) {
      const intensity = numParam(p, 'intensity', numParam(p, 'severity', numParam(p, 'wear', 50))) / 100;
      const seed = Math.round(numParam(p, 'seed', 17) + Math.floor(ctxInfo.time * numParam(p, 'frequency', 12)));
      const rng = seededRandom(seed);
      const blockH = Math.max(2, Math.round(numParam(p, 'blockSize', 22)));
      const horizTear = numParam(p, 'horizontalDistortion', numParam(p, 'shift', 32));
      const rgbSep = Math.round(numParam(p, 'rgbSeparation', numParam(p, 'chromaShift', 10)));

      // Generate row offsets
      const rowOffset = new Int32Array(h);
      if (id === 'screen-tear') {
        const tearY = Math.floor((numParam(p, 'tearY', 52) / 100) * h);
        const shift = Math.round(numParam(p, 'shift', 45));
        for (let y = tearY; y < h; y++) rowOffset[y] = shift;
      } else if (id === 'scanline-glitch') {
        const off = Math.round(numParam(p, 'offset', 18));
        const lh = Math.max(1, Math.round(numParam(p, 'lineHeight', 3)));
        for (let y = 0; y < h; y++) {
          rowOffset[y] = Math.floor(y / lh) % 2 === 0 ? off : -off;
        }
      } else if (id === 'vhs-tracking' || id === 'tape-distortion' || id === 'vhs') {
        const trackY = ((ctxInfo.time * 0.35) % 1) * h;
        const barH = h * 0.14;
        for (let y = 0; y < h; y++) {
          const dist = Math.abs(y - trackY);
          const warble = Math.sin(y * 0.08 + ctxInfo.time * 12) * 4 * intensity;
          const trackPush = dist < barH ? (Math.sin((y - trackY) * 0.4) * 26 * intensity) : 0;
          rowOffset[y] = Math.round(warble + trackPush);
        }
      } else if (id !== 'scanlines' && id !== 'crt-screen') {
        for (let y = 0; y < h; y += blockH) {
          const hit = rng() < clamp(intensity * 0.55, 0.08, 0.75);
          const off = hit ? Math.round((rng() * 2 - 1) * horizTear * intensity) : 0;
          for (let yy = y; yy < Math.min(h, y + blockH); yy++) {
            rowOffset[yy] = off;
          }
        }
      }

      const scanDark = id === 'scanlines'
        ? numParam(p, 'opacity', 45) / 100
        : id === 'crt-screen' || id === 'vhs' || id === 'old-tv'
          ? numParam(p, 'scanlines', 35) / 100
          : numParam(p, 'scanlineAmount', 20) / 100;
      const lineStep = Math.max(2, Math.round(numParam(p, 'spacing', 4)));

      for (let y = 0; y < h; y++) {
        const off = rowOffset[y];
        const scanMul = (y % lineStep === 0 && scanDark > 0.01) ? (1 - scanDark * 0.65) : 1;
        for (let x = 0; x < w; x++) {
          const sx = ((x + off) % w + w) % w;
          const rx = clamp(sx + rgbSep, 0, w - 1);
          const bx = clamp(sx - rgbSep, 0, w - 1);
          const di = (y * w + x) * 4;
          const si = (y * w + sx) * 4;
          let r = src[(y * w + rx) * 4] * scanMul;
          let g = src[si + 1] * scanMul;
          let b = src[(y * w + bx) * 4 + 2] * scanMul;

          if (id === 'old-tv') {
            const lum = r * 0.3 + g * 0.59 + b * 0.11;
            const noise = (rng() - 0.5) * 45 * intensity;
            r = lum + noise;
            g = lum + noise;
            b = lum + noise;
          } else if (id === 'digital-corruption' && Math.abs(off) > 4) {
            r = 255 - r;
          }
          dst[di] = clamp(r, 0, 255);
          dst[di + 1] = clamp(g, 0, 255);
          dst[di + 2] = clamp(b, 0, 255);
        }
      }
      ctx.putImageData(imgData, 0, 0);

      if (id === 'vhs' && boolParam(p, 'dateStamp', true)) {
        ctx.save();
        ctx.font = `bold ${Math.max(12, Math.round(h * 0.045))}px "JetBrains Mono", monospace`;
        ctx.fillStyle = '#e5e7eb';
        ctx.fillText('PLAY  SP  0:00:14', w * 0.06, h * 0.12);
        ctx.fillStyle = '#fb923c';
        ctx.fillText("JUL 14 '98", w * 0.06, h * 0.9);
        ctx.restore();
      }
      continue;
    }

    if (id === 'pixel-glitch') {
      const bs = Math.max(4, Math.round(numParam(p, 'blockSize', 24)));
      const density = numParam(p, 'density', 25) / 100;
      const rng = seededRandom(Math.round(numParam(p, 'seed', 33) + Math.floor(ctxInfo.time * 10)));
      for (let by = 0; by < h; by += bs) {
        for (let bx = 0; bx < w; bx += bs) {
          if (rng() < density) {
            const sx = Math.floor(rng() * Math.max(1, w - bs));
            const sy = Math.floor(rng() * Math.max(1, h - bs));
            for (let yy = 0; yy < bs && by + yy < h; yy++) {
              for (let xx = 0; xx < bs && bx + xx < w; xx++) {
                const di = ((by + yy) * w + (bx + xx)) * 4;
                const si = ((sy + yy) * w + (sx + xx)) * 4;
                dst[di] = src[si];
                dst[di + 1] = src[si + 1];
                dst[di + 2] = src[si + 2];
              }
            }
          }
        }
      }
      ctx.putImageData(imgData, 0, 0);
      continue;
    }

    if (id === 'pixel-sorting') {
      const thresh = numParam(p, 'threshold', 140);
      const strength = numParam(p, 'strength', 65) / 100;
      for (let y = 0; y < h; y++) {
        let start = -1;
        for (let x = 0; x <= w; x++) {
          const lum = x < w
            ? (src[(y * w + x) * 4] * 0.3 + src[(y * w + x) * 4 + 1] * 0.59 + src[(y * w + x) * 4 + 2] * 0.11)
            : -1;
          if (lum >= thresh && start === -1) {
            start = x;
          } else if ((lum < thresh || x === w) && start !== -1) {
            const end = Math.min(x, start + Math.max(2, Math.floor((x - start) * strength)));
            const rowSlice: { r: number; g: number; b: number; l: number }[] = [];
            for (let k = start; k < end; k++) {
              const i = (y * w + k) * 4;
              rowSlice.push({ r: src[i], g: src[i + 1], b: src[i + 2], l: src[i] + src[i + 1] + src[i + 2] });
            }
            rowSlice.sort((a, b) => a.l - b.l);
            for (let k = start; k < end; k++) {
              const i = (y * w + k) * 4;
              const item = rowSlice[k - start];
              dst[i] = item.r;
              dst[i + 1] = item.g;
              dst[i + 2] = item.b;
            }
            start = -1;
          }
        }
      }
      ctx.putImageData(imgData, 0, 0);
      continue;
    }

    if (id === 'color-channel-shift' || id === 'rgb-wave' || id === 'ghosting') {
      const amt = numParam(p, id === 'ghosting' ? 'distance' : id === 'rgb-wave' ? 'amplitude' : 'shiftAmount', 16);
      const ang = (numParam(p, 'angle', 30) * Math.PI) / 180;
      const freq = numParam(p, 'frequency', 6);
      const speed = numParam(p, 'speed', 2);
      const ox = Math.round(Math.cos(ang) * amt);
      const oy = Math.round(Math.sin(ang) * amt);
      for (let y = 0; y < h; y++) {
        const wave = id === 'rgb-wave' ? Math.round(Math.sin((y / h) * freq * Math.PI * 2 + ctxInfo.time * speed) * amt) : 0;
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          if (id === 'rgb-wave') {
            const rx = clamp(x + wave, 0, w - 1);
            const bx = clamp(x - wave, 0, w - 1);
            dst[i] = src[(y * w + rx) * 4];
            dst[i + 2] = src[(y * w + bx) * 4 + 2];
          } else if (id === 'ghosting') {
            const op = numParam(p, 'opacity', 45) / 100;
            const gx = clamp(x - Math.round(amt), 0, w - 1);
            const gi = (y * w + gx) * 4;
            dst[i] = lerp(src[i], src[gi], op);
            dst[i + 1] = lerp(src[i + 1], src[gi + 1] * 0.8, op);
            dst[i + 2] = lerp(src[i + 2], src[gi + 2] * 1.15, op);
          } else {
            const rx = clamp(x + ox, 0, w - 1);
            const ry = clamp(y + oy, 0, h - 1);
            const bx = clamp(x - ox, 0, w - 1);
            const by = clamp(y - oy, 0, h - 1);
            dst[i] = src[(ry * w + rx) * 4];
            dst[i + 2] = src[(by * w + bx) * 4 + 2];
          }
        }
      }
      ctx.putImageData(imgData, 0, 0);
      continue;
    }

    // ============= DISTORTION EFFECTS =============
    if (
      id === 'wave-warp' || id === 'turbulent-displace' || id === 'ripple' ||
      id === 'twirl' || id === 'spherize' || id === 'bulge' || id === 'pinch' ||
      id === 'fisheye' || id === 'lens-distortion' || id === 'displacement-map' ||
      id === 'perspective-warp' || id === 'mesh-warp' || id === 'liquify' ||
      id === 'heat-distortion' || id === 'water-distortion' || id === 'rolling-distortion' ||
      id === 'mirror-distortion' || id === 'kaleidoscope' || id === 'stretch' || id === 'skew'
    ) {
      const cx = (numParam(p, 'centerX', 50) / 100) * w;
      const cy = (numParam(p, 'centerY', 50) / 100) * h;
      const maxR = Math.min(w, h) * 0.5;

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          let sx = x;
          let sy = y;

          if (id === 'wave-warp') {
            const wh = numParam(p, 'waveHeight', 18);
            const ww = Math.max(8, numParam(p, 'waveWidth', 120));
            const dir = (numParam(p, 'direction', 0) * Math.PI) / 180;
            const spd = numParam(p, 'speed', 2);
            const proj = x * Math.cos(dir) + y * Math.sin(dir);
            const off = Math.sin((proj / ww) * Math.PI * 2 + ctxInfo.time * spd * 3) * wh;
            sx = x - Math.sin(dir) * off;
            sy = y + Math.cos(dir) * off;
          } else if (id === 'turbulent-displace' || id === 'heat-distortion' || id === 'water-distortion') {
            const amt = numParam(p, id === 'water-distortion' ? 'waveDepth' : id === 'heat-distortion' ? 'intensity' : 'amount', 24);
            const sz = Math.max(8, numParam(p, 'size', 60));
            const evo = numParam(p, 'evolution', 0) * 0.02 + ctxInfo.time * numParam(p, 'speed', 1.2) * 0.9;
            const n1 = fbm2D(x / sz + evo, y / sz, 2, 11) * 2 - 1;
            const n2 = fbm2D(x / sz, y / sz + evo + 5.7, 2, 23) * 2 - 1;
            sx = x + n1 * amt;
            sy = y + n2 * amt;
          } else if (id === 'ripple') {
            const amt = numParam(p, 'amount', 16);
            const freq = numParam(p, 'frequency', 18);
            const spd = numParam(p, 'speed', 3);
            const dx = x - cx;
            const dy = y - cy;
            const dist = Math.hypot(dx, dy) || 1;
            const wave = Math.sin((dist / maxR) * freq - ctxInfo.time * spd * 4) * amt;
            sx = x + (dx / dist) * wave;
            sy = y + (dy / dist) * wave;
          } else if (id === 'twirl') {
            const angle = (numParam(p, 'angle', 90) * Math.PI) / 180;
            const rad = (numParam(p, 'radius', 55) / 100) * maxR;
            const dx = x - cx;
            const dy = y - cy;
            const d = Math.hypot(dx, dy);
            if (d < rad) {
              const pct = 1 - d / rad;
              const theta = pct * pct * angle;
              const s = Math.sin(theta);
              const c = Math.cos(theta);
              sx = cx + dx * c - dy * s;
              sy = cy + dx * s + dy * c;
            }
          } else if (id === 'spherize' || id === 'bulge' || id === 'pinch') {
            const rawStr = id === 'spherize'
              ? numParam(p, 'amount', 65) / 100
              : id === 'bulge'
                ? numParam(p, 'strength', 55) / 100
                : -numParam(p, 'strength', 55) / 100;
            const rad = (numParam(p, 'radius', 55) / 100) * maxR;
            const dx = x - cx;
            const dy = y - cy;
            const d = Math.hypot(dx, dy);
            if (d < rad && d > 0) {
              const rn = d / rad;
              const factor = rawStr >= 0
                ? Math.pow(rn, 1 - rawStr * 0.65)
                : Math.pow(rn, 1 + Math.abs(rawStr) * 1.4);
              const scale = (factor * rad) / d;
              sx = cx + dx * scale;
              sy = cy + dy * scale;
            }
          } else if (id === 'fisheye' || id === 'lens-distortion') {
            const curve = id === 'fisheye'
              ? numParam(p, 'amount', 65) / 100
              : -numParam(p, 'curvature', -35) / 100;
            const zoom = numParam(p, id === 'fisheye' ? 'zoom' : 'scale', 100) / 100;
            const nx = (x - w / 2) / (w / 2);
            const ny = (y - h / 2) / (h / 2);
            const r2 = nx * nx + ny * ny;
            const factor = (1 + curve * r2) / Math.max(0.2, zoom);
            sx = w / 2 + nx * factor * (w / 2);
            sy = h / 2 + ny * factor * (h / 2);
          } else if (id === 'displacement-map') {
            const hd = numParam(p, 'horizDisp', 24);
            const vd = numParam(p, 'vertDisp', 24);
            const ch = strParam(p, 'channel', 'luma');
            const si = (y * w + x) * 4;
            const val = ch === 'red' ? src[si] / 255 : ch === 'green' ? src[si + 1] / 255 : (src[si] * 0.3 + src[si + 1] * 0.59 + src[si + 2] * 0.11) / 255;
            sx = x + (val - 0.5) * 2 * hd;
            sy = y + (val - 0.5) * 2 * vd;
          } else if (id === 'perspective-warp') {
            const tx = numParam(p, 'tiltX', 20) / 100;
            const ty = numParam(p, 'tiltY', 0) / 100;
            const ny = (y / h) - 0.5;
            const nx = (x / w) - 0.5;
            sx = w / 2 + (nx * w) / Math.max(0.25, 1 + ny * tx);
            sy = h / 2 + (ny * h) / Math.max(0.25, 1 + nx * ty);
          } else if (id === 'mesh-warp') {
            const bx = numParam(p, 'bendX', 22);
            const by = numParam(p, 'bendY', 12);
            sx = x + Math.sin((y / h) * Math.PI) * bx;
            sy = y + Math.sin((x / w) * Math.PI) * by;
          } else if (id === 'liquify') {
            const px = numParam(p, 'pushX', 28);
            const py = numParam(p, 'pushY', -18);
            const rad = (numParam(p, 'radius', 45) / 100) * maxR;
            const d = Math.hypot(x - w / 2, y - h / 2);
            if (d < rad) {
              const f = Math.pow(1 - d / rad, 2);
              sx = x - px * f;
              sy = y - py * f;
            }
          } else if (id === 'rolling-distortion') {
            const skew = numParam(p, 'skewAmount', 25);
            const spd = numParam(p, 'speed', 4);
            sx = x + Math.sin((y / h) * Math.PI * 2 + ctxInfo.time * spd) * skew;
          } else if (id === 'mirror-distortion') {
            const axis = strParam(p, 'axis', 'horizontal');
            if (axis === 'horizontal' || axis === 'quad') {
              sx = x > w / 2 ? w - 1 - x : x;
            }
            if (axis === 'vertical' || axis === 'quad') {
              sy = y > h / 2 ? h - 1 - y : y;
            }
          } else if (id === 'kaleidoscope') {
            const segs = Math.max(3, Math.round(numParam(p, 'segments', 6)));
            const rot = (numParam(p, 'rotation', 0) * Math.PI) / 180;
            const dx = x - w / 2;
            const dy = y - h / 2;
            const r = Math.hypot(dx, dy);
            let theta = Math.atan2(dy, dx) + rot;
            const sector = (Math.PI * 2) / segs;
            theta = ((theta % sector) + sector) % sector;
            if (theta > sector / 2) theta = sector - theta;
            sx = w / 2 + Math.cos(theta) * r;
            sy = h / 2 + Math.sin(theta) * r;
          } else if (id === 'stretch') {
            const stX = Math.max(0.2, numParam(p, 'stretchX', 125) / 100);
            const stY = Math.max(0.2, numParam(p, 'stretchY', 85) / 100);
            sx = w / 2 + (x - w / 2) / stX;
            sy = h / 2 + (y - h / 2) / stY;
          } else if (id === 'skew') {
            const kx = Math.tan((numParam(p, 'skewX', 18) * Math.PI) / 180);
            const ky = Math.tan((numParam(p, 'skewY', 0) * Math.PI) / 180);
            sx = x + (y - h / 2) * kx;
            sy = y + (x - w / 2) * ky;
          }

          const ix = clamp(Math.round(sx), 0, w - 1);
          const iy = clamp(Math.round(sy), 0, h - 1);
          const di = (y * w + x) * 4;
          const si = (iy * w + ix) * 4;
          dst[di] = src[si];
          dst[di + 1] = src[si + 1];
          dst[di + 2] = src[si + 2];
          dst[di + 3] = src[si + 3];
        }
      }
      ctx.putImageData(imgData, 0, 0);
      continue;
    }

    // ============= PIXELATION / MOSAIC / HALFTONE / ARTISTIC / EDGE =============
    if (id === 'mosaic' || id === 'pixelate' || id === 'pixel-art') {
      const bw = Math.max(2, Math.round(numParam(p, id === 'mosaic' ? 'blockWidth' : 'pixelSize', 14)));
      const bh = Math.max(2, Math.round(numParam(p, id === 'mosaic' ? 'blockHeight' : 'pixelSize', 14)));
      const levels = id === 'pixel-art' ? Math.max(2, Math.round(numParam(p, 'paletteLevels', 5))) : 0;
      for (let by = 0; by < h; by += bh) {
        for (let bx = 0; bx < w; bx += bw) {
          const sx = clamp(bx + Math.floor(bw / 2), 0, w - 1);
          const sy = clamp(by + Math.floor(bh / 2), 0, h - 1);
          const si = (sy * w + sx) * 4;
          let r = src[si];
          let g = src[si + 1];
          let b = src[si + 2];
          if (levels > 0) {
            const step = 255 / (levels - 1);
            r = Math.round(r / step) * step;
            g = Math.round(g / step) * step;
            b = Math.round(b / step) * step;
          }
          for (let yy = by; yy < Math.min(h, by + bh); yy++) {
            for (let xx = bx; xx < Math.min(w, bx + bw); xx++) {
              const di = (yy * w + xx) * 4;
              dst[di] = r;
              dst[di + 1] = g;
              dst[di + 2] = b;
            }
          }
        }
      }
      ctx.putImageData(imgData, 0, 0);
      continue;
    }

    if (id === 'halftone' || id === 'comic-book') {
      const dotSize = Math.max(3, Math.round(numParam(p, 'dotSize', 8)));
      const colorDots = boolParam(p, 'color', id === 'comic-book');
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const gx = Math.floor(x / dotSize) * dotSize + dotSize / 2;
          const gy = Math.floor(y / dotSize) * dotSize + dotSize / 2;
          const cx = clamp(Math.round(gx), 0, w - 1);
          const cy = clamp(Math.round(gy), 0, h - 1);
          const ci = (cy * w + cx) * 4;
          const lum = (src[ci] * 0.3 + src[ci + 1] * 0.59 + src[ci + 2] * 0.11) / 255;
          const dist = Math.hypot(x - gx, y - gy) / (dotSize * 0.7);
          const radius = id === 'comic-book' ? (1 - lum * 0.7) : (1 - lum);
          const i = (y * w + x) * 4;
          if (colorDots) {
            const factor = dist < radius ? 0.85 : 1.08;
            dst[i] = clamp(Math.round(src[ci] / 51) * 51 * factor, 0, 255);
            dst[i + 1] = clamp(Math.round(src[ci + 1] / 51) * 51 * factor, 0, 255);
            dst[i + 2] = clamp(Math.round(src[ci + 2] / 51) * 51 * factor, 0, 255);
          } else {
            const v = dist < radius ? 18 : 245;
            dst[i] = v;
            dst[i + 1] = v;
            dst[i + 2] = v;
          }
        }
      }
      ctx.putImageData(imgData, 0, 0);
      continue;
    }

    if (id === 'crosshatch') {
      const sp = Math.max(3, Math.round(numParam(p, 'spacing', 7)));
      const str = numParam(p, 'strength', 75) / 100;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          const lum = (src[i] * 0.3 + src[i + 1] * 0.59 + src[i + 2] * 0.11) / 255;
          let ink = 242;
          if (lum < 0.7 && (x + y) % sp < 2) ink = Math.round(242 * (1 - str * 0.65));
          if (lum < 0.45 && (x - y + 4096) % sp < 2) ink = Math.round(242 * (1 - str * 0.85));
          if (lum < 0.22) ink = 22;
          dst[i] = ink;
          dst[i + 1] = ink;
          dst[i + 2] = ink;
        }
      }
      ctx.putImageData(imgData, 0, 0);
      continue;
    }

    if (
      id === 'edge-detection' || id === 'sketch' || id === 'pencil-drawing' ||
      id === 'cartoon' || id === 'edge-glow' || id === 'neon-outline' ||
      id === 'color-outline' || id === 'emboss' || id === 'sharpen' || id === 'unsharp-mask'
    ) {
      const sens = numParam(p, 'sensitivity', numParam(p, 'detail', numParam(p, 'strokeContrast', numParam(p, 'amount', 100)))) / 100;
      const outlineRgb = hexToRgb(strParam(p, 'color', '#38bdf8'));
      const celLevels = Math.max(3, Math.round(numParam(p, 'colorLevels', 6)));
      const edgeStr = numParam(p, 'edgeStrength', 75) / 100;
      const glowMix = numParam(p, 'glowMix', 35) / 100;
      const invertSketch = id === 'sketch' || id === 'pencil-drawing' || (id === 'edge-detection' && boolParam(p, 'invert', false));

      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const i = (y * w + x) * 4;
          const idx = (ox: number, oy: number) => ((y + oy) * w + (x + ox)) * 4;

          if (id === 'sharpen' || id === 'unsharp-mask') {
            const s = id === 'sharpen' ? sens * 0.8 : sens * 0.9;
            for (let c = 0; c < 3; c++) {
              const blurAvg = (src[idx(-1, 0) + c] + src[idx(1, 0) + c] + src[idx(0, -1) + c] + src[idx(0, 1) + c]) * 0.25;
              const diff = src[i + c] - blurAvg;
              const thresh = id === 'unsharp-mask' ? numParam(p, 'threshold', 12) : 0;
              dst[i + c] = Math.abs(diff) > thresh ? clamp(src[i + c] + diff * s * 2.2, 0, 255) : src[i + c];
            }
            continue;
          }

          if (id === 'emboss') {
            const depth = numParam(p, 'depth', 100) / 100;
            const mix = numParam(p, 'mix', 85) / 100;
            const tl = src[idx(-1, -1)];
            const br = src[idx(1, 1)];
            const val = clamp(128 + (br - tl) * depth * 1.8, 0, 255);
            dst[i] = lerp(src[i], val, mix);
            dst[i + 1] = lerp(src[i + 1], val, mix);
            dst[i + 2] = lerp(src[i + 2], val, mix);
            continue;
          }

          // Sobel luminance gradient
          const lumAt = (ox: number, oy: number) => {
            const k = idx(ox, oy);
            return src[k] * 0.3 + src[k + 1] * 0.59 + src[k + 2] * 0.11;
          };
          const gx = -lumAt(-1, -1) + lumAt(1, -1) - 2 * lumAt(-1, 0) + 2 * lumAt(1, 0) - lumAt(-1, 1) + lumAt(1, 1);
          const gy = -lumAt(-1, -1) - 2 * lumAt(0, -1) - lumAt(1, -1) + lumAt(-1, 1) + 2 * lumAt(0, 1) + lumAt(1, 1);
          const mag = clamp(Math.hypot(gx, gy) * sens * 0.8, 0, 255);

          if (id === 'cartoon') {
            const step = 255 / (celLevels - 1);
            const r = Math.round(src[i] / step) * step;
            const g = Math.round(src[i + 1] / step) * step;
            const b = Math.round(src[i + 2] / step) * step;
            const ink = mag > 70 ? clamp((1 - edgeStr * 0.9), 0.05, 1) : 1;
            dst[i] = r * ink;
            dst[i + 1] = g * ink;
            dst[i + 2] = b * ink;
          } else if (id === 'edge-glow' || id === 'neon-outline') {
            const e = clamp(mag / 180, 0, 1);
            const bg = id === 'edge-glow' ? glowMix : 0.08;
            dst[i] = clamp(src[i] * bg + outlineRgb.r * e * 1.3, 0, 255);
            dst[i + 1] = clamp(src[i + 1] * bg + outlineRgb.g * e * 1.3, 0, 255);
            dst[i + 2] = clamp(src[i + 2] * bg + outlineRgb.b * e * 1.3, 0, 255);
          } else if (id === 'color-outline') {
            const e = clamp((mag - 45) / 140, 0, 1);
            dst[i] = lerp(src[i], outlineRgb.r, e);
            dst[i + 1] = lerp(src[i + 1], outlineRgb.g, e);
            dst[i + 2] = lerp(src[i + 2], outlineRgb.b, e);
          } else if (invertSketch) {
            const v = clamp(248 - mag, 15, 250);
            const warm = id === 'pencil-drawing' ? (numParam(p, 'paperTint', 30) / 100) * 14 : 0;
            dst[i] = v;
            dst[i + 1] = clamp(v - warm * 0.3, 0, 255);
            dst[i + 2] = clamp(v - warm, 0, 255);
          } else {
            dst[i] = mag;
            dst[i + 1] = mag;
            dst[i + 2] = mag;
          }
        }
      }
      ctx.putImageData(imgData, 0, 0);
      continue;
    }

    if (id === 'oil-painting' || id === 'watercolor' || id === 'surface-blur' || id === 'bilateral-blur') {
      const levels = id === 'oil-painting' ? numParam(p, 'levels', 12) : 0;
      const rad = Math.max(1, Math.round(numParam(p, id === 'oil-painting' ? 'brushSize' : id === 'bilateral-blur' ? 'spatialSigma' : 'radius', 4)));
      const rangeThresh = numParam(p, id === 'bilateral-blur' ? 'rangeSigma' : 'threshold', 32);
      const stepSkip = w * h > 320 * 240 ? 2 : 1;

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          let sr = 0, sg = 0, sb = 0, weightSum = 0;
          const cr = src[i], cg = src[i + 1], cb = src[i + 2];
          for (let oy = -rad; oy <= rad; oy += stepSkip) {
            const yy = clamp(y + oy, 0, h - 1);
            for (let ox = -rad; ox <= rad; ox += stepSkip) {
              const xx = clamp(x + ox, 0, w - 1);
              const si = (yy * w + xx) * 4;
              const diff = Math.abs(src[si] - cr) + Math.abs(src[si + 1] - cg) + Math.abs(src[si + 2] - cb);
              if (id === 'oil-painting' || id === 'watercolor' || diff < rangeThresh * 3) {
                const wt = id === 'bilateral-blur' ? Math.exp(-(diff * diff) / (2 * rangeThresh * rangeThresh * 3)) : 1;
                sr += src[si] * wt;
                sg += src[si + 1] * wt;
                sb += src[si + 2] * wt;
                weightSum += wt;
              }
            }
          }
          let r = weightSum > 0 ? sr / weightSum : cr;
          let g = weightSum > 0 ? sg / weightSum : cg;
          let b = weightSum > 0 ? sb / weightSum : cb;
          if (levels > 0) {
            const st = 255 / levels;
            r = Math.round(r / st) * st;
            g = Math.round(g / st) * st;
            b = Math.round(b / st) * st;
          }
          dst[i] = r;
          dst[i + 1] = g;
          dst[i + 2] = b;
        }
      }
      ctx.putImageData(imgData, 0, 0);
      continue;
    }

    // ============= KEYING EFFECTS =============
    if (id === 'chroma-key' || id === 'green-screen' || id === 'color-key' || id === 'luma-key' || id === 'matte-choker') {
      const keyRgb = id === 'green-screen' ? { r: 22, g: 163, b: 74 } : hexToRgb(strParam(p, 'keyColor', '#16a34a'));
      const keyHsv = rgbToHsv(keyRgb.r, keyRgb.g, keyRgb.b);
      const tol = numParam(p, 'similarity', numParam(p, 'tolerance', 40));
      const feather = numParam(p, 'smoothness', numParam(p, 'feather', 15));
      const spill = numParam(p, 'spillSuppression', numParam(p, 'spillRemove', 55)) / 100;
      const lumaMode = strParam(p, 'mode', 'key-darker');
      const lumaThresh = numParam(p, 'threshold', 35);

      for (let i = 0; i < totalPixels * 4; i += 4) {
        let r = src[i];
        let g = src[i + 1];
        let b = src[i + 2];
        let a = src[i + 3];

        if (id === 'luma-key') {
          const lum = r * 0.3 + g * 0.59 + b * 0.11;
          const dist = lumaMode === 'key-darker' ? lum - lumaThresh : lumaThresh - lum;
          const alphaFactor = clamp(dist / Math.max(1, feather), 0, 1);
          a = Math.round(a * alphaFactor);
        } else if (id === 'color-key') {
          const dist = Math.hypot(r - keyRgb.r, g - keyRgb.g, b - keyRgb.b);
          const alphaFactor = clamp((dist - tol) / Math.max(4, feather), 0, 1);
          a = Math.round(a * alphaFactor);
        } else if (id === 'chroma-key' || id === 'green-screen') {
          const hsv = rgbToHsv(r, g, b);
          let hueDiff = Math.abs(hsv.h - keyHsv.h);
          if (hueDiff > 180) hueDiff = 360 - hueDiff;
          if (hueDiff < tol && hsv.s > 0.22 && hsv.v > 0.15) {
            const edge = clamp((hueDiff - tol * 0.55) / Math.max(5, feather + 4), 0, 1);
            a = Math.round(a * edge);
          }
          if (spill > 0 && g > Math.max(r, b)) {
            g = lerp(g, (r + b) * 0.5, spill);
          }
        } else if (id === 'matte-choker') {
          const choke = numParam(p, 'choke', 18) / 100;
          a = clamp(Math.round(a - choke * 160), 0, 255);
        }

        dst[i] = r;
        dst[i + 1] = g;
        dst[i + 2] = b;
        dst[i + 3] = a;
      }
      ctx.putImageData(imgData, 0, 0);
      continue;
    }

    // ============= PER-PIXEL COLOR, NOISE, FILM & STYLIZE =============
    const rng = seededRandom(Math.round(ctxInfo.time * 60 + 13));
    const customLut = ctxInfo.lutData;
    const isAnimatedGrain = boolParam(p, 'animated', true);
    const grainFrameSeed = isAnimatedGrain ? Math.floor(ctxInfo.time * 24) : 1;
    const gRng = seededRandom(777 + grainFrameSeed * 31);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        let r = src[i];
        let g = src[i + 1];
        let b = src[i + 2];

        switch (id) {
          case 'brightness': {
            const off = (numParam(p, 'amount', 18) / 100) * 255;
            r += off; g += off; b += off;
            break;
          }
          case 'contrast': {
            const c = numParam(p, 'amount', 25) / 100;
            const f = (1 + c) / Math.max(0.05, 1 - c * 0.7);
            r = (r - 128) * f + 128;
            g = (g - 128) * f + 128;
            b = (b - 128) * f + 128;
            break;
          }
          case 'exposure': {
            const mult = Math.pow(2, numParam(p, 'stops', 0.5));
            r *= mult; g *= mult; b *= mult;
            break;
          }
          case 'gamma': {
            const invG = 1 / Math.max(0.1, numParam(p, 'gamma', 1.2));
            r = 255 * Math.pow(r / 255, invG);
            g = 255 * Math.pow(g / 255, invG);
            b = 255 * Math.pow(b / 255, invG);
            break;
          }
          case 'saturation': {
            const s = 1 + numParam(p, 'amount', 35) / 100;
            const lum = r * 0.299 + g * 0.587 + b * 0.114;
            r = lum + (r - lum) * s;
            g = lum + (g - lum) * s;
            b = lum + (b - lum) * s;
            break;
          }
          case 'vibrance': {
            const v = numParam(p, 'amount', 40) / 100;
            const maxC = Math.max(r, g, b);
            const avg = (r + g + b) / 3;
            const amt = ((Math.abs(maxC - avg) * 2) / 255) * v * -1 + v;
            r += (maxC - r) * -amt * 0.5;
            g += (maxC - g) * -amt * 0.5;
            b += (maxC - b) * -amt * 0.5;
            const lum = r * 0.299 + g * 0.587 + b * 0.114;
            const boost = 1 + amt * 0.7;
            r = lum + (r - lum) * boost;
            g = lum + (g - lum) * boost;
            b = lum + (b - lum) * boost;
            break;
          }
          case 'temperature':
          case 'tint':
          case 'white-balance': {
            const temp = numParam(p, id === 'temperature' ? 'kelvinShift' : 'temperature', id === 'tint' ? 0 : 20);
            const tint = numParam(p, id === 'tint' ? 'tintShift' : 'tint', 0);
            r += temp * 0.7 + tint * 0.35;
            g -= tint * 0.55;
            b -= temp * 0.7 - tint * 0.35;
            break;
          }
          case 'highlights': {
            const amt = numParam(p, 'amount', -25) / 100;
            const lum = (r + g + b) / (3 * 255);
            const mask = lum * lum;
            r += mask * amt * 120;
            g += mask * amt * 120;
            b += mask * amt * 120;
            break;
          }
          case 'shadows': {
            const amt = numParam(p, 'amount', 30) / 100;
            const lum = (r + g + b) / (3 * 255);
            const mask = (1 - lum) * (1 - lum);
            r += mask * amt * 120;
            g += mask * amt * 120;
            b += mask * amt * 120;
            break;
          }
          case 'whites': {
            const amt = numParam(p, 'amount', 20) / 100;
            if (r > 180) r += (r - 180) * amt;
            if (g > 180) g += (g - 180) * amt;
            if (b > 180) b += (b - 180) * amt;
            break;
          }
          case 'blacks': {
            const amt = numParam(p, 'amount', -15) / 100;
            if (r < 85) r += (85 - r) * amt;
            if (g < 85) g += (85 - g) * amt;
            if (b < 85) b += (85 - b) * amt;
            break;
          }
          case 'hue-shift': {
            const deg = (numParam(p, 'angle', 45) * Math.PI) / 180;
            const cosA = Math.cos(deg);
            const sinA = Math.sin(deg);
            const nr = r * (0.213 + cosA * 0.787 - sinA * 0.213) + g * (0.715 - cosA * 0.715 - sinA * 0.715) + b * (0.072 - cosA * 0.072 + sinA * 0.928);
            const ng = r * (0.213 - cosA * 0.213 + sinA * 0.143) + g * (0.715 + cosA * 0.285 + sinA * 0.140) + b * (0.072 - cosA * 0.072 - sinA * 0.283);
            const nb = r * (0.213 - cosA * 0.213 - sinA * 0.787) + g * (0.715 - cosA * 0.715 + sinA * 0.715) + b * (0.072 + cosA * 0.928 + sinA * 0.072);
            r = nr; g = ng; b = nb;
            break;
          }
          case 'color-balance': {
            r += numParam(p, 'red', 12) * 1.2;
            g += numParam(p, 'green', 0) * 1.2;
            b += numParam(p, 'blue', -12) * 1.2;
            break;
          }
          case 'levels': {
            const blk = numParam(p, 'blackIn', 10);
            const wht = Math.max(blk + 1, numParam(p, 'whiteIn', 240));
            const gam = 1 / Math.max(0.1, numParam(p, 'gamma', 1.0));
            const map = (v: number) => 255 * Math.pow(clamp((v - blk) / (wht - blk), 0, 1), gam);
            r = map(r); g = map(g); b = map(b);
            break;
          }
          case 'curves': {
            const sh = numParam(p, 'shadows', -12) * 1.1;
            const md = numParam(p, 'midtones', 8) * 1.1;
            const hi = numParam(p, 'highlights', 14) * 1.1;
            const curve = (v: number) => {
              const t = v / 255;
              const delta = (1 - t) * (1 - t) * sh + 2 * (1 - t) * t * md + t * t * hi;
              return v + delta;
            };
            r = curve(r); g = curve(g); b = curve(b);
            break;
          }
          case 'channel-mixer': {
            r *= numParam(p, 'redWeight', 100) / 100;
            g *= numParam(p, 'greenWeight', 100) / 100;
            b *= numParam(p, 'blueWeight', 100) / 100;
            break;
          }
          case 'color-replace': {
            const srcC = hexToRgb(strParam(p, 'sourceColor', '#3b82f6'));
            const dstC = hexToRgb(strParam(p, 'targetColor', '#a855f7'));
            const tol = numParam(p, 'tolerance', 35);
            const h1 = rgbToHsv(r, g, b);
            const h2 = rgbToHsv(srcC.r, srcC.g, srcC.b);
            let dh = Math.abs(h1.h - h2.h);
            if (dh > 180) dh = 360 - dh;
            if (dh < tol && h1.s > 0.15) {
              const mix = 1 - dh / tol;
              const lum = (r * 0.3 + g * 0.59 + b * 0.11) / Math.max(1, (dstC.r * 0.3 + dstC.g * 0.59 + dstC.b * 0.11));
              r = lerp(r, dstC.r * clamp(lum, 0.4, 1.8), mix);
              g = lerp(g, dstC.g * clamp(lum, 0.4, 1.8), mix);
              b = lerp(b, dstC.b * clamp(lum, 0.4, 1.8), mix);
            }
            break;
          }
          case 'selective-color': {
            const keepC = hexToRgb(strParam(p, 'keepColor', '#ef4444'));
            const tol = numParam(p, 'tolerance', 42);
            const h1 = rgbToHsv(r, g, b);
            const h2 = rgbToHsv(keepC.r, keepC.g, keepC.b);
            let dh = Math.abs(h1.h - h2.h);
            if (dh > 180) dh = 360 - dh;
            if (dh > tol || h1.s < 0.15) {
              const lum = r * 0.3 + g * 0.59 + b * 0.11;
              r = lum; g = lum; b = lum;
            }
            break;
          }
          case 'cinematic-grade': {
            const exp = Math.pow(2, numParam(p, 'exposure', 0.1));
            const con = 1 + numParam(p, 'contrast', 18) / 100;
            const temp = numParam(p, 'temperature', 8);
            const sat = 1 + numParam(p, 'saturation', 12) / 100;
            const lift = numParam(p, 'lift', -5) * 1.2;
            const gamma = 1 / Math.max(0.2, numParam(p, 'gamma', 1.05));
            const gain = numParam(p, 'gain', 1.08);
            r = 255 * Math.pow(clamp((r * exp * gain + lift) / 255, 0, 1), gamma);
            g = 255 * Math.pow(clamp((g * exp * gain + lift) / 255, 0, 1), gamma);
            b = 255 * Math.pow(clamp((b * exp * gain + lift) / 255, 0, 1), gamma);
            r = (r - 128) * con + 128 + temp * 0.5;
            g = (g - 128) * con + 128;
            b = (b - 128) * con + 128 - temp * 0.5;
            const lum = r * 0.299 + g * 0.587 + b * 0.114;
            r = lum + (r - lum) * sat;
            g = lum + (g - lum) * sat;
            b = lum + (b - lum) * sat;
            break;
          }
          case 'teal-orange': {
            const mix = numParam(p, 'intensity', 70) / 100;
            const lum = (r * 0.3 + g * 0.59 + b * 0.11) / 255;
            const tr = lum < 0.5 ? lerp(18, 240, lum * 2) : lerp(240, 255, (lum - 0.5) * 2);
            const tg = lum < 0.5 ? lerp(95, 145, lum * 2) : lerp(145, 225, (lum - 0.5) * 2);
            const tb = lum < 0.5 ? lerp(125, 80, lum * 2) : lerp(80, 180, (lum - 0.5) * 2);
            r = lerp(r, (r * 0.5 + tr * 0.5), mix);
            g = lerp(g, (g * 0.55 + tg * 0.45), mix);
            b = lerp(b, (b * 0.5 + tb * 0.5), mix);
            break;
          }
          case 'filmic-color':
          case 'vintage-fade': {
            const fade = numParam(p, 'fade', 24) * 0.9;
            r = fade + r * (1 - fade / 300);
            g = fade * 0.95 + g * (1 - fade / 300);
            b = fade * 0.85 + b * (1 - fade / 300);
            break;
          }
          case 'vintage-grade':
          case 'retro-film':
          case 'warm-grade': {
            const amt = numParam(p, 'warmth', numParam(p, 'amount', 40)) / 100;
            const fade = numParam(p, 'fade', 20);
            r = r + 35 * amt + fade * 0.5;
            g = g + 16 * amt + fade * 0.4;
            b = b - 24 * amt + fade * 0.6;
            break;
          }
          case 'cool-grade': {
            const amt = numParam(p, 'amount', 45) / 100;
            r -= 28 * amt;
            g += 6 * amt;
            b += 36 * amt;
            break;
          }
          case 'moody-grade': {
            const desat = numParam(p, 'desaturate', 45) / 100;
            const crush = numParam(p, 'shadowCrush', 22);
            const lum = r * 0.3 + g * 0.59 + b * 0.11;
            r = lerp(r, lum, desat) - crush;
            g = lerp(g, lum, desat) - crush;
            b = lerp(b, lum + 8, desat) - crush * 0.7;
            break;
          }
          case 'bleach-bypass': {
            const str = numParam(p, 'intensity', 75) / 100;
            const lum = r * 0.3 + g * 0.59 + b * 0.11;
            const cLum = (lum - 128) * 1.45 + 128;
            r = lerp(r, (r * 0.35 + cLum * 0.65), str);
            g = lerp(g, (g * 0.35 + cLum * 0.65), str);
            b = lerp(b, (b * 0.35 + cLum * 0.65), str);
            break;
          }
          case 'cross-process': {
            const str = numParam(p, 'intensity', 65) / 100;
            const nr = r < 128 ? r * 0.85 : r * 1.15;
            const ng = g * 1.08 + 10;
            const nb = b < 128 ? b * 1.25 + 22 : b * 0.82;
            r = lerp(r, nr, str); g = lerp(g, ng, str); b = lerp(b, nb, str);
            break;
          }
          case 'split-toning': {
            const sc = hexToRgb(strParam(p, 'shadowColor', '#1e3a8a'));
            const hc = hexToRgb(strParam(p, 'highlightColor', '#f59e0b'));
            const bal = numParam(p, 'balance', 50) / 100;
            const str = numParam(p, 'intensity', 55) / 100;
            const lum = (r * 0.3 + g * 0.59 + b * 0.11) / 255;
            const tint = lum < bal ? sc : hc;
            const wgt = lum < bal ? (1 - lum / Math.max(0.05, bal)) : ((lum - bal) / Math.max(0.05, 1 - bal));
            r = lerp(r, (r + tint.r) * 0.5, str * wgt * 0.85);
            g = lerp(g, (g + tint.g) * 0.5, str * wgt * 0.85);
            b = lerp(b, (b + tint.b) * 0.5, str * wgt * 0.85);
            break;
          }
          case 'lut-application':
          case 'film-emulation':
          case 'color-lookup': {
            const str = numParam(p, 'intensity', numParam(p, 'strength', 80)) / 100;
            const preset = strParam(p, 'presetLut', strParam(p, 'look', 'kodak-2383'));
            if (preset === 'custom' && customLut) {
              const [lr, lg, lb] = apply3DLutPixel(r, g, b, customLut);
              r = lerp(r, lr, str);
              g = lerp(g, lg, str);
              b = lerp(b, lb, str);
            } else if (preset === 'noir-silver') {
              const lum = clamp((r * 0.3 + g * 0.59 + b * 0.11 - 128) * 1.3 + 128, 0, 255);
              r = lerp(r, lum, str); g = lerp(g, lum, str); b = lerp(b, lum, str);
            } else if (preset === 'cyber-night' || preset === 'cobalt-ice') {
              r = lerp(r, r * 0.82 + 12, str);
              g = lerp(g, g * 0.95 + 14, str);
              b = lerp(b, b * 1.25 + 26, str);
            } else if (preset === 'emerald-matrix') {
              r = lerp(r, r * 0.7, str);
              g = lerp(g, g * 1.22 + 14, str);
              b = lerp(b, b * 0.78, str);
            } else {
              // Kodak 2383 / Fuji Eterna / Crimson Dusk filmic S-curve
              const cr = clamp((r - 128) * 1.18 + 132, 0, 255);
              const cg = clamp((g - 128) * 1.12 + 128, 0, 255);
              const cb = clamp((b - 128) * 1.15 + 120, 0, 255);
              r = lerp(r, cr, str); g = lerp(g, cg, str); b = lerp(b, cb, str);
            }
            break;
          }
          case 'retro-color': {
            const str = numParam(p, 'intensity', 60) / 100;
            r = lerp(r, r * 1.15 + 18, str);
            g = lerp(g, g * 0.92, str);
            b = lerp(b, b * 1.18 + 20, str);
            break;
          }
          case 'old-camera': {
            const sep = numParam(p, 'sepia', 80) / 100;
            const sr = r * 0.393 + g * 0.769 + b * 0.189;
            const sg = r * 0.349 + g * 0.686 + b * 0.168;
            const sb = r * 0.272 + g * 0.534 + b * 0.131;
            const n = (gRng() - 0.5) * 28;
            r = lerp(r, sr, sep) + n;
            g = lerp(g, sg, sep) + n;
            b = lerp(b, sb, sep) + n;
            break;
          }
          case 'film-grain':
          case 'gaussian-noise':
          case 'digital-noise-glitch':
          case 'analog-noise':
          case 'static':
          case '8mm-film':
          case '16mm-film':
          case '35mm-film': {
            const amt = numParam(p, 'amount', numParam(p, 'grain', 28)) * 0.95;
            const mono = id === 'digital-noise-glitch' ? false : boolParam(p, 'monochrome', true);
            if (mono) {
              const n = (gRng() - 0.5) * amt * 1.8;
              r += n; g += n; b += n;
            } else {
              r += (gRng() - 0.5) * amt * 2;
              g += (gRng() - 0.5) * amt * 2;
              b += (gRng() - 0.5) * amt * 2;
            }
            break;
          }
          case 'paper-texture': {
            const str = numParam(p, 'intensity', 45) / 100;
            const tex = (smoothNoise2D(x * 0.18, y * 0.18, 9) * 0.6 + smoothNoise2D(x * 0.6, y * 0.6, 17) * 0.4);
            const mul = lerp(1, 0.72 + tex * 0.48, str);
            r *= mul; g *= mul; b *= mul;
            break;
          }
          case 'posterize': {
            const lv = Math.max(2, Math.round(numParam(p, 'levels', 5)));
            const st = 255 / (lv - 1);
            r = Math.round(r / st) * st;
            g = Math.round(g / st) * st;
            b = Math.round(b / st) * st;
            break;
          }
          case 'dither': {
            const lv = Math.max(2, Math.round(numParam(p, 'levels', 4)));
            const bayer = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
            const thr = (bayer[y & 3][x & 3] / 16 - 0.5) * (255 / lv);
            const st = 255 / (lv - 1);
            r = Math.round(clamp(r + thr, 0, 255) / st) * st;
            g = Math.round(clamp(g + thr, 0, 255) / st) * st;
            b = Math.round(clamp(b + thr, 0, 255) / st) * st;
            break;
          }
          case 'duotone': {
            const dc = hexToRgb(strParam(p, 'darkColor', '#1e1b4b'));
            const lc = hexToRgb(strParam(p, 'lightColor', '#c084fc'));
            const lum = (r * 0.3 + g * 0.59 + b * 0.11) / 255;
            r = lerp(dc.r, lc.r, lum);
            g = lerp(dc.g, lc.g, lum);
            b = lerp(dc.b, lc.b, lum);
            break;
          }
          case 'tritone': {
            const sc = hexToRgb(strParam(p, 'shadowColor', '#09090b'));
            const mc = hexToRgb(strParam(p, 'midColor', '#7c3aed'));
            const hc = hexToRgb(strParam(p, 'highlightColor', '#fef08a'));
            const lum = (r * 0.3 + g * 0.59 + b * 0.11) / 255;
            if (lum < 0.5) {
              const t = lum * 2;
              r = lerp(sc.r, mc.r, t); g = lerp(sc.g, mc.g, t); b = lerp(sc.b, mc.b, t);
            } else {
              const t = (lum - 0.5) * 2;
              r = lerp(mc.r, hc.r, t); g = lerp(mc.g, hc.g, t); b = lerp(mc.b, hc.b, t);
            }
            break;
          }
          case 'threshold': {
            const cut = numParam(p, 'cutoff', 128);
            const lum = r * 0.3 + g * 0.59 + b * 0.11;
            const v = lum >= cut ? 255 : 0;
            r = v; g = v; b = v;
            break;
          }
          case 'invert': {
            const mix = numParam(p, 'mix', 100) / 100;
            r = lerp(r, 255 - r, mix);
            g = lerp(g, 255 - g, mix);
            b = lerp(b, 255 - b, mix);
            break;
          }
          case 'solarize': {
            const cut = numParam(p, 'threshold', 128);
            if (r > cut) r = 255 - r;
            if (g > cut) g = 255 - g;
            if (b > cut) b = 255 - b;
            break;
          }
          case 'silhouette': {
            const cut = numParam(p, 'threshold', 110);
            const fc = hexToRgb(strParam(p, 'color', '#09090b'));
            const lum = r * 0.3 + g * 0.59 + b * 0.11;
            if (lum < cut) {
              r = fc.r; g = fc.g; b = fc.b;
            }
            break;
          }
          case 'fractal-noise': {
            const sc = Math.max(6, numParam(p, 'scale', 45));
            const con = numParam(p, 'contrast', 120) / 100;
            const evo = numParam(p, 'evolution', 0) * 0.03 + ctxInfo.time * 0.4;
            const op = numParam(p, 'opacity', 70) / 100;
            const n = clamp((fbm2D(x / sc + evo, y / sc, 3, 5) - 0.5) * con + 0.5, 0, 1) * 255;
            r = lerp(r, n, op); g = lerp(g, n, op); b = lerp(b, n, op);
            break;
          }
          case 'wave-pattern': {
            const freq = numParam(p, 'frequency', 10);
            const op = numParam(p, 'opacity', 65) / 100;
            const col = hexToRgb(strParam(p, 'color', '#60a5fa'));
            const d = Math.hypot(x - w / 2, y - h / 2) / Math.max(1, Math.min(w, h) * 0.5);
            const wv = 0.5 + 0.5 * Math.sin(d * freq * Math.PI - ctxInfo.time * 4);
            r = lerp(r, col.r * wv, op);
            g = lerp(g, col.g * wv, op);
            b = lerp(b, col.b * wv, op);
            break;
          }
          default:
            break;
        }

        dst[i] = clamp(r, 0, 255);
        dst[i + 1] = clamp(g, 0, 255);
        dst[i + 2] = clamp(b, 0, 255);
      }
    }
    ctx.putImageData(imgData, 0, 0);

    // Extra film scratches / dust overlay after pixel pass
    if (id === 'film-scratches' || id === 'old-camera' || id === '8mm-film') {
      const cnt = Math.round(numParam(p, 'count', 5));
      const op = numParam(p, 'opacity', 50) / 100;
      ctx.save();
      ctx.strokeStyle = `rgba(255,255,255,${clamp(op * 0.5, 0.1, 0.7)})`;
      ctx.lineWidth = 1;
      for (let s = 0; s < cnt; s++) {
        const sx = rng() * w;
        ctx.beginPath();
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx + (rng() - 0.5) * 6, h);
        ctx.stroke();
      }
      ctx.restore();
    }
    if (id === 'dust' || id === 'old-camera') {
      const cnt = Math.round(numParam(p, 'density', 40) * 0.4);
      ctx.save();
      ctx.fillStyle = 'rgba(245,245,240,0.55)';
      for (let s = 0; s < cnt; s++) {
        ctx.fillRect(rng() * w, rng() * h, 1 + rng() * 2, 1 + rng() * 2);
      }
      ctx.restore();
    }
  }
}
