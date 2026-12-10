import { EffectInstance, Lut3D } from '../types/vexora';
import { clamp, fbm2D, hexToRgb, lerp, rgbToHsv, seededRandom, smoothNoise2D } from '../utils/math';
import { applyEyeGlowToCanvas, applyHairGlowToCanvas } from '../engine/visionSegmentation';
import { ADVANCED_MOTION_IDS, applyAdvancedEffectToCanvas, computeAdvancedMotionDelta } from './advancedEffects';

export interface EffectRenderContext {
  time: number; // local clip time in seconds
  duration: number;
  audioEnergy: number; // 0..1 normalized audio amplitude
  beatPulse?: number; // 0..1 rhythmic beat trigger energy
  lutData?: Lut3D | null;
  backgroundCanvas?: HTMLCanvasElement | null;
  resolveLayerCanvas?: (clipId: string) => HTMLCanvasElement | null;
  trackKey?: string;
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
  layerEchoCount: number;
  layerEchoDelay: number;
  layerEchoDecay: number;
  layerEchoScaleStep: number;
  layerEchoTint: string;
  followClipId: string;
  followStrength: number;
  followOffsetX: number;
  followOffsetY: number;
  followMatchScale: boolean;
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
    } else if (id === '3d-transform') {
      delta.dx += numParam(p, 'positionX', 0);
      delta.dy += numParam(p, 'positionY', 0);
      delta.dRotation += numParam(p, 'rotateZ', 0);
      delta.dScale *= clamp(numParam(p, 'scale', 100) / 100, 0.2, 3);
    } else if (id === 'orbit-motion') {
      const rx = numParam(p, 'radiusX', 90);
      const ry = numParam(p, 'radiusY', 55);
      const spd = numParam(p, 'speed', 0.8);
      const phase = (numParam(p, 'phase', 0) * Math.PI) / 180;
      const ang = phase + time * spd * Math.PI * 2;
      delta.dx += Math.cos(ang) * rx;
      delta.dy += Math.sin(ang) * ry;
      if (boolParam(p, 'autoBank', false)) {
        delta.dRotation += (Math.atan2(Math.cos(ang) * ry, -Math.sin(ang) * rx) * 180) / Math.PI * 0.25;
      }
    } else if (id === 'spiral-motion') {
      const maxR = numParam(p, 'maxRadius', 160);
      const turns = numParam(p, 'turns', 2.5);
      const dir = strParam(p, 'direction', 'inward');
      const spinMatch = numParam(p, 'spinMatch', 35);
      const prog = clamp(time / Math.max(0.25, duration), 0, 1);
      const r = dir === 'inward' ? lerp(maxR, 0, prog) : lerp(0, maxR, prog);
      const theta = prog * turns * Math.PI * 2;
      delta.dx += Math.cos(theta) * r;
      delta.dy += Math.sin(theta) * r;
      delta.dRotation += prog * spinMatch;
    } else if (id === 'follow-path') {
      const shape = strParam(p, 'pathShape', 'figure8');
      const wAmt = numParam(p, 'widthAmt', 140);
      const hAmt = numParam(p, 'heightAmt', 80);
      const spd = numParam(p, 'speed', 0.6);
      const orient = boolParam(p, 'orientToPath', false);
      const samplePos = (tVal: number): [number, number] => {
        const u = tVal * spd * Math.PI * 2;
        if (shape === 'arc') {
          const cyc = (Math.sin(u * 0.5) + 1) * 0.5;
          return [lerp(-wAmt, wAmt, cyc), -Math.sin(cyc * Math.PI) * hAmt];
        }
        if (shape === 'loop') {
          return [(Math.cos(u) + 0.45 * Math.cos(u * 2)) * wAmt * 0.68, (Math.sin(u) - 0.45 * Math.sin(u * 2)) * hAmt * 0.68];
        }
        if (shape === 'diamond') {
          const ph = ((tVal * spd) % 1 + 1) % 1;
          if (ph < 0.25) { const s = ph * 4; return [lerp(0, wAmt, s), lerp(-hAmt, 0, s)]; }
          if (ph < 0.5) { const s = (ph - 0.25) * 4; return [lerp(wAmt, 0, s), lerp(0, hAmt, s)]; }
          if (ph < 0.75) { const s = (ph - 0.5) * 4; return [lerp(0, -wAmt, s), lerp(hAmt, 0, s)]; }
          const s = (ph - 0.75) * 4; return [lerp(-wAmt, 0, s), lerp(0, -hAmt, s)];
        }
        return [Math.sin(u) * wAmt, Math.sin(u * 2) * hAmt * 0.65];
      };
      const [px, py] = samplePos(time);
      delta.dx += px;
      delta.dy += py;
      if (orient) {
        const [nx, ny] = samplePos(time + 0.02);
        delta.dRotation += ((Math.atan2(ny - py, nx - px) * 180) / Math.PI) * 0.45;
      }
    } else if (id === 'morph-shape') {
      const amt = numParam(p, 'morphAmount', 48) / 100;
      const spd = numParam(p, 'speed', 1.4);
      const pulse = Math.sin(time * spd * Math.PI * 2) * 0.06 * amt;
      delta.dScale *= 1 + pulse;
    } else if (id === 'perspective-zoom') {
      const z0 = numParam(p, 'startZoom', 85) / 100;
      const z1 = numParam(p, 'endZoom', 155) / 100;
      const curve = Math.max(0.5, numParam(p, 'curve', 2.2));
      const tilt = numParam(p, 'subtleTilt', 3);
      const prog = clamp(time / Math.max(0.25, duration), 0, 1);
      const e = Math.pow(prog, curve);
      delta.dScale *= lerp(z0, z1, e);
      delta.dRotation += tilt * e;
    } else if (id === 'wave-motion') {
      const ax = numParam(p, 'ampX', 32);
      const ay = numParam(p, 'ampY', 24);
      const tilt = numParam(p, 'tilt', 4.5);
      const f = numParam(p, 'frequency', 0.9);
      delta.dx += Math.sin(time * f * Math.PI * 2) * ax;
      delta.dy += Math.cos(time * f * 1.35 * Math.PI * 2) * ay;
      delta.dRotation += Math.sin(time * f * 0.85 * Math.PI * 2) * tilt;
    } else if (id === 'spring-motion') {
      const stiff = numParam(p, 'stiffness', 14);
      const damp = numParam(p, 'damping', 3.8);
      const entryScale = numParam(p, 'entryScale', 38) / 100;
      const entryY = numParam(p, 'entryY', 110);
      const rep = numParam(p, 'repeatSec', 0);
      const localT = rep > 0.1 ? time % rep : time;
      const env = Math.exp(-damp * localT) * Math.cos(stiff * localT);
      delta.dy -= entryY * env;
      delta.dScale *= clamp(1 - entryScale * env, 0.25, 2.8);
    } else if (id === 'follow-object') {
      delta.followClipId = strParam(p, 'targetClipId', '');
      delta.followStrength = numParam(p, 'followStrength', 100) / 100;
      delta.followOffsetX = numParam(p, 'offsetX', 0);
      delta.followOffsetY = numParam(p, 'offsetY', -60);
      delta.followMatchScale = boolParam(p, 'matchScale', false);
    } else if (id === 'layer-echo') {
      delta.layerEchoCount = Math.round(numParam(p, 'echoCount', 5));
      delta.layerEchoDelay = numParam(p, 'delaySec', 0.08);
      delta.layerEchoDecay = numParam(p, 'decay', 68) / 100;
      delta.layerEchoScaleStep = numParam(p, 'scaleStep', -3) / 100;
      delta.layerEchoTint = strParam(p, 'tint', '#a855f7');
    } else if (id === 'shape-morph-typography') {
      const stretch = numParam(p, 'stretch', 22) / 100;
      const spd = numParam(p, 'speed', 2.0);
      delta.dScale *= 1 + Math.sin(time * spd * Math.PI * 2) * stretch * 0.25;
    } else {
      computeAdvancedMotionDelta(id, p, time, duration, delta);
    }
  }

  return delta;
}

function applySeparableBoxBlur(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  rx: number,
  ry: number,
  iterations: number
): void {
  const irx = clamp(Math.round(rx), 0, 48);
  const iry = clamp(Math.round(ry), 0, 48);
  if (irx === 0 && iry === 0) return;

  const img = ctx.getImageData(0, 0, w, h);
  let src = new Uint8ClampedArray(img.data);
  let dst = new Uint8ClampedArray(img.data.length);
  const passes = clamp(Math.round(iterations), 1, 4);

  for (let pass = 0; pass < passes; pass++) {
    if (irx > 0) {
      const win = irx * 2 + 1;
      for (let y = 0; y < h; y++) {
        let sr = 0, sg = 0, sb = 0, sa = 0;
        for (let k = -irx; k <= irx; k++) {
          const idx = (y * w + clamp(k, 0, w - 1)) * 4;
          sr += src[idx]; sg += src[idx + 1]; sb += src[idx + 2]; sa += src[idx + 3];
        }
        for (let x = 0; x < w; x++) {
          const di = (y * w + x) * 4;
          dst[di] = sr / win;
          dst[di + 1] = sg / win;
          dst[di + 2] = sb / win;
          dst[di + 3] = sa / win;
          const addIdx = (y * w + clamp(x + irx + 1, 0, w - 1)) * 4;
          const remIdx = (y * w + clamp(x - irx, 0, w - 1)) * 4;
          sr += src[addIdx] - src[remIdx];
          sg += src[addIdx + 1] - src[remIdx + 1];
          sb += src[addIdx + 2] - src[remIdx + 2];
          sa += src[addIdx + 3] - src[remIdx + 3];
        }
      }
      src.set(dst);
    }

    if (iry > 0) {
      const win = iry * 2 + 1;
      for (let x = 0; x < w; x++) {
        let sr = 0, sg = 0, sb = 0, sa = 0;
        for (let k = -iry; k <= iry; k++) {
          const idx = (clamp(k, 0, h - 1) * w + x) * 4;
          sr += src[idx]; sg += src[idx + 1]; sb += src[idx + 2]; sa += src[idx + 3];
        }
        for (let y = 0; y < h; y++) {
          const di = (y * w + x) * 4;
          dst[di] = sr / win;
          dst[di + 1] = sg / win;
          dst[di + 2] = sb / win;
          dst[di + 3] = sa / win;
          const addIdx = (clamp(y + iry + 1, 0, h - 1) * w + x) * 4;
          const remIdx = (clamp(y - iry, 0, h - 1) * w + x) * 4;
          sr += src[addIdx] - src[remIdx];
          sg += src[addIdx + 1] - src[remIdx + 1];
          sb += src[addIdx + 2] - src[remIdx + 2];
          sa += src[addIdx + 3] - src[remIdx + 3];
        }
      }
      src.set(dst);
    }
  }

  img.data.set(src);
  ctx.putImageData(img, 0, 0);
}

// Compute 3x3 inverse projective transform matrix mapping destination quad -> unit square [0..1]^2
function computeInverseQuadMatrix(
  dstPts: [number, number][]
): number[] | null {
  // Solve forward unit-square (0,0),(1,0),(1,1),(0,1) -> dstPts via adjugate / Gaussian elimination, then invert
  const A: number[][] = [];
  const b: number[] = [];
  const srcPts: [number, number][] = [[0, 0], [1, 0], [1, 1], [0, 1]];
  for (let i = 0; i < 4; i++) {
    const [sx, sy] = srcPts[i];
    const [dx, dy] = dstPts[i];
    A.push([sx, sy, 1, 0, 0, 0, -dx * sx, -dx * sy]);
    b.push(dx);
    A.push([0, 0, 0, sx, sy, 1, -dy * sx, -dy * sy]);
    b.push(dy);
  }
  const n = 8;
  for (let i = 0; i < n; i++) {
    let maxRow = i;
    for (let k = i + 1; k < n; k++) {
      if (Math.abs(A[k][i]) > Math.abs(A[maxRow][i])) maxRow = k;
    }
    [A[i], A[maxRow]] = [A[maxRow], A[i]];
    [b[i], b[maxRow]] = [b[maxRow], b[i]];
    if (Math.abs(A[i][i]) < 1e-8) return null;
    const piv = A[i][i];
    for (let j = i; j < n; j++) A[i][j] /= piv;
    b[i] /= piv;
    for (let k = 0; k < n; k++) {
      if (k === i) continue;
      const f = A[k][i];
      for (let j = i; j < n; j++) A[k][j] -= f * A[i][j];
      b[k] -= f * b[i];
    }
  }
  const [m0, m1, m2, m3, m4, m5, m6, m7] = b;
  const m8 = 1;
  // Invert 3x3 matrix M
  const c00 = m4 * m8 - m5 * m7;
  const c01 = m5 * m6 - m3 * m8;
  const c02 = m3 * m7 - m4 * m6;
  const det = m0 * c00 + m1 * c01 + m2 * c02;
  if (Math.abs(det) < 1e-8) return null;
  const idet = 1 / det;
  return [
    c00 * idet,
    (m2 * m7 - m1 * m8) * idet,
    (m1 * m5 - m2 * m4) * idet,
    c01 * idet,
    (m0 * m8 - m2 * m6) * idet,
    (m2 * m3 - m0 * m5) * idet,
    c02 * idet,
    (m1 * m6 - m0 * m7) * idet,
    (m0 * m4 - m1 * m3) * idet,
  ];
}

