import JSZip from 'jszip';
import { EFFECT_CATALOG } from '../effects/effectRegistry';
import { decodeAudioBlob, extractWaveformPeaks } from '../engine/audioEngine';
import {
  AECompatibilityReport,
  EffectInstance,
  ImportedAssetItem,
  ImportedAssetKind,
  ImportedPackRecord,
  ImportFolderId,
  Lut3D,
  MediaAsset,
} from '../types/vexora';
import { generateId, parseCubeLut } from '../utils/math';
import {
  listImportedAssetsFromDb,
  loadMediaBlob,
  saveImportedAssetToDb,
  saveImportedPackToDb,
  saveMediaBlob,
} from './indexedDb';

const MAX_ARCHIVE_BYTES = 250 * 1024 * 1024;
const MAX_ARCHIVE_ENTRIES = 500;

const BLOCKED_SCRIPT_EXTS = new Set([
  'exe',
  'bat',
  'sh',
  'cmd',
  'msi',
  'dll',
  'vbs',
  'ps1',
  'aex',
  'jsx',
  'jsxbin',
  'js',
  'mjs',
  'cjs',
  'ts',
  'py',
  'app',
  'dmg',
]);

const AE_PROJECT_EXTS = new Set(['aep', 'aet', 'ffx']);
const VIDEO_EXTS = new Set(['mp4', 'mov', 'webm', 'mkv', 'm4v', 'avi']);
const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg']);
const AUDIO_EXTS = new Set(['mp3', 'wav', 'aac', 'm4a', 'ogg', 'flac']);
const FONT_EXTS = new Set(['ttf', 'otf', 'woff', 'woff2']);

const VALID_EFFECT_IDS = new Set(EFFECT_CATALOG.map((d) => d.id));
const loadedFontKeys = new Set<string>();

function sanitizeEntryPath(rawPath: string): string {
  const normalized = rawPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (normalized.includes('..') || normalized.includes('\0')) {
    return '';
  }
  return normalized;
}

function getExtension(filename: string): string {
  const base = filename.split('/').pop() || filename;
  const idx = base.lastIndexOf('.');
  return idx >= 0 ? base.slice(idx + 1).toLowerCase() : '';
}

function getBaseName(pathStr: string): string {
  return pathStr.split('/').pop() || pathStr;
}

function makeBadgeThumbnail(title: string, subtitle: string, accent = '#8b5cf6'): string {
  if (typeof document === 'undefined') return '';
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 96;
  const ctx = c.getContext('2d');
  if (!ctx) return '';
  ctx.fillStyle = '#0d0d14';
  ctx.fillRect(0, 0, 160, 96);
  const grad = ctx.createLinearGradient(0, 0, 160, 96);
  grad.addColorStop(0, `${accent}33`);
  grad.addColorStop(1, '#0d0d14');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 160, 96);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 160, 4);
  ctx.fillStyle = '#f4f4f5';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText(title.slice(0, 18), 10, 44);
  ctx.fillStyle = '#a1a1aa';
  ctx.font = '10px sans-serif';
  ctx.fillText(subtitle.slice(0, 24), 10, 66);
  return c.toDataURL('image/png');
}

function makeWaveformThumb(peaks: number[]): string {
  if (typeof document === 'undefined') return '';
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 96;
  const ctx = c.getContext('2d');
  if (!ctx) return '';
  ctx.fillStyle = '#0d111a';
  ctx.fillRect(0, 0, 160, 96);
  ctx.fillStyle = '#38bdf8';
  const barW = 160 / Math.max(1, peaks.length);
  peaks.forEach((p, idx) => {
    const h = Math.max(4, p * 68);
    ctx.fillRect(idx * barW, (96 - h) / 2, Math.max(1, barW - 0.5), h);
  });
  return c.toDataURL('image/png');
}

