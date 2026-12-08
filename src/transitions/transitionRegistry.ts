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
  { id: 'cross-dissolve', name: 'Cross Dissolve', description: 'Smooth alpha opacity crossfade between clips.', category: 'Basic', defaultDuration: 0.6, supportsDirection: false },
  { id: 'fade-in', name: 'Fade From Black', description: 'Fades smoothly from black into the clip.', category: 'Basic', defaultDuration: 0.5, supportsDirection: false },
  { id: 'fade-out', name: 'Fade To Black', description: 'Fades smoothly into black at clip end.', category: 'Basic', defaultDuration: 0.5, supportsDirection: false },
  { id: 'zoom-in', name: 'Zoom In', description: 'Accelerating punch-in zoom transition with radial scale.', category: 'Zoom', defaultDuration: 0.5, supportsDirection: false },
  { id: 'zoom-out', name: 'Zoom Out', description: 'Pull-back wide zoom reveal transition.', category: 'Zoom', defaultDuration: 0.5, supportsDirection: false },
  { id: 'spin', name: 'Spin', description: 'Dynamic rotational whip spin into the next clip.', category: 'Spin', defaultDuration: 0.55, supportsDirection: true },
  { id: 'blur-transition', name: 'Blur Transition', description: 'Optical peak blur cross-dissolve.', category: 'Blur', defaultDuration: 0.6, supportsDirection: false },
  { id: 'directional-wipe', name: 'Directional Wipe', description: 'Crisp linear geometric wipe reveal.', category: 'Wipe', defaultDuration: 0.5, supportsDirection: true },
  { id: 'slide', name: 'Slide', description: 'Slides the incoming clip cleanly over the frame.', category: 'Slide', defaultDuration: 0.5, supportsDirection: true },
  { id: 'push', name: 'Push', description: 'Incoming clip pushes the outgoing frame off-screen.', category: 'Push', defaultDuration: 0.5, supportsDirection: true },
  { id: 'rotate', name: 'Rotate Flip', description: 'Swings the clip into place around its pivot.', category: 'Rotate', defaultDuration: 0.55, supportsDirection: true },
  { id: 'glitch-transition', name: 'Glitch Transition', description: 'High-energy slice tear and chromatic distortion cut.', category: 'Glitch', defaultDuration: 0.45, supportsDirection: false },
  { id: 'rgb-split-transition', name: 'RGB Split Transition', description: 'Peaks RGB channel separation across the cut.', category: 'RGB', defaultDuration: 0.45, supportsDirection: true },
  { id: 'flash-transition', name: 'Flash Transition', description: 'Bright camera flash burst across the edit point.', category: 'Flash', defaultDuration: 0.4, supportsDirection: false },
  { id: 'light-leak-transition', name: 'Light Leak', description: 'Warm amber film burn wash across the cut.', category: 'Light', defaultDuration: 0.7, supportsDirection: false },
  { id: 'whip-pan', name: 'Whip Pan', description: 'Fast horizontal camera whip with directional motion blur.', category: 'Cinematic', defaultDuration: 0.45, supportsDirection: true },
  { id: 'mask-reveal', name: 'Mask Reveal', description: 'Expanding diamond/iris geometric mask transition.', category: 'Mask', defaultDuration: 0.6, supportsDirection: false },
  { id: 'circular-wipe', name: 'Circular Wipe', description: 'Classic iris circle expansion reveal.', category: 'Wipe', defaultDuration: 0.6, supportsDirection: false },
  { id: 'pixel-transition', name: 'Pixel Transition', description: 'Pixelates into coarse blocks at midpoint then sharpens.', category: 'Distortion', defaultDuration: 0.55, supportsDirection: false },
  { id: 'mosaic-transition', name: 'Mosaic Transition', description: 'Grid tile reveal dissolve.', category: 'Retro', defaultDuration: 0.6, supportsDirection: false },
  { id: '3d-cube-turn', name: '3D Perspective Turn', description: 'Foreshortened 3D card turn transition.', category: '3D', defaultDuration: 0.65, supportsDirection: true },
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
    case 'mask-reveal': {
      ctx.beginPath();
      const maxR = Math.hypot(canvasW / 2, canvasH / 2) * 1.05;
      if (transition.transitionId === 'circular-wipe') {
        ctx.arc(canvasW / 2, canvasH / 2, maxR * t, 0, Math.PI * 2);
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
    case 'light-leak-transition': {
      ctx.globalAlpha *= t;
      ctx.drawImage(sourceCanvas, 0, 0);
      const leak = Math.sin(t * Math.PI) * 0.85;
      if (leak > 0.02) {
        const g = ctx.createRadialGradient(canvasW * (1 - t), canvasH * 0.4, 4, canvasW * 0.5, canvasH * 0.5, canvasW * 0.8);
        g.addColorStop(0, `rgba(255,220,140,${leak.toFixed(2)})`);
        g.addColorStop(0.5, `rgba(249,115,22,${(leak * 0.6).toFixed(2)})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalCompositeOperation = 'screen';
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, canvasW, canvasH);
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
