import { decodeAudioBlob, extractWaveformPeaks } from './audioEngine';
import { loadMediaBlob, saveMediaBlob } from '../storage/indexedDb';
import { MediaAsset, MediaKind } from '../types/vexora';
import { generateId, parseCubeLut } from '../utils/math';

const objectUrlCache = new Map<string, string>();
const videoElementCache = new Map<string, HTMLVideoElement>();
const imageElementCache = new Map<string, HTMLImageElement>();

export function getMediaObjectUrl(mediaId: string): string | undefined {
  return objectUrlCache.get(mediaId);
}

export function getVideoElement(mediaId: string): HTMLVideoElement | undefined {
  return videoElementCache.get(mediaId);
}

export function getImageElement(mediaId: string): HTMLImageElement | undefined {
  return imageElementCache.get(mediaId);
}

export async function ensureMediaLoaded(mediaId: string, kind: MediaKind): Promise<void> {
  if (kind === 'video' && videoElementCache.has(mediaId)) return;
  if (kind === 'image' && imageElementCache.has(mediaId)) return;

  const blob = await loadMediaBlob(mediaId);
  if (!blob) return;

  if (kind === 'audio' || kind === 'video') {
    await decodeAudioBlob(mediaId, blob).catch(() => null);
  }

  let url = objectUrlCache.get(mediaId);
  if (!url) {
    url = URL.createObjectURL(blob);
    objectUrlCache.set(mediaId, url);
  }

  if (kind === 'image') {
    await new Promise<void>((resolve) => {
      const img = new Image();
      img.onload = () => {
        imageElementCache.set(mediaId, img);
        resolve();
      };
      img.onerror = () => resolve();
      img.src = url!;
    });
  } else if (kind === 'video') {
    await new Promise<void>((resolve) => {
      const vid = document.createElement('video');
      vid.preload = 'auto';
      vid.muted = true; // Audio is handled by Web Audio API mixer
      vid.playsInline = true;
      vid.crossOrigin = 'anonymous';
      vid.onloadeddata = () => {
        videoElementCache.set(mediaId, vid);
        resolve();
      };
      vid.onerror = () => resolve();
      vid.src = url!;
    });
  }
}

export function releaseMediaFromMemory(mediaId: string): void {
  const url = objectUrlCache.get(mediaId);
  if (url) {
    URL.revokeObjectURL(url);
    objectUrlCache.delete(mediaId);
  }
  const vid = videoElementCache.get(mediaId);
  if (vid) {
    vid.pause();
    vid.removeAttribute('src');
    vid.load();
    videoElementCache.delete(mediaId);
  }
  imageElementCache.delete(mediaId);
}

function classifyFileKind(file: File): MediaKind | null {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const mime = file.type.toLowerCase();

  if (mime.startsWith('video/') || ['mp4', 'mov', 'webm', 'mkv', 'm4v', 'avi'].includes(ext)) {
    return 'video';
  }
  if (mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(ext)) {
    return 'image';
  }
  if (mime.startsWith('audio/') || ['mp3', 'wav', 'aac', 'm4a', 'ogg', 'flac'].includes(ext)) {
    return 'audio';
  }
  if (['ttf', 'otf', 'woff', 'woff2'].includes(ext)) {
    return 'font';
  }
  if (ext === 'cube') {
    return 'lut';
  }
  return null;
}

function makeAudioThumbnail(peaks: number[]): string {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, c.width, c.height);
  const grad = ctx.createLinearGradient(0, 0, c.width, 0);
  grad.addColorStop(0, '#8b5cf6');
  grad.addColorStop(1, '#3b82f6');
  ctx.fillStyle = grad;
  const barW = c.width / Math.max(1, peaks.length);
  peaks.forEach((p, idx) => {
    const bh = Math.max(4, p * (c.height * 0.72));
    ctx.fillRect(idx * barW, (c.height - bh) / 2, Math.max(1, barW - 0.5), bh);
  });
  return c.toDataURL('image/png');
}

function makeFallbackThumbnail(label: string, color = '#7c3aed'): string {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#111118';
  ctx.fillRect(0, 0, 160, 96);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 160, 6);
  ctx.fillStyle = '#e5e7eb';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText(label.slice(0, 18), 12, 52);
  return c.toDataURL('image/png');
}

export interface ImportResult {
  asset?: MediaAsset;
  fontFamily?: string;
  error?: string;
}