async function createImageThumbFromBlob(blob: Blob): Promise<{ thumbnailUrl: string; width: number; height: number }> {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) {
    return { thumbnailUrl: '', width: 1920, height: 1080 };
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image load error'));
      el.src = url;
    });
    const w = img.naturalWidth || 1920;
    const h = img.naturalHeight || 1080;
    const c = document.createElement('canvas');
    c.width = 160;
    c.height = 96;
    const ctx = c.getContext('2d');
    if (!ctx) return { thumbnailUrl: '', width: w, height: h };
    ctx.fillStyle = '#09090d';
    ctx.fillRect(0, 0, 160, 96);
    const ratio = Math.min(160 / Math.max(1, w), 96 / Math.max(1, h));
    const dw = w * ratio;
    const dh = h * ratio;
    ctx.drawImage(img, (160 - dw) / 2, (96 - dh) / 2, dw, dh);
    return { thumbnailUrl: c.toDataURL('image/jpeg', 0.8), width: w, height: h };
  } catch {
    return { thumbnailUrl: makeBadgeThumbnail('Image', 'Asset', '#6366f1'), width: 1920, height: 1080 };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function buildShakeEffectInstances(
  presetName: string,
  hints?: Record<string, number>
): Omit<EffectInstance, 'id'>[] {
  const lower = presetName.toLowerCase();
  const strength = Math.min(100, Math.max(12, hints?.intensity ?? (lower.includes('hard') || lower.includes('heavy') || lower.includes('impact') ? 68 : 40)));
  const speed = Math.min(4, Math.max(0.4, hints?.speed ?? (lower.includes('slow') ? 0.75 : 1.35)));
  const results: Omit<EffectInstance, 'id'>[] = [];

  if (lower.includes('impact') || lower.includes('hit') || lower.includes('punch')) {
    results.push({
      effectId: 'impact-shake',
      name: 'Impact Shake',
      enabled: true,
      params: { force: strength, decay: 65, rotationKick: 4 },
    });
  } else if (lower.includes('handheld') || lower.includes('smooth')) {
    results.push({
      effectId: 'handheld-shake',
      name: 'Handheld Shake',
      enabled: true,
      params: { swayAmount: Math.round(strength * 0.45), frequency: speed * 2.2, rotation: 2.2, seed: 12 },
    });
  } else if (lower.includes('rot') || lower.includes('spin') || lower.includes('tilt')) {
    results.push({
      effectId: 'rotation-shake',
      name: 'Rotation Shake',
      enabled: true,
      params: { angle: Math.round(strength * 0.14), frequency: 10 * speed, damping: 15 },
    });
  } else {
    results.push({
      effectId: 'camera-shake',
      name: 'Camera Shake',
      enabled: true,
      params: {
        intensity: strength,
        speed,
        frequency: lower.includes('fast') || lower.includes('twitch') ? 18 : 13,
        horizontal: Math.round(strength * 0.65),
        vertical: Math.round(strength * 0.48),
        rotation: 3.2,
        zoomAmount: 6,
        randomness: 68,
        damping: 12,
        seed: 42,
      },
    });
  }

  if (lower.includes('rgb') || lower.includes('twitch') || lower.includes('chroma')) {
    results.push({
      effectId: 'rgb-split',
      name: 'RGB Split',
      enabled: true,
      params: { amount: 9, angle: 12, edgeOnly: false, blendStrength: 90 },
    });
  }
  if (lower.includes('blur') || lower.includes('motion')) {
    results.push({
      effectId: 'motion-blur',
      name: 'Motion Blur',
      enabled: true,
      params: { blurAmount: 14, shutterAngle: 180, direction: 0, samples: 8, intensity: 85 },
    });
  }
  if (lower.includes('zoom') || lower.includes('pulse')) {
    results.push({
      effectId: 'zoom-shake',
      name: 'Zoom Shake',
      enabled: true,
      params: { amount: 14, frequency: 10, seed: 9 },
    });
  }

  return results;
}

function classifyFolderAndKind(
  pathStr: string,
  ext: string,
  forcedFolder?: ImportFolderId
): { folder: ImportFolderId; kind: ImportedAssetKind } {
  const lower = pathStr.toLowerCase();

  if (forcedFolder) {
    const kindMap: Record<ImportFolderId, ImportedAssetKind> = {
      SHAKES: 'shake',
      PRESETS: 'preset',
      LUTS: 'lut',
      OVERLAYS: 'overlay',
      TRANSITIONS: 'transition',
      TEXTURES: 'texture',
      AUDIO: 'audio',
      FONTS: 'font',
      ASSETS: VIDEO_EXTS.has(ext) ? 'video' : IMAGE_EXTS.has(ext) ? 'image' : 'other',
    };
    return { folder: forcedFolder, kind: kindMap[forcedFolder] };
  }

  if (ext === 'cube') return { folder: 'LUTS', kind: 'lut' };
  if (FONT_EXTS.has(ext)) return { folder: 'FONTS', kind: 'font' };
  if (AUDIO_EXTS.has(ext)) return { folder: 'AUDIO', kind: 'audio' };

  const looksShake =
    lower.includes('/shakes/') ||
    lower.includes('shake') ||
    lower.includes('wiggle') ||
    lower.includes('twitch') ||
    lower.includes('earthquake') ||
    lower.includes('handheld') ||
    lower.includes('impact-hit');

  const looksTransition =
    lower.includes('/transitions/') ||
    lower.includes('transition') ||
    lower.includes('whip') ||
    lower.includes('wipe');

  const looksOverlay =
    lower.includes('/overlays/') ||
    lower.includes('/flares/') ||
    lower.includes('/particles/') ||
    lower.includes('/light') ||
    lower.includes('overlay') ||
    lower.includes('flare') ||
    lower.includes('leak') ||
    lower.includes('bokeh') ||
    lower.includes('dust') ||
    lower.includes('scratch') ||
    lower.includes('vhs') ||
    lower.includes('spark') ||
    lower.includes('smoke') ||
    lower.includes('matte');

  const looksTexture =
    lower.includes('/textures/') ||
    lower.includes('/grunge/') ||
    lower.includes('/paper/') ||
    lower.includes('texture') ||
    lower.includes('grunge') ||
    lower.includes('paper') ||
    lower.includes('concrete') ||
    lower.includes('grain') ||
    lower.includes('noise');

  if (ext === 'json' || ext === 'vexpreset') {
    if (looksShake) return { folder: 'SHAKES', kind: 'shake' };
    if (looksTransition) return { folder: 'TRANSITIONS', kind: 'transition' };
    return { folder: 'PRESETS', kind: 'preset' };
  }

  if (looksOverlay && (VIDEO_EXTS.has(ext) || IMAGE_EXTS.has(ext))) {
    return { folder: 'OVERLAYS', kind: 'overlay' };
  }
  if (looksTexture && IMAGE_EXTS.has(ext)) {
    return { folder: 'TEXTURES', kind: 'texture' };
  }
  if (looksTransition && (VIDEO_EXTS.has(ext) || IMAGE_EXTS.has(ext))) {
    return { folder: 'TRANSITIONS', kind: 'transition' };
  }
  if (VIDEO_EXTS.has(ext)) return { folder: 'ASSETS', kind: 'video' };
  if (IMAGE_EXTS.has(ext)) return { folder: 'ASSETS', kind: 'image' };
  return { folder: 'ASSETS', kind: 'other' };
}

function validatePresetJson(rawText: string, fileName: string): {
  effects: Omit<EffectInstance, 'id'>[];
  isShake: boolean;
  description?: string;
} | null {
  try {
    const parsed = JSON.parse(rawText);
    const items: unknown[] = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.effects)
        ? parsed.effects
        : parsed?.effectId
          ? [parsed]
          : [];

    const validEffects: Omit<EffectInstance, 'id'>[] = [];
    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const effectId = typeof obj.effectId === 'string' ? obj.effectId : '';
      if (!VALID_EFFECT_IDS.has(effectId)) continue;
      const def = EFFECT_CATALOG.find((d) => d.id === effectId)!;
      const rawParams = obj.params && typeof obj.params === 'object' ? (obj.params as Record<string, unknown>) : {};
      const cleanParams: Record<string, number | boolean | string> = {};
      for (const paramDef of def.params) {
        const val = rawParams[paramDef.key];
        if (typeof val === 'number' && Number.isFinite(val)) {
          cleanParams[paramDef.key] = val;
        } else if (typeof val === 'boolean' || typeof val === 'string') {
          cleanParams[paramDef.key] = val;
        } else {
          cleanParams[paramDef.key] = paramDef.defaultValue;
        }
      }
      validEffects.push({
        effectId,
        name: typeof obj.name === 'string' ? obj.name.slice(0, 48) : def.name,
        enabled: obj.enabled !== false,
        params: cleanParams,
      });
    }

    if (validEffects.length > 0) {
      const hasShake =
        validEffects.some((e) => e.effectId.includes('shake') || e.effectId.includes('wiggle') || e.effectId.includes('bounce')) ||
        fileName.toLowerCase().includes('shake');
      return {
        effects: validEffects,
        isShake: hasShake,
        description: typeof parsed?.description === 'string' ? parsed.description.slice(0, 160) : undefined,
      };
    }

    // Check if declarative shake preset schema { intensity, frequency, speed }
    if (
      parsed &&
      typeof parsed === 'object' &&
      (fileName.toLowerCase().includes('shake') || String(parsed.type || '').toLowerCase() === 'shake')
    ) {
      return {
        effects: buildShakeEffectInstances(fileName, {
          intensity: Number(parsed.intensity ?? 42),
          speed: Number(parsed.speed ?? 1.2),
        }),
        isShake: true,
        description: 'Imported shake preset mapped to VEXORA camera shake stack.',
      };
    }
    return null;
  } catch {
    return null;
  }
}

