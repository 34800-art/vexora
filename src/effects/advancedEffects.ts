import { EffectRenderContext, MotionTransformDelta } from './effectAlgorithms';
import { clamp, fbm2D, hexToRgb, lerp, seededRandom, smoothNoise2D } from '../utils/math';

function nParam(p: Record<string, number | boolean | string>, key: string, fallback: number): number {
  const v = Number(p?.[key]);
  return Number.isFinite(v) ? v : fallback;
}

function bParam(p: Record<string, number | boolean | string>, key: string, fallback: boolean): boolean {
  return typeof p?.[key] === 'boolean' ? (p[key] as boolean) : fallback;
}

function sParam(p: Record<string, number | boolean | string>, key: string, fallback: string): string {
  return typeof p?.[key] === 'string' ? (p[key] as string) : fallback;
}

export const ADVANCED_MOTION_IDS = new Set([
  'position-wiggle',
  'rotation-wiggle',
  'scale-pulse',
  'velocity-warp',
  'loop-motion',
  'orbit',
  'drift',
  'floating',
  'elastic-motion',
]);

export function computeAdvancedMotionDelta(
  id: string,
  p: Record<string, number | boolean | string>,
  time: number,
  duration: number,
  delta: MotionTransformDelta
): boolean {
  switch (id) {
    case 'position-wiggle': {
      const freq = nParam(p, 'frequency', 2.4);
      const amp = nParam(p, 'amplitude', 24);
      const seed = nParam(p, 'seed', 11);
      delta.dx += (smoothNoise2D(time * freq, seed, 3) * 2 - 1) * amp;
      delta.dy += (smoothNoise2D(seed, time * freq + 9.4, 7) * 2 - 1) * amp;
      return true;
    }
    case 'rotation-wiggle': {
      const freq = nParam(p, 'frequency', 1.8);
      const angle = nParam(p, 'angle', 8);
      const seed = nParam(p, 'seed', 23);
      delta.dRotation += (smoothNoise2D(time * freq, seed, 5) * 2 - 1) * angle;
      return true;
    }
    case 'scale-pulse': {
      const spd = nParam(p, 'speed', 2.0);
      const amt = nParam(p, 'amount', 12) / 100;
      const base = nParam(p, 'baseScale', 100) / 100;
      delta.dScale *= base + Math.sin(time * spd * Math.PI * 2) * amt;
      return true;
    }
    case 'velocity-warp': {
      const boost = nParam(p, 'boost', 45) / 100;
      const freq = nParam(p, 'frequency', 1.5);
      const pulse = Math.pow(Math.abs(Math.sin(time * freq * Math.PI)), 3);
      delta.dScale *= 1 + pulse * boost * 0.28;
      return true;
    }
    case 'loop-motion': {
      const period = Math.max(0.2, nParam(p, 'period', 2.0));
      const amp = nParam(p, 'amplitude', 26);
      const ph = ((time % period) / period) * Math.PI * 2;
      delta.dx += Math.cos(ph) * amp;
      delta.dy += Math.sin(ph * 2) * amp * 0.4;
      return true;
    }
    case 'orbit': {
      const rad = nParam(p, 'radius', 34);
      const spd = nParam(p, 'speed', 1.2);
      const ang = time * spd * Math.PI * 2;
      delta.dx += Math.cos(ang) * rad;
      delta.dy += Math.sin(ang) * rad * (nParam(p, 'elliptical', 65) / 100);
      return true;
    }
    case 'drift': {
      const ang = (nParam(p, 'angle', 25) * Math.PI) / 180;
      const spd = nParam(p, 'speed', 18);
      const prog = duration > 0 ? time - duration * 0.5 : time;
      delta.dx += Math.cos(ang) * spd * prog;
      delta.dy += Math.sin(ang) * spd * prog;
      return true;
    }
    case 'floating': {
      const height = nParam(p, 'height', 16);
      const spd = nParam(p, 'speed', 0.9);
      const tilt = nParam(p, 'tilt', 2.5);
      delta.dy += Math.sin(time * spd * Math.PI * 2) * height;
      delta.dx += Math.cos(time * spd * Math.PI * 1.1) * height * 0.35;
      delta.dRotation += Math.sin(time * spd * Math.PI * 1.5) * tilt;
      return true;
    }
    case 'elastic-motion': {
      const bounce = nParam(p, 'amplitude', 28);
      const decay = nParam(p, 'damping', 3.2);
      const freq = nParam(p, 'frequency', 9);
      const t = time % Math.max(0.4, nParam(p, 'loopEvery', 2.5));
      const env = Math.exp(-decay * t) * Math.cos(freq * t);
      delta.dy -= bounce * env;
      delta.dScale *= clamp(1 + 0.14 * env, 0.5, 1.8);
      return true;
    }
    default:
      return false;
  }
}

let _advScratch: HTMLCanvasElement | null = null;
function getAdvScratch(w: number, h: number): HTMLCanvasElement {
  const c = _advScratch || document.createElement('canvas');
  if (c.width !== w || c.height !== h) {
    c.width = Math.max(1, w);
    c.height = Math.max(1, h);
  }
  _advScratch = c;
  return c;
}

