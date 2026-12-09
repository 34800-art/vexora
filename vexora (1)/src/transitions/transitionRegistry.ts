import { TransitionCategory, TransitionDefinition, TransitionInstance } from '../types/vexora';
import { applyEasing } from '../utils/keyframes';
import { clamp, lerp, seededRandom } from '../utils/math';

export const TRANSITION_CATEGORIES: ('All' | TransitionCategory)[] = [
  'All',
  'Basic',
  'Zoom',
  'Blur',
  'Spin',
  'Glitch',
  'RGB',
  'Wipe',
  'Slide',
  'Push',
  'Rotate',
  'Light',
  'Flash',
  'Distortion',
  'Cinematic',
  'Retro',
  '3D',
  'Mask',
];

export const TRANSITION_CATALOG: TransitionDefinition[] = [
  { id: 'cross-dissolve', name: 'Cross Dissolve', description: 'Smooth alpha opacity crossfade between clips.', category: 'Basic', defaultDuration: 0.6, supportsDirection: false, isPremium: true },
  { id: 'fade-in', name: 'Fade to Black (In)', description: 'Fades smoothly from black into the clip.', category: 'Basic', defaultDuration: 0.5, supportsDirection: false, isPremium: true },
  { id: 'fade-out', name: 'Fade to Black', description: 'Fades smoothly into black at the end of a clip.', category: 'Basic', defaultDuration: 0.5, supportsDirection: false, isPremium: true },
  { id: 'fade-to-white', name: 'Fade to White', description: 'Fades smoothly through clean studio white between shots.', category: 'Basic', defaultDuration: 0.5, supportsDirection: false, isPremium: true },
  { id: 'zoom-in', name: 'Zoom In', description: 'Accelerating punch-in zoom transition with radial scale.', category: 'Zoom', defaultDuration: 0.5, supportsDirection: false, isPremium: true },
  { id: 'zoom-out', name: 'Zoom Out', description: 'Pull-back wide zoom reveal transition.', category: 'Zoom', defaultDuration: 0.5, supportsDirection: false, isPremium: true },
  { id: 'slide', name: 'Slide', description: 'Slides the incoming clip cleanly over the frame.', category: 'Slide', defaultDuration: 0.5, supportsDirection: true, isPremium: true },
  { id: 'push', name: 'Push', description: 'Incoming clip pushes the outgoing frame off-screen.', category: 'Push', defaultDuration: 0.5, supportsDirection: true, isPremium: true },
  { id: 'directional-wipe', name: 'Wipe', description: 'Crisp linear geometric wipe reveal across the frame.', category: 'Wipe', defaultDuration: 0.5, supportsDirection: true, isPremium: true },
  { id: 'circular-wipe', name: 'Circle Wipe', description: 'Classic iris circle expansion reveal.', category: 'Wipe', defaultDuration: 0.6, supportsDirection: false, isPremium: true },
  { id: 'spin', name: 'Spin', description: 'Dynamic rotational whip spin into the next clip.', category: 'Spin', defaultDuration: 0.55, supportsDirection: true, isPremium: true },
  { id: 'rotate', name: 'Rotate Flip', description: 'Swings the clip into place around its pivot.', category: 'Rotate', defaultDuration: 0.55, supportsDirection: true, isPremium: true },
  { id: 'whip-pan', name: 'Whip Pan', description: 'Fast horizontal camera whip with directional motion blur.', category: 'Cinematic', defaultDuration: 0.45, supportsDirection: true, isPremium: true },
  { id: 'blur-transition', name: 'Blur Transition', description: 'Optical peak blur cross-dissolve.', category: 'Blur', defaultDuration: 0.6, supportsDirection: false, isPremium: true },
  { id: 'motion-blur-transition', name: 'Motion Blur Transition', description: 'High-velocity streaked blur sweep across the cut.', category: 'Blur', defaultDuration: 0.5, supportsDirection: true, isPremium: true },
  { id: 'directional-blur-transition', name: 'Directional Blur Transition', description: 'Directional streaked blur smear revealing the next shot.', category: 'Blur', defaultDuration: 0.55, supportsDirection: true, isPremium: true },
  { id: 'flash-transition', name: 'Flash Transition', description: 'Bright camera flash burst across the edit point.', category: 'Flash', defaultDuration: 0.4, supportsDirection: false, isPremium: true },
  { id: 'light-leak-transition', name: 'Light Leak Transition', description: 'Warm amber light leak wash across the cut.', category: 'Light', defaultDuration: 0.7, supportsDirection: false, isPremium: true },
  { id: 'film-burn-transition', name: 'Film Burn Transition', description: 'Organic scorched celluloid film burn bloom across the cut.', category: 'Light', defaultDuration: 0.65, supportsDirection: false, isPremium: true },
  { id: 'glitch-transition', name: 'Glitch Transition', description: 'High-energy slice tear and chromatic distortion cut.', category: 'Glitch', defaultDuration: 0.45, supportsDirection: false, isPremium: true },
  { id: 'rgb-split-transition', name: 'RGB Split Transition', description: 'Peaks RGB channel separation across the cut.', category: 'RGB', defaultDuration: 0.45, supportsDirection: true, isPremium: true },
  { id: 'ripple-transition', name: 'Ripple Transition', description: 'Concentric water ripple wave distortion revealing the clip.', category: 'Distortion', defaultDuration: 0.65, supportsDirection: false, isPremium: true },
  { id: 'liquid-transition', name: 'Liquid Transition', description: 'Fluid organic liquid melt morph across the cut.', category: 'Distortion', defaultDuration: 0.65, supportsDirection: true, isPremium: true },
  { id: 'shatter-transition', name: 'Shatter Transition', description: 'Geometric shard fracture assembling into the incoming clip.', category: 'Distortion', defaultDuration: 0.6, supportsDirection: false, isPremium: true },
  { id: 'pixel-transition', name: 'Pixel Transition', description: 'Pixelates into coarse blocks at midpoint then sharpens.', category: 'Distortion', defaultDuration: 0.55, supportsDirection: false, isPremium: true },
  { id: 'mosaic-transition', name: 'Mosaic Transition', description: 'Grid tile reveal dissolve.', category: 'Retro', defaultDuration: 0.6, supportsDirection: false, isPremium: true },
  { id: '3d-cube-turn', name: '3D Perspective Turn', description: 'Foreshortened 3D card turn transition.', category: '3D', defaultDuration: 0.65, supportsDirection: true, isPremium: true },
  { id: 'mask-reveal', name: 'Mask Reveal', description: 'Expanding diamond/iris geometric mask transition.', category: 'Mask', defaultDuration: 0.6, supportsDirection: false, isPremium: true },
  { id: 'shape-reveal', name: 'Shape Reveal', description: 'Expanding multi-point star geometric cutout reveal.', category: 'Mask', defaultDuration: 0.6, supportsDirection: false, isPremium: true },
];