function analyzeFfxBinarySafely(bytes: Uint8Array, fileName: string): Omit<EffectInstance, 'id'>[] | null {
  // Read printable ASCII tokens safely without executing any scripts or binary blobs
  const limit = Math.min(bytes.length, 64 * 1024);
  let text = '';
  for (let i = 0; i < limit; i++) {
    const c = bytes[i];
    if (c >= 32 && c <= 126) text += String.fromCharCode(c);
    else text += ' ';
  }
  const lower = `${fileName} ${text}`.toLowerCase();
  if (lower.includes('shake') || lower.includes('wiggle') || lower.includes('twitch')) {
    return buildShakeEffectInstances(fileName);
  }
  if (lower.includes('gaussian') || lower.includes('blur')) {
    return [{ effectId: 'gaussian-blur', name: 'Gaussian Blur', enabled: true, params: { blurAmount: 16, horizontal: 100, vertical: 100, quality: 'high', repeatEdgePixels: true } }];
  }
  if (lower.includes('glow')) {
    return [{ effectId: 'glow', name: 'Glow', enabled: true, params: { threshold: 60, radius: 24, intensity: 85, color: '#ffffff', blendMode: 'screen' } }];
  }
  if (lower.includes('rgb') || lower.includes('chromatic')) {
    return [{ effectId: 'rgb-split', name: 'RGB Split', enabled: true, params: { amount: 12, angle: 0, edgeOnly: false, blendStrength: 90 } }];
  }
  return null;
}