export async function importMediaFile(file: File): Promise<ImportResult> {
  if (!file || file.size === 0) {
    return { error: `File "${file?.name || 'unknown'}" is empty or unreadable.` };
  }

  const kind = classifyFileKind(file);
  if (!kind) {
    return {
      error: `Unsupported file format "${file.name}". Supported: MP4, MOV, WebM, MKV, PNG, JPG, WebP, GIF, SVG, MP3, WAV, AAC, M4A, OGG, TTF/OTF/WOFF, and .CUBE LUTs.`,
    };
  }

  const id = generateId('med');

  if (kind === 'font') {
    try {
      const fontName = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9 _-]/g, '') || `CustomFont_${id}`;
      const buf = await file.arrayBuffer();
      const face = new FontFace(fontName, buf);
      await face.load();
      document.fonts.add(face);
      await saveMediaBlob(id, file);
      return {
        fontFamily: fontName,
        asset: {
          id,
          name: file.name,
          kind: 'font',
          mimeType: file.type || 'font/ttf',
          size: file.size,
          duration: 0,
          width: 0,
          height: 0,
          thumbnailUrl: makeFallbackThumbnail(`Aa ${fontName}`, '#3b82f6'),
          createdAt: Date.now(),
        },
      };
    } catch {
      return { error: `Could not load font "${file.name}". Ensure it is a valid TTF, OTF, or WOFF file.` };
    }
  }

  if (kind === 'lut') {
    try {
      const text = await file.text();
      const lutData = parseCubeLut(text, file.name);
      if (!lutData) {
        return { error: `Invalid .cube LUT file "${file.name}". Could not find LUT_3D_SIZE or RGB table.` };
      }
      await saveMediaBlob(id, file);
      return {
        asset: {
          id,
          name: file.name,
          kind: 'lut',
          mimeType: 'text/plain',
          size: file.size,
          duration: 0,
          width: lutData.size,
          height: lutData.size,
          thumbnailUrl: makeFallbackThumbnail(`LUT ${lutData.size}³`, '#a855f7'),
          createdAt: Date.now(),
          lutData,
        },
      };
    } catch {
      return { error: `Failed to read LUT file "${file.name}".` };
    }
  }

  const url = URL.createObjectURL(file);
  objectUrlCache.set(id, url);

  if (kind === 'image') {
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image decode failed'));
        el.src = url;
      });
      imageElementCache.set(id, img);
      const tc = document.createElement('canvas');
      tc.width = 160;
      tc.height = 96;
      const tctx = tc.getContext('2d')!;
      tctx.fillStyle = '#09090d';
      tctx.fillRect(0, 0, 160, 96);
      const ratio = Math.min(160 / Math.max(1, img.naturalWidth), 96 / Math.max(1, img.naturalHeight));
      const dw = img.naturalWidth * ratio;
      const dh = img.naturalHeight * ratio;
      tctx.drawImage(img, (160 - dw) / 2, (96 - dh) / 2, dw, dh);
      await saveMediaBlob(id, file);
      return {
        asset: {
          id,
          name: file.name,
          kind: 'image',
          mimeType: file.type || 'image/png',
          size: file.size,
          duration: 5,
          width: img.naturalWidth || 1920,
          height: img.naturalHeight || 1080,
          thumbnailUrl: tc.toDataURL('image/jpeg', 0.8),
          createdAt: Date.now(),
        },
      };
    } catch {
      releaseMediaFromMemory(id);
      return { error: `Unable to decode image "${file.name}". The file may be corrupted.` };
    }
  }

  if (kind === 'audio') {
    try {
      const audioBuf = await decodeAudioBlob(id, file);
      if (!audioBuf) {
        releaseMediaFromMemory(id);
        return { error: `Browser could not decode audio file "${file.name}".` };
      }
      const peaks = extractWaveformPeaks(audioBuf, 140);
      await saveMediaBlob(id, file);
      return {
        asset: {
          id,
          name: file.name,
          kind: 'audio',
          mimeType: file.type || 'audio/mpeg',
          size: file.size,
          duration: Math.max(0.5, audioBuf.duration),
          width: 0,
          height: 0,
          hasAudio: true,
          audioChannels: audioBuf.numberOfChannels,
          sampleRate: audioBuf.sampleRate,
          waveform: peaks,
          thumbnailUrl: makeAudioThumbnail(peaks),
          createdAt: Date.now(),
        },
      };
    } catch {
      releaseMediaFromMemory(id);
      return { error: `Failed to import audio "${file.name}".` };
    }
  }

  // Video
  try {
    const vid = await new Promise<HTMLVideoElement>((resolve, reject) => {
      const el = document.createElement('video');
      el.preload = 'auto';
      el.muted = true;
      el.playsInline = true;
      el.onloadeddata = () => resolve(el);
      el.onerror = () => reject(new Error('Unsupported video codec or corrupted file'));
      el.src = url;
    });

    videoElementCache.set(id, vid);
    const dur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 5;
    const vw = vid.videoWidth || 1920;
    const vh = vid.videoHeight || 1080;

    // Seek briefly to grab non-black frame thumbnail
    await new Promise<void>((res) => {
      const target = Math.min(dur * 0.2, 0.5);
      if (target <= 0.01) { res(); return; }
      const onSeek = () => { vid.removeEventListener('seeked', onSeek); res(); };
      vid.addEventListener('seeked', onSeek);
      vid.currentTime = target;
      setTimeout(res, 350);
    });

    const tc = document.createElement('canvas');
    tc.width = 160;
    tc.height = 96;
    const tctx = tc.getContext('2d')!;
    tctx.fillStyle = '#09090d';
    tctx.fillRect(0, 0, 160, 96);
    const ratio = Math.min(160 / Math.max(1, vw), 96 / Math.max(1, vh));
    const dw = vw * ratio;
    const dh = vh * ratio;
    tctx.drawImage(vid, (160 - dw) / 2, (96 - dh) / 2, dw, dh);

    // Attempt audio decode for waveform (non-fatal if video has no audio track)
    const audioBuf = await decodeAudioBlob(id, file).catch(() => null);
    const peaks = audioBuf ? extractWaveformPeaks(audioBuf, 140) : undefined;

    await saveMediaBlob(id, file);

    return {
      asset: {
        id,
        name: file.name,
        kind: 'video',
        mimeType: file.type || 'video/mp4',
        size: file.size,
        duration: dur,
        width: vw,
        height: vh,
        hasAudio: Boolean(audioBuf),
        audioChannels: audioBuf?.numberOfChannels,
        sampleRate: audioBuf?.sampleRate,
        waveform: peaks,
        thumbnailUrl: tc.toDataURL('image/jpeg', 0.8),
        createdAt: Date.now(),
      },
    };
  } catch {
    releaseMediaFromMemory(id);
    return {
      error: `Could not open video "${file.name}". Your browser may not support this container/codec (e.g. MKV/HEVC) or the file is corrupted.`,
    };
  }
}