export function getTransitionDefinition(id: string): TransitionDefinition | undefined {
  return TRANSITION_CATALOG.find((t) => t.id === id);
}

/**
 * Applies a transition effect onto a clip canvas at normalized progress p in [0..1],
 * where 0 = fully hidden/start of transition In, 1 = fully visible/normal.
 */
export function applyClipTransition(
  ctx: CanvasRenderingContext2D,
  sourceCanvas: HTMLCanvasElement,
  transition: TransitionInstance,
  rawProgress: number,
  isOut: boolean,
  canvasW: number,
  canvasH: number
): void {
  const p = clamp(applyEasing(rawProgress, transition.easing), 0, 1);
  // For transitionOut, invert progress so 1 = normal -> 0 = exited
  const t = isOut ? 1 - p : p;
  const dir = transition.direction || 'left';
  const dirSign = dir === 'left' || dir === 'up' ? -1 : 1;
  const isVert = dir === 'up' || dir === 'down';
  const intensity = clamp(transition.intensity ?? 1, 0.1, 2);

  ctx.save();

  switch (transition.transitionId) {
    case 'cross-dissolve':
    case 'fade-in':
    case 'fade-out': {
      ctx.globalAlpha *= t;
      ctx.drawImage(sourceCanvas, 0, 0);
      break;
    }
    case 'fade-to-white': {
      ctx.globalAlpha *= t;
      ctx.drawImage(sourceCanvas, 0, 0);
      const whiteAmt = Math.pow(1 - t, 1.35) * 0.95;
      if (whiteAmt > 0.02) {
        ctx.globalAlpha = whiteAmt;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvasW, canvasH);
      }
      break;
    }
    case 'zoom-in': {
      const s = lerp(isOut ? 2.4 : 0.45, 1, t);
      ctx.globalAlpha *= t;
      ctx.translate(canvasW / 2, canvasH / 2);
      ctx.scale(s, s);
      ctx.drawImage(sourceCanvas, -canvasW / 2, -canvasH / 2);
      break;
    }
    case 'zoom-out': {
      const s = lerp(isOut ? 0.4 : 2.1, 1, t);
      ctx.globalAlpha *= t;
      ctx.translate(canvasW / 2, canvasH / 2);
      ctx.scale(s, s);
      ctx.drawImage(sourceCanvas, -canvasW / 2, -canvasH / 2);
      break;
    }
    case 'spin':
    case 'rotate': {
      const ang = (1 - t) * Math.PI * (transition.transitionId === 'spin' ? 1.25 : 0.5) * dirSign;
      const s = lerp(0.55, 1, t);
      ctx.globalAlpha *= t;
      ctx.translate(canvasW / 2, canvasH / 2);
      ctx.rotate(ang);
      ctx.scale(s, s);
      ctx.drawImage(sourceCanvas, -canvasW / 2, -canvasH / 2);
      break;
    }
    case 'blur-transition': {
      const blurPx = (1 - t) * 28 * intensity;
      ctx.globalAlpha *= t;
      if (blurPx > 0.5) ctx.filter = `blur(${blurPx.toFixed(1)}px)`;
      ctx.drawImage(sourceCanvas, 0, 0);
      break;
    }
    case 'motion-blur-transition':
    case 'directional-blur-transition': {
      const smear = (1 - t) * (transition.transitionId === 'motion-blur-transition' ? 42 : 34) * intensity;
      const samples = 6;
      const slideOff = transition.transitionId === 'motion-blur-transition' ? (1 - t) * 80 * dirSign : 0;
      for (let i = 0; i < samples; i++) {
        const frac = (i / (samples - 1) - 0.5) * smear;
        ctx.globalAlpha = (t / samples) * 1.45;
        ctx.drawImage(
          sourceCanvas,
          isVert ? 0 : slideOff + frac * dirSign,
          isVert ? slideOff + frac * dirSign : 0
        );
      }
      break;
    }
    case 'directional-wipe': {
      ctx.beginPath();
      if (isVert) {
        const h = canvasH * t;
        ctx.rect(0, dir === 'down' ? 0 : canvasH - h, canvasW, h);
      } else {
        const w = canvasW * t;
        ctx.rect(dir === 'right' ? 0 : canvasW - w, 0, w, canvasH);
      }
      ctx.clip();
      ctx.drawImage(sourceCanvas, 0, 0);
      break;
    }
    case 'slide':
    case 'push':
    case 'whip-pan': {
      const offset = (1 - t) * (isVert ? canvasH : canvasW) * dirSign * (isOut ? -1 : 1);
      if (transition.transitionId === 'whip-pan') {
        const b = Math.sin(t * Math.PI) * 14 * intensity;
        if (b > 0.5) ctx.filter = `blur(${b.toFixed(1)}px)`;
      }
      ctx.drawImage(sourceCanvas, isVert ? 0 : offset, isVert ? offset : 0);
      break;
    }
    case 'circular-wipe':
    case 'mask-reveal':
    case 'shape-reveal': {
      ctx.beginPath();
      const maxR = Math.hypot(canvasW / 2, canvasH / 2) * 1.08;
      if (transition.transitionId === 'circular-wipe') {
        ctx.arc(canvasW / 2, canvasH / 2, maxR * t, 0, Math.PI * 2);
      } else if (transition.transitionId === 'shape-reveal') {
        const outerR = maxR * 1.15 * t;
        const innerR = outerR * 0.52;
        const spikes = 5;
        for (let i = 0; i < spikes * 2; i++) {
          const rad = i % 2 === 0 ? outerR : innerR;
          const a = (i * Math.PI) / spikes - Math.PI / 2 + (1 - t) * 0.8;
          const px = canvasW / 2 + Math.cos(a) * rad;
          const py = canvasH / 2 + Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
      } else {
        const r = maxR * t;
        ctx.moveTo(canvasW / 2, canvasH / 2 - r);
        ctx.lineTo(canvasW / 2 + r, canvasH / 2);
        ctx.lineTo(canvasW / 2, canvasH / 2 + r);
        ctx.lineTo(canvasW / 2 - r, canvasH / 2);
        ctx.closePath();
      }
      ctx.clip();
      ctx.drawImage(sourceCanvas, 0, 0);
      break;
    }
    case 'flash-transition': {
      ctx.globalAlpha *= clamp(t * 1.4, 0, 1);
      ctx.drawImage(sourceCanvas, 0, 0);
      const flash = Math.sin(t * Math.PI) * 0.9;
      if (flash > 0.02) {
        ctx.globalCompositeOperation = 'screen';
        ctx.fillStyle = `rgba(255,255,255,${flash.toFixed(2)})`;
        ctx.fillRect(0, 0, canvasW, canvasH);
      }
      break;
    }
    case 'light-leak-transition':
    case 'film-burn-transition': {
      const isBurn = transition.transitionId === 'film-burn-transition';
      ctx.globalAlpha *= t;
      ctx.drawImage(sourceCanvas, 0, 0);
      const peak = Math.sin(t * Math.PI) * (isBurn ? 0.98 : 0.85);
      if (peak > 0.02) {
        const gx = isBurn ? canvasW * (0.2 + 0.6 * t) : canvasW * (1 - t);
        const gy = isBurn ? canvasH * 0.5 : canvasH * 0.4;
        const g = ctx.createRadialGradient(gx, gy, 4, canvasW * 0.5, canvasH * 0.5, canvasW * (isBurn ? 0.9 : 0.8));
        g.addColorStop(0, isBurn ? `rgba(255,244,180,${peak.toFixed(2)})` : `rgba(255,220,140,${peak.toFixed(2)})`);
        g.addColorStop(0.42, isBurn ? `rgba(234,88,12,${(peak * 0.82).toFixed(2)})` : `rgba(249,115,22,${(peak * 0.6).toFixed(2)})`);
        if (isBurn) g.addColorStop(0.76, `rgba(153,27,27,${(peak * 0.55).toFixed(2)})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalCompositeOperation = 'screen';
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, canvasW, canvasH);
      }
      break;
    }
    case 'ripple-transition':
    case 'liquid-transition': {
      const isLiquid = transition.transitionId === 'liquid-transition';
      const strips = 24;
      const sh = Math.ceil(canvasH / strips);
      const amp = (1 - t) * (isLiquid ? 36 : 24) * intensity;
      ctx.globalAlpha *= clamp(t * 1.18, 0, 1);
      for (let i = 0; i < strips; i++) {
        const norm = i / strips;
        const wave = isLiquid
          ? Math.sin(norm * Math.PI * 3 + t * 7) * amp
          : Math.sin(Math.abs(norm - 0.5) * Math.PI * 10 - t * 12) * amp;
        const scaleY = isLiquid ? 1 + (1 - t) * 0.14 * Math.cos(norm * 5 + t * 4) : 1;
        ctx.drawImage(sourceCanvas, 0, i * sh, canvasW, sh, wave, i * sh, canvasW, sh * scaleY);
      }
      break;
    }
    case 'shatter-transition': {
      const cols = 4;
      const rows = 3;
      const cw = canvasW / cols;
      const ch = canvasH / rows;
      const rng = seededRandom(42);
      ctx.globalAlpha *= clamp(t * 1.2, 0, 1);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const sx = c * cw;
          const sy = r * ch;
          const dx = (rng() * 2 - 1) * canvasW * 0.25 * (1 - t) * intensity;
          const dy = (rng() * 2 - 1) * canvasH * 0.25 * (1 - t) * intensity;
          const rot = (rng() * 2 - 1) * 0.9 * (1 - t);
          ctx.save();
          ctx.translate(sx + cw / 2 + dx, sy + ch / 2 + dy);
          ctx.rotate(rot);
          ctx.scale(lerp(0.5, 1, t), lerp(0.5, 1, t));
          ctx.drawImage(sourceCanvas, sx, sy, cw, ch, -cw / 2, -ch / 2, cw, ch);
          ctx.restore();
        }
      }
      break;
    }
    case 'glitch-transition':
    case 'rgb-split-transition': {
      const peak = Math.sin(t * Math.PI) * intensity;
      ctx.globalAlpha *= clamp(t * 1.25, 0, 1);
      const slices = 10;
      const sh = Math.ceil(canvasH / slices);
      const rng = seededRandom(Math.floor(t * 100));
      for (let i = 0; i < slices; i++) {
        const off = transition.transitionId === 'glitch-transition'
          ? (rng() * 2 - 1) * 48 * peak
          : Math.sin(i * 1.3 + t * 8) * 26 * peak;
        ctx.drawImage(sourceCanvas, 0, i * sh, canvasW, sh, off, i * sh, canvasW, sh);
      }
      if (peak > 0.1) {
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = 0.35 * peak;
        ctx.drawImage(sourceCanvas, 14 * peak, 0);
        ctx.drawImage(sourceCanvas, -14 * peak, 0);
      }
      break;
    }
    case 'pixel-transition':
    case 'mosaic-transition': {
      const blockScale = lerp(0.06, 1, t);
      const tw = Math.max(4, Math.round(canvasW * blockScale));
      const th = Math.max(4, Math.round(canvasH * blockScale));
      const tmp = document.createElement('canvas');
      tmp.width = tw;
      tmp.height = th;
      tmp.getContext('2d')!.drawImage(sourceCanvas, 0, 0, tw, th);
      ctx.imageSmoothingEnabled = false;
      ctx.globalAlpha *= clamp(t * 1.2, 0, 1);
      ctx.drawImage(tmp, 0, 0, canvasW, canvasH);
      break;
    }
    case '3d-cube-turn': {
      const scaleX = Math.max(0.05, Math.sin(t * Math.PI * 0.5));
      const skewY = (1 - t) * 0.25 * dirSign;
      ctx.globalAlpha *= t;
      ctx.translate(canvasW / 2, canvasH / 2);
      ctx.transform(scaleX, skewY, 0, 1, 0, 0);
      ctx.drawImage(sourceCanvas, -canvasW / 2, -canvasH / 2);
      break;
    }
    default: {
      ctx.globalAlpha *= t;
      ctx.drawImage(sourceCanvas, 0, 0);
    }
  }

  ctx.restore();
}

const transitionThumbCache = new Map<string, string>();

export function getTransitionThumbnailUrl(def: TransitionDefinition): string {
  const cached = transitionThumbCache.get(def.id);
  if (cached) return cached;
  try {
    const w = 140;
    const h = 80;
    const cA = document.createElement('canvas');
    cA.width = w; cA.height = h;
    const ctxA = cA.getContext('2d')!;
    const gA = ctxA.createLinearGradient(0, 0, w, h);
    gA.addColorStop(0, '#312e81'); gA.addColorStop(1, '#7c3aed');
    ctxA.fillStyle = gA; ctxA.fillRect(0, 0, w, h);
    ctxA.fillStyle = '#ffffff'; ctxA.font = 'bold 14px sans-serif'; ctxA.fillText('A', 18, 46);

    const cB = document.createElement('canvas');
    cB.width = w; cB.height = h;
    const ctxB = cB.getContext('2d')!;
    const gB = ctxB.createLinearGradient(0, 0, w, h);
    gB.addColorStop(0, '#0f172a'); gB.addColorStop(1, '#2563eb');
    ctxB.fillStyle = gB; ctxB.fillRect(0, 0, w, h);
    ctxB.fillStyle = '#38bdf8';
    ctxB.beginPath(); ctxB.arc(w * 0.66, h * 0.5, 22, 0, Math.PI * 2); ctxB.fill();
    ctxB.fillStyle = '#ffffff'; ctxB.font = 'bold 14px sans-serif'; ctxB.fillText('B', w * 0.62, 46);

    const out = document.createElement('canvas');
    out.width = w; out.height = h;
    const octx = out.getContext('2d')!;
    octx.drawImage(cA, 0, 0);
    applyClipTransition(
      octx,
      cB,
      { transitionId: def.id, duration: def.defaultDuration, direction: 'right', intensity: 1, easing: 'ease-in-out' },
      0.52,
      false,
      w,
      h
    );
    const url = out.toDataURL('image/jpeg', 0.8);
    transitionThumbCache.set(def.id, url);
    return url;
  } catch {
    return '';
  }
}