export async function registerImportedFontAsset(asset: ImportedAssetItem, blob?: Blob | null): Promise<string | null> {
  if (asset.assetKind !== 'font' || !asset.fontFamily) return null;
  if (loadedFontKeys.has(asset.fontFamily)) return asset.fontFamily;
  if (typeof FontFace === 'undefined' || typeof document === 'undefined') return asset.fontFamily;
  try {
    const resolvedBlob = blob || (asset.blobKey ? await loadMediaBlob(asset.blobKey) : null);
    if (!resolvedBlob) return null;
    const buf = await resolvedBlob.arrayBuffer();
    const face = new FontFace(asset.fontFamily, buf);
    await face.load();
    document.fonts.add(face);
    loadedFontKeys.add(asset.fontFamily);
    return asset.fontFamily;
  } catch {
    return null;
  }
}

export async function loadAllImportedFonts(): Promise<string[]> {
  const assets = await listImportedAssetsFromDb();
  const loaded: string[] = [];
  for (const a of assets) {
    if (a.assetKind === 'font') {
      const fam = await registerImportedFontAsset(a);
      if (fam) loaded.push(fam);
    }
  }
  return loaded;
}

export interface PackImportOutcome {
  pack: ImportedPackRecord;
  assets: ImportedAssetItem[];
  warnings: string[];
  error?: string;
}

