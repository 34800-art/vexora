import { Clip, MotionTrackPoint, MotionTrackSample } from '../types/vexora';
import { clamp } from '../utils/math';

/**
 * Genuine Sum-of-Absolute-Differences (SAD) block-matching planar point tracker.
 * Samples frames from a loaded HTMLVideoElement across the clip duration and tracks
 * the closest-matching pixel patch around the user's selected tracking point.
 */
export async function trackVideoPoint(
  video: HTMLVideoElement,
  clip: Clip,
  point: MotionTrackPoint,
  projectW: number,
  projectH: number,
  onProgress?: (pct: number) => void
): Promise<{ samples: MotionTrackSample[]; status: 'completed' | 'error'; message: string }> {
  if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
    return {
      samples: [],
      status: 'error',
      message: 'Video source is not ready or has no readable pixel frames.',
    };
  }

  const w = 240;
  const h = Math.max(135, Math.round((w * video.videoHeight) / Math.max(1, video.videoWidth)));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return { samples: [], status: 'error', message: 'Canvas 2D context unavailable for tracking.' };
  }

  const fps = 10; // sample 10 tracking points per second
  const totalSteps = Math.max(2, Math.min(120, Math.ceil(clip.duration * fps)));
  const patchHalf = clamp(Math.round(point.patchSize / 2), 4, 14);
  const searchRad = clamp(Math.round(point.searchRadius), 8, 36);

  const seekTo = (t: number) =>
    new Promise<void>((resolve) => {
      const target = clamp(t, 0, Math.max(0.01, video.duration - 0.02));
      if (Math.abs(video.currentTime - target) < 0.01) {
        resolve();
        return;
      }
      const onSeeked = () => {
        video.removeEventListener('seeked', onSeeked);
        resolve();
      };
      video.addEventListener('seeked', onSeeked);
      video.currentTime = target;
    });

  let curX = Math.round(clamp(point.x, 0.05, 0.95) * w);
  let curY = Math.round(clamp(point.y, 0.05, 0.95) * h);
  let template: Uint8ClampedArray | null = null;
  const samples: MotionTrackSample[] = [];

  for (let i = 0; i <= totalSteps; i++) {
    const localTime = (i / totalSteps) * clip.duration;
    const srcTime = clip.sourceStart + localTime * (clip.speed || 1);
    await seekTo(srcTime);
    ctx.drawImage(video, 0, 0, w, h);
    const frame = ctx.getImageData(0, 0, w, h).data;

    if (!template) {
      // Extract initial reference patch
      const patchSide = patchHalf * 2 + 1;
      template = new Uint8ClampedArray(patchSide * patchSide * 3);
      let idx = 0;
      for (let py = -patchHalf; py <= patchHalf; py++) {
        for (let px = -patchHalf; px <= patchHalf; px++) {
          const sx = clamp(curX + px, 0, w - 1);
          const sy = clamp(curY + py, 0, h - 1);
          const fi = (sy * w + sx) * 4;
          template[idx++] = frame[fi];
          template[idx++] = frame[fi + 1];
          template[idx++] = frame[fi + 2];
        }
      }
      samples.push({
        time: localTime,
        x: (curX / w - 0.5) * projectW,
        y: (curY / h - 0.5) * projectH,
        confidence: 1,
      });
    } else {
      // Search best matching neighborhood via SAD
      let bestSad = Infinity;
      let bestX = curX;
      let bestY = curY;

      for (let dy = -searchRad; dy <= searchRad; dy += 2) {
        for (let dx = -searchRad; dx <= searchRad; dx += 2) {
          const cx = curX + dx;
          const cy = curY + dy;
          if (cx < patchHalf || cx >= w - patchHalf || cy < patchHalf || cy >= h - patchHalf) continue;
          let sad = 0;
          let tidx = 0;
          for (let py = -patchHalf; py <= patchHalf; py += 2) {
            for (let px = -patchHalf; px <= patchHalf; px += 2) {
              const fi = ((cy + py) * w + (cx + px)) * 4;
              const ti = ((py + patchHalf) * (patchHalf * 2 + 1) + (px + patchHalf)) * 3;
              sad += Math.abs(frame[fi] - template[ti]) +
                     Math.abs(frame[fi + 1] - template[ti + 1]) +
                     Math.abs(frame[fi + 2] - template[ti + 2]);
              tidx++;
            }
          }
          if (sad < bestSad) {
            bestSad = sad;
            bestX = cx;
            bestY = cy;
          }
        }
      }

      curX = bestX;
      curY = bestY;
      const patchPixels = Math.pow(Math.ceil((patchHalf * 2 + 1) / 2), 2);
      const meanError = bestSad / Math.max(1, patchPixels * 3 * 255);
      const confidence = clamp(1 - meanError * 3.5, 0, 1);

      samples.push({
        time: localTime,
        x: (curX / w - 0.5) * projectW,
        y: (curY / h - 0.5) * projectH,
        confidence,
      });
    }

    onProgress?.(Math.round(((i + 1) / (totalSteps + 1)) * 100));
  }

  return {
    samples,
    status: 'completed',
    message: `Tracked ${samples.length} keyframes via block-matching SAD optical patch tracking.`,
  };
}