export function applyAdvancedEffectToCanvas(
  id: string,
  p: Record<string, number | boolean | string>,
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  ctxInfo: EffectRenderContext
): boolean {
  // === 3B ADVANCED BLUR EFFECTS ===
  if (id === 'smart-blur') {
    const rad = clamp(nParam(p, 'radius', 5), 1, 14);
    const thresh = nParam(p, 'threshold', 28) * 3;
    const img = ctx.getImageData(0, 0, w, h);
    const src = new Uint8ClampedArray(img.data);
    const dst = img.data;
    const step = w * h > 320 * 240 ? 2 : 1;
    const rInt = Math.round(rad);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        let sr = 0, sg = 0, sb = 0, cnt = 0;
        const cr = src[i], cg = src[i + 1], cb = src[i + 2];
        for (let oy = -rInt; oy <= rInt; oy += step) {
          const yy = clamp(y + oy, 0, h - 1);
          for (let ox = -rInt; ox <= rInt; ox += step) {
            const xx = clamp(x + ox, 0, w - 1);
            const si = (yy * w + xx) * 4;
            if (Math.abs(src[si] - cr) + Math.abs(src[si + 1] - cg) + Math.abs(src[si + 2] - cb) <= thresh) {
              sr += src[si]; sg += src[si + 1]; sb += src[si + 2]; cnt++;
            }
          }
        }
        if (cnt > 0) {
          dst[i] = sr / cnt; dst[i + 1] = sg / cnt; dst[i + 2] = sb / cnt;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    return true;
  }

  if (id === 'channel-blur') {
    const ch = sParam(p, 'channel', 'red');
    const px = Math.max(0.5, nParam(p, 'radius', 12) * Math.max(0.4, w / 720));
    const scratch = getAdvScratch(w, h);
    const sctx = scratch.getContext('2d')!;
    sctx.save();
    sctx.clearRect(0, 0, w, h);
    sctx.filter = `blur(${px.toFixed(1)}px)`;
    sctx.drawImage(canvas, 0, 0);
    sctx.restore();
    const orig = ctx.getImageData(0, 0, w, h);
    const blurred = sctx.getImageData(0, 0, w, h).data;
    const d = orig.data;
    for (let i = 0; i < d.length; i += 4) {
      if (ch === 'red' || ch === 'all') d[i] = blurred[i];
      if (ch === 'green' || ch === 'all') d[i + 1] = blurred[i + 1];
      if (ch === 'blue' || ch === 'all') d[i + 2] = blurred[i + 2];
      if (ch === 'alpha') d[i + 3] = blurred[i + 3];
    }
    ctx.putImageData(orig, 0, 0);
    return true;
  }

  if (id === 'depth-blur' || id === 'compound-blur' || id === 'iris-blur' || id === 'soft-focus-blur') {
    const rad = Math.max(1, nParam(p, 'radius', 16) * Math.max(0.4, w / 720));
    const mix = nParam(p, 'intensity', 75) / 100;
    const scratch = getAdvScratch(w, h);
    const sctx = scratch.getContext('2d')!;
    sctx.save();
    sctx.clearRect(0, 0, w, h);
    sctx.filter = `blur(${rad.toFixed(1)}px)`;
    sctx.drawImage(canvas, 0, 0);
    sctx.restore();
    if (id === 'soft-focus-blur') {
      ctx.save();
      ctx.globalAlpha = clamp(mix * 0.68, 0, 0.9);
      ctx.globalCompositeOperation = 'screen';
      ctx.drawImage(scratch, 0, 0);
      ctx.restore();
      return true;
    }
    const orig = ctx.getImageData(0, 0, w, h);
    const bl = sctx.getImageData(0, 0, w, h).data;
    const d = orig.data;
    const cx = (nParam(p, 'centerX', 50) / 100) * w;
    const cy = (nParam(p, 'centerY', 50) / 100) * h;
    const clearR = (nParam(p, 'focusRadius', 32) / 100) * Math.min(w, h) * 0.7;
    const focalY = (nParam(p, 'focalPlane', 50) / 100) * h;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        let t = mix;
        if (id === 'iris-blur') {
          const dist = Math.hypot(x - cx, y - cy);
          t *= clamp((dist - clearR * 0.5) / Math.max(12, clearR), 0, 1);
        } else if (id === 'depth-blur') {
          t *= clamp(Math.abs(y - focalY) / (h * 0.45), 0, 1);
        } else {
          const lum = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255;
          t *= bParam(p, 'invertMap', false) ? 1 - lum : lum;
        }
        d[i] = lerp(d[i], bl[i], t);
        d[i + 1] = lerp(d[i + 1], bl[i + 1], t);
        d[i + 2] = lerp(d[i + 2], bl[i + 2], t);
      }
    }
    ctx.putImageData(orig, 0, 0);
    return true;
  }

  if (id === 'vector-blur' || id === 'cross-blur' || id === 'trail-blur' || id === 'glow-blur' || id === 'micro-blur' || id === 'hexagonal-blur') {
    const scratch = getAdvScratch(w, h);
    const sctx = scratch.getContext('2d')!;
    sctx.clearRect(0, 0, w, h);
    sctx.drawImage(canvas, 0, 0);
    if (id === 'micro-blur') {
      const px = clamp(nParam(p, 'radius', 2.2), 0.3, 6);
      ctx.save();
      ctx.clearRect(0, 0, w, h);
      ctx.filter = `blur(${px.toFixed(1)}px)`;
      ctx.drawImage(scratch, 0, 0);
      ctx.restore();
      return true;
    }
    if (id === 'glow-blur') {
      const px = Math.max(2, nParam(p, 'radius', 18) * 0.65);
      const str = nParam(p, 'intensity', 70) / 100;
      ctx.save();
      ctx.filter = `blur(${px.toFixed(1)}px) brightness(1.22)`;
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = clamp(str, 0, 1);
      ctx.drawImage(scratch, 0, 0);
      ctx.restore();
      return true;
    }
    if (id === 'cross-blur') {
      const amt = nParam(p, 'length', 16) * 0.5;
      const samples = 6;
      ctx.save();
      ctx.clearRect(0, 0, w, h);
      ctx.globalAlpha = 1 / (samples * 2);
      for (let i = 0; i < samples; i++) {
        const off = ((i / (samples - 1)) * 2 - 1) * amt;
        ctx.drawImage(scratch, off, 0);
        ctx.drawImage(scratch, 0, off);
      }
      ctx.restore();
      return true;
    }
    if (id === 'hexagonal-blur') {
      const rad = Math.max(1.5, nParam(p, 'radius', 8) * 0.55);
      ctx.save();
      ctx.clearRect(0, 0, w, h);
      ctx.globalAlpha = 1 / 7;
      ctx.drawImage(scratch, 0, 0);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        ctx.drawImage(scratch, Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.restore();
      return true;
    }
    // vector-blur / trail-blur
    const len = nParam(p, 'length', 20);
    const ang = (nParam(p, 'angle', id === 'trail-blur' ? 180 : 35) * Math.PI) / 180;
    const samples = 8;
    ctx.save();
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < samples; i++) {
      const frac = i / (samples - 1);
      ctx.globalAlpha = id === 'trail-blur' ? (1 - frac * 0.7) / 4.2 : 1 / samples;
      const mult = id === 'trail-blur' ? frac : frac - 0.5;
      ctx.drawImage(scratch, Math.cos(ang) * len * mult, Math.sin(ang) * len * mult);
    }
    ctx.restore();
    return true;
  }

  // === 3C EXTRA DISTORTION ===
  if (id === 'polar-coordinates' || id === 'bezier-warp' || id === 'optics-compensation') {
    const img = ctx.getImageData(0, 0, w, h);
    const src = new Uint8ClampedArray(img.data);
    const dst = img.data;
    const mode = sParam(p, 'mode', 'rect-to-polar');
    const amount = nParam(p, 'amount', 85) / 100;
    const fov = nParam(p, 'fov', 65) / 100;
    const bend = nParam(p, 'bend', 35) / 100;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const maxR = Math.hypot(cx, cy);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let sx = x;
        let sy = y;
        if (id === 'polar-coordinates') {
          if (mode === 'rect-to-polar') {
            const dx = x - cx;
            const dy = y - cy;
            const r = Math.hypot(dx, dy) / Math.min(cx, cy);
            const theta = (Math.atan2(dy, dx) + Math.PI) / (Math.PI * 2);
            sx = lerp(x, theta * (w - 1), amount);
            sy = lerp(y, clamp(r, 0, 1) * (h - 1), amount);
          } else {
            const u = x / Math.max(1, w - 1);
            const v = y / Math.max(1, h - 1);
            const a = u * Math.PI * 2 - Math.PI;
            const rad = v * Math.min(cx, cy);
            sx = lerp(x, cx + Math.cos(a) * rad, amount);
            sy = lerp(y, cy + Math.sin(a) * rad, amount);
          }
        } else if (id === 'optics-compensation') {
          const nx = (x - cx) / maxR;
          const ny = (y - cy) / maxR;
          const r2 = nx * nx + ny * ny;
          const rev = bParam(p, 'reverse', false) ? -1 : 1;
          const k = 1 + rev * fov * 0.65 * r2;
          sx = cx + nx * maxR * k;
          sy = cy + ny * maxR * k;
        } else {
          // bezier-warp
          const u = x / w;
          const v = y / h;
          const curveX = Math.sin(v * Math.PI) * bend * w * 0.22;
          const curveY = Math.sin(u * Math.PI) * bend * h * 0.22;
          sx = x - curveX;
          sy = y - curveY;
        }
        const rx = clamp(Math.round(sx), 0, w - 1);
        const ry = clamp(Math.round(sy), 0, h - 1);
        const di = (y * w + x) * 4;
        const si = (ry * w + rx) * 4;
        dst[di] = src[si]; dst[di + 1] = src[si + 1]; dst[di + 2] = src[si + 2]; dst[di + 3] = src[si + 3];
      }
    }
    ctx.putImageData(img, 0, 0);
    return true;
  }

  // === 3D LIGHTING ===
  if (
    id === 'glare' ||
    id === 'anamorphic-flare' ||
    id === 'fog-glow' ||
    id === 'atmosphere-light' ||
    id === 'sunbeams' ||
    id === 'sparkle-light' ||
    id === 'specular-highlights' ||
    id === 'drop-shadow-light'
  ) {
    const color = hexToRgb(sParam(p, 'color', id === 'anamorphic-flare' ? '#60a5fa' : '#fde68a'));
    const inten = nParam(p, 'intensity', 75) / 100;
    if (id === 'fog-glow' || id === 'glare' || id === 'specular-highlights') {
      const scratch = getAdvScratch(w, h);
      const sctx = scratch.getContext('2d')!;
      sctx.save();
      sctx.clearRect(0, 0, w, h);
      const blurPx = id === 'fog-glow' ? 28 : id === 'glare' ? 14 : 6;
      sctx.filter = `blur(${blurPx}px) brightness(1.45) contrast(1.4)`;
      sctx.drawImage(canvas, 0, 0);
      sctx.restore();
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = clamp(inten * 0.72, 0, 1);
      ctx.drawImage(scratch, 0, 0);
      ctx.restore();
      return true;
    }
    if (id === 'anamorphic-flare') {
      const cx = (nParam(p, 'centerX', 50) / 100) * w;
      const cy = (nParam(p, 'centerY', 38) / 100) * h;
      const streakW = (nParam(p, 'width', 90) / 100) * w;
      const g = ctx.createLinearGradient(cx - streakW * 0.5, cy, cx + streakW * 0.5, cy);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.5, `rgba(${color.r},${color.g},${color.b},${clamp(inten * 0.85, 0, 1).toFixed(2)})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = g;
      ctx.fillRect(cx - streakW * 0.5, cy - 3, streakW, 6);
      const halo = ctx.createRadialGradient(cx, cy, 2, cx, cy, w * 0.22);
      halo.addColorStop(0, `rgba(255,255,255,${clamp(inten * 0.7, 0, 1).toFixed(2)})`);
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
      return true;
    }
    if (id === 'sunbeams') {
      const cx = (nParam(p, 'centerX', 30) / 100) * w;
      const cy = (nParam(p, 'centerY', 12) / 100) * h;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 0.85 + 0.25;
        const len = Math.max(w, h) * 1.4;
        const grad = ctx.createLinearGradient(cx, cy, cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
        grad.addColorStop(0, `rgba(${color.r},${color.g},${color.b},${(0.28 * inten).toFixed(2)})`);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(ang - 0.06) * len, cy + Math.sin(ang - 0.06) * len);
        ctx.lineTo(cx + Math.cos(ang + 0.06) * len, cy + Math.sin(ang + 0.06) * len);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      return true;
    }
    if (id === 'sparkle-light') {
      const img = ctx.getImageData(0, 0, w, h);
      const d = img.data;
      const step = Math.max(8, Math.round(Math.min(w, h) / 22));
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.strokeStyle = `rgba(255,255,255,${clamp(inten * 0.75, 0, 1).toFixed(2)})`;
      ctx.lineWidth = 1.2;
      for (let y = step; y < h - step; y += step) {
        for (let x = step; x < w - step; x += step) {
          const i = (y * w + x) * 4;
          const lum = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
          if (lum > nParam(p, 'threshold', 200)) {
            const sz = 6 + (lum / 255) * 8;
            ctx.beginPath();
            ctx.moveTo(x - sz, y); ctx.lineTo(x + sz, y);
            ctx.moveTo(x, y - sz); ctx.lineTo(x, y + sz);
            ctx.stroke();
          }
        }
      }
      ctx.restore();
      return true;
    }
    // atmosphere-light / drop-shadow-light
    const g = ctx.createRadialGradient(w * 0.5, h * 0.15, w * 0.05, w * 0.5, h * 0.5, Math.max(w, h) * 0.85);
    if (id === 'drop-shadow-light') {
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, `rgba(0,0,0,${clamp(inten * 0.65, 0, 0.9).toFixed(2)})`);
      ctx.save();
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    } else {
      g.addColorStop(0, `rgba(${color.r},${color.g},${color.b},${clamp(inten * 0.38, 0, 0.75).toFixed(2)})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
    return true;
  }

  // === 3I SHADOWS & GLOW ===
  if (
    id === 'long-shadow' ||
    id === 'soft-shadow' ||
    id === 'cast-shadow' ||
    id === 'perspective-shadow' ||
    id === 'contact-shadow' ||
    id === 'floor-shadow' ||
    id === 'ambient-occlusion' ||
    id === 'pulse-glow' ||
    id === 'soft-aura' ||
    id === 'radiance' ||
    id === 'shadow-blur' ||
    id === 'silhouette-shadow'
  ) {
    const col = hexToRgb(sParam(p, 'color', id.includes('glow') || id === 'soft-aura' || id === 'radiance' ? '#a855f7' : '#000000'));
    const inten = nParam(p, 'intensity', 70) / 100;
    const dist = nParam(p, 'distance', 18);
    const scratch = getAdvScratch(w, h);
    const sctx = scratch.getContext('2d')!;
    sctx.clearRect(0, 0, w, h);
    sctx.drawImage(canvas, 0, 0);

    if (id === 'pulse-glow' || id === 'soft-aura' || id === 'radiance') {
      const pulse = id === 'pulse-glow' ? 0.55 + 0.45 * Math.sin(ctxInfo.time * nParam(p, 'speed', 3) * Math.PI * 2) : 1;
      const rad = nParam(p, 'radius', 22) * pulse;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = clamp(inten * 0.85 * pulse, 0, 1);
      ctx.filter = `blur(${Math.max(2, rad * 0.7)}px) brightness(1.3)`;
      ctx.drawImage(scratch, 0, 0);
      ctx.restore();
      return true;
    }

    if (id === 'ambient-occlusion') {
      const img = ctx.getImageData(0, 0, w, h);
      const d = img.data;
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const i = (y * w + x) * 4;
          const c = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
          const n = d[((y - 1) * w + x) * 4] * 0.3 + d[((y - 1) * w + x) * 4 + 1] * 0.59 + d[((y - 1) * w + x) * 4 + 2] * 0.11;
          const occ = clamp(1 - Math.abs(c - n) / 255 * inten * 1.8, 0.35, 1);
          d[i] *= occ; d[i + 1] *= occ; d[i + 2] *= occ;
        }
      }
      ctx.putImageData(img, 0, 0);
      return true;
    }

    if (id === 'silhouette-shadow') {
      const img = ctx.getImageData(0, 0, w, h);
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        const lum = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
        if (lum < 210) {
          d[i] = lerp(d[i], col.r, inten);
          d[i + 1] = lerp(d[i + 1], col.g, inten);
          d[i + 2] = lerp(d[i + 2], col.b, inten);
        }
      }
      ctx.putImageData(img, 0, 0);
      return true;
    }

    // Shadow layers (long, soft, cast, perspective, contact, floor, shadow-blur)
    ctx.save();
    ctx.clearRect(0, 0, w, h);
    if (id === 'long-shadow') {
      const steps = 10;
      for (let k = steps; k >= 1; k--) {
        ctx.globalAlpha = (inten * 0.16) * (1 - k / (steps + 2));
        ctx.drawImage(scratch, k * (dist * 0.14), k * (dist * 0.14));
      }
    } else if (id === 'floor-shadow' || id === 'contact-shadow') {
      const ell = ctx.createRadialGradient(w * 0.5, h * 0.88, 2, w * 0.5, h * 0.88, w * 0.38);
      ell.addColorStop(0, `rgba(${col.r},${col.g},${col.b},${clamp(inten * 0.72, 0, 0.9).toFixed(2)})`);
      ell.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = ell;
      ctx.fillRect(0, h * 0.72, w, h * 0.28);
    } else {
      ctx.shadowColor = `rgba(${col.r},${col.g},${col.b},${clamp(inten, 0, 1).toFixed(2)})`;
      ctx.shadowBlur = id === 'shadow-blur' || id === 'soft-shadow' ? Math.max(8, dist * 1.4) : Math.max(4, dist * 0.65);
      ctx.shadowOffsetX = id === 'perspective-shadow' ? dist * 0.8 : dist * 0.45;
      ctx.shadowOffsetY = dist * 0.65;
    }
    ctx.globalAlpha = 1;
    ctx.drawImage(scratch, 0, 0);
    ctx.restore();
    return true;
  }

  // === 3G FRAME-BLENDING / ECHO / OPTICAL FLOW / SHUTTER DRAG ===
  if (id === 'optical-flow-sim' || id === 'echo' || id === 'frame-blending' || id === 'shutter-drag') {
    const scratch = getAdvScratch(w, h);
    const sctx = scratch.getContext('2d')!;
    sctx.clearRect(0, 0, w, h);
    sctx.drawImage(canvas, 0, 0);
    const copies = id === 'echo' ? Math.round(nParam(p, 'echoes', 4)) : 4;
    const stepX = id === 'shutter-drag' ? 7 : 5;
    ctx.save();
    for (let i = copies; i >= 1; i--) {
      ctx.globalAlpha = clamp((0.35 / i) * (nParam(p, 'intensity', 75) / 100), 0.06, 0.45);
      ctx.drawImage(scratch, -i * stepX, -i * 1.5);
    }
    ctx.globalAlpha = 1;
    ctx.drawImage(scratch, 0, 0);
    ctx.restore();
    return true;
  }

  // === 3H EXTRA GLITCH ===
  if (
    id === 'crt-glitch' ||
    id === 'rgb-shift' ||
    id === 'signal-interference' ||
    id === 'tape-warble' ||
    id === 'frame-tear' ||
    id === 'block-glitch' ||
    id === 'color-bleed' ||
    id === 'chroma-delay' ||
    id === 'static-burst' ||
    id === 'signal-drop' ||
    id === 'sync-error' ||
    id === 'pixel-corrupt' ||
    id === 'tracking-lines' ||
    id === 'broadcast-damage'
  ) {
    const img = ctx.getImageData(0, 0, w, h);
    const src = new Uint8ClampedArray(img.data);
    const dst = img.data;
    const inten = nParam(p, 'intensity', 65) / 100;
    const rng = seededRandom(Math.round(ctxInfo.time * 24 + 97));
    const sep = id === 'rgb-shift' || id === 'chroma-delay' || id === 'color-bleed'
      ? Math.max(2, Math.round(nParam(p, 'shift', 10) * inten))
      : Math.max(1, Math.round(4 * inten));
    const tearBandY = Math.floor(((ctxInfo.time * 0.7) % 1) * h);

    for (let y = 0; y < h; y++) {
      let rowDx = 0;
      if (id === 'tape-warble') {
        rowDx = Math.round(Math.sin((y / h) * 18 + ctxInfo.time * 9) * 12 * inten);
      } else if (id === 'frame-tear' || id === 'sync-error') {
        rowDx = y > tearBandY && y < tearBandY + Math.max(8, h * 0.14) ? Math.round(28 * inten) : 0;
      } else if (id === 'crt-glitch' || id === 'signal-interference' || id === 'broadcast-damage' || id === 'tracking-lines') {
        if (rng() < 0.08 * inten) rowDx = Math.round((rng() - 0.5) * 44 * inten);
      }
      const lineDark =
        (id === 'crt-glitch' || id === 'tracking-lines' || id === 'broadcast-damage') && y % 3 === 0
          ? 1 - 0.28 * inten
          : 1;
      const isStaticRow =
        (id === 'static-burst' || id === 'tracking-lines') && Math.abs(y - tearBandY) < 12;

      for (let x = 0; x < w; x++) {
        const di = (y * w + x) * 4;
        if (id === 'signal-drop' && Math.sin(ctxInfo.time * 12) > 0.78) {
          dst[di] *= 0.25; dst[di + 1] *= 0.25; dst[di + 2] *= 0.3;
          continue;
        }
        if (isStaticRow && rng() < 0.7) {
          const n = rng() * 255;
          dst[di] = n; dst[di + 1] = n; dst[di + 2] = n;
          continue;
        }
        if ((id === 'block-glitch' || id === 'pixel-corrupt') && rng() < 0.015 * inten) {
          const bx = clamp(x + Math.round((rng() - 0.5) * 32), 0, w - 1);
          const si = (y * w + bx) * 4;
          dst[di] = src[si]; dst[di + 1] = src[si + 1]; dst[di + 2] = src[si + 2];
          continue;
        }
        const sx = ((x + rowDx) % w + w) % w;
        const rx = clamp(sx + sep, 0, w - 1);
        const bx = clamp(sx - sep, 0, w - 1);
        dst[di] = src[(y * w + rx) * 4] * lineDark;
        dst[di + 1] = src[(y * w + sx) * 4 + 1] * lineDark;
        dst[di + 2] = src[(y * w + bx) * 4 + 2] * lineDark;
      }
    }
    ctx.putImageData(img, 0, 0);
    return true;
  }

  // === 3E EXTRA COLOR EFFECTS ===
  if (
    id === 'color-wheels-lift-gamma-gain' ||
    id === 'gradient-map' ||
    id === 'colorize' ||
    id === 'tint-effect' ||
    id === 'noir-look' ||
    id === 'warm-look' ||
    id === 'cool-look' ||
    id === 'matte-look' ||
    id === 'high-contrast' ||
    id === 'soft-contrast' ||
    id === 'gamma-adjust' ||
    id === 'gain-adjust' ||
    id === 'offset-adjust' ||
    id === 'despill' ||
    id === 'spill-suppressor' ||
    id === 'auto-color' ||
    id === 'auto-contrast'
  ) {
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    const amt = nParam(p, 'intensity', 75) / 100;
    const colA = hexToRgb(sParam(p, 'color', '#7c3aed'));
    const colB = hexToRgb(sParam(p, 'highlightColor', '#fbbf24'));

    let minL = 255, maxL = 0;
    if (id === 'auto-color' || id === 'auto-contrast') {
      for (let i = 0; i < d.length; i += 16) {
        const l = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
        if (l < minL) minL = l;
        if (l > maxL) maxL = l;
      }
    }
    const span = Math.max(12, maxL - minL);

    const liftR = nParam(p, 'liftR', 0) * 0.6;
    const liftG = nParam(p, 'liftG', 0) * 0.6;
    const liftB = nParam(p, 'liftB', 0) * 0.6;
    const gam = clamp(1 + nParam(p, 'gamma', 0) / 100, 0.35, 2.5);
    const gainMul = clamp(1 + nParam(p, 'gain', 0) / 100, 0.25, 2.5);

    for (let i = 0; i < d.length; i += 4) {
      let r = d[i];
      let g = d[i + 1];
      let b = d[i + 2];
      const lum = (r * 0.3 + g * 0.59 + b * 0.11) / 255;

      if (id === 'color-wheels-lift-gamma-gain') {
        r = clamp(Math.pow(clamp(r / 255, 0, 1), 1 / gam) * 255 * gainMul + liftR * (1 - lum), 0, 255);
        g = clamp(Math.pow(clamp(g / 255, 0, 1), 1 / gam) * 255 * gainMul + liftG * (1 - lum), 0, 255);
        b = clamp(Math.pow(clamp(b / 255, 0, 1), 1 / gam) * 255 * gainMul + liftB * (1 - lum), 0, 255);
      } else if (id === 'gradient-map') {
        r = lerp(r, lerp(colA.r, colB.r, lum), amt);
        g = lerp(g, lerp(colA.g, colB.g, lum), amt);
        b = lerp(b, lerp(colA.b, colB.b, lum), amt);
      } else if (id === 'colorize' || id === 'tint-effect') {
        const gray = lum * 255;
        r = lerp(r, (gray / 255) * colA.r, amt);
        g = lerp(g, (gray / 255) * colA.g, amt);
        b = lerp(b, (gray / 255) * colA.b, amt);
      } else if (id === 'noir-look') {
        const c = clamp((lum * 255 - 128) * (1.35 + amt * 0.5) + 122, 0, 255);
        r = c; g = c; b = c * 0.97;
      } else if (id === 'warm-look') {
        r = lerp(r, clamp(r * 1.14 + 14, 0, 255), amt);
        g = lerp(g, clamp(g * 1.03 + 4, 0, 255), amt);
        b = lerp(b, clamp(b * 0.86, 0, 255), amt);
      } else if (id === 'cool-look') {
        r = lerp(r, clamp(r * 0.86, 0, 255), amt);
        g = lerp(g, clamp(g * 1.02, 0, 255), amt);
        b = lerp(b, clamp(b * 1.18 + 14, 0, 255), amt);
      } else if (id === 'matte-look') {
        const lift = 28 * amt;
        r = clamp(r * (1 - 0.14 * amt) + lift, 0, 240);
        g = clamp(g * (1 - 0.14 * amt) + lift, 0, 240);
        b = clamp(b * (1 - 0.14 * amt) + lift * 1.08, 0, 240);
      } else if (id === 'high-contrast' || id === 'soft-contrast') {
        const f = id === 'high-contrast' ? 1 + amt * 0.7 : 1 - amt * 0.38;
        r = clamp((r - 128) * f + 128, 0, 255);
        g = clamp((g - 128) * f + 128, 0, 255);
        b = clamp((b - 128) * f + 128, 0, 255);
      } else if (id === 'gamma-adjust') {
        const gm = clamp(nParam(p, 'gamma', 1.2), 0.3, 3.0);
        r = Math.pow(r / 255, 1 / gm) * 255;
        g = Math.pow(g / 255, 1 / gm) * 255;
        b = Math.pow(b / 255, 1 / gm) * 255;
      } else if (id === 'gain-adjust') {
        const gn = nParam(p, 'gain', 1.2);
        r = clamp(r * gn, 0, 255);
        g = clamp(g * gn, 0, 255);
        b = clamp(b * gn, 0, 255);
      } else if (id === 'offset-adjust') {
        const off = nParam(p, 'offset', 18);
        r = clamp(r + off, 0, 255);
        g = clamp(g + off, 0, 255);
        b = clamp(b + off, 0, 255);
      } else if (id === 'despill' || id === 'spill-suppressor') {
        const target = sParam(p, 'spillColor', 'green');
        if (target === 'blue' && b > Math.max(r, g)) {
          b = lerp(b, Math.max(r, g), amt);
        } else if (g > Math.max(r, b)) {
          g = lerp(g, (r + b) * 0.5, amt);
        }
      } else if (id === 'auto-color' || id === 'auto-contrast') {
        r = lerp(r, clamp(((r - minL) / span) * 255, 0, 255), amt);
        g = lerp(g, clamp(((g - minL) / span) * 255, 0, 255), amt);
        b = lerp(b, clamp(((b - minL) / span) * 255, 0, 255), amt);
      }
      d[i] = clamp(r, 0, 255);
      d[i + 1] = clamp(g, 0, 255);
      d[i + 2] = clamp(b, 0, 255);
    }
    ctx.putImageData(img, 0, 0);
    return true;
  }

  // === 3F EXTRA STYLIZATION ===
  if (
    id === 'charcoal' ||
    id === 'ascii-art' ||
    id === 'dotted-screen' ||
    id === 'engraving' ||
    id === 'find-edges' ||
    id === 'contour' ||
    id === 'night-vision' ||
    id === 'xray' ||
    id === 'game-boy' ||
    id === 'retro-monitor' ||
    id === 'hologram'
  ) {
    const img = ctx.getImageData(0, 0, w, h);
    const src = new Uint8ClampedArray(img.data);
    const dst = img.data;
    const inten = nParam(p, 'intensity', 80) / 100;

    if (id === 'ascii-art') {
      const cell = Math.max(6, Math.round(nParam(p, 'cellSize', 8)));
      const chars = ' .:-=+*#%@';
      ctx.fillStyle = '#07090e';
      ctx.fillRect(0, 0, w, h);
      ctx.font = `bold ${cell}px monospace`;
      ctx.textBaseline = 'top';
      for (let y = 0; y < h; y += cell) {
        for (let x = 0; x < w; x += cell) {
          const i = (y * w + x) * 4;
          const lum = (src[i] * 0.3 + src[i + 1] * 0.59 + src[i + 2] * 0.11) / 255;
          const ch = chars[clamp(Math.floor(lum * (chars.length - 1)), 0, chars.length - 1)];
          ctx.fillStyle = `rgb(${src[i]},${src[i + 1]},${src[i + 2]})`;
          ctx.fillText(ch, x, y);
        }
      }
      return true;
    }

    if (id === 'dotted-screen') {
      const cell = Math.max(5, Math.round(nParam(p, 'dotSize', 7)));
      ctx.fillStyle = '#09090d';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += cell) {
        for (let x = 0; x < w; x += cell) {
          const i = (y * w + x) * 4;
          const lum = (src[i] * 0.3 + src[i + 1] * 0.59 + src[i + 2] * 0.11) / 255;
          ctx.fillStyle = `rgb(${src[i]},${src[i + 1]},${src[i + 2]})`;
          ctx.beginPath();
          ctx.arc(x + cell * 0.5, y + cell * 0.5, Math.max(0.8, lum * cell * 0.48), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      return true;
    }

    const rng = seededRandom(Math.round(ctxInfo.time * 24 + 55));
    const gbPalette: [number, number, number][] = [
      [15, 56, 15],
      [48, 98, 48],
      [139, 172, 15],
      [155, 188, 15],
    ];

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const r = src[i], g = src[i + 1], b = src[i + 2];
        const lum = r * 0.3 + g * 0.59 + b * 0.11;

        if (id === 'xray') {
          const v = 255 - lum;
          dst[i] = v * 0.72; dst[i + 1] = clamp(v * 0.94, 0, 255); dst[i + 2] = clamp(v * 1.15, 0, 255);
        } else if (id === 'night-vision') {
          const nv = clamp(lum * 1.35 + (rng() - 0.5) * 32, 0, 255);
          dst[i] = nv * 0.14; dst[i + 1] = nv; dst[i + 2] = nv * 0.22;
        } else if (id === 'game-boy') {
          const idx = clamp(Math.floor((lum / 255) * 3.99), 0, 3);
          const [pr, pg, pb] = gbPalette[idx];
          dst[i] = pr; dst[i + 1] = pg; dst[i + 2] = pb;
        } else if (id === 'retro-monitor') {
          const scan = y % 3 === 0 ? 0.72 : 1;
          dst[i] = r * 0.92 * scan; dst[i + 1] = g * 1.05 * scan; dst[i + 2] = b * 0.85 * scan;
        } else if (id === 'hologram') {
          const scan = 0.75 + 0.25 * Math.sin(y * 0.65 - ctxInfo.time * 12);
          dst[i] = lerp(r, lum * 0.22, inten) * scan;
          dst[i + 1] = lerp(g, clamp(lum * 0.88 + 20, 0, 255), inten) * scan;
          dst[i + 2] = lerp(b, clamp(lum * 1.2 + 40, 0, 255), inten) * scan;
        } else if (id === 'engraving') {
          const hatch = (x + y * 2) % 6 < 2 ? 0.35 : 1;
          const v = lum > 135 ? 235 : 235 * hatch * (lum / 145);
          dst[i] = v; dst[i + 1] = v * 0.96; dst[i + 2] = v * 0.88;
        } else {
          // charcoal, find-edges, contour
          const xr = Math.min(w - 1, x + 1);
          const yd = Math.min(h - 1, y + 1);
          const l1 = src[(y * w + xr) * 4] * 0.3 + src[(y * w + xr) * 4 + 1] * 0.59 + src[(y * w + xr) * 4 + 2] * 0.11;
          const l2 = src[(yd * w + x) * 4] * 0.3 + src[(yd * w + x) * 4 + 1] * 0.59 + src[(yd * w + x) * 4 + 2] * 0.11;
          const edge = clamp((Math.abs(lum - l1) + Math.abs(lum - l2)) * 2.4, 0, 255);
          if (id === 'charcoal') {
            const c = clamp(245 - edge * 1.15 - (lum < 90 ? 70 : 0), 14, 245);
            dst[i] = c; dst[i + 1] = c; dst[i + 2] = c;
          } else if (id === 'contour') {
            const band = Math.floor(lum / 36) * 36;
            dst[i] = edge > 40 ? 255 : band * 0.65;
            dst[i + 1] = edge > 40 ? 240 : band * 0.85;
            dst[i + 2] = edge > 40 ? 255 : band;
          } else {
            dst[i] = edge; dst[i + 1] = edge; dst[i + 2] = edge;
          }
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    return true;
  }

  // === 3J NOISE & TEXTURE ===
  if (
    id === 'fine-grain' ||
    id === 'heavy-grain' ||
    id === 'color-noise' ||
    id === 'luma-noise' ||
    id === 'turbulent-noise' ||
    id === 'perlin-texture' ||
    id === 'canvas-texture' ||
    id === 'grunge-overlay' ||
    id === 'dusty-gate' ||
    id === 'scratch-overlay' ||
    id === 'vhs-dirt' ||
    id === 'concrete-texture' ||
    id === 'scratch-lines' ||
    id === 'dust-motes' ||
    id === 'vignette-grain'
  ) {
    const amt = nParam(p, 'amount', 42);
    const rng = seededRandom(Math.round(ctxInfo.time * 24 + 313));

    if (id === 'scratch-overlay' || id === 'scratch-lines' || id === 'vhs-dirt' || id === 'dusty-gate' || id === 'dust-motes') {
      ctx.save();
      const cnt = Math.max(6, Math.round(amt * 0.65));
      if (id === 'scratch-overlay' || id === 'scratch-lines' || id === 'vhs-dirt') {
        ctx.strokeStyle = `rgba(255,255,255,${clamp(amt / 130, 0.12, 0.65).toFixed(2)})`;
        ctx.lineWidth = 1;
        for (let s = 0; s < Math.min(18, cnt); s++) {
          const sx = rng() * w;
          ctx.beginPath();
          ctx.moveTo(sx, rng() * h * 0.3);
          ctx.lineTo(sx + (rng() - 0.5) * 14, h * (0.6 + rng() * 0.4));
          ctx.stroke();
        }
      }
      if (id === 'dusty-gate' || id === 'dust-motes' || id === 'vhs-dirt') {
        ctx.fillStyle = 'rgba(248,250,252,0.58)';
        for (let d = 0; d < cnt; d++) {
          ctx.beginPath();
          ctx.arc(rng() * w, rng() * h, 0.8 + rng() * 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
      return true;
    }

    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    const scale = Math.max(8, nParam(p, 'scale', 28));
    const cx = w * 0.5;
    const cy = h * 0.5;
    const maxD = Math.hypot(cx, cy);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (id === 'turbulent-noise' || id === 'perlin-texture' || id === 'grunge-overlay' || id === 'concrete-texture') {
          const n = fbm2D(x / scale, y / scale, 3, 19);
          const delta = (n - 0.5) * amt * (id === 'grunge-overlay' ? 1.8 : 1.3);
          d[i] = clamp(d[i] + delta, 0, 255);
          d[i + 1] = clamp(d[i + 1] + delta, 0, 255);
          d[i + 2] = clamp(d[i + 2] + delta, 0, 255);
        } else if (id === 'canvas-texture') {
          const weave = ((x % 4 === 0) ? 1 : 0) + ((y % 4 === 0) ? 1 : 0);
          const delta = (weave - 0.6) * amt * 0.45;
          d[i] = clamp(d[i] + delta, 0, 255);
          d[i + 1] = clamp(d[i + 1] + delta, 0, 255);
          d[i + 2] = clamp(d[i + 2] + delta, 0, 255);
        } else if (id === 'color-noise') {
          const n = amt * 1.1;
          d[i] = clamp(d[i] + (rng() - 0.5) * n, 0, 255);
          d[i + 1] = clamp(d[i + 1] + (rng() - 0.5) * n, 0, 255);
          d[i + 2] = clamp(d[i + 2] + (rng() - 0.5) * n, 0, 255);
        } else {
          const mult = id === 'heavy-grain' ? 1.45 : id === 'fine-grain' ? 0.55 : 0.9;
          const n = (rng() - 0.5) * amt * mult;
          const vig = id === 'vignette-grain' ? clamp(1 - (Math.hypot(x - cx, y - cy) / maxD) * 0.55, 0.3, 1) : 1;
          d[i] = clamp(d[i] * vig + n, 0, 255);
          d[i + 1] = clamp(d[i + 1] * vig + n, 0, 255);
          d[i + 2] = clamp(d[i + 2] * vig + n, 0, 255);
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    return true;
  }

  // === 3K MASKING, COMPOSITING, TRACKING & PROJECTION ===
  if (
    id === 'simple-choker' ||
    id === 'alpha-feather' ||
    id === 'alpha-blur' ||
    id === 'alpha-edge-refine' ||
    id === 'edge-blending' ||
    id === 'channel-arithmetic' ||
    id === 'subtract-overlay' ||
    id === 'multiply-texture' ||
    id === 'alpha-projection' ||
    id === '3d-camera-projection' ||
    id === 'planar-track-overlay' ||
    id === 'object-track-overlay' ||
    id === 'feather-edge-mask' ||
    id === 'shape-cutout'
  ) {
    if (id === '3d-camera-projection' || id === 'planar-track-overlay') {
      const tilt = (nParam(p, 'tilt', 18) * Math.PI) / 180;
      const scratch = getAdvScratch(w, h);
      const sctx = scratch.getContext('2d')!;
      sctx.clearRect(0, 0, w, h);
      sctx.drawImage(canvas, 0, 0);
      ctx.save();
      ctx.clearRect(0, 0, w, h);
      ctx.translate(w * 0.5, h * 0.5);
      ctx.transform(1, Math.sin(tilt) * 0.14, -Math.sin(tilt) * 0.1, Math.cos(tilt) * 0.9, 0, 0);
      ctx.drawImage(scratch, -w * 0.5, -h * 0.5);
      ctx.restore();
      return true;
    }

    if (id === 'object-track-overlay') {
      const cx = (nParam(p, 'centerX', 50) / 100) * w;
      const cy = (nParam(p, 'centerY', 50) / 100) * h;
      const col = sParam(p, 'color', '#38bdf8');
      ctx.save();
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.strokeRect(cx - 24, cy - 24, 48, 48);
      ctx.beginPath();
      ctx.moveTo(cx - 34, cy); ctx.lineTo(cx - 12, cy);
      ctx.moveTo(cx + 12, cy); ctx.lineTo(cx + 34, cy);
      ctx.moveTo(cx, cy - 34); ctx.lineTo(cx, cy - 12);
      ctx.moveTo(cx, cy + 12); ctx.lineTo(cx, cy + 34);
      ctx.stroke();
      ctx.restore();
      return true;
    }

    if (id === 'shape-cutout' || id === 'feather-edge-mask') {
      const shape = sParam(p, 'shape', 'circle');
      const rad = (nParam(p, 'size', 72) / 100) * Math.min(w, h) * 0.48;
      const feather = Math.max(2, nParam(p, 'feather', 24));
      const img = ctx.getImageData(0, 0, w, h);
      const d = img.data;
      const cx = w * 0.5;
      const cy = h * 0.5;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          const dist =
            shape === 'rect'
              ? Math.max(Math.abs(x - cx), Math.abs(y - cy))
              : Math.hypot(x - cx, y - cy);
          const alpha = clamp(1 - (dist - (rad - feather)) / feather, 0, 1);
          d[i + 3] = Math.round(d[i + 3] * alpha);
        }
      }
      ctx.putImageData(img, 0, 0);
      return true;
    }

    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    const amt = nParam(p, 'amount', 45) / 100;
    const bgCanvas = ctxInfo.backgroundCanvas;
    const bgData = bgCanvas
      ? (() => {
          const tmp = getAdvScratch(w, h);
          const tctx = tmp.getContext('2d')!;
          tctx.clearRect(0, 0, w, h);
          tctx.drawImage(bgCanvas, 0, 0, w, h);
          return tctx.getImageData(0, 0, w, h).data;
        })()
      : null;

    for (let i = 0; i < d.length; i += 4) {
      if (id === 'simple-choker' || id === 'alpha-edge-refine') {
        d[i + 3] = clamp(Math.round((d[i + 3] - 128 * amt) * (1 + amt)), 0, 255);
      } else if (id === 'alpha-feather' || id === 'alpha-blur' || id === 'edge-blending') {
        d[i + 3] = Math.round(d[i + 3] * (1 - amt * 0.35));
      } else if (id === 'channel-arithmetic' || id === 'alpha-projection') {
        const lum = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
        d[i + 3] = clamp(Math.round(lerp(d[i + 3], lum, amt)), 0, 255);
      } else if (id === 'subtract-overlay' && bgData) {
        d[i] = clamp(d[i] - bgData[i] * amt, 0, 255);
        d[i + 1] = clamp(d[i + 1] - bgData[i + 1] * amt, 0, 255);
        d[i + 2] = clamp(d[i + 2] - bgData[i + 2] * amt, 0, 255);
      } else if (id === 'multiply-texture' && bgData) {
        d[i] = lerp(d[i], (d[i] * bgData[i]) / 255, amt);
        d[i + 1] = lerp(d[i + 1], (d[i + 1] * bgData[i + 1]) / 255, amt);
        d[i + 2] = lerp(d[i + 2], (d[i + 2] * bgData[i + 2]) / 255, amt);
      }
    }
    ctx.putImageData(img, 0, 0);
    return true;
  }

  return false;
}