export async function importZipArchive(
  file: File,
  mode: 'zip' | 'after-effects-pack' = 'zip'
): Promise<PackImportOutcome> {
  const emptyPack: ImportedPackRecord = {
    id: generateId('pack'),
    name: file.name.replace(/\.zip$/i, '') || 'Imported Pack',
    sourceType: mode === 'after-effects-pack' ? 'after-effects-pack' : 'zip',
    importedAt: Date.now(),
    assetCount: 0,
    categories: [],
  };

  if (!file || file.size === 0) {
    return { pack: emptyPack, assets: [], warnings: [], error: 'Selected archive file is empty or unreadable.' };
  }
  if (file.size > MAX_ARCHIVE_BYTES) {
    return {
      pack: emptyPack,
      assets: [],
      warnings: [],
      error: 'Archive exceeds 250 MB safety limit. Split large media packs before importing.',
    };
  }

  let zip: JSZip;
  try {
    const buf = await file.arrayBuffer();
    zip = await JSZip.loadAsync(buf);
  } catch {
    return {
      pack: emptyPack,
      assets: [],
      warnings: [],
      error: `Could not read ZIP archive "${file.name}". Ensure it is a valid uncompressed or Deflate .zip package.`,
    };
  }

  const allEntries = Object.values(zip.files).filter((entry) => !entry.dir);
  if (allEntries.length > MAX_ARCHIVE_ENTRIES) {
    return {
      pack: emptyPack,
      assets: [],
      warnings: [`Archive contains ${allEntries.length} entries; capped to first ${MAX_ARCHIVE_ENTRIES} items for stability.`],
    };
  }

  const packId = emptyPack.id;
  const assets: ImportedAssetItem[] = [];
  const warnings: string[] = [];
  const detectedAeFiles: string[] = [];
  const blockedScripts: string[] = [];
  let skippedCount = 0;

  for (const entry of allEntries.slice(0, MAX_ARCHIVE_ENTRIES)) {
    const cleanPath = sanitizeEntryPath(entry.name);
    if (!cleanPath || cleanPath.startsWith('__MACOSX/')) continue;
    const baseName = getBaseName(cleanPath);
    if (!baseName || baseName.startsWith('.')) continue;

    const ext = getExtension(baseName);

    // Block unsafe script / binary executables strictly
    if (BLOCKED_SCRIPT_EXTS.has(ext)) {
      blockedScripts.push(cleanPath);
      skippedCount++;
      continue;
    }

    // Handle After Effects project / preset binaries honestly
    if (AE_PROJECT_EXTS.has(ext)) {
      detectedAeFiles.push(cleanPath);
      if (ext === 'ffx') {
        try {
          const bytes = await entry.async('uint8array');
          const mapped = analyzeFfxBinarySafely(bytes, baseName);
          if (mapped && mapped.length > 0) {
            const isShake = mapped.some((e) => e.effectId.includes('shake'));
            const item: ImportedAssetItem = {
              id: generateId('imp'),
              packId,
              name: baseName.replace(/\.ffx$/i, ''),
              folder: isShake ? 'SHAKES' : 'PRESETS',
              assetKind: isShake ? 'shake' : 'preset',
              mimeType: 'application/json',
              size: bytes.byteLength,
              ext: 'ffx',
              presetEffects: mapped,
              thumbnailUrl: makeBadgeThumbnail(baseName.replace(/\.ffx$/i, ''), 'Converted AE Preset', isShake ? '#f43f5e' : '#8b5cf6'),
              description: `Safe VEXORA recreation derived from AE preset tag "${baseName}" (${mapped.map((m) => m.name).join(', ')}).`,
              createdAt: Date.now(),
            };
            await saveImportedAssetToDb(item);
            assets.push(item);
            continue;
          }
        } catch {
          // Ignore malformed FFX
        }
      }
      skippedCount++;
      continue;
    }

    const { folder, kind } = classifyFolderAndKind(cleanPath, ext);
    const bytes = await entry.async('uint8array');
    if (bytes.byteLength === 0) continue;

    // JSON / VEXORA presets & shakes
    if (ext === 'json' || ext === 'vexpreset') {
      const text = new TextDecoder().decode(bytes);
      const parsed = validatePresetJson(text, baseName);
      if (!parsed) {
        skippedCount++;
        continue;
      }
      const itemFolder: ImportFolderId = parsed.isShake ? 'SHAKES' : folder;
      const itemKind: ImportedAssetKind = parsed.isShake ? 'shake' : kind;
      const item: ImportedAssetItem = {
        id: generateId('imp'),
        packId,
        name: baseName.replace(/\.(json|vexpreset)$/i, ''),
        folder: itemFolder,
        assetKind: itemKind,
        mimeType: 'application/json',
        size: bytes.byteLength,
        ext,
        presetEffects: parsed.effects,
        thumbnailUrl: makeBadgeThumbnail(
          baseName.replace(/\.(json|vexpreset)$/i, ''),
          `${parsed.effects.length} FX · ${itemFolder}`,
          itemFolder === 'SHAKES' ? '#ec4899' : '#8b5cf6'
        ),
        description: parsed.description || `${parsed.effects.map((e) => e.name).join(' + ')}`,
        createdAt: Date.now(),
      };
      await saveImportedAssetToDb(item);
      assets.push(item);
      continue;
    }

    // LUT (.cube)
    if (ext === 'cube') {
      const text = new TextDecoder().decode(bytes);
      const lutData: Lut3D | null = parseCubeLut(text, baseName);
      if (!lutData) {
        skippedCount++;
        continue;
      }
      const blobKey = generateId('blob');
      await saveMediaBlob(blobKey, new Blob([new Uint8Array(bytes)], { type: 'text/plain' }));
      const item: ImportedAssetItem = {
        id: generateId('imp'),
        packId,
        name: baseName.replace(/\.cube$/i, ''),
        folder: 'LUTS',
        assetKind: 'lut',
        mimeType: 'text/plain',
        size: bytes.byteLength,
        ext,
        blobKey,
        lutData,
        thumbnailUrl: makeBadgeThumbnail(baseName.replace(/\.cube$/i, ''), `LUT ${lutData.size}³`, '#a855f7'),
        description: `3D Color LUT (${lutData.size}×${lutData.size}×${lutData.size})`,
        createdAt: Date.now(),
      };
      await saveImportedAssetToDb(item);
      assets.push(item);
      continue;
    }

    // Fonts
    if (FONT_EXTS.has(ext)) {
      const fontFamily = baseName.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9 _-]/g, '') || `ImportedFont_${assets.length + 1}`;
      const blobKey = generateId('blob');
      const blob = new Blob([new Uint8Array(bytes)], { type: `font/${ext}` });
      await saveMediaBlob(blobKey, blob);
      const item: ImportedAssetItem = {
        id: generateId('imp'),
        packId,
        name: baseName,
        folder: 'FONTS',
        assetKind: 'font',
        mimeType: `font/${ext}`,
        size: bytes.byteLength,
        ext,
        blobKey,
        fontFamily,
        thumbnailUrl: makeBadgeThumbnail(`Aa ${fontFamily}`, ext.toUpperCase(), '#3b82f6'),
        description: `Custom font family: ${fontFamily}`,
        createdAt: Date.now(),
      };
      await registerImportedFontAsset(item, blob);
      await saveImportedAssetToDb(item);
      assets.push(item);
      continue;
    }

    // Audio
    if (AUDIO_EXTS.has(ext)) {
      const blobKey = generateId('blob');
      const mime = ext === 'wav' ? 'audio/wav' : ext === 'ogg' ? 'audio/ogg' : 'audio/mpeg';
      const blob = new Blob([new Uint8Array(bytes)], { type: mime });
      await saveMediaBlob(blobKey, blob);
      let duration = 4;
      let thumb = makeBadgeThumbnail(baseName, 'AUDIO', '#06b6d4');
      try {
        const buf = await decodeAudioBlob(blobKey, blob);
        if (buf) {
          duration = Math.max(0.5, buf.duration);
          thumb = makeWaveformThumb(extractWaveformPeaks(buf, 80));
        }
      } catch {
        // Fallback badge thumb
      }
      const item: ImportedAssetItem = {
        id: generateId('imp'),
        packId,
        name: baseName,
        folder: 'AUDIO',
        assetKind: 'audio',
        mimeType: mime,
        size: bytes.byteLength,
        ext,
        blobKey,
        duration,
        thumbnailUrl: thumb,
        description: `Audio asset (${duration.toFixed(1)}s)`,
        createdAt: Date.now(),
      };
      await saveImportedAssetToDb(item);
      assets.push(item);
      continue;
    }

    // Images & Overlays & Textures
    if (IMAGE_EXTS.has(ext)) {
      const blobKey = generateId('blob');
      const mime = ext === 'svg' ? 'image/svg+xml' : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : `image/${ext}`;
      const blob = new Blob([new Uint8Array(bytes)], { type: mime });
      await saveMediaBlob(blobKey, blob);
      const { thumbnailUrl, width, height } = await createImageThumbFromBlob(blob);
      const item: ImportedAssetItem = {
        id: generateId('imp'),
        packId,
        name: baseName,
        folder,
        assetKind: kind,
        mimeType: mime,
        size: bytes.byteLength,
        ext,
        blobKey,
        width,
        height,
        duration: 5,
        thumbnailUrl,
        description: `${folder} image (${width}×${height})`,
        createdAt: Date.now(),
      };
      await saveImportedAssetToDb(item);
      assets.push(item);
      continue;
    }

    // Video Overlays / Transitions / Assets
    if (VIDEO_EXTS.has(ext)) {
      const blobKey = generateId('blob');
      const mime = ext === 'mov' ? 'video/quicktime' : ext === 'webm' ? 'video/webm' : 'video/mp4';
      const blob = new Blob([new Uint8Array(bytes)], { type: mime });
      await saveMediaBlob(blobKey, blob);
      const item: ImportedAssetItem = {
        id: generateId('imp'),
        packId,
        name: baseName,
        folder,
        assetKind: kind,
        mimeType: mime,
        size: bytes.byteLength,
        ext,
        blobKey,
        duration: 5,
        width: 1920,
        height: 1080,
        thumbnailUrl: makeBadgeThumbnail(baseName, `${folder} · ${ext.toUpperCase()}`, '#10b981'),
        description: `${folder} video clip`,
        createdAt: Date.now(),
      };
      await saveImportedAssetToDb(item);
      assets.push(item);
      continue;
    }

    skippedCount++;
  }

  const notes: string[] = [];
  if (mode === 'after-effects-pack' || detectedAeFiles.length > 0 || blockedScripts.length > 0) {
    notes.push(
      'After Effects native .aep project graphs and compiled .aex plugins are not executed natively in browser.'
    );
    if (assets.length > 0) {
      notes.push(
        `Compatible assets extracted (${assets.length} items: overlays, LUTs, audio, fonts, textures, and shake/effect presets).`
      );
    }
    if (blockedScripts.length > 0) {
      notes.push(`Blocked ${blockedScripts.length} script/binary executable file(s) for browser security.`);
    }
  }

  const aeReport: AECompatibilityReport | undefined =
    mode === 'after-effects-pack' || detectedAeFiles.length > 0 || blockedScripts.length > 0
      ? {
          detectedAeFiles,
          blockedScripts,
          importedCount: assets.length,
          skippedCount,
          notes,
        }
      : undefined;

  const categories = Array.from(new Set(assets.map((a) => a.folder)));
  const pack: ImportedPackRecord = {
    ...emptyPack,
    assetCount: assets.length,
    categories,
    thumbnailUrl: assets.find((a) => a.thumbnailUrl)?.thumbnailUrl,
    aeReport,
  };

  await saveImportedPackToDb(pack);
  return { pack, assets, warnings };
}