function buildCurveLut(points: number[][] | undefined, fineTuneDelta = 0): Uint8ClampedArray {
  const lut = new Uint8ClampedArray(256);
  const pts = (Array.isArray(points) && points.length >= 2
    ? points
    : [[0, 0], [1, 1]]
  )
    .map((pt) => [clamp(Number(pt[0]) || 0, 0, 1), clamp(Number(pt[1]) || 0, 0, 1)])
    .sort((a, b) => a[0] - b[0]);

  for (let i = 0; i < 256; i++) {
    const x = i / 255;
    let y = x;
    if (x <= pts[0][0]) {
      y = pts[0][1];
    } else if (x >= pts[pts.length - 1][0]) {
      y = pts[pts.length - 1][1];
    } else {
      let seg = 0;
      for (let j = 0; j < pts.length - 1; j++) {
        if (x >= pts[j][0] && x <= pts[j + 1][0]) {
          seg = j;
          break;
        }
      }
      const p0 = pts[Math.max(0, seg - 1)];
      const p1 = pts[seg];
      const p2 = pts[seg + 1];
      const p3 = pts[Math.min(pts.length - 1, seg + 2)];
      const span = Math.max(1e-5, p2[0] - p1[0]);
      const t = (x - p1[0]) / span;
      const t2 = t * t;
      const t3 = t2 * t;
      // Catmull-Rom smooth spline
      y =
        0.5 *
        (2 * p1[1] +
          (-p0[1] + p2[1]) * t +
          (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
          (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
    }
    const midWeight = 4 * x * (1 - x);
    lut[i] = clamp(Math.round(y * 255 + fineTuneDelta * midWeight), 0, 255);
  }
  return lut;
}

interface LiquifyStroke {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  size: number; // 0.05..0.8 normalized
  strength: number; // 0..1
  mode: 'push' | 'pull' | 'swirl';
}

function parseLiquifyStrokes(raw: string): LiquifyStroke[] {
  if (!raw || raw === '[]') return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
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
        'audio-reactive-pulse', 'orbit-motion', 'spiral-motion', 'follow-path',
        'perspective-zoom', 'wave-motion', 'spring-motion', 'follow-object', 'layer-echo',
      ].includes(id) ||
      ADVANCED_MOTION_IDS.has(id)
    ) {
      continue;
    }

    if (id === 'eye-glow') {
      const instanceKey = ctxInfo.trackKey ? `${ctxInfo.trackKey}:${eff.id}` : eff.id;
      applyEyeGlowToCanvas(canvas, ctx, w, h, p, ctxInfo.time, instanceKey);
      continue;
    }

    if (id === 'hair-glow') {
      const instanceKey = ctxInfo.trackKey ? `${ctxInfo.trackKey}:${eff.id}` : eff.id;
      applyHairGlowToCanvas(canvas, ctx, w, h, p, ctxInfo.time, instanceKey);
      continue;
    }

    if (applyAdvancedEffectToCanvas(id, p, canvas, ctx, w, h, ctxInfo)) {
      continue;
    }

    // ============= BLUR EFFECTS =============
    if (id === 'gaussian-blur' || id === 'fast-blur' || id === 'box-blur') {
      if (id === 'box-blur') {
        const rx = numParam(p, 'horizontalRadius', numParam(p, 'radius', 8));
        const ry = numParam(p, 'verticalRadius', numParam(p, 'radius', 8));
        const iters = numParam(p, 'iterations', 2);
        const scale = Math.max(0.35, Math.min(w, h) / 720);
        applySeparableBoxBlur(ctx, w, h, rx * scale, ry * scale, iters);
        continue;
      }
      const amt = numParam(p, id === 'fast-blur' ? 'amount' : 'blurAmount', 12);
      if (amt <= 0.2) continue;
      const scale = Math.max(0.35, Math.min(w, h) / 720);
      const horiz = numParam(p, 'horizontal', 100) / 100;
      const vert = numParam(p, 'vertical', 100) / 100;
      const qual = strParam(p, 'quality', 'high');
      if (Math.abs(horiz - vert) > 0.03) {
        const iters = qual === 'fast' ? 1 : qual === 'medium' ? 2 : 3;
        applySeparableBoxBlur(ctx, w, h, amt * horiz * scale, amt * vert * scale, iters);
        continue;
      }
      const px = Math.max(0.5, amt * horiz * scale);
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

    if (id === 'directional-blur' || id === 'motion-blur' || id === 'pixel-motion-blur' || id === 'pixel-motion') {
      const baseLen =
        id === 'directional-blur'
          ? numParam(p, 'length', 24)
          : id === 'motion-blur'
            ? numParam(p, 'blurAmount', 16) * (numParam(p, 'shutterAngle', 180) / 180)
            : numParam(p, 'strength', 24);
      const effIntensity = numParam(p, 'intensity', 100) / 100;
      const length = baseLen * effIntensity;
      const angle = (numParam(p, id === 'directional-blur' ? 'angle' : id === 'motion-blur' ? 'direction' : 'angle', 0) * Math.PI) / 180;
      const samples = clamp(
        Math.round(numParam(p, id === 'pixel-motion-blur' ? 'shutterSamples' : id === 'pixel-motion' ? 'frameSamples' : 'samples', 10)),
        4,
        24
      );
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
      const baseStr = numParam(p, id === 'radial-blur' ? 'amount' : id === 'spin-blur' ? 'angle' : id === 'dynamic-zoom' ? 'blurAmount' : 'strength', 22);
      const mixInt = numParam(p, 'intensity', 100) / 100;
      const strength = baseStr * mixInt;
      const cx = (numParam(p, 'centerX', 50) / 100) * w;
      const cy = (numParam(p, 'centerY', 50) / 100) * h;
      const isSpin = id === 'spin-blur' || (id === 'radial-blur' && strParam(p, 'mode', 'spin') === 'spin');
      const qual = strParam(p, 'quality', 'high');
      const samples = qual === 'fast' ? 6 : qual === 'medium' ? 10 : Math.max(8, Math.round(numParam(p, 'samples', 12)));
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

      const highlightBokeh = id === 'depth-of-field' ? numParam(p, 'highlightBokeh', 35) / 100 : 0;
      if (highlightBokeh > 0.05) {
        bctx.save();
        bctx.globalCompositeOperation = 'screen';
        bctx.globalAlpha = clamp(highlightBokeh * 0.45, 0, 0.7);
        bctx.filter = `blur(${Math.max(2, blurAmt * 0.9)}px) brightness(1.6)`;
        bctx.drawImage(scratch, 0, 0);
        bctx.restore();
      }

      ctx.save();
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(blurred, 0, 0);
      ctx.beginPath();
      if (id === 'tilt-shift' || id === 'depth-of-field') {
        const bandY = (numParam(p, id === 'tilt-shift' ? 'bandPosition' : 'focusPlane', 50) / 100) * h;
        const bandPct = id === 'depth-of-field' ? numParam(p, 'aperture', 30) : numParam(p, 'bandWidth', 26);
        const bandH = (bandPct / 100) * h;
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
      const thresh = numParam(p, 'threshold', 185);
      const scratch = getScratch('A', w, h);
      const sctx = scratch.getContext('2d')!;
      sctx.save();
      sctx.clearRect(0, 0, w, h);
      sctx.filter = `blur(${Math.max(1, radius * 0.6)}px) brightness(${id === 'dream-blur' ? 1.15 : 1.25})`;
      sctx.drawImage(canvas, 0, 0);
      sctx.restore();

      if (id === 'bokeh-blur' || id === 'lens-blur') {
        // Apply base optical softness then render circular specular bokeh discs on bright highlights
        ctx.save();
        ctx.filter = `blur(${Math.max(0.5, radius * 0.28).toFixed(1)}px)`;
        ctx.drawImage(canvas, 0, 0);
        ctx.restore();

        const img = ctx.getImageData(0, 0, w, h);
        const d = img.data;
        const step = Math.max(6, Math.round(Math.min(w, h) / 48));
        const discR = Math.max(3, radius * 0.42);
        const curve = id === 'lens-blur' ? numParam(p, 'bladeCurvature', 65) / 100 : 1;
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        for (let py = step; py < h - step; py += step) {
          for (let px = step; px < w - step; px += step) {
            const idx = (py * w + px) * 4;
            const lum = d[idx] * 0.3 + d[idx + 1] * 0.59 + d[idx + 2] * 0.11;
            if (lum > thresh) {
              const alpha = clamp(((lum - thresh) / 70) * mix * 0.55, 0, 0.55);
              ctx.fillStyle = `rgba(${d[idx]},${d[idx + 1]},${d[idx + 2]},${alpha.toFixed(2)})`;
              ctx.beginPath();
              if (curve > 0.45) {
                ctx.arc(px, py, discR, 0, Math.PI * 2);
              } else {
                // Hexagonal iris disc
                for (let k = 0; k < 6; k++) {
                  const a = (k / 6) * Math.PI * 2;
                  const vx = px + Math.cos(a) * discR;
                  const vy = py + Math.sin(a) * discR;
                  if (k === 0) ctx.moveTo(vx, vy);
                  else ctx.lineTo(vx, vy);
                }
                ctx.closePath();
              }
              ctx.fill();
            }
          }
        }
        ctx.restore();
      }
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
      if (id === 'neon-glow') {
        const flicker = numParam(p, 'flicker', 0) / 100;
        if (flicker > 0.01) {
          const wave = 0.65 + 0.35 * Math.sin(ctxInfo.time * 28 + Math.sin(ctxInfo.time * 11) * 3);
          intensity *= lerp(1, wave, flicker);
        }
      }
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
      const baseInt = numParam(p, id === 'god-rays' ? 'density' : id === 'volumetric-lighting' ? 'haze' : 'intensity', 65) / 100;
      const exposure = id === 'god-rays' ? numParam(p, 'exposure', 80) / 100 : 1;
      const decay = id === 'god-rays' ? clamp(numParam(p, 'decay', 65) / 100, 0.1, 1) : 0.7;
      const rayLen = (numParam(p, 'length', 75) / 100) * Math.max(w, h) * 1.25;
      const intensity = baseInt * exposure;
      const color = strParam(p, 'color', '#fde68a');
      const rgb = hexToRgb(color);
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const rayCount = id === 'god-rays' ? 9 : 7;
      for (let i = 0; i < rayCount; i++) {
        const ang = (i / rayCount) * Math.PI * 0.95 + 0.18;
        const grad = ctx.createLinearGradient(cx, cy, cx + Math.cos(ang) * rayLen, cy + Math.sin(ang) * rayLen);
        grad.addColorStop(0, `rgba(${rgb.r},${rgb.g},${rgb.b},${clamp(0.32 * intensity, 0, 0.9).toFixed(2)})`);
        grad.addColorStop(clamp(1 - decay * 0.55, 0.25, 0.95), `rgba(${rgb.r},${rgb.g},${rgb.b},${clamp(0.1 * intensity, 0, 0.5).toFixed(2)})`);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(ang - 0.08) * rayLen, cy + Math.sin(ang - 0.08) * rayLen);
        ctx.lineTo(cx + Math.cos(ang + 0.08) * rayLen, cy + Math.sin(ang + 0.08) * rayLen);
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
      const flareType = strParam(p, 'flareType', 'anamorphic');
      const streak = numParam(p, 'anamorphicStreak', 60) / 100;
      const rgb = hexToRgb(strParam(p, 'color', '#60a5fa'));
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const core = ctx.createRadialGradient(fx, fy, 1, fx, fy, Math.min(w, h) * 0.35);
      core.addColorStop(0, `rgba(255,255,255,${clamp(intensity, 0, 1)})`);
      core.addColorStop(0.2, `rgba(${rgb.r},${rgb.g},${rgb.b},${clamp(intensity * 0.65, 0, 1)})`);
      core.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = core;
      ctx.fillRect(0, 0, w, h);

      if (flareType === 'anamorphic' && streak > 0.05) {
        const sg = ctx.createLinearGradient(fx - w * 0.5 * streak, fy, fx + w * 0.5 * streak, fy);
        sg.addColorStop(0, 'rgba(0,0,0,0)');
        sg.addColorStop(0.5, `rgba(${rgb.r},${rgb.g},${rgb.b},${clamp(0.75 * intensity, 0, 1).toFixed(2)})`);
        sg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = sg;
        ctx.fillRect(0, fy - Math.max(2, h * 0.012), w, Math.max(4, h * 0.024));
      } else if (flareType === 'sunburst') {
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          ctx.strokeStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},${clamp(0.32 * intensity, 0, 0.8).toFixed(2)})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(fx, fy);
          ctx.lineTo(fx + Math.cos(a) * Math.min(w, h) * 0.42, fy + Math.sin(a) * Math.min(w, h) * 0.42);
          ctx.stroke();
        }
      }
      const dx = w / 2 - fx;
      const dy = h / 2 - fy;
      for (const mult of [0.6, 1.35, 1.8]) {
        const gx = fx + dx * mult;
        const gy = fy + dy * mult;
        ctx.fillStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},${clamp(0.16 * intensity, 0, 0.6).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(gx, gy, Math.min(w, h) * (0.04 * mult), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      continue;
    }

    if (id === 'light-leaks' || id === 'film-burn') {
      const intensity = numParam(p, 'intensity', 65) / 100;
      const animSpeed = numParam(p, id === 'film-burn' ? 'speed' : 'animationSpeed', 1.2);
      const drift = Math.sin(ctxInfo.time * animSpeed * 1.4) * 14;
      const pos = ((numParam(p, 'position', 30) + drift) / 100) * w;
      const style = strParam(p, 'style', 'warm-film');
      const rgb = hexToRgb(strParam(p, id === 'film-burn' ? 'burnColor' : 'color', '#f97316'));
      const grad = ctx.createRadialGradient(
        pos,
        style === 'corner' ? h * 0.12 : h * 0.25,
        4,
        pos,
        h * 0.35,
        Math.max(w, h) * 0.7
      );
      grad.addColorStop(0, `rgba(255,235,180,${clamp(0.8 * intensity, 0, 1).toFixed(2)})`);
      grad.addColorStop(0.35, `rgba(${rgb.r},${rgb.g},${rgb.b},${clamp(0.6 * intensity, 0, 1).toFixed(2)})`);
      if (style === 'prism') {
        grad.addColorStop(0.65, `rgba(168,85,247,${clamp(0.35 * intensity, 0, 0.8).toFixed(2)})`);
      }
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
      if (id === 'film-burn') {
        const vig = numParam(p, 'vignette', 45) / 100;
        if (vig > 0.02) {
          const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w / 2, h / 2));
          vg.addColorStop(0, 'rgba(0,0,0,0)');
          vg.addColorStop(1, `rgba(15,4,0,${clamp(vig * 0.85, 0, 0.9)})`);
          ctx.save();
          ctx.fillStyle = vg;
          ctx.fillRect(0, 0, w, h);
          ctx.restore();
        }
      }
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
        const intensity = numParam(p, 'intensity', 65) / 100;
        const flashCol = strParam(p, 'flashColor', '#ffffff');
        const phase = (ctxInfo.time * rate) % 1;
        if (phase < duty) {
          ctx.save();
          ctx.globalAlpha = clamp(intensity, 0, 1);
          ctx.fillStyle = flashCol;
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

    if (id === 'inner-shadow') {
      const col = hexToRgb(strParam(p, 'color', '#000000'));
      const opacity = clamp(numParam(p, 'opacity', 70) / 100, 0, 1);
      const dist = numParam(p, 'distance', 16);
      const ang = (numParam(p, 'angle', 135) * Math.PI) / 180;
      const size = Math.max(2, numParam(p, 'size', 22));
      const choke = clamp(numParam(p, 'choke', 20) / 100, 0, 0.9);
      const ox = Math.cos(ang) * dist;
      const oy = Math.sin(ang) * dist;
      const inset = Math.max(4, size);
      ctx.save();
      const gradTop = ctx.createLinearGradient(0, 0, 0, inset + Math.max(0, oy));
      gradTop.addColorStop(0, `rgba(${col.r},${col.g},${col.b},${(opacity * 0.95).toFixed(2)})`);
      gradTop.addColorStop(clamp(choke, 0.05, 0.85), `rgba(${col.r},${col.g},${col.b},${(opacity * 0.45).toFixed(2)})`);
      gradTop.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gradTop;
      ctx.fillRect(0, 0, w, inset + Math.abs(oy) + 4);

      const gradLeft = ctx.createLinearGradient(0, 0, inset + Math.max(0, ox), 0);
      gradLeft.addColorStop(0, `rgba(${col.r},${col.g},${col.b},${(opacity * 0.9).toFixed(2)})`);
      gradLeft.addColorStop(clamp(choke, 0.05, 0.85), `rgba(${col.r},${col.g},${col.b},${(opacity * 0.4).toFixed(2)})`);
      gradLeft.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gradLeft;
      ctx.fillRect(0, 0, inset + Math.abs(ox) + 4, h);

      const gradEdge = ctx.createRadialGradient(w / 2 + ox * 0.4, h / 2 + oy * 0.4, Math.min(w, h) * (0.42 - choke * 0.15), w / 2, h / 2, Math.hypot(w / 2, h / 2));
      gradEdge.addColorStop(0, 'rgba(0,0,0,0)');
      gradEdge.addColorStop(1, `rgba(${col.r},${col.g},${col.b},${(opacity * 0.6).toFixed(2)})`);
      ctx.fillStyle = gradEdge;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
      continue;
    }

    if (id === 'reflection') {
      const opacity = clamp(numParam(p, 'opacity', 48) / 100, 0, 1);
      const fadeDist = clamp(numParam(p, 'fadeDistance', 42) / 100, 0.1, 0.95);
      const offset = numParam(p, 'reflectionOffset', 0);
      const blur = numParam(p, 'blur', 4);
      const scratch = getScratch('A', w, h);
      const sctx = scratch.getContext('2d')!;
      sctx.clearRect(0, 0, w, h);
      sctx.drawImage(canvas, 0, 0);

      const reflH = Math.max(8, Math.round(h * fadeDist));
      const reflCanvas = getScratch('B', w, h);
      const rctx = reflCanvas.getContext('2d')!;
      rctx.save();
      rctx.clearRect(0, 0, w, h);
      if (blur > 0.2) rctx.filter = `blur(${blur.toFixed(1)}px)`;
      rctx.translate(0, h);
      rctx.scale(1, -1);
      rctx.drawImage(scratch, 0, 0);
      rctx.filter = 'none';
      rctx.globalCompositeOperation = 'destination-in';
      const grad = rctx.createLinearGradient(0, h, 0, Math.max(0, h - reflH));
      grad.addColorStop(0, `rgba(0,0,0,${opacity})`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      rctx.fillStyle = grad;
      rctx.fillRect(0, 0, w, h);
      rctx.restore();

      ctx.save();
      ctx.drawImage(reflCanvas, 0, offset);
      ctx.restore();
      continue;
    }

    // ============= GENERATE / MATTE / OVERLAY EFFECTS =============
    if (id === 'vignette') {
      const amt = numParam(p, 'amount', 55) / 100;
      const size = numParam(p, 'size', 62) / 100;
      const feather = Math.max(0.05, numParam(p, 'feather', 55) / 100);
      const roundness = clamp(numParam(p, 'roundness', 50) / 100, 0, 1);
      const rgb = hexToRgb(strParam(p, 'color', '#000000'));
      if (roundness >= 0.85) {
        const outer = Math.hypot(w / 2, h / 2);
        const inner = outer * size * (1 - feather * 0.5);
        const g = ctx.createRadialGradient(w / 2, h / 2, Math.max(1, inner), w / 2, h / 2, outer);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(1, `rgba(${rgb.r},${rgb.g},${rgb.b},${clamp(amt, 0, 1)})`);
        ctx.save();
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      } else {
        const img = ctx.getImageData(0, 0, w, h);
        const d = img.data;
        const exp = lerp(6.0, 2.0, roundness);
        const halfW = Math.max(1, w / 2);
        const halfH = Math.max(1, h / 2);
        const innerR = size * (1 - feather * 0.45);
        const denom = Math.max(0.05, 1.05 - innerR);
        for (let y = 0; y < h; y++) {
          const ny = Math.abs((y - halfH) / halfH);
          const nyPow = Math.pow(ny, exp);
          for (let x = 0; x < w; x++) {
            const nx = Math.abs((x - halfW) / halfW);
            const dist = Math.pow(Math.pow(nx, exp) + nyPow, 1 / exp);
            const factor = clamp((dist - innerR) / denom, 0, 1) * clamp(amt, 0, 1);
            if (factor > 0.004) {
              const idx = (y * w + x) * 4;
              d[idx] = Math.round(lerp(d[idx], rgb.r, factor));
              d[idx + 1] = Math.round(lerp(d[idx + 1], rgb.g, factor));
              d[idx + 2] = Math.round(lerp(d[idx + 2], rgb.b, factor));
            }
          }
        }
        ctx.putImageData(img, 0, 0);
      }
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
      const size = numParam(p, 'size', 12);
      const int = clamp((numParam(p, 'intensity', 75) / 100) * (numParam(p, 'depth', 100) / 100), 0, 1);
      const hiCol = hexToRgb(strParam(p, 'highlightColor', '#ffffff'));
      const shCol = hexToRgb(strParam(p, 'shadowColor', '#000000'));
      const dir = (numParam(p, 'direction', 135) * Math.PI) / 180;
      const flipH = Math.cos(dir) > 0;
      const flipV = Math.sin(dir) > 0;
      ctx.save();
      ctx.fillStyle = `rgba(${hiCol.r},${hiCol.g},${hiCol.b},${(0.4 * int).toFixed(2)})`;
      ctx.fillRect(0, flipV ? 0 : h - size, w, size);
      ctx.fillRect(flipH ? 0 : w - size, 0, size, h);
      ctx.fillStyle = `rgba(${shCol.r},${shCol.g},${shCol.b},${(0.5 * int).toFixed(2)})`;
      ctx.fillRect(0, flipV ? h - size : 0, w, size);
      ctx.fillRect(flipH ? w - size : 0, 0, size, h);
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

    // ============= FREE ENVIRONMENT EFFECTS (PART A) =============
    if (id === 'aurora-lights') {
      const intensity = numParam(p, 'intensity', 68) / 100;
      const spd = numParam(p, 'speed', 1.1);
      const curtains = clamp(Math.round(numParam(p, 'curtains', 4)), 2, 8);
      const hPos = (numParam(p, 'heightPos', 32) / 100) * h;
      const colA = hexToRgb(strParam(p, 'primaryColor', '#22d3ee'));
      const colB = hexToRgb(strParam(p, 'secondaryColor', '#a855f7'));
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let b = 0; b < curtains; b++) {
        const phase = b * 1.4 + ctxInfo.time * spd;
        const bandY = hPos + Math.sin(phase * 0.7) * h * 0.08 + b * h * 0.035;
        const bandH = h * (0.22 + (b % 2) * 0.09);
        const mix = b / Math.max(1, curtains - 1);
        const cr = Math.round(lerp(colA.r, colB.r, mix));
        const cg = Math.round(lerp(colA.g, colB.g, mix));
        const cb = Math.round(lerp(colA.b, colB.b, mix));
        const g = ctx.createLinearGradient(0, bandY - bandH, 0, bandY + bandH * 0.4);
        g.addColorStop(0, `rgba(${cr},${cg},${cb},0)`);
        g.addColorStop(0.6, `rgba(${cr},${cg},${cb},${clamp(0.32 * intensity, 0, 0.85).toFixed(2)})`);
        g.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, bandY + bandH * 0.4);
        const steps = 16;
        for (let s = 0; s <= steps; s++) {
          const sx = (s / steps) * w;
          const wave = Math.sin(s * 0.55 + phase) * h * 0.075 + Math.cos(s * 0.95 - phase * 1.3) * h * 0.035;
          ctx.lineTo(sx, bandY + wave);
        }
        ctx.lineTo(w, bandY + bandH * 0.4);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      continue;
    }

    if (id === 'underwater-light') {
      const causticsAmt = numParam(p, 'caustics', 65) / 100;
      const scale = Math.max(12, numParam(p, 'scale', 45));
      const spd = numParam(p, 'speed', 1.2);
      const tintAmt = numParam(p, 'depthTint', 38) / 100;
      const lCol = hexToRgb(strParam(p, 'lightColor', '#38bdf8'));

      if (tintAmt > 0.01) {
        ctx.save();
        ctx.globalCompositeOperation = 'multiply';
        ctx.fillStyle = `rgba(${Math.round(lerp(255, 80, tintAmt))},${Math.round(lerp(255, 200, tintAmt))},255,1)`;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }

      const scratch = getScratch('A', w, h);
      const sctx = scratch.getContext('2d')!;
      sctx.clearRect(0, 0, w, h);
      const caImg = sctx.createImageData(w, h);
      const cd = caImg.data;
      const tPhase = ctxInfo.time * spd * 1.6;
      const step = w * h > 300 * 200 ? 2 : 1;
      for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
          const nx = x / scale;
          const ny = y / scale;
          const v1 = Math.sin(nx * 2.1 + tPhase + Math.sin(ny * 1.7 - tPhase * 0.8));
          const v2 = Math.cos(ny * 2.3 - tPhase * 1.1 + Math.cos(nx * 1.5 + tPhase * 0.6));
          const ridge = Math.pow(clamp(1 - Math.abs(v1 + v2) * 0.65, 0, 1), 3.2);
          const a = Math.round(ridge * 210 * causticsAmt);
          for (let oy = 0; oy < step && y + oy < h; oy++) {
            for (let ox = 0; ox < step && x + ox < w; ox++) {
              const di = ((y + oy) * w + (x + ox)) * 4;
              cd[di] = lCol.r; cd[di + 1] = lCol.g; cd[di + 2] = lCol.b; cd[di + 3] = a;
            }
          }
        }
      }
      sctx.putImageData(caImg, 0, 0);
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.drawImage(scratch, 0, 0);
      ctx.restore();
      continue;
    }

    if (id === 'fireflies') {
      const count = clamp(Math.round(numParam(p, 'count', 28)), 4, 90);
      const sz = numParam(p, 'size', 10) * Math.max(0.4, w / 640);
      const spd = numParam(p, 'speed', 1.0);
      const pulseR = numParam(p, 'pulseRate', 1.8);
      const col = hexToRgb(strParam(p, 'color', '#fde047'));
      const op = numParam(p, 'opacity', 85) / 100;
      const rng = seededRandom(511);
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < count; i++) {
        const bx = rng() * w;
        const by = rng() * h;
        const ph = rng() * Math.PI * 2;
        const fx = ((bx + Math.sin(ctxInfo.time * spd * 0.7 + ph) * 38 + ctxInfo.time * 12 * spd * (rng() - 0.5)) % w + w) % w;
        const fy = ((by + Math.cos(ctxInfo.time * spd * 0.85 + ph * 1.3) * 26) % h + h) % h;
        const pulse = (0.25 + 0.75 * (0.5 + 0.5 * Math.sin(ctxInfo.time * pulseR * Math.PI + ph * 3))) * op;
        const rad = sz * (0.65 + rng() * 0.7);
        const g = ctx.createRadialGradient(fx, fy, 0, fx, fy, rad);
        g.addColorStop(0, `rgba(255,255,255,${pulse.toFixed(2)})`);
        g.addColorStop(0.3, `rgba(${col.r},${col.g},${col.b},${(pulse * 0.85).toFixed(2)})`);
        g.addColorStop(1, `rgba(${col.r},${col.g},${col.b},0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(fx, fy, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      continue;
    }

    if (id === 'falling-leaves') {
      const density = clamp(Math.round(numParam(p, 'density', 26)), 4, 80);
      const sz = numParam(p, 'size', 16) * Math.max(0.38, w / 640);
      const spd = numParam(p, 'fallSpeed', 1.0);
      const sway = numParam(p, 'windSway', 42);
      const colA = strParam(p, 'leafColorA', '#ea580c');
      const colB = strParam(p, 'leafColorB', '#eab308');
      const rng = seededRandom(823);
      ctx.save();
      for (let i = 0; i < density; i++) {
        const bx = rng() * w;
        const by = rng() * h;
        const depth = 0.6 + rng() * 0.75;
        const vy = (45 + rng() * 55) * spd * depth;
        const ph = rng() * Math.PI * 2;
        const lx = ((bx + Math.sin(ctxInfo.time * 1.8 + ph) * sway * 0.65 + ctxInfo.time * 18) % (w + 40) + (w + 40)) % (w + 40) - 20;
        const ly = ((by + ctxInfo.time * vy) % (h + 40)) - 20;
        const rot = ctxInfo.time * (1.2 + rng() * 1.5) + ph;
        const sc = sz * depth * 0.55;
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(rot);
        ctx.scale(1, 0.6 + 0.4 * Math.cos(ctxInfo.time * 2.5 + ph));
        ctx.fillStyle = i % 2 === 0 ? colA : colB;
        ctx.beginPath();
        ctx.moveTo(0, -sc);
        ctx.quadraticCurveTo(sc * 0.9, 0, 0, sc);
        ctx.quadraticCurveTo(-sc * 0.9, 0, 0, -sc);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
      continue;
    }

    if (id === 'snowfall') {
      const density = clamp(Math.round(numParam(p, 'density', 65)), 10, 180);
      const flakeSize = numParam(p, 'flakeSize', 4.5) * Math.max(0.4, w / 640);
      const spd = numParam(p, 'speed', 1.0);
      const windRad = (numParam(p, 'wind', 22) * Math.PI) / 180;
      const op = numParam(p, 'opacity', 80) / 100;
      const rng = seededRandom(909);
      ctx.save();
      for (let i = 0; i < density; i++) {
        const bx = rng() * w;
        const by = rng() * h;
        const layer = 0.4 + rng() * 0.9;
        const vy = (42 + rng() * 64) * spd * layer;
        const vx = Math.tan(windRad) * vy + Math.sin(ctxInfo.time * 1.6 + i) * 14;
        const sx = ((bx + vx * ctxInfo.time) % w + w) % w;
        const sy = ((by + vy * ctxInfo.time) % h + h) % h;
        const rad = Math.max(1, flakeSize * layer * (0.45 + rng() * 0.6));
        ctx.globalAlpha = clamp((0.3 + layer * 0.55) * op, 0.1, 1);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(sx, sy, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      continue;
    }

    if (id === 'rain-overlay') {
      const density = clamp(Math.round(numParam(p, 'density', 85)), 10, 220);
      const len = numParam(p, 'streakLength', 28) * Math.max(0.45, h / 540);
      const ang = (numParam(p, 'angle', 14) * Math.PI) / 180;
      const spd = numParam(p, 'speed', 1.8);
      const op = numParam(p, 'opacity', 65) / 100;
      const rng = seededRandom(331);
      ctx.save();
      ctx.strokeStyle = `rgba(219,234,254,${clamp(0.55 * op, 0.08, 0.9).toFixed(2)})`;
      for (let i = 0; i < density; i++) {
        const bx = rng() * w;
        const by = rng() * h;
        const depth = 0.55 + rng() * 0.85;
        const vy = 420 * spd * depth;
        const vx = -Math.sin(ang) * vy;
        const rx = ((bx + vx * ctxInfo.time) % w + w) % w;
        const ry = ((by + vy * ctxInfo.time) % h + h) % h;
        const sLen = len * depth;
        ctx.lineWidth = Math.max(0.8, 1.3 * depth);
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - Math.sin(ang) * sLen, ry + Math.cos(ang) * sLen);
        ctx.stroke();
      }
      ctx.restore();
      continue;
    }

    if (id === 'cloud-shadows') {
      const dark = numParam(p, 'darkness', 45) / 100;
      const scale = Math.max(20, numParam(p, 'scale', 75));
      const spd = numParam(p, 'speed', 0.8);
      const ang = (numParam(p, 'angle', 20) * Math.PI) / 180;
      const soft = numParam(p, 'softness', 55) / 100;
      const driftX = Math.cos(ang) * ctxInfo.time * spd * 0.45;
      const driftY = Math.sin(ang) * ctxInfo.time * spd * 0.45;
      const imgC = ctx.getImageData(0, 0, w, h);
      const dC = imgC.data;
      const step = w * h > 320 * 200 ? 2 : 1;
      for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
          const n = fbm2D(x / scale + driftX, y / scale + driftY, 3, 29);
          const shade = clamp((n - 0.35) * (1 + soft * 1.4), 0, 1);
          const mul = 1 - dark * (1 - shade);
          for (let oy = 0; oy < step && y + oy < h; oy++) {
            for (let ox = 0; ox < step && x + ox < w; ox++) {
              const idx = ((y + oy) * w + (x + ox)) * 4;
              dC[idx] *= mul; dC[idx + 1] *= mul; dC[idx + 2] *= mul;
            }
          }
        }
      }
      ctx.putImageData(imgC, 0, 0);
      continue;
    }

    // ============= FREE PARTICLES (PART C) =============
    if (id === 'particle-explosion') {
      const count = clamp(Math.round(numParam(p, 'count', 70)), 10, 180);
      const spread = (numParam(p, 'spread', 85) / 100) * Math.min(w, h) * 0.65;
      const grav = numParam(p, 'gravity', 35);
      const spd = numParam(p, 'speed', 1.2);
      const colA = hexToRgb(strParam(p, 'colorA', '#fef08a'));
      const colB = hexToRgb(strParam(p, 'colorB', '#f97316'));
      const prog = ((ctxInfo.time * spd * 0.75) % 1 + 1) % 1;
      const rng = seededRandom(614);
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < count; i++) {
        const ang = rng() * Math.PI * 2;
        const vel = (0.3 + rng() * 0.9) * spread;
        const dragProg = 1 - Math.pow(1 - prog, 2.2);
        const px = w / 2 + Math.cos(ang) * vel * dragProg;
        const py = h / 2 + Math.sin(ang) * vel * dragProg + grav * prog * prog * 1.6;
        const fade = clamp(1 - prog * 0.95, 0, 1);
        const r = clamp((1 - prog * 0.6) * (2.5 + rng() * 4) * (w / 640), 1, 14);
        const rr = Math.round(lerp(colA.r, colB.r, prog));
        const gg = Math.round(lerp(colA.g, colB.g, prog));
        const bb = Math.round(lerp(colA.b, colB.b, prog));
        ctx.globalAlpha = fade;
        ctx.fillStyle = `rgb(${rr},${gg},${bb})`;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      continue;
    }

    if (id === 'particle-trails') {
      const ribbons = clamp(Math.round(numParam(p, 'ribbons', 18)), 4, 45);
      const tail = clamp(Math.round(numParam(p, 'trailLength', 14)), 4, 30);
      const spd = numParam(p, 'speed', 1.4);
      const sz = numParam(p, 'size', 4.5) * Math.max(0.45, w / 640);
      const col = hexToRgb(strParam(p, 'color', '#38bdf8'));
      const rng = seededRandom(733);
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < ribbons; i++) {
        const freqX = 0.7 + rng() * 1.1;
        const freqY = 0.6 + rng() * 1.2;
        const ph = rng() * Math.PI * 2;
        for (let s = tail - 1; s >= 0; s--) {
          const tt = ctxInfo.time * spd - s * 0.032;
          const px = w * 0.5 + Math.sin(tt * freqX + ph) * w * 0.38;
          const py = h * 0.5 + Math.cos(tt * freqY + ph * 1.4) * h * 0.36;
          const frac = 1 - s / tail;
          ctx.globalAlpha = frac * 0.8;
          ctx.fillStyle = `rgb(${col.r},${col.g},${col.b})`;
          ctx.beginPath();
          ctx.arc(px, py, Math.max(0.8, sz * frac), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
      continue;
    }

    if (id === 'energy-orbs') {
      const orbs = clamp(Math.round(numParam(p, 'orbs', 8)), 2, 24);
      const rad = (numParam(p, 'radius', 36) / 100) * Math.min(w, h) * 0.5;
      const orbSz = numParam(p, 'orbSize', 18) * Math.max(0.4, w / 640);
      const spd = numParam(p, 'speed', 1.2);
      const colA = hexToRgb(strParam(p, 'colorA', '#a855f7'));
      const colB = hexToRgb(strParam(p, 'colorB', '#22d3ee'));
      const pulseBoost = 1 + (ctxInfo.beatPulse ?? ctxInfo.audioEnergy ?? 0) * 0.45;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < orbs; i++) {
        const a = (i / orbs) * Math.PI * 2 + ctxInfo.time * spd * (i % 2 === 0 ? 1 : -0.7);
        const ox = w / 2 + Math.cos(a) * rad * (1 + 0.18 * Math.sin(ctxInfo.time * 2 + i));
        const oy = h / 2 + Math.sin(a) * rad * 0.65;
        const c = i % 2 === 0 ? colA : colB;
        const r = orbSz * pulseBoost;
        const g = ctx.createRadialGradient(ox, oy, 0, ox, oy, r);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.35, `rgba(${c.r},${c.g},${c.b},0.9)`);
        g.addColorStop(1, `rgba(${c.r},${c.g},${c.b},0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(ox, oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      continue;
    }

    if (id === 'electric-arcs') {
      const bolts = clamp(Math.round(numParam(p, 'bolts', 4)), 1, 12);
      const jag = (numParam(p, 'jaggedness', 45) / 100) * Math.min(w, h) * 0.14;
      const thick = numParam(p, 'thickness', 2.4) * Math.max(0.45, w / 640);
      const rate = numParam(p, 'flickerRate', 18);
      const col = strParam(p, 'color', '#60a5fa');
      const rng = seededRandom(99 + Math.floor(ctxInfo.time * rate) * 13);
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let b = 0; b < bolts; b++) {
        const y0 = (0.15 + rng() * 0.7) * h;
        const y1 = (0.15 + rng() * 0.7) * h;
        const x0 = b % 2 === 0 ? 0 : rng() * w * 0.25;
        const x1 = b % 2 === 0 ? w : w * (0.75 + rng() * 0.25);
        const segs = 14;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        for (let s = 1; s < segs; s++) {
          const f = s / segs;
          ctx.lineTo(lerp(x0, x1, f) + (rng() - 0.5) * jag * 0.4, lerp(y0, y1, f) + (rng() - 0.5) * jag);
        }
        ctx.lineTo(x1, y1);
        ctx.strokeStyle = col;
        ctx.lineWidth = thick * 3.2;
        ctx.globalAlpha = 0.35;
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = thick;
        ctx.globalAlpha = 0.95;
        ctx.stroke();
      }
      ctx.restore();
      continue;
    }

    if (id === 'magic-dust') {
      const count = clamp(Math.round(numParam(p, 'count', 45)), 10, 140);
      const sz = numParam(p, 'size', 8) * Math.max(0.4, w / 640);
      const tw = numParam(p, 'twinkleSpeed', 2.4);
      const drift = numParam(p, 'drift', 1.0);
      const col = strParam(p, 'color', '#f5d0fe');
      const rng = seededRandom(427);
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < count; i++) {
        const px = ((rng() * w + Math.sin(ctxInfo.time * 1.1 + i) * 18) % w + w) % w;
        const py = ((rng() * h - ctxInfo.time * (18 + rng() * 24) * drift) % h + h) % h;
        const twk = 0.25 + 0.75 * Math.abs(Math.sin(ctxInfo.time * tw + i * 1.7));
        const r = sz * (0.4 + rng() * 0.7) * twk;
        ctx.globalAlpha = twk;
        ctx.fillStyle = i % 3 === 0 ? '#ffffff' : col;
        ctx.beginPath();
        ctx.moveTo(px, py - r);
        ctx.lineTo(px + r * 0.25, py - r * 0.25);
        ctx.lineTo(px + r, py);
        ctx.lineTo(px + r * 0.25, py + r * 0.25);
        ctx.lineTo(px, py + r);
        ctx.lineTo(px - r * 0.25, py + r * 0.25);
        ctx.lineTo(px - r, py);
        ctx.lineTo(px - r * 0.25, py - r * 0.25);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      continue;
    }

    if (id === 'bubble-field') {
      const count = clamp(Math.round(numParam(p, 'count', 24)), 5, 75);
      const maxSz = numParam(p, 'maxSize', 34) * Math.max(0.35, w / 640);
      const spd = numParam(p, 'speed', 1.1);
      const op = numParam(p, 'opacity', 72) / 100;
      const tint = hexToRgb(strParam(p, 'tint', '#7dd3fc'));
      const rng = seededRandom(556);
      ctx.save();
      for (let i = 0; i < count; i++) {
        const bx = rng() * w;
        const by = rng() * h;
        const rad = Math.max(4, (0.3 + rng() * 0.7) * maxSz * 0.5);
        const rise = (28 + rng() * 44) * spd;
        const px = ((bx + Math.sin(ctxInfo.time * 1.5 + i) * 16) % w + w) % w;
        const py = ((by - ctxInfo.time * rise) % (h + rad * 2) + (h + rad * 2)) % (h + rad * 2) - rad;
        ctx.globalAlpha = op * 0.75;
        ctx.strokeStyle = `rgba(${tint.r},${tint.g},${tint.b},0.85)`;
        ctx.lineWidth = Math.max(1, rad * 0.12);
        ctx.beginPath();
        ctx.arc(px, py, rad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = `rgba(${tint.r},${tint.g},${tint.b},0.12)`;
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.beginPath();
        ctx.arc(px - rad * 0.35, py - rad * 0.35, Math.max(1.2, rad * 0.2), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      continue;
    }

    if (id === 'smoke-trails') {
      const count = clamp(Math.round(numParam(p, 'density', 32)), 8, 80);
      const spread = numParam(p, 'spread', 45) / 100;
      const spd = numParam(p, 'speed', 0.9);
      const op = numParam(p, 'opacity', 48) / 100;
      const col = hexToRgb(strParam(p, 'color', '#cbd5e1'));
      const rng = seededRandom(812);
      ctx.save();
      for (let i = 0; i < count; i++) {
        const life = ((ctxInfo.time * spd * 0.35 + rng()) % 1 + 1) % 1;
        const px = w * 0.5 + Math.sin(life * 5 + i) * w * 0.32 * spread + (rng() - 0.5) * w * 0.28;
        const py = h * (0.95 - life * 0.95);
        const rad = (14 + life * 48) * Math.max(0.4, w / 640);
        const a = Math.sin(life * Math.PI) * op * 0.45;
        const g = ctx.createRadialGradient(px, py, 0, px, py, rad);
        g.addColorStop(0, `rgba(${col.r},${col.g},${col.b},${a.toFixed(2)})`);
        g.addColorStop(1, `rgba(${col.r},${col.g},${col.b},0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      continue;
    }

    if (id === 'star-field') {
      const stars = clamp(Math.round(numParam(p, 'stars', 120)), 25, 320);
      const warp = numParam(p, 'warpSpeed', 1.4);
      const streak = numParam(p, 'streakLength', 35) / 100;
      const cx = (numParam(p, 'centerX', 50) / 100) * w;
      const cy = (numParam(p, 'centerY', 50) / 100) * h;
      const col = strParam(p, 'starColor', '#e0f2fe');
      const rng = seededRandom(1203);
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.strokeStyle = col;
      ctx.fillStyle = col;
      for (let i = 0; i < stars; i++) {
        const sx = (rng() - 0.5) * 2.2;
        const sy = (rng() - 0.5) * 2.2;
        const z0 = rng();
        const z = ((z0 - ctxInfo.time * warp * 0.45) % 1 + 1) % 1;
        const depth = Math.max(0.05, z);
        const px = cx + (sx / depth) * w * 0.35;
        const py = cy + (sy / depth) * h * 0.35;
        if (px < -10 || px > w + 10 || py < -10 || py > h + 10) continue;
        const bright = 1 - depth;
        ctx.globalAlpha = clamp(bright, 0.1, 1);
        if (streak > 0.05) {
          const prevD = Math.min(1, depth + 0.06 * streak * warp);
          const ox = cx + (sx / prevD) * w * 0.35;
          const oy = cy + (sy / prevD) * h * 0.35;
          ctx.lineWidth = Math.max(0.8, bright * 2.2);
          ctx.beginPath();
          ctx.moveTo(ox, oy);
          ctx.lineTo(px, py);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(px, py, Math.max(0.8, bright * 2.4), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
      continue;
    }

    // ============= FREE TEXT & GRAPHICS EFFECTS (PART E) =============
    if (id === 'animated-gradient-text') {
      const c1 = strParam(p, 'color1', '#f43f5e');
      const c2 = strParam(p, 'color2', '#a855f7');
      const c3 = strParam(p, 'color3', '#38bdf8');
      const ang = (numParam(p, 'angle', 35) * Math.PI) / 180;
      const spd = numParam(p, 'speed', 1.4);
      const op = numParam(p, 'opacity', 88) / 100;
      const shift = Math.sin(ctxInfo.time * spd * 2) * w * 0.35;
      const grad = ctx.createLinearGradient(
        w / 2 - Math.cos(ang) * w * 0.55 + shift,
        h / 2 - Math.sin(ang) * h * 0.55,
        w / 2 + Math.cos(ang) * w * 0.55 + shift,
        h / 2 + Math.sin(ang) * h * 0.55
      );
      grad.addColorStop(0, c1);
      grad.addColorStop(0.5, c2);
      grad.addColorStop(1, c3);
      ctx.save();
      ctx.globalCompositeOperation = 'source-atop';
      ctx.globalAlpha = op;
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
      continue;
    }

    if (id === '3d-extruded-text') {
      const depth = clamp(Math.round(numParam(p, 'depth', 18) * Math.max(0.35, w / 640)), 2, 48);
      const ang = (numParam(p, 'angle', 135) * Math.PI) / 180;
      const wallCol = hexToRgb(strParam(p, 'extrudeColor', '#4c1d95'));
      const rimCol = hexToRgb(strParam(p, 'highlightTint', '#a855f7'));
      const shadeAmt = numParam(p, 'shadowShade', 70) / 100;
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);

      const srcCopy = getScratch('A', w, h);
      const sctx = srcCopy.getContext('2d')!;
      sctx.clearRect(0, 0, w, h);
      sctx.drawImage(canvas, 0, 0);

      const tintSlice = getScratch('B', w, h);
      const tctx = tintSlice.getContext('2d')!;
      ctx.save();
      ctx.globalCompositeOperation = 'destination-over';
      for (let d = 1; d <= depth; d++) {
        const f = d / depth;
        const shade = 1 - f * shadeAmt * 0.65;
        const r = Math.round(lerp(rimCol.r, wallCol.r, clamp(f * 2.2, 0, 1)) * shade);
        const g = Math.round(lerp(rimCol.g, wallCol.g, clamp(f * 2.2, 0, 1)) * shade);
        const b = Math.round(lerp(rimCol.b, wallCol.b, clamp(f * 2.2, 0, 1)) * shade);
        tctx.clearRect(0, 0, w, h);
        tctx.globalCompositeOperation = 'source-over';
        tctx.drawImage(srcCopy, 0, 0);
        tctx.globalCompositeOperation = 'source-in';
        tctx.fillStyle = `rgb(${r},${g},${b})`;
        tctx.fillRect(0, 0, w, h);
        ctx.drawImage(tintSlice, dx * d, dy * d);
      }
      ctx.restore();
      continue;
    }

    if (id === 'shape-morph-typography') {
      const ripple = numParam(p, 'ripple', 14) * Math.max(0.35, w / 640);
      const spd = numParam(p, 'speed', 2.0);
      const srcCopy = getScratch('A', w, h);
      srcCopy.getContext('2d')!.clearRect(0, 0, w, h);
      srcCopy.getContext('2d')!.drawImage(canvas, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const strips = Math.min(h, 64);
      const sh = h / strips;
      for (let s = 0; s < strips; s++) {
        const sy = s * sh;
        const ox = Math.sin((s / strips) * Math.PI * 3 + ctxInfo.time * spd * 3) * ripple;
        ctx.drawImage(srcCopy, 0, sy, w, sh + 0.5, ox, sy, w, sh + 0.5);
      }
      continue;
    }

    if (id === 'animated-border') {
      const style = strParam(p, 'style', 'neon-chase');
      const thick = numParam(p, 'thickness', 6) * Math.max(0.45, w / 640);
      const inset = numParam(p, 'inset', 12) * Math.max(0.45, w / 640);
      const radius = numParam(p, 'radius', 16) * Math.max(0.45, w / 640);
      const spd = numParam(p, 'speed', 1.6);
      const colA = strParam(p, 'colorA', '#8b5cf6');
      const colB = strParam(p, 'colorB', '#38bdf8');
      const bx = inset;
      const by = inset;
      const bw = Math.max(8, w - inset * 2);
      const bh = Math.max(8, h - inset * 2);
      const angle = ctxInfo.time * spd * 2.2;
      const g = ctx.createLinearGradient(
        w / 2 + Math.cos(angle) * bw * 0.6,
        h / 2 + Math.sin(angle) * bh * 0.6,
        w / 2 - Math.cos(angle) * bw * 0.6,
        h / 2 - Math.sin(angle) * bh * 0.6
      );
      g.addColorStop(0, colA);
      g.addColorStop(0.5, colB);
      g.addColorStop(1, colA);
      ctx.save();
      ctx.strokeStyle = g;
      ctx.lineWidth = thick;
      ctx.shadowColor = colB;
      ctx.shadowBlur = thick * 2;
      if (style === 'brackets') {
        const arm = Math.min(bw, bh) * 0.22;
        ctx.beginPath();
        ctx.moveTo(bx, by + arm); ctx.lineTo(bx, by); ctx.lineTo(bx + arm, by);
        ctx.moveTo(bx + bw - arm, by); ctx.lineTo(bx + bw, by); ctx.lineTo(bx + bw, by + arm);
        ctx.moveTo(bx + bw, by + bh - arm); ctx.lineTo(bx + bw, by + bh); ctx.lineTo(bx + bw - arm, by + bh);
        ctx.moveTo(bx + arm, by + bh); ctx.lineTo(bx, by + bh); ctx.lineTo(bx, by + bh - arm);
        ctx.stroke();
      } else {
        if (style === 'dashed') {
          ctx.setLineDash([thick * 3, thick * 2]);
          ctx.lineDashOffset = -ctxInfo.time * spd * 60;
        }
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, radius);
        ctx.stroke();
      }
      ctx.restore();
      continue;
    }

    if (id === 'morph-shape') {
      const amt = numParam(p, 'morphAmount', 48) / 100;
      const spd = numParam(p, 'speed', 1.4);
      const targetShape = strParam(p, 'targetShape', 'pill-circle');
      const maskC = getScratch('B', w, h);
      const mctx = maskC.getContext('2d')!;
      mctx.clearRect(0, 0, w, h);
      mctx.fillStyle = '#ffffff';
      const morphT = 0.5 + 0.5 * Math.sin(ctxInfo.time * spd * Math.PI);
      const rad = lerp(0, Math.min(w, h) * 0.48, amt * morphT);
      mctx.beginPath();
      if (targetShape === 'blob') {
        const rx = w * (0.45 - 0.08 * amt * morphT);
        const ry = h * (0.45 - 0.08 * amt * (1 - morphT));
        for (let a = 0; a <= 36; a++) {
          const theta = (a / 36) * Math.PI * 2;
          const wobble = 1 + Math.sin(theta * 3 + ctxInfo.time * spd * 3) * 0.08 * amt;
          const px = w / 2 + Math.cos(theta) * rx * wobble;
          const py = h / 2 + Math.sin(theta) * ry * wobble;
          if (a === 0) mctx.moveTo(px, py);
          else mctx.lineTo(px, py);
        }
        mctx.closePath();
      } else {
        const inset = targetShape === 'squircle' ? amt * 8 : 0;
        mctx.roundRect(inset, inset, w - inset * 2, h - inset * 2, rad);
      }
      mctx.fill();
      ctx.save();
      ctx.globalCompositeOperation = 'destination-in';
      ctx.drawImage(maskC, 0, 0);
      ctx.restore();
      continue;
    }

    if (id === 'alpha-glow') {
      const rad = Math.max(1, numParam(p, 'radius', 18) * Math.max(0.35, w / 640));
      const intensity = numParam(p, 'intensity', 85) / 100;
      const col = strParam(p, 'color', '#c084fc');
      const inner = boolParam(p, 'innerGlow', false);

      const srcCopy = getScratch('A', w, h);
      const sctx = srcCopy.getContext('2d')!;
      sctx.clearRect(0, 0, w, h);
      sctx.drawImage(canvas, 0, 0);

      const glowC = getScratch('B', w, h);
      const gctx = glowC.getContext('2d')!;
      gctx.clearRect(0, 0, w, h);
      gctx.save();
      gctx.filter = `blur(${rad.toFixed(1)}px)`;
      gctx.drawImage(srcCopy, 0, 0);
      gctx.filter = 'none';
      gctx.globalCompositeOperation = 'source-in';
      gctx.fillStyle = col;
      gctx.fillRect(0, 0, w, h);
      gctx.restore();

      ctx.save();
      ctx.globalCompositeOperation = inner ? 'source-atop' : 'destination-over';
      ctx.globalAlpha = clamp(intensity, 0, 1);
      ctx.drawImage(glowC, 0, 0);
      if (intensity > 1) {
        ctx.globalAlpha = clamp(intensity - 1, 0, 1);
        ctx.drawImage(glowC, 0, 0);
      }
      ctx.restore();
      continue;
    }

    if (id === 'layer-projection') {
      const tilt = (numParam(p, 'tiltAngle', 34) * Math.PI) / 180;
      const skew = (numParam(p, 'skew', 14) * Math.PI) / 180;
      const spot = numParam(p, 'spotlight', 45) / 100;
      const refl = numParam(p, 'distanceGlow', 30) / 100;
      const srcCopy = getScratch('A', w, h);
      srcCopy.getContext('2d')!.clearRect(0, 0, w, h);
      srcCopy.getContext('2d')!.drawImage(canvas, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const scaleY = clamp(Math.cos(tilt * 0.85), 0.32, 1);
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.transform(1, Math.sin(skew) * 0.25, -Math.sin(tilt) * 0.3, scaleY, 0, 0);
      ctx.drawImage(srcCopy, -w / 2, -h / 2);
      ctx.restore();
      if (refl > 0.02) {
        ctx.save();
        ctx.globalAlpha = refl * 0.35;
        ctx.translate(w / 2, h * 0.88);
        ctx.scale(1, -0.35);
        ctx.drawImage(srcCopy, -w / 2, -h / 2);
        ctx.restore();
      }
      if (spot > 0.02) {
        ctx.save();
        const g = ctx.createRadialGradient(w / 2, h * 0.42, w * 0.1, w / 2, h * 0.5, w * 0.65);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(1, `rgba(0,0,0,${(spot * 0.85).toFixed(2)})`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
      continue;
    }

    if (id === 'double-exposure') {
      const sourceClipId = strParam(p, 'sourceClipId', '');
      const mix = numParam(p, 'mix', 58) / 100;
      const blendStyle = strParam(p, 'blendStyle', 'screen') as GlobalCompositeOperation;
      const con = 1 + numParam(p, 'contrast', 18) / 100;
      const fade = numParam(p, 'tintShift', 15);
      const resolved = sourceClipId ? ctxInfo.resolveLayerCanvas?.(sourceClipId) : null;
      const overlayLayer = resolved || ctxInfo.backgroundCanvas;

      const expC = getScratch('A', w, h);
      const ectx = expC.getContext('2d')!;
      ectx.clearRect(0, 0, w, h);
      if (overlayLayer) {
        ectx.drawImage(overlayLayer, 0, 0, w, h);
      } else {
        // Clean artistic double exposure self-mirror offset when solo
        ectx.save();
        ectx.translate(w * 0.55, h * 0.48);
        ectx.scale(-1.08, 1.08);
        ectx.drawImage(canvas, -w / 2, -h / 2);
        ectx.restore();
      }
      ctx.save();
      ctx.globalCompositeOperation = blendStyle;
      ctx.globalAlpha = clamp(mix, 0, 1);
      ctx.filter = `contrast(${(con * 100).toFixed(0)}%) brightness(${(100 + fade * 0.4).toFixed(0)}%)`;
      ctx.drawImage(expC, 0, 0);
      ctx.restore();
      continue;
    }

    if (id === 'color-halation') {
      const thresh = numParam(p, 'threshold', 175);
      const spread = Math.max(1, numParam(p, 'spread', 16) * Math.max(0.35, w / 640));
      const intensity = numParam(p, 'intensity', 75) / 100;
      const col = hexToRgb(strParam(p, 'color', '#ef4444'));
      const haloC = getScratch('A', w, h);
      const hctx = haloC.getContext('2d')!;
      hctx.clearRect(0, 0, w, h);
      hctx.drawImage(canvas, 0, 0);
      const hImg = hctx.getImageData(0, 0, w, h);
      const hd = hImg.data;
      for (let i = 0; i < hd.length; i += 4) {
        const lum = hd[i] * 0.3 + hd[i + 1] * 0.59 + hd[i + 2] * 0.11;
        if (lum < thresh) {
          hd[i] = 0; hd[i + 1] = 0; hd[i + 2] = 0; hd[i + 3] = 0;
        } else {
          const k = clamp((lum - thresh) / Math.max(1, 255 - thresh), 0, 1);
          hd[i] = col.r; hd[i + 1] = col.g; hd[i + 2] = col.b; hd[i + 3] = Math.round(k * 255);
        }
      }
      hctx.putImageData(hImg, 0, 0);
      const blurC = getScratch('B', w, h);
      const bctx = blurC.getContext('2d')!;
      bctx.clearRect(0, 0, w, h);
      bctx.filter = `blur(${spread.toFixed(1)}px)`;
      bctx.drawImage(haloC, 0, 0);
      bctx.filter = 'none';
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = clamp(intensity, 0, 1);
      ctx.drawImage(blurC, 0, 0);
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

    if (id === 'luma-matte' || id === 'alpha-matte' || id === 'edge-wrap' || id === 'text-outline-animation' || id === 'blueprint' || id === 'stained-glass') {
      const imgMat = ctx.getImageData(0, 0, w, h);
      const mSrc = new Uint8ClampedArray(imgMat.data);
      const mDst = imgMat.data;

      if (id === 'luma-matte' || id === 'alpha-matte') {
        const matteClipId = strParam(p, 'matteClipId', '');
        const resolved = matteClipId ? ctxInfo.resolveLayerCanvas?.(matteClipId) : null;
        const matteC = getScratch('A', w, h);
        const mc = matteC.getContext('2d')!;
        mc.clearRect(0, 0, w, h);
        const feather = id === 'alpha-matte' ? numParam(p, 'feather', 4) : 0;
        if (feather > 0.5) mc.filter = `blur(${feather.toFixed(1)}px)`;
        if (resolved) {
          mc.drawImage(resolved, 0, 0, w, h);
        } else {
          // Procedural radial/gradient matte when no source clip is selected yet
          mc.filter = 'none';
          const grad = id === 'luma-matte'
            ? mc.createLinearGradient(0, 0, w, h)
            : mc.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.12, w / 2, h / 2, Math.min(w, h) * 0.48);
          grad.addColorStop(0, '#ffffff');
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          mc.fillStyle = grad;
          mc.fillRect(0, 0, w, h);
        }
        mc.filter = 'none';
        const matData = mc.getImageData(0, 0, w, h).data;
        const inv = boolParam(p, 'invert', false);
        const thresh = numParam(p, 'threshold', 15) / 100;
        const con = numParam(p, 'contrast', 135) / 100;

        for (let i = 0; i < mDst.length; i += 4) {
          let factor = 1;
          if (id === 'luma-matte') {
            const lum = ((matData[i] * 0.3 + matData[i + 1] * 0.59 + matData[i + 2] * 0.11) / 255) * (matData[i + 3] / 255);
            factor = clamp((lum - thresh) * con, 0, 1);
          } else {
            factor = matData[i + 3] / 255;
          }
          if (inv) factor = 1 - factor;
          mDst[i + 3] = Math.round(mSrc[i + 3] * factor);
        }
        ctx.putImageData(imgMat, 0, 0);
        continue;
      }

      if (id === 'edge-wrap') {
        const wrapW = Math.max(1, numParam(p, 'wrapWidth', 14) * Math.max(0.35, w / 640));
        const intensity = numParam(p, 'intensity', 70) / 100;
        const thresh = (numParam(p, 'threshold', 25) / 100) * 255;
        // Eroded/blurred alpha of foreground finds interior edge belt
        const alphaC = getScratch('A', w, h);
        const actx = alphaC.getContext('2d')!;
        actx.clearRect(0, 0, w, h);
        actx.filter = `blur(${wrapW.toFixed(1)}px)`;
        actx.drawImage(canvas, 0, 0);
        actx.filter = 'none';
        const blurFg = actx.getImageData(0, 0, w, h).data;

        const bgC = getScratch('B', w, h);
        const bctx = bgC.getContext('2d')!;
        bctx.clearRect(0, 0, w, h);
        if (ctxInfo.backgroundCanvas) {
          bctx.filter = `blur(${(wrapW * 0.9).toFixed(1)}px)`;
          bctx.drawImage(ctxInfo.backgroundCanvas, 0, 0, w, h);
          bctx.filter = 'none';
        } else {
          const g = bctx.createLinearGradient(0, 0, w, h);
          g.addColorStop(0, '#38bdf8');
          g.addColorStop(1, '#a855f7');
          bctx.fillStyle = g;
          bctx.fillRect(0, 0, w, h);
        }
        const bgData = bctx.getImageData(0, 0, w, h).data;
        for (let i = 0; i < mDst.length; i += 4) {
          const fgA = mSrc[i + 3] / 255;
          if (fgA < 0.02) continue;
          const edgeBand = clamp(1 - blurFg[i + 3] / 255, 0, 1) * fgA;
          const bgLum = bgData[i] * 0.3 + bgData[i + 1] * 0.59 + bgData[i + 2] * 0.11;
          if (bgLum < thresh) continue;
          const wrapAmt = clamp(edgeBand * intensity * 1.4, 0, 0.95);
          mDst[i] = clamp(lerp(mSrc[i], Math.min(255, mSrc[i] + bgData[i] * 0.85), wrapAmt), 0, 255);
          mDst[i + 1] = clamp(lerp(mSrc[i + 1], Math.min(255, mSrc[i + 1] + bgData[i + 1] * 0.85), wrapAmt), 0, 255);
          mDst[i + 2] = clamp(lerp(mSrc[i + 2], Math.min(255, mSrc[i + 2] + bgData[i + 2] * 0.85), wrapAmt), 0, 255);
        }
        ctx.putImageData(imgMat, 0, 0);
        continue;
      }

      if (id === 'text-outline-animation') {
        const thick = clamp(Math.round(numParam(p, 'thickness', 3)), 1, 10);
        const spd = numParam(p, 'speed', 1.5);
        const glow = numParam(p, 'glow', 65) / 100;
        const cA = hexToRgb(strParam(p, 'colorA', '#a855f7'));
        const cB = hexToRgb(strParam(p, 'colorB', '#38bdf8'));
        let hasTransparent = false;
        for (let k = 3; k < mSrc.length; k += 16) {
          if (mSrc[k] < 120) { hasTransparent = true; break; }
        }
        if (hasTransparent) {
          for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
              const i = (y * w + x) * 4;
              const aHere = mSrc[i + 3];
              const lum = mSrc[i] * 0.3 + mSrc[i + 1] * 0.59 + mSrc[i + 2] * 0.11;
              let nearTransparent = false;
              let nearOpaque = false;
              for (let oy = -thick; oy <= thick && !(nearTransparent && nearOpaque); oy += Math.max(1, Math.floor(thick / 2))) {
                const yy = clamp(y + oy, 0, h - 1);
                for (let ox = -thick; ox <= thick; ox += Math.max(1, Math.floor(thick / 2))) {
                  const xx = clamp(x + ox, 0, w - 1);
                  const na = mSrc[(yy * w + xx) * 4 + 3];
                  if (na < 40) nearTransparent = true;
                  if (na > 180) nearOpaque = true;
                }
              }
              if ((aHere > 40 && nearTransparent) || (aHere <= 40 && nearOpaque && glow > 0.1)) {
                const wave = 0.5 + 0.5 * Math.sin((x + y) * 0.04 - ctxInfo.time * spd * 5);
                mDst[i] = Math.round(lerp(cA.r, cB.r, wave));
                mDst[i + 1] = Math.round(lerp(cA.g, cB.g, wave));
                mDst[i + 2] = Math.round(lerp(cA.b, cB.b, wave));
                mDst[i + 3] = aHere > 40 ? 255 : Math.round(glow * 180);
              } else if (aHere > 40 && lum < 5) {
                // Keep crisp interior
              }
            }
          }
          ctx.putImageData(imgMat, 0, 0);
        } else {
          // Animated sweeping perimeter trace on opaque footage
          ctx.save();
          const sweep = ctxInfo.time * spd * 2;
          const grad = ctx.createLinearGradient(0, 0, w * Math.cos(sweep), h * Math.sin(sweep));
          grad.addColorStop(0, strParam(p, 'colorA', '#a855f7'));
          grad.addColorStop(1, strParam(p, 'colorB', '#38bdf8'));
          ctx.strokeStyle = grad;
          ctx.lineWidth = thick * 2;
          ctx.shadowColor = strParam(p, 'colorB', '#38bdf8');
          ctx.shadowBlur = glow * 16;
          ctx.strokeRect(thick, thick, w - thick * 2, h - thick * 2);
          ctx.restore();
        }
        continue;
      }

      if (id === 'blueprint') {
        const edgeStr = numParam(p, 'edgeStrength', 65) / 100;
        const gridOp = numParam(p, 'gridOpacity', 35) / 100;
        const gridSp = Math.max(10, Math.round(numParam(p, 'gridSize', 32)));
        const paper = hexToRgb(strParam(p, 'paperColor', '#0c4a6e'));
        const ink = hexToRgb(strParam(p, 'inkColor', '#e0f2fe'));
        const lumAt = (x: number, y: number) => {
          const k = (clamp(y, 0, h - 1) * w + clamp(x, 0, w - 1)) * 4;
          return mSrc[k] * 0.3 + mSrc[k + 1] * 0.59 + mSrc[k + 2] * 0.11;
        };
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const i = (y * w + x) * 4;
            const gx = -lumAt(x - 1, y - 1) + lumAt(x + 1, y - 1) - 2 * lumAt(x - 1, y) + 2 * lumAt(x + 1, y) - lumAt(x - 1, y + 1) + lumAt(x + 1, y + 1);
            const gy = -lumAt(x - 1, y - 1) - 2 * lumAt(x, y - 1) - lumAt(x + 1, y - 1) + lumAt(x - 1, y + 1) + 2 * lumAt(x, y + 1) + lumAt(x + 1, y + 1);
            const edge = clamp((Math.hypot(gx, gy) * edgeStr) / 220, 0, 1);
            const onGrid = (x % gridSp === 0 || y % gridSp === 0) ? gridOp * 0.6 : 0;
            const mix = clamp(edge + onGrid, 0, 1);
            mDst[i] = Math.round(lerp(paper.r, ink.r, mix));
            mDst[i + 1] = Math.round(lerp(paper.g, ink.g, mix));
            mDst[i + 2] = Math.round(lerp(paper.b, ink.b, mix));
          }
        }
        ctx.putImageData(imgMat, 0, 0);
        continue;
      }

      if (id === 'stained-glass') {
        const cell = Math.max(8, Math.round(numParam(p, 'cellSize', 26) * Math.max(0.4, w / 640)));
        const borderW = numParam(p, 'borderWidth', 2.2);
        const sheen = numParam(p, 'refraction', 35) / 100;
        const bCol = hexToRgb(strParam(p, 'borderColor', '#09090b'));
        const seed = Math.round(numParam(p, 'seed', 14));
        const seedHash = (gx: number, gy: number) => {
          const h1 = Math.sin(gx * 127.1 + gy * 311.7 + seed * 19.3) * 43758.5453;
          const h2 = Math.sin(gx * 269.5 + gy * 183.3 + seed * 41.7) * 28461.9137;
          return [h1 - Math.floor(h1), h2 - Math.floor(h2)];
        };
        for (let y = 0; y < h; y++) {
          const gy = Math.floor(y / cell);
          for (let x = 0; x < w; x++) {
            const gx = Math.floor(x / cell);
            let minD1 = 1e9;
            let minD2 = 1e9;
            let bestSx = x;
            let bestSy = y;
            for (let oy = -1; oy <= 1; oy++) {
              for (let ox = -1; ox <= 1; ox++) {
                const cx = gx + ox;
                const cy = gy + oy;
                const [jx, jy] = seedHash(cx, cy);
                const px = (cx + 0.15 + jx * 0.7) * cell;
                const py = (cy + 0.15 + jy * 0.7) * cell;
                const d = Math.hypot(x - px, y - py);
                if (d < minD1) {
                  minD2 = minD1;
                  minD1 = d;
                  bestSx = px;
                  bestSy = py;
                } else if (d < minD2) {
                  minD2 = d;
                }
              }
            }
            const edgeDist = (minD2 - minD1) * 0.5;
            const i = (y * w + x) * 4;
            if (edgeDist < borderW) {
              const t = clamp(edgeDist / Math.max(0.5, borderW), 0, 1);
              const si = (clamp(Math.round(bestSy), 0, h - 1) * w + clamp(Math.round(bestSx), 0, w - 1)) * 4;
              mDst[i] = Math.round(lerp(bCol.r, mSrc[si], t * 0.35));
              mDst[i + 1] = Math.round(lerp(bCol.g, mSrc[si + 1], t * 0.35));
              mDst[i + 2] = Math.round(lerp(bCol.b, mSrc[si + 2], t * 0.35));
            } else {
              const si = (clamp(Math.round(bestSy), 0, h - 1) * w + clamp(Math.round(bestSx), 0, w - 1)) * 4;
              const bevel = (1 - clamp(minD1 / (cell * 0.75), 0, 1)) * sheen * 42;
              mDst[i] = clamp(mSrc[si] + bevel, 0, 255);
              mDst[i + 1] = clamp(mSrc[si + 1] + bevel, 0, 255);
              mDst[i + 2] = clamp(mSrc[si + 2] + bevel, 0, 255);
            }
          }
        }
        ctx.putImageData(imgMat, 0, 0);
        continue;
      }
    }

    // ============= PIXEL-BUFFER ALGORITHMS (ImageData) =============
    const imgData = ctx.getImageData(0, 0, w, h);
    const src = new Uint8ClampedArray(imgData.data);
    const dst = imgData.data;
    const totalPixels = w * h;

    if (id === 'rgb-split' || id === 'rgb-offset') {
      const angRad = id === 'rgb-split' ? (numParam(p, 'angle', 0) * Math.PI) / 180 : 0;
      const cosA = Math.cos(angRad);
      const sinA = Math.sin(angRad);
      const rxBase = numParam(p, id === 'rgb-split' ? 'redX' : 'offsetX', 12);
      const ryBase = numParam(p, id === 'rgb-split' ? 'redY' : 'offsetY', 0);
      const gxBase = numParam(p, 'greenX', 0);
      const gyBase = numParam(p, 'greenY', 0);
      const bxBase = numParam(p, id === 'rgb-split' ? 'blueX' : 'offsetX', -12) * (id === 'rgb-offset' ? -1 : 1);
      const byBase = numParam(p, id === 'rgb-split' ? 'blueY' : 'offsetY', 0) * (id === 'rgb-offset' ? -1 : 1);

      const rx = Math.round(rxBase * cosA - ryBase * sinA);
      const ry = Math.round(rxBase * sinA + ryBase * cosA);
      const gx = Math.round(gxBase * cosA - gyBase * sinA);
      const gy = Math.round(gxBase * sinA + gyBase * cosA);
      const bx = Math.round(bxBase * cosA - byBase * sinA);
      const by = Math.round(bxBase * sinA + byBase * cosA);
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
      const gShift = numParam(p, 'greenShift', 0) / 100;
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
          const gx = clamp(Math.round(cx + dx * (1 - gShift)), 0, w - 1);
          const gy = clamp(Math.round(cy + dy * (1 - gShift)), 0, h - 1);
          const bx = clamp(Math.round(cx + dx * (1 - bShift)), 0, w - 1);
          const by = clamp(Math.round(cy + dy * (1 - bShift)), 0, h - 1);
          const i = (y * w + x) * 4;
          dst[i] = lerp(src[i], src[(ry * w + rx) * 4], mix);
          dst[i + 1] = lerp(src[i + 1], src[(gy * w + gx) * 4 + 1], mix);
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
        const trackNoise = id === 'vhs' ? numParam(p, 'trackingNoise', 45) / 100 : 1;
        const jitterAmt = id === 'vhs' ? numParam(p, 'jitter', 35) / 100 : 1;
        for (let y = 0; y < h; y++) {
          const dist = Math.abs(y - trackY);
          const warble = Math.sin(y * 0.08 + ctxInfo.time * 12) * 6 * intensity * jitterAmt;
          const trackPush = dist < barH ? (Math.sin((y - trackY) * 0.4) * 28 * intensity * trackNoise) : 0;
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
      const lineThick = id === 'scanlines' ? Math.max(1, Math.round(numParam(p, 'lineThickness', 2))) : 1;
      const scanCurve = id === 'scanlines' || id === 'crt-screen' ? numParam(p, 'curvature', 0) / 100 : 0;

      for (let y = 0; y < h; y++) {
        const off = rowOffset[y];
        const scanMul = (y % lineStep < lineThick && scanDark > 0.01) ? (1 - scanDark * 0.65) : 1;
        for (let x = 0; x < w; x++) {
          let sx = ((x + off) % w + w) % w;
          let sy = y;
          if (scanCurve > 0.02) {
            const nx = (x - w / 2) / (w / 2);
            const ny = (y - h / 2) / (h / 2);
            const r2 = nx * nx + ny * ny;
            const f = 1 + scanCurve * 0.35 * r2;
            sx = clamp(Math.round(w / 2 + nx * f * (w / 2)), 0, w - 1);
            sy = clamp(Math.round(h / 2 + ny * f * (h / 2)), 0, h - 1);
          }
          const rx = clamp(sx + rgbSep, 0, w - 1);
          const bx = clamp(sx - rgbSep, 0, w - 1);
          const di = (y * w + x) * 4;
          const si = (sy * w + sx) * 4;
          let r = src[(sy * w + rx) * 4] * scanMul;
          let g = src[si + 1] * scanMul;
          let b = src[(sy * w + bx) * 4 + 2] * scanMul;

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

    if (id === 'time-displacement') {
      const maxOff = numParam(p, 'maxOffset', 35) / 100;
      const bands = Math.max(2, numParam(p, 'bands', 10));
      const pattern = strParam(p, 'pattern', 'horizontal-wave');
      const spd = numParam(p, 'speed', 2.0);
      const maxShiftPx = Math.round(maxOff * w * 0.16);
      const phase = ctxInfo.time * spd;
      const cx = w * 0.5;
      const cy = h * 0.5;
      const maxRad = Math.max(1, Math.hypot(cx, cy));
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          let tWave = 0;
          if (pattern === 'vertical-scan') {
            tWave = Math.sin((x / w) * bands * Math.PI + phase);
          } else if (pattern === 'radial-ripple') {
            const dist = Math.hypot(x - cx, y - cy) / maxRad;
            tWave = Math.sin(dist * bands * Math.PI - phase);
          } else {
            tWave = Math.sin((y / h) * bands * Math.PI + phase);
          }
          const shiftX = Math.round(tWave * maxShiftPx);
          const shiftY = pattern === 'vertical-scan' ? Math.round(tWave * maxShiftPx * 0.65) : 0;
          const sx = clamp(x + shiftX, 0, w - 1);
          const sy = clamp(y + shiftY, 0, h - 1);
          const sxLag = clamp(x - Math.round(shiftX * 0.6), 0, w - 1);
          const si = (sy * w + sx) * 4;
          const li = (sy * w + sxLag) * 4;
          dst[i] = lerp(src[si], src[li], 0.35 * maxOff);
          dst[i + 1] = src[si + 1];
          dst[i + 2] = lerp(src[si + 2], src[li + 2], 0.45 * maxOff);
          dst[i + 3] = src[si + 3];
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
      id === 'corner-pin' || id === 'perspective-warp' || id === 'mesh-warp' || id === 'liquify' ||
      id === 'heat-distortion' || id === 'water-distortion' || id === 'rolling-distortion' ||
      id === 'mirror-distortion' || id === 'kaleidoscope' || id === 'stretch' || id === 'skew'
    ) {
      const cx = (numParam(p, 'centerX', 50) / 100) * w;
      const cy = (numParam(p, 'centerY', 50) / 100) * h;
      const maxR = Math.min(w, h) * 0.5;
      const edgeMode = strParam(p, 'edgeBehavior', 'clamp');
      const liquifyStrokes = id === 'liquify' ? parseLiquifyStrokes(strParam(p, 'strokesJson', '[]')) : [];
      const cornerMatrix =
        id === 'corner-pin'
          ? computeInverseQuadMatrix([
              [(numParam(p, 'topLeftX', 6) / 100) * w, (numParam(p, 'topLeftY', 8) / 100) * h],
              [(numParam(p, 'topRightX', 94) / 100) * w, (numParam(p, 'topRightY', 8) / 100) * h],
              [(numParam(p, 'bottomRightX', 100) / 100) * w, (numParam(p, 'bottomRightY', 100) / 100) * h],
              [(numParam(p, 'bottomLeftX', 0) / 100) * w, (numParam(p, 'bottomLeftY', 100) / 100) * h],
            ])
          : null;

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          let sx = x;
          let sy = y;
          let outAlpha = -1;

          if (id === 'corner-pin' && cornerMatrix) {
            const denom = cornerMatrix[6] * x + cornerMatrix[7] * y + cornerMatrix[8];
            const u = (cornerMatrix[0] * x + cornerMatrix[1] * y + cornerMatrix[2]) / denom;
            const v = (cornerMatrix[3] * x + cornerMatrix[4] * y + cornerMatrix[5]) / denom;
            if (u < 0 || u > 1 || v < 0 || v > 1 || !Number.isFinite(u) || !Number.isFinite(v)) {
              outAlpha = 0;
            } else {
              sx = u * (w - 1);
              sy = v * (h - 1);
            }
          } else if (id === 'wave-warp') {
            const wh = numParam(p, 'waveHeight', 18);
            const ww = Math.max(8, numParam(p, 'waveWidth', 120));
            const dir = (numParam(p, 'direction', 0) * Math.PI) / 180;
            const spd = numParam(p, 'speed', 2);
            const wType = strParam(p, 'waveType', 'sine');
            const proj = x * Math.cos(dir) + y * Math.sin(dir);
            const phase = (proj / ww) + (ctxInfo.time * spd * 0.5);
            const frac = ((phase % 1) + 1) % 1;
            let waveVal = Math.sin(phase * Math.PI * 2);
            if (wType === 'triangle') waveVal = 1 - 4 * Math.abs(Math.round(frac - 0.25) - (frac - 0.25));
            else if (wType === 'square') waveVal = frac < 0.5 ? 1 : -1;
            else if (wType === 'sawtooth') waveVal = frac * 2 - 1;
            const off = waveVal * wh;
            sx = x - Math.sin(dir) * off;
            sy = y + Math.cos(dir) * off;
          } else if (id === 'turbulent-displace' || id === 'heat-distortion' || id === 'water-distortion') {
            const amt = numParam(p, id === 'water-distortion' ? 'waveDepth' : id === 'heat-distortion' ? 'intensity' : 'amount', 24);
            const sz = Math.max(8, numParam(p, 'size', 60));
            const octaves = clamp(Math.round(numParam(p, 'complexity', 3)), 1, 5);
            const evo = numParam(p, 'evolution', 0) * 0.02 + ctxInfo.time * numParam(p, 'speed', 1.2) * 0.9;
            const n1 = fbm2D(x / sz + evo, y / sz, octaves, 11) * 2 - 1;
            const n2 = fbm2D(x / sz, y / sz + evo + 5.7, octaves, 23) * 2 - 1;
            sx = x + n1 * amt;
            sy = y + n2 * amt;
          } else if (id === 'ripple') {
            const amt = numParam(p, 'amount', 16);
            const freq = numParam(p, 'frequency', 18);
            const spd = numParam(p, 'speed', 3);
            const rad = (numParam(p, 'radius', 75) / 100) * Math.max(w, h) * 0.65;
            const dx = x - cx;
            const dy = y - cy;
            const dist = Math.hypot(dx, dy) || 1;
            if (dist < rad) {
              const atten = 1 - dist / rad;
              const wave = Math.sin((dist / maxR) * freq - ctxInfo.time * spd * 4) * amt * atten;
              sx = x + (dx / dist) * wave;
              sy = y + (dy / dist) * wave;
            }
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
            let val = 0.5;
            if (ch === 'noise') {
              val = fbm2D(x / 40, y / 40, 2, 7);
            } else if (ch === 'wave') {
              val = 0.5 + 0.5 * Math.sin(x * 0.04 + y * 0.04);
            } else if (ch === 'red') {
              val = src[si] / 255;
            } else if (ch === 'green') {
              val = src[si + 1] / 255;
            } else {
              val = (src[si] * 0.3 + src[si + 1] * 0.59 + src[si + 2] * 0.11) / 255;
            }
            sx = x + (val - 0.5) * 2 * hd;
            sy = y + (val - 0.5) * 2 * vd;
          } else if (id === 'perspective-warp') {
            const scale = numParam(p, 'distortionScale', 100) / 100;
            const tx = (numParam(p, 'tiltX', 20) / 100) * scale;
            const ty = (numParam(p, 'tiltY', 0) / 100) * scale;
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
            let lx = x;
            let ly = y;
            for (const st of liquifyStrokes) {
              const bx = st.x2 * w;
              const by = st.y2 * h;
              const rad = Math.max(8, st.size * Math.min(w, h));
              const d = Math.hypot(lx - bx, ly - by);
              if (d < rad && d > 0.01) {
                const f = Math.pow(1 - d / rad, 2) * st.strength;
                if (st.mode === 'pull') {
                  lx = lerp(lx, bx, f * 0.65);
                  ly = lerp(ly, by, f * 0.65);
                } else if (st.mode === 'swirl') {
                  const th = f * Math.PI * 1.25;
                  const dx = lx - bx;
                  const dy = ly - by;
                  lx = bx + dx * Math.cos(th) - dy * Math.sin(th);
                  ly = by + dx * Math.sin(th) + dy * Math.cos(th);
                } else {
                  lx -= (st.x2 - st.x1) * w * f * 1.4;
                  ly -= (st.y2 - st.y1) * h * f * 1.4;
                }
              }
            }
            const px = numParam(p, 'pushX', 0);
            const py = numParam(p, 'pushY', 0);
            if (Math.abs(px) > 0.1 || Math.abs(py) > 0.1) {
              const rad = (numParam(p, 'brushSize', numParam(p, 'radius', 45)) / 100) * maxR;
              const d = Math.hypot(lx - w / 2, ly - h / 2);
              if (d < rad) {
                const f = Math.pow(1 - d / rad, 2);
                lx -= px * f;
                ly -= py * f;
              }
            }
            sx = lx;
            sy = ly;
          } else if (id === 'rolling-distortion') {
            const skew = numParam(p, 'skewAmount', 25);
            const spd = numParam(p, 'speed', 4);
            sx = x + Math.sin((y / h) * Math.PI * 2 + ctxInfo.time * spd) * skew;
          } else if (id === 'mirror-distortion') {
            const axis = strParam(p, 'axis', 'horizontal');
            const mAng = (numParam(p, 'angle', 0) * Math.PI) / 180;
            const off = numParam(p, 'centerOffset', 0) / 100;
            const mcx = w * (0.5 + off);
            const mcy = h * (0.5 + off);
            if (axis === 'diagonal') {
              const rx = (x - mcx) * Math.cos(mAng) - (y - mcy) * Math.sin(mAng);
              const ry = (x - mcx) * Math.sin(mAng) + (y - mcy) * Math.cos(mAng);
              if (rx > ry) {
                sx = mcx + ry * Math.cos(-mAng) - rx * Math.sin(-mAng);
                sy = mcy + ry * Math.sin(-mAng) + rx * Math.cos(-mAng);
              }
            } else {
              if (axis === 'horizontal' || axis === 'quad') {
                sx = x > mcx ? Math.max(0, mcx - (x - mcx)) : x;
              }
              if (axis === 'vertical' || axis === 'quad') {
                sy = y > mcy ? Math.max(0, mcy - (y - mcy)) : y;
              }
            }
          } else if (id === 'kaleidoscope') {
            const segs = Math.max(3, Math.round(numParam(p, 'segments', 6)));
            const rot = (numParam(p, 'rotation', 0) * Math.PI) / 180;
            const zoom = Math.max(0.25, numParam(p, 'zoom', 100) / 100);
            const dx = x - w / 2;
            const dy = y - h / 2;
            const r = Math.hypot(dx, dy) / zoom;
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

          const di = (y * w + x) * 4;
          if (outAlpha === 0) {
            dst[di + 3] = 0;
            continue;
          }
          let ix: number;
          let iy: number;
          if (edgeMode === 'wrap') {
            ix = ((Math.round(sx) % w) + w) % w;
            iy = ((Math.round(sy) % h) + h) % h;
          } else if (edgeMode === 'mirror') {
            const mx = Math.abs(Math.round(sx)) % (w * 2);
            const my = Math.abs(Math.round(sy)) % (h * 2);
            ix = mx >= w ? w * 2 - 1 - mx : mx;
            iy = my >= h ? h * 2 - 1 - my : my;
          } else {
            ix = clamp(Math.round(sx), 0, w - 1);
            iy = clamp(Math.round(sy), 0, h - 1);
          }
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
      const shape = id === 'pixelate' ? strParam(p, 'shape', 'square') : 'square';
      const sharpness = id === 'mosaic' ? numParam(p, 'sharpness', 100) / 100 : 1;
      for (let by = 0; by < h; by += bh) {
        for (let bx = 0; bx < w; bx += bw) {
          const cx = bx + bw / 2;
          const cy = by + bh / 2;
          const sx = clamp(Math.floor(cx), 0, w - 1);
          const sy = clamp(Math.floor(cy), 0, h - 1);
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
              if (shape === 'circle') {
                const dist = Math.hypot(xx - cx, yy - cy);
                if (dist > bw * 0.46) {
                  dst[di] = r * 0.2; dst[di + 1] = g * 0.2; dst[di + 2] = b * 0.2;
                  continue;
                }
              } else if (shape === 'diamond') {
                const md = Math.abs(xx - cx) + Math.abs(yy - cy);
                if (md > bw * 0.52) {
                  dst[di] = r * 0.28; dst[di + 1] = g * 0.28; dst[di + 2] = b * 0.28;
                  continue;
                }
              }
              dst[di] = lerp(src[di], r, sharpness);
              dst[di + 1] = lerp(src[di + 1], g, sharpness);
              dst[di + 2] = lerp(src[di + 2], b, sharpness);
            }
          }
        }
      }
      ctx.putImageData(imgData, 0, 0);
      continue;
    }

    if (id === 'halftone' || id === 'comic-book') {
      const dotSize = Math.max(3, Math.round(numParam(p, 'dotSize', 8)));
      const ang = (numParam(p, 'angle', 45) * Math.PI) / 180;
      const con = numParam(p, 'contrast', 100) / 100;
      const colorMode = strParam(p, 'colorMode', 'monochrome');
      const colorDots = id === 'comic-book' || colorMode === 'color' || boolParam(p, 'color', false);
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const rx = x * cosA - y * sinA;
          const ry = x * sinA + y * cosA;
          const gxR = Math.floor(rx / dotSize) * dotSize + dotSize / 2;
          const gyR = Math.floor(ry / dotSize) * dotSize + dotSize / 2;
          const gx = gxR * cosA + gyR * sinA;
          const gy = -gxR * sinA + gyR * cosA;
          const cx = clamp(Math.round(gx), 0, w - 1);
          const cy = clamp(Math.round(gy), 0, h - 1);
          const ci = (cy * w + cx) * 4;
          const rawLum = (src[ci] * 0.3 + src[ci + 1] * 0.59 + src[ci + 2] * 0.11) / 255;
          const lum = clamp((rawLum - 0.5) * con + 0.5, 0, 1);
          const dist = Math.hypot(rx - gxR, ry - gyR) / (dotSize * 0.7);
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
      id === 'color-outline' || id === 'emboss' || id === 'sharpen' || id === 'sharpen-details' || id === 'unsharp-mask'
    ) {
      const sens = numParam(p, 'sensitivity', numParam(p, 'detail', numParam(p, 'strokeContrast', numParam(p, 'detailStrength', numParam(p, 'amount', 100))))) / 100;
      const outlineRgb = hexToRgb(strParam(p, 'color', '#38bdf8'));
      const celLevels = Math.max(3, Math.round(numParam(p, 'colorLevels', 6)));
      const edgeStr = numParam(p, 'edgeStrength', 75) / 100;
      const glowMix = numParam(p, 'glowMix', 35) / 100;
      const invertSketch = id === 'sketch' || id === 'pencil-drawing' || (id === 'edge-detection' && boolParam(p, 'invert', false));
      const sketchInv = id === 'sketch' && boolParam(p, 'invert', false);
      const bgBright = id === 'sketch' ? clamp(numParam(p, 'backgroundBrightness', 96) * 2.55, 60, 255) : 248;
      const edgeThresh = id === 'edge-detection' ? numParam(p, 'threshold', 20) : 0;
      const edgeColorMode = id === 'edge-detection' ? strParam(p, 'colorMode', 'grayscale') : 'grayscale';

      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const i = (y * w + x) * 4;
          const idx = (ox: number, oy: number) => ((y + oy) * w + (x + ox)) * 4;

          if (id === 'sharpen' || id === 'unsharp-mask' || id === 'sharpen-details') {
            const s = id === 'sharpen-details' ? sens * 1.15 : id === 'sharpen' ? sens * 0.85 : sens * 0.9;
            const clarity = id === 'sharpen-details' ? numParam(p, 'clarity', 35) / 100 : 0;
            const thresh = id === 'unsharp-mask' || id === 'sharpen' ? numParam(p, 'threshold', id === 'unsharp-mask' ? 12 : 0) : 0;
            for (let c = 0; c < 3; c++) {
              const blurAvg = (src[idx(-1, 0) + c] + src[idx(1, 0) + c] + src[idx(0, -1) + c] + src[idx(0, 1) + c]) * 0.25;
              const diff = src[i + c] - blurAvg;
              let val = Math.abs(diff) > thresh ? src[i + c] + diff * s * 2.2 : src[i + c];
              if (clarity > 0.01) {
                val = (val - 128) * (1 + clarity * 0.28) + 128;
              }
              dst[i + c] = clamp(val, 0, 255);
            }
            continue;
          }

          if (id === 'emboss') {
            const depth = numParam(p, 'depth', 100) / 100;
            const mix = numParam(p, 'mix', 85) / 100;
            const dir = (numParam(p, 'direction', 135) * Math.PI) / 180;
            const dx = clamp(Math.round(Math.cos(dir)), -1, 1);
            const dy = clamp(Math.round(Math.sin(dir)), -1, 1);
            const tl = src[idx(-dx, -dy)];
            const br = src[idx(dx, dy)];
            const val = clamp(128 + (br - tl) * depth * 1.8, 0, 255);
            dst[i] = lerp(src[i], val, mix);
            dst[i + 1] = lerp(src[i + 1], val, mix);
            dst[i + 2] = lerp(src[i + 2], val, mix);
            continue;
          }

          const lumAt = (ox: number, oy: number) => {
            const k = idx(ox, oy);
            return src[k] * 0.3 + src[k + 1] * 0.59 + src[k + 2] * 0.11;
          };
          const gx = -lumAt(-1, -1) + lumAt(1, -1) - 2 * lumAt(-1, 0) + 2 * lumAt(1, 0) - lumAt(-1, 1) + lumAt(1, 1);
          const gy = -lumAt(-1, -1) - 2 * lumAt(0, -1) - lumAt(1, -1) + lumAt(-1, 1) + 2 * lumAt(0, 1) + lumAt(1, 1);
          const rawMag = Math.hypot(gx, gy) * sens * 0.8;
          const mag = rawMag < edgeThresh ? 0 : clamp(rawMag, 0, 255);

          if (id === 'cartoon') {
            const step = 255 / (celLevels - 1);
            const r = Math.round(src[i] / step) * step;
            const g = Math.round(src[i + 1] / step) * step;
            const b = Math.round(src[i + 2] / step) * step;
            const thick = numParam(p, 'edgeThickness', 1.5);
            const cut = Math.max(30, 82 - thick * 12);
            const ink = mag > cut ? clamp((1 - edgeStr * 0.9), 0.05, 1) : 1;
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
            const v = sketchInv ? clamp(mag, 15, 250) : clamp(bgBright - mag, 15, bgBright);
            const warm = id === 'pencil-drawing' ? (numParam(p, 'paperTint', 30) / 100) * 14 : 0;
            dst[i] = v;
            dst[i + 1] = clamp(v - warm * 0.3, 0, 255);
            dst[i + 2] = clamp(v - warm, 0, 255);
          } else if (edgeColorMode === 'color') {
            const f = mag / 255;
            dst[i] = clamp(src[i] * f * 1.4, 0, 255);
            dst[i + 1] = clamp(src[i + 1] * f * 1.4, 0, 255);
            dst[i + 2] = clamp(src[i + 2] * f * 1.4, 0, 255);
          } else if (edgeColorMode === 'neon') {
            const f = mag / 255;
            dst[i] = clamp(f * 56, 0, 255);
            dst[i + 1] = clamp(f * 210, 0, 255);
            dst[i + 2] = clamp(f * 255, 0, 255);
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
      const rad = Math.max(1, Math.round(numParam(p, id === 'oil-painting' ? 'brushSize' : id === 'watercolor' ? 'pigmentSpread' : id === 'bilateral-blur' ? 'spatialSigma' : 'radius', 4)));
      const rangeThresh = numParam(p, id === 'bilateral-blur' ? 'rangeSigma' : 'threshold', 32);
      const stepSkip = w * h > 320 * 240 ? 2 : 1;
      const wcEdgeDark = id === 'watercolor' ? numParam(p, 'edgeDarkness', 35) / 100 : 0;
      const oilCon = id === 'oil-painting' ? numParam(p, 'strokeContrast', 60) / 100 : 0;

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
            if (oilCon > 0.05) {
              r = (r - 128) * (1 + oilCon * 0.25) + 128;
              g = (g - 128) * (1 + oilCon * 0.25) + 128;
              b = (b - 128) * (1 + oilCon * 0.25) + 128;
            }
          }
          if (wcEdgeDark > 0.05) {
            const edgeDiff = (Math.abs(r - cr) + Math.abs(g - cg) + Math.abs(b - cb)) / 255;
            const darkFactor = 1 - clamp(edgeDiff * wcEdgeDark * 0.9, 0, 0.45);
            r *= darkFactor; g *= darkFactor; b *= darkFactor;
          }
          dst[i] = clamp(r, 0, 255);
          dst[i + 1] = clamp(g, 0, 255);
          dst[i + 2] = clamp(b, 0, 255);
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
    const isAnimatedGrain = id === 'noise' ? boolParam(p, 'animateNoise', true) : boolParam(p, 'animated', true);
    const grainFrameSeed = isAnimatedGrain ? Math.floor(ctxInfo.time * 24) : 1;
    const gRng = seededRandom(777 + grainFrameSeed * 31);

    // Precompute Curves LUTs if active
    let curvesRgbLut: Uint8ClampedArray | null = null;
    let curvesRedLut: Uint8ClampedArray | null = null;
    let curvesGreenLut: Uint8ClampedArray | null = null;
    let curvesBlueLut: Uint8ClampedArray | null = null;
    if (id === 'curves') {
      let parsed: Record<string, number[][]> = {};
      try {
        parsed = JSON.parse(strParam(p, 'curvePoints', '{}'));
      } catch {
        parsed = {};
      }
      const midDelta = numParam(p, 'midtones', 0) * 1.1;
      const shDelta = numParam(p, 'shadows', 0);
      const hiDelta = numParam(p, 'highlights', 0);
      curvesRgbLut = buildCurveLut(parsed.rgb, midDelta);
      curvesRedLut = buildCurveLut(parsed.red);
      curvesGreenLut = buildCurveLut(parsed.green);
      curvesBlueLut = buildCurveLut(parsed.blue);
      if (Math.abs(shDelta) > 0.1 || Math.abs(hiDelta) > 0.1) {
        for (let k = 0; k < 256; k++) {
          const t = k / 255;
          const extra = (1 - t) * (1 - t) * shDelta + t * t * hiDelta;
          curvesRgbLut[k] = clamp(curvesRgbLut[k] + extra, 0, 255);
        }
      }
    }

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        let r = src[i];
        let g = src[i + 1];
        let b = src[i + 2];

        switch (id) {
          case 'brightness-contrast': {
            const br = (numParam(p, 'brightness', 12) / 100) * 255;
            const c = numParam(p, 'contrast', 20) / 100;
            const f = (1 + c) / Math.max(0.05, 1 - c * 0.7);
            r = (r + br - 128) * f + 128;
            g = (g + br - 128) * f + 128;
            b = (b + br - 128) * f + 128;
            break;
          }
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
            const off = numParam(p, 'offset', 0) * 255;
            const invGam = 1 / Math.max(0.15, numParam(p, 'gamma', 1.0));
            r = 255 * Math.pow(clamp((r * mult + off) / 255, 0, 1), invGam);
            g = 255 * Math.pow(clamp((g * mult + off) / 255, 0, 1), invGam);
            b = 255 * Math.pow(clamp((b * mult + off) / 255, 0, 1), invGam);
            break;
          }
          case 'gamma': {
            const invG = 1 / Math.max(0.1, numParam(p, 'gamma', 1.2));
            r = 255 * Math.pow(r / 255, invG);
            g = 255 * Math.pow(g / 255, invG);
            b = 255 * Math.pow(b / 255, invG);
            break;
          }
          case 'hue-saturation': {
            const deg = (numParam(p, 'hue', 0) * Math.PI) / 180;
            if (Math.abs(deg) > 0.001) {
              const cosA = Math.cos(deg);
              const sinA = Math.sin(deg);
              const nr = r * (0.213 + cosA * 0.787 - sinA * 0.213) + g * (0.715 - cosA * 0.715 - sinA * 0.715) + b * (0.072 - cosA * 0.072 + sinA * 0.928);
              const ng = r * (0.213 - cosA * 0.213 + sinA * 0.143) + g * (0.715 + cosA * 0.285 + sinA * 0.140) + b * (0.072 - cosA * 0.072 - sinA * 0.283);
              const nb = r * (0.213 - cosA * 0.213 - sinA * 0.787) + g * (0.715 - cosA * 0.715 + sinA * 0.715) + b * (0.072 + cosA * 0.928 + sinA * 0.072);
              r = nr; g = ng; b = nb;
            }
            const s = 1 + numParam(p, 'saturation', 25) / 100;
            const lum = r * 0.299 + g * 0.587 + b * 0.114;
            const light = (numParam(p, 'lightness', 0) / 100) * 180;
            r = lum + (r - lum) * s + light;
            g = lum + (g - lum) * s + light;
            b = lum + (b - lum) * s + light;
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
            const extraSat = numParam(p, 'saturation', 0) / 100;
            const maxC = Math.max(r, g, b);
            const avg = (r + g + b) / 3;
            const amt = ((Math.abs(maxC - avg) * 2) / 255) * v * -1 + v;
            r += (maxC - r) * -amt * 0.5;
            g += (maxC - g) * -amt * 0.5;
            b += (maxC - b) * -amt * 0.5;
            const lum = r * 0.299 + g * 0.587 + b * 0.114;
            const boost = 1 + amt * 0.7 + extraSat;
            r = lum + (r - lum) * boost;
            g = lum + (g - lum) * boost;
            b = lum + (b - lum) * boost;
            break;
          }
          case 'temperature':
          case 'tint':
          case 'temperature-tint':
          case 'white-balance': {
            const temp = numParam(p, id === 'temperature' ? 'kelvinShift' : 'temperature', id === 'tint' ? 0 : 20);
            const tint = numParam(p, id === 'tint' ? 'tintShift' : 'tint', 0);
            r += temp * 0.7 + tint * 0.35;
            g -= tint * 0.55;
            b -= temp * 0.7 - tint * 0.35;
            break;
          }
          case 'black-and-white': {
            const hsv = rgbToHsv(r, g, b);
            const wR = numParam(p, 'red', 40) / 100;
            const wY = numParam(p, 'yellow', 60) / 100;
            const wG = numParam(p, 'green', 40) / 100;
            const wC = numParam(p, 'cyan', 60) / 100;
            const wB = numParam(p, 'blue', 20) / 100;
            const wM = numParam(p, 'magenta', 80) / 100;
            const h60 = hsv.h / 60;
            let hueGain = 0.5;
            if (h60 < 1) hueGain = lerp(wR, wY, h60);
            else if (h60 < 2) hueGain = lerp(wY, wG, h60 - 1);
            else if (h60 < 3) hueGain = lerp(wG, wC, h60 - 2);
            else if (h60 < 4) hueGain = lerp(wC, wB, h60 - 3);
            else if (h60 < 5) hueGain = lerp(wB, wM, h60 - 4);
            else hueGain = lerp(wM, wR, h60 - 5);
            const baseLum = r * 0.299 + g * 0.587 + b * 0.114;
            const bw = clamp(baseLum + hsv.s * (hueGain - 0.45) * 140, 0, 255);
            const tMix = numParam(p, 'tintAmount', 0) / 100;
            if (tMix > 0.01) {
              const tCol = hexToRgb(strParam(p, 'tintColor', '#d4c5a9'));
              r = lerp(bw, (bw / 255) * tCol.r * 1.15, tMix);
              g = lerp(bw, (bw / 255) * tCol.g * 1.15, tMix);
              b = lerp(bw, (bw / 255) * tCol.b * 1.15, tMix);
            } else {
              r = bw; g = bw; b = bw;
            }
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
            const lum = (r * 0.3 + g * 0.59 + b * 0.11) / 255;
            const shW = Math.pow(1 - lum, 2);
            const midW = 4 * lum * (1 - lum);
            const hiW = lum * lum;
            const sR = numParam(p, 'shadowRed', numParam(p, 'red', 0));
            const sG = numParam(p, 'shadowGreen', numParam(p, 'green', 0));
            const sB = numParam(p, 'shadowBlue', numParam(p, 'blue', 0));
            const mR = numParam(p, 'midtoneRed', numParam(p, 'red', 10));
            const mG = numParam(p, 'midtoneGreen', numParam(p, 'green', 0));
            const mB = numParam(p, 'midtoneBlue', numParam(p, 'blue', -8));
            const hR = numParam(p, 'highlightRed', numParam(p, 'red', 8));
            const hG = numParam(p, 'highlightGreen', numParam(p, 'green', 4));
            const hB = numParam(p, 'highlightBlue', numParam(p, 'blue', -10));
            r += (sR * shW + mR * midW + hR * hiW) * 1.2;
            g += (sG * shW + mG * midW + hG * hiW) * 1.2;
            b += (sB * shW + mB * midW + hB * hiW) * 1.2;
            break;
          }
          case 'levels': {
            const blk = numParam(p, 'blackIn', 10);
            const wht = Math.max(blk + 1, numParam(p, 'whiteIn', 240));
            const gam = 1 / Math.max(0.1, numParam(p, 'gamma', 1.0));
            const outB = numParam(p, 'outputBlack', 0);
            const outW = Math.max(outB + 1, numParam(p, 'outputWhite', 255));
            const map = (v: number) => outB + (outW - outB) * Math.pow(clamp((v - blk) / (wht - blk), 0, 1), gam);
            r = map(r); g = map(g); b = map(b);
            break;
          }
          case 'curves': {
            if (curvesRgbLut && curvesRedLut && curvesGreenLut && curvesBlueLut) {
              r = curvesRgbLut[curvesRedLut[clamp(Math.round(r), 0, 255)]];
              g = curvesRgbLut[curvesGreenLut[clamp(Math.round(g), 0, 255)]];
              b = curvesRgbLut[curvesBlueLut[clamp(Math.round(b), 0, 255)]];
            }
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
            const target = strParam(p, 'targetColor', 'isolate');
            const tol = numParam(p, 'tolerance', 42);
            const h1 = rgbToHsv(r, g, b);
            if (target === 'isolate') {
              const keepC = hexToRgb(strParam(p, 'keepColor', '#ef4444'));
              const h2 = rgbToHsv(keepC.r, keepC.g, keepC.b);
              let dh = Math.abs(h1.h - h2.h);
              if (dh > 180) dh = 360 - dh;
              if (dh > tol || h1.s < 0.15) {
                const lum = r * 0.3 + g * 0.59 + b * 0.11;
                r = lum; g = lum; b = lum;
              }
            } else {
              const targetAngles: Record<string, number> = {
                reds: 0,
                yellows: 60,
                greens: 120,
                cyans: 180,
                blues: 240,
                magentas: 300,
              };
              const targetH = targetAngles[target] ?? 0;
              let dh = Math.abs(h1.h - targetH);
              if (dh > 180) dh = 360 - dh;
              if (dh < tol && h1.s > 0.1) {
                const wgt = (1 - dh / tol) * h1.s;
                const cAdj = numParam(p, 'cyan', 0) * 1.4;
                const mAdj = numParam(p, 'magenta', 0) * 1.4;
                const yAdj = numParam(p, 'yellow', 0) * 1.4;
                const kAdj = numParam(p, 'black', 0) * 1.2;
                r -= (cAdj + kAdj) * wgt;
                g -= (mAdj + kAdj) * wgt;
                b -= (yAdj + kAdj) * wgt;
              }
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
          case 'sepia': {
            const mix = numParam(p, 'intensity', 85) / 100;
            const warmth = numParam(p, 'warmth', 20);
            const con = numParam(p, 'contrast', 10) / 100;
            let sr = r * 0.393 + g * 0.769 + b * 0.189 + warmth * 0.45;
            let sg = r * 0.349 + g * 0.686 + b * 0.168 + warmth * 0.15;
            let sb = r * 0.272 + g * 0.534 + b * 0.131 - warmth * 0.35;
            if (Math.abs(con) > 0.01) {
              const f = 1 + con;
              sr = (sr - 128) * f + 128;
              sg = (sg - 128) * f + 128;
              sb = (sb - 128) * f + 128;
            }
            r = lerp(r, sr, mix);
            g = lerp(g, sg, mix);
            b = lerp(b, sb, mix);
            break;
          }
          case 'noise':
          case 'film-grain':
          case 'gaussian-noise':
          case 'digital-noise-glitch':
          case 'analog-noise':
          case 'static':
          case '8mm-film':
          case '16mm-film':
          case '35mm-film': {
            const amt = numParam(p, id === 'noise' ? 'noiseAmount' : 'amount', numParam(p, 'grain', 28)) * 0.95;
            const soft = id === 'film-grain' ? 1 - numParam(p, 'softness', 35) / 220 : 1;
            const colorAmt = id === 'noise' ? numParam(p, 'colorNoise', 35) / 100 : id === 'digital-noise-glitch' ? 1 : boolParam(p, 'monochrome', true) ? 0 : 1;
            const monoN = (gRng() - 0.5) * amt * 1.8 * soft;
            const crN = (gRng() - 0.5) * amt * 2 * soft;
            const cgN = (gRng() - 0.5) * amt * 2 * soft;
            const cbN = (gRng() - 0.5) * amt * 2 * soft;
            r += lerp(monoN, crN, colorAmt);
            g += lerp(monoN, cgN, colorAmt);
            b += lerp(monoN, cbN, colorAmt);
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
            const smooth = numParam(p, 'smoothness', 0) / 100;
            const st = 255 / (lv - 1);
            r = lerp(Math.round(r / st) * st, r, smooth * 0.6);
            g = lerp(Math.round(g / st) * st, g, smooth * 0.6);
            b = lerp(Math.round(b / st) * st, b, smooth * 0.6);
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
            const sm = numParam(p, 'smoothness', 0);
            const lum = r * 0.3 + g * 0.59 + b * 0.11;
            const v = sm > 0.5 ? clamp(((lum - (cut - sm)) / Math.max(1, sm * 2)) * 255, 0, 255) : lum >= cut ? 255 : 0;
            r = v; g = v; b = v;
            break;
          }
          case 'invert': {
            const mix = numParam(p, 'mix', 100) / 100;
            const ch = strParam(p, 'channels', 'all');
            if (ch === 'red') {
              r = lerp(r, 255 - r, mix);
            } else if (ch === 'green') {
              g = lerp(g, 255 - g, mix);
            } else if (ch === 'blue') {
              b = lerp(b, 255 - b, mix);
            } else if (ch === 'luminance') {
              const lum = r * 0.3 + g * 0.59 + b * 0.11;
              const diff = (255 - lum) - lum;
              r = lerp(r, r + diff, mix);
              g = lerp(g, g + diff, mix);
              b = lerp(b, b + diff, mix);
            } else {
              r = lerp(r, 255 - r, mix);
              g = lerp(g, 255 - g, mix);
              b = lerp(b, 255 - b, mix);
            }
            break;
          }
          case 'solarize': {
            const cut = numParam(p, 'threshold', 128);
            const blend = numParam(p, 'blend', 100) / 100;
            const sr = r > cut ? 255 - r : r;
            const sg = g > cut ? 255 - g : g;
            const sb = b > cut ? 255 - b : b;
            r = lerp(r, sr, blend);
            g = lerp(g, sg, blend);
            b = lerp(b, sb, blend);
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
          case 'negative-film': {
            const mix = numParam(p, 'intensity', 100) / 100;
            const orangeBase = numParam(p, 'orangeBase', 65) / 100;
            const con = 1 + numParam(p, 'contrast', 15) / 100;
            const cyanHi = boolParam(p, 'cyanHighlights', true);
            let nr = 255 - r;
            let ng = 255 - g;
            let nb = 255 - b;
            nr = (nr - 128) * con + 128;
            ng = (ng - 128) * con + 128;
            nb = (nb - 128) * con + 128;
            if (orangeBase > 0.01) {
              nr = lerp(nr, nr * 1.18 + 38, orangeBase * 0.65);
              ng = lerp(ng, ng * 0.88 + 12, orangeBase * 0.55);
              nb = lerp(nb, nb * 0.64, orangeBase * 0.7);
            }
            if (cyanHi) {
              const lum = (r + g + b) / (3 * 255);
              nb += lum * 18;
              ng += lum * 12;
            }
            r = lerp(r, nr, mix);
            g = lerp(g, ng, mix);
            b = lerp(b, nb, mix);
            break;
          }
          case 'infrared-look': {
            const pal = strParam(p, 'palette', 'aerochrome');
            const foliage = numParam(p, 'foliageGlow', 75) / 100;
            const skyDark = numParam(p, 'skyDarken', 55) / 100;
            const mix = numParam(p, 'intensity', 100) / 100;
            const greenness = clamp((g - Math.max(r, b) * 0.85) / 110, 0, 1);
            const blueness = clamp((b - Math.max(r, g) * 0.88) / 110, 0, 1);
            let irR = r, irG = g, irB = b;
            if (pal === 'bw-720') {
              const bw = clamp(g * 0.68 + r * 0.42 - blueness * skyDark * 130 + greenness * foliage * 95, 0, 255);
              irR = bw; irG = bw; irB = bw;
            } else if (pal === 'cyan-ir') {
              irR = g * 0.35 + greenness * 140 * foliage;
              irG = g * 0.72 + b * 0.3 - blueness * skyDark * 60;
              irB = r * 0.55 + b * 0.65 - blueness * skyDark * 90;
            } else {
              // Aerochrome false-color IR: green foliage glows vivid crimson/magenta, blue skies darken indigo
              irR = clamp(g * (0.9 + foliage * 0.75) + r * 0.35 - blueness * skyDark * 80, 0, 255);
              irG = clamp(r * 0.48 + g * 0.18 - blueness * skyDark * 55, 0, 255);
              irB = clamp(b * (1 - skyDark * 0.62) + greenness * 65 * foliage, 0, 255);
            }
            r = lerp(r, irR, mix);
            g = lerp(g, irG, mix);
            b = lerp(b, irB, mix);
            break;
          }
          case 'thermal-vision': {
            const pal = strParam(p, 'palette', 'ironbow');
            const sens = numParam(p, 'sensitivity', 120) / 100;
            const bias = numParam(p, 'bias', 0) / 100;
            const rawLum = (r * 0.3 + g * 0.59 + b * 0.11) / 255;
            const t = clamp((rawLum - 0.5) * sens + 0.5 + bias, 0, 1);
            if (pal === 'white-hot') {
              const v = t * 255;
              r = v; g = v; b = v;
            } else if (pal === 'rainbow') {
              if (t < 0.25) { const f = t / 0.25; r = 0; g = f * 180; b = lerp(90, 255, f); }
              else if (t < 0.5) { const f = (t - 0.25) / 0.25; r = f * 120; g = lerp(180, 255, f); b = lerp(255, 60, f); }
              else if (t < 0.75) { const f = (t - 0.5) / 0.25; r = lerp(120, 255, f); g = lerp(255, 220, f); b = 0; }
              else { const f = (t - 0.75) / 0.25; r = 255; g = lerp(220, 35, f); b = f * 35; }
            } else {
              // FLIR Ironbow
              if (t < 0.25) { const f = t / 0.25; r = lerp(12, 96, f); g = lerp(6, 12, f); b = lerp(38, 150, f); }
              else if (t < 0.55) { const f = (t - 0.25) / 0.3; r = lerp(96, 220, f); g = lerp(12, 52, f); b = lerp(150, 95, f); }
              else if (t < 0.82) { const f = (t - 0.55) / 0.27; r = lerp(220, 255, f); g = lerp(52, 196, f); b = lerp(95, 20, f); }
              else { const f = (t - 0.82) / 0.18; r = 255; g = lerp(196, 255, f); b = lerp(20, 235, f); }
            }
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

    if (id === 'thermal-vision' && boolParam(p, 'hudOverlay', false)) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1.5;
      const rr = Math.min(w, h) * 0.14;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, rr, 0, Math.PI * 2);
      ctx.moveTo(w / 2 - rr * 1.4, h / 2); ctx.lineTo(w / 2 - rr * 0.5, h / 2);
      ctx.moveTo(w / 2 + rr * 0.5, h / 2); ctx.lineTo(w / 2 + rr * 1.4, h / 2);
      ctx.moveTo(w / 2, h / 2 - rr * 1.4); ctx.lineTo(w / 2, h / 2 - rr * 0.5);
      ctx.moveTo(w / 2, h / 2 + rr * 0.5); ctx.lineTo(w / 2, h / 2 + rr * 1.4);
      ctx.stroke();
      ctx.restore();
    }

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