export async function importLoosePackFiles(
  fileList: FileList | File[],
  forcedFolder?: ImportFolderId,
  sourceType: ImportedPackRecord['sourceType'] = 'assets',
  packName?: string
): Promise<PackImportOutcome> {
  const files = Array.from(fileList || []);
  const packId = generateId('pack');
  const title =
    packName ||
    (files.length === 1
      ? files[0].name.replace(/\.[^.]+$/, '')
      : `${forcedFolder || 'Custom'} Pack (${files.length} files)`);

  const assets: ImportedAssetItem[] = [];
  const warnings: string[] = [];
  const blockedScripts: string[] = [];
  const detectedAeFiles: string[] = [];
  let skippedCount = 0;

  for (const file of files) {
    const ext = getExtension(file.name);
    if (BLOCKED_SCRIPT_EXTS.has(ext)) {
      blockedScripts.push(file.name);
      skippedCount++;
      continue;
    }
    if (AE_PROJECT_EXTS.has(ext)) {
      detectedAeFiles.push(file.name);
      if (ext === 'ffx') {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const mapped = analyzeFfxBinarySafely(bytes, file.name);
        if (mapped) {
          const isShake = mapped.some((e) => e.effectId.includes('shake'));
          const item: ImportedAssetItem = {
            id: generateId('imp'),
            packId,
            name: file.name.replace(/\.ffx$/i, ''),
            folder: forcedFolder || (isShake ? 'SHAKES' : 'PRESETS'),
            assetKind: isShake ? 'shake' : 'preset',
            mimeType: 'application/json',
            size: file.size,
            ext: 'ffx',
            presetEffects: mapped,
            thumbnailUrl: makeBadgeThumbnail(file.name, 'AE Preset Mapped', '#ec4899'),
            description: `Mapped VEXORA effect preset (${mapped.map((m) => m.name).join(', ')}).`,
            createdAt: Date.now(),
          };
          await saveImportedAssetToDb(item);
          assets.push(item);
          continue;
        }
      }
      skippedCount++;
      continue;
    }

    if (ext === 'zip') {
      const subOutcome = await importZipArchive(file, sourceType === 'after-effects-pack' ? 'after-effects-pack' : 'zip');
      assets.push(...subOutcome.assets);
      warnings.push(...subOutcome.warnings);
      continue;
    }

    const { folder, kind } = classifyFolderAndKind(file.name, ext, forcedFolder);
    if (ext === 'json' || ext === 'vexpreset') {
      const text = await file.text();
      const parsed = validatePresetJson(text, file.name);
      if (!parsed) {
        warnings.push(`Skipped "${file.name}": unrecognized preset format.`);
        skippedCount++;
        continue;
      }
      const resolvedFolder: ImportFolderId = forcedFolder || (parsed.isShake ? 'SHAKES' : folder);
      const item: ImportedAssetItem = {
        id: generateId('imp'),
        packId,
        name: file.name.replace(/\.(json|vexpreset)$/i, ''),
        folder: resolvedFolder,
        assetKind: parsed.isShake ? 'shake' : 'preset',
        mimeType: 'application/json',
        size: file.size,
        ext,
        presetEffects: parsed.effects,
        thumbnailUrl: makeBadgeThumbnail(file.name.replace(/\.[^.]+$/, ''), `${parsed.effects.length} FX`, '#8b5cf6'),
        description: parsed.description || parsed.effects.map((e) => e.name).join(' + '),
        createdAt: Date.now(),
      };
      await saveImportedAssetToDb(item);
      assets.push(item);
      continue;
    }

    if (ext === 'cube') {
      const text = await file.text();
      const lutData = parseCubeLut(text, file.name);
      if (!lutData) {
        warnings.push(`Skipped "${file.name}": invalid .cube LUT format.`);
        skippedCount++;
        continue;
      }
      const blobKey = generateId('blob');
      await saveMediaBlob(blobKey, file);
      const item: ImportedAssetItem = {
        id: generateId('imp'),
        packId,
        name: file.name.replace(/\.cube$/i, ''),
        folder: 'LUTS',
        assetKind: 'lut',
        mimeType: 'text/plain',
        size: file.size,
        ext,
        blobKey,
        lutData,
        thumbnailUrl: makeBadgeThumbnail(file.name.replace(/\.cube$/i, ''), `LUT ${lutData.size}³`, '#a855f7'),
        description: `3D LUT (${lutData.size}³)`,
        createdAt: Date.now(),
      };
      await saveImportedAssetToDb(item);
      assets.push(item);
      continue;
    }

    if (FONT_EXTS.has(ext)) {
      const fontFamily = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9 _-]/g, '') || `CustomFont_${packId}`;
      const blobKey = generateId('blob');
      await saveMediaBlob(blobKey, file);
      const item: ImportedAssetItem = {
        id: generateId('imp'),
        packId,
        name: file.name,
        folder: 'FONTS',
        assetKind: 'font',
        mimeType: file.type || `font/${ext}`,
        size: file.size,
        ext,
        blobKey,
        fontFamily,
        thumbnailUrl: makeBadgeThumbnail(`Aa ${fontFamily}`, ext.toUpperCase(), '#3b82f6'),
        description: `Font family ${fontFamily}`,
        createdAt: Date.now(),
      };
      await registerImportedFontAsset(item, file);
      await saveImportedAssetToDb(item);
      assets.push(item);
      continue;
    }

    if (AUDIO_EXTS.has(ext)) {
      const blobKey = generateId('blob');
      await saveMediaBlob(blobKey, file);
      let duration = 4;
      let thumb = makeBadgeThumbnail(file.name, 'AUDIO', '#06b6d4');
      try {
        const buf = await decodeAudioBlob(blobKey, file);
        if (buf) {
          duration = Math.max(0.5, buf.duration);
          thumb = makeWaveformThumb(extractWaveformPeaks(buf, 80));
        }
      } catch {
        // Ignore
      }
      const item: ImportedAssetItem = {
        id: generateId('imp'),
        packId,
        name: file.name,
        folder: 'AUDIO',
        assetKind: 'audio',
        mimeType: file.type || 'audio/mpeg',
        size: file.size,
        ext,
        blobKey,
        duration,
        thumbnailUrl: thumb,
        description: `Audio (${duration.toFixed(1)}s)`,
        createdAt: Date.now(),
      };
      await saveImportedAssetToDb(item);
      assets.push(item);
      continue;
    }

    if (IMAGE_EXTS.has(ext)) {
      const blobKey = generateId('blob');
      await saveMediaBlob(blobKey, file);
      const { thumbnailUrl, width, height } = await createImageThumbFromBlob(file);
      const item: ImportedAssetItem = {
        id: generateId('imp'),
        packId,
        name: file.name,
        folder,
        assetKind: kind,
        mimeType: file.type || `image/${ext}`,
        size: file.size,
        ext,
        blobKey,
        width,
        height,
        duration: 5,
        thumbnailUrl,
        description: `${folder} (${width}×${height})`,
        createdAt: Date.now(),
      };
      await saveImportedAssetToDb(item);
      assets.push(item);
      continue;
    }

    if (VIDEO_EXTS.has(ext)) {
      const blobKey = generateId('blob');
      await saveMediaBlob(blobKey, file);
      const item: ImportedAssetItem = {
        id: generateId('imp'),
        packId,
        name: file.name,
        folder,
        assetKind: kind,
        mimeType: file.type || 'video/mp4',
        size: file.size,
        ext,
        blobKey,
        width: 1920,
        height: 1080,
        duration: 5,
        thumbnailUrl: makeBadgeThumbnail(file.name, `${folder} Video`, '#10b981'),
        description: `${folder} video`,
        createdAt: Date.now(),
      };
      await saveImportedAssetToDb(item);
      assets.push(item);
      continue;
    }

    skippedCount++;
  }

  const aeReport: AECompatibilityReport | undefined =
    detectedAeFiles.length > 0 || blockedScripts.length > 0 || sourceType === 'after-effects-pack'
      ? {
          detectedAeFiles,
          blockedScripts,
          importedCount: assets.length,
          skippedCount,
          notes: [
            'After Effects binary .aep projects and .aex plugins are safely skipped; compatible overlays, LUTs, audio, fonts, and shake/preset files were imported.',
          ],
        }
      : undefined;

  const pack: ImportedPackRecord = {
    id: packId,
    name: title,
    sourceType,
    importedAt: Date.now(),
    assetCount: assets.length,
    categories: Array.from(new Set(assets.map((a) => a.folder))),
    thumbnailUrl: assets.find((a) => a.thumbnailUrl)?.thumbnailUrl,
    aeReport,
  };

  if (assets.length > 0 || aeReport) {
    await saveImportedPackToDb(pack);
  }
  return { pack, assets, warnings };
}

export async function createMediaAssetFromImported(item: ImportedAssetItem): Promise<MediaAsset | null> {
  const mediaId = generateId('med');
  const blob = item.blobKey ? await loadMediaBlob(item.blobKey) : null;
  if (blob) {
    await saveMediaBlob(mediaId, blob);
  }
  if (item.assetKind === 'lut' && item.lutData) {
    return {
      id: mediaId,
      name: item.name,
      kind: 'lut',
      mimeType: 'text/plain',
      size: item.size,
      duration: 0,
      width: item.lutData.size,
      height: item.lutData.size,
      thumbnailUrl: item.thumbnailUrl || '',
      lutData: item.lutData,
      createdAt: Date.now(),
    };
  }
  if (item.assetKind === 'audio' && blob) {
    const audioBuf = await decodeAudioBlob(mediaId, blob).catch(() => null);
    const waveform = audioBuf ? extractWaveformPeaks(audioBuf, 140) : undefined;
    return {
      id: mediaId,
      name: item.name,
      kind: 'audio',
      mimeType: item.mimeType || 'audio/mpeg',
      size: item.size,
      duration: audioBuf ? Math.max(0.5, audioBuf.duration) : item.duration || 4,
      width: 0,
      height: 0,
      hasAudio: true,
      waveform,
      thumbnailUrl: item.thumbnailUrl || '',
      createdAt: Date.now(),
    };
  }
  const isVid = VIDEO_EXTS.has(item.ext) || item.assetKind === 'video';
  if (!blob) return null;
  return {
    id: mediaId,
    name: item.name,
    kind: isVid ? 'video' : 'image',
    mimeType: item.mimeType || (isVid ? 'video/mp4' : 'image/png'),
    size: item.size,
    duration: item.duration || 5,
    width: item.width || 1920,
    height: item.height || 1080,
    isOverlay: item.folder === 'OVERLAYS' || item.folder === 'TEXTURES',
    thumbnailUrl: item.thumbnailUrl || '',
    createdAt: Date.now(),
  };
}
