import { EffectPreset, ImportedAssetItem, ImportedPackRecord, Project, VexoraSettings } from '../types/vexora';
import { createDefaultSettings, sanitizeProject } from '../utils/defaults';

const DB_NAME = 'vexora_studio_db';
const DB_VERSION = 2;

const STORES = {
  projects: 'projects',
  mediaBlobs: 'media_blobs',
  presets: 'presets',
  settings: 'settings',
  autosave: 'autosave',
  importedPacks: 'imported_packs',
  importedAssets: 'imported_assets',
} as const;

let dbPromise: Promise<IDBDatabase> | null = null;
const memoryFallback = {
  projects: new Map<string, Project>(),
  mediaBlobs: new Map<string, Blob>(),
  presets: new Map<string, EffectPreset>(),
  settings: new Map<string, VexoraSettings>(),
  autosave: new Map<string, Project>(),
  importedPacks: new Map<string, ImportedPackRecord>(),
  importedAssets: new Map<string, ImportedAssetItem>(),
};

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!hasIndexedDb()) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORES.projects)) {
        db.createObjectStore(STORES.projects, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.mediaBlobs)) {
        db.createObjectStore(STORES.mediaBlobs);
      }
      if (!db.objectStoreNames.contains(STORES.presets)) {
        db.createObjectStore(STORES.presets, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.settings)) {
        db.createObjectStore(STORES.settings);
      }
      if (!db.objectStoreNames.contains(STORES.autosave)) {
        db.createObjectStore(STORES.autosave);
      }
      if (!db.objectStoreNames.contains(STORES.importedPacks)) {
        db.createObjectStore(STORES.importedPacks, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.importedAssets)) {
        db.createObjectStore(STORES.importedAssets, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
  return dbPromise;
}

async function idbGet<T>(storeName: string, key: string): Promise<T | null> {
  try {
    const db = await openDatabase();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function idbPut<T>(storeName: string, value: T, key?: string): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = key !== undefined ? store.put(value, key) : store.put(value);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function idbDelete(storeName: string, key: string): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.delete(key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function idbGetAll<T>(storeName: string): Promise<T[]> {
  try {
    const db = await openDatabase();
    return await new Promise<T[]>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as T[]) || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveProjectToDb(project: Project): Promise<Project> {
  const updated: Project = { ...project, updatedAt: Date.now() };
  memoryFallback.projects.set(updated.id, updated);
  if (hasIndexedDb()) {
    await idbPut(STORES.projects, updated);
  }
  return updated;
}

export async function loadProjectFromDb(projectId: string): Promise<Project | null> {
  if (hasIndexedDb()) {
    const found = await idbGet<Project>(STORES.projects, projectId);
    if (found) return sanitizeProject(found);
  }
  const mem = memoryFallback.projects.get(projectId);
  return mem ? sanitizeProject(mem) : null;
}

export async function listProjectsFromDb(): Promise<Project[]> {
  if (hasIndexedDb()) {
    const items = await idbGetAll<Project>(STORES.projects);
    return items
      .map(sanitizeProject)
      .filter((p): p is Project => p !== null)
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }
  return Array.from(memoryFallback.projects.values()).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function deleteProjectFromDb(projectId: string): Promise<void> {
  memoryFallback.projects.delete(projectId);
  if (hasIndexedDb()) {
    await idbDelete(STORES.projects, projectId);
  }
}

export async function saveMediaBlob(mediaId: string, blob: Blob): Promise<void> {
  memoryFallback.mediaBlobs.set(mediaId, blob);
  if (hasIndexedDb()) {
    await idbPut(STORES.mediaBlobs, blob, mediaId);
  }
}

export async function loadMediaBlob(mediaId: string): Promise<Blob | null> {
  const mem = memoryFallback.mediaBlobs.get(mediaId);
  if (mem) return mem;
  if (hasIndexedDb()) {
    const blob = await idbGet<Blob>(STORES.mediaBlobs, mediaId);
    if (blob) {
      memoryFallback.mediaBlobs.set(mediaId, blob);
      return blob;
    }
  }
  return null;
}

export async function deleteMediaBlob(mediaId: string): Promise<void> {
  memoryFallback.mediaBlobs.delete(mediaId);
  if (hasIndexedDb()) {
    await idbDelete(STORES.mediaBlobs, mediaId);
  }
}

const SETTINGS_LOCAL_KEY = 'vexora_user_settings_v1';

export function mergeWithDefaultSettings(stored?: Partial<VexoraSettings> | null): VexoraSettings {
  const defaults = createDefaultSettings();
  if (!stored) return defaults;
  return {
    ...defaults,
    ...stored,
    general: { ...defaults.general, ...(stored.general || {}) },
    editor: { ...defaults.editor, ...(stored.editor || {}) },
    performance: { ...defaults.performance, ...(stored.performance || {}) },
    media: { ...defaults.media, ...(stored.media || {}) },
    audio: { ...defaults.audio, ...(stored.audio || {}) },
    exportDefaults: { ...defaults.exportDefaults, ...(stored.exportDefaults || {}) },
    interfacePrefs: { ...defaults.interfacePrefs, ...(stored.interfacePrefs || {}) },
    shortcuts: { ...defaults.shortcuts, ...(stored.shortcuts || {}) },
    storage: { ...defaults.storage, ...(stored.storage || {}) },
    notifications: { ...defaults.notifications, ...(stored.notifications || {}) },
    account: { ...defaults.account, ...(stored.account || {}) },
    privacy: { ...defaults.privacy, ...(stored.privacy || {}) },
    favorites: Array.isArray(stored.favorites) ? stored.favorites : defaults.favorites,
    favoriteFilters: Array.isArray(stored.favoriteFilters) ? stored.favoriteFilters : defaults.favoriteFilters,
    favoriteBlendModes: Array.isArray(stored.favoriteBlendModes) ? stored.favoriteBlendModes : defaults.favoriteBlendModes,
    blendPresets: Array.isArray(stored.blendPresets) ? stored.blendPresets : defaults.blendPresets,
    recentEffects: Array.isArray(stored.recentEffects) ? stored.recentEffects : defaults.recentEffects,
  };
}

export function loadSettingsSync(): VexoraSettings {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(SETTINGS_LOCAL_KEY);
      if (raw) {
        return mergeWithDefaultSettings(JSON.parse(raw) as Partial<VexoraSettings>);
      }
    }
  } catch {
    // Ignore storage read error
  }
  return memoryFallback.settings.get('user_settings') || createDefaultSettings();
}

export async function saveSettingsToDb(settings: VexoraSettings): Promise<void> {
  memoryFallback.settings.set('user_settings', settings);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(SETTINGS_LOCAL_KEY, JSON.stringify(settings));
    }
  } catch {
    // Ignore localStorage quota error
  }
  if (hasIndexedDb()) {
    await idbPut(STORES.settings, settings, 'user_settings');
  }
}

export async function loadSettingsFromDb(): Promise<VexoraSettings> {
  if (hasIndexedDb()) {
    const stored = await idbGet<Partial<VexoraSettings>>(STORES.settings, 'user_settings');
    if (stored) {
      const merged = mergeWithDefaultSettings(stored);
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem(SETTINGS_LOCAL_KEY, JSON.stringify(merged));
        }
      } catch {
        // Ignore
      }
      return merged;
    }
  }
  return loadSettingsSync();
}

export async function saveCustomPresetToDb(preset: EffectPreset): Promise<void> {
  memoryFallback.presets.set(preset.id, preset);
  if (hasIndexedDb()) {
    await idbPut(STORES.presets, preset);
  }
}

export async function listCustomPresetsFromDb(): Promise<EffectPreset[]> {
  if (hasIndexedDb()) {
    return await idbGetAll<EffectPreset>(STORES.presets);
  }
  return Array.from(memoryFallback.presets.values());
}

export async function deleteCustomPresetFromDb(id: string): Promise<void> {
  memoryFallback.presets.delete(id);
  if (hasIndexedDb()) {
    await idbDelete(STORES.presets, id);
  }
}

export async function saveAutosaveSnapshot(project: Project): Promise<void> {
  memoryFallback.autosave.set('latest_recovery', project);
  if (hasIndexedDb()) {
    await idbPut(STORES.autosave, project, 'latest_recovery');
  }
}

export async function loadAutosaveSnapshot(): Promise<Project | null> {
  if (hasIndexedDb()) {
    const snap = await idbGet<Project>(STORES.autosave, 'latest_recovery');
    if (snap) return sanitizeProject(snap);
  }
  const mem = memoryFallback.autosave.get('latest_recovery');
  return mem ? sanitizeProject(mem) : null;
}

export async function clearAutosaveSnapshot(): Promise<void> {
  memoryFallback.autosave.delete('latest_recovery');
  if (hasIndexedDb()) {
    await idbDelete(STORES.autosave, 'latest_recovery');
  }
}

export async function getStorageEstimate(): Promise<{ usedBytes: number; quotaBytes: number }> {
  if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.estimate) {
    try {
      const est = await navigator.storage.estimate();
      return {
        usedBytes: est.usage || 0,
        quotaBytes: est.quota || 0,
      };
    } catch {
      return { usedBytes: 0, quotaBytes: 0 };
    }
  }
  return { usedBytes: 0, quotaBytes: 0 };
}

export async function clearMediaCacheBlobs(activeMediaIds: Set<string>): Promise<number> {
  let cleared = 0;
  if (!hasIndexedDb()) return cleared;
  const db = await openDatabase();
  const keys = await new Promise<string[]>((resolve, reject) => {
    const tx = db.transaction(STORES.mediaBlobs, 'readonly');
    const req = tx.objectStore(STORES.mediaBlobs).getAllKeys();
    req.onsuccess = () => resolve((req.result as string[]) || []);
    req.onerror = () => reject(req.error);
  });
  for (const key of keys) {
    if (!activeMediaIds.has(String(key))) {
      await deleteMediaBlob(String(key));
      cleared++;
    }
  }
  return cleared;
}

export function serializeProjectFile(project: Project): string {
  return JSON.stringify(
    {
      vexoraFormat: '1.0',
      exportedAt: Date.now(),
      project,
    },
    null,
    2
  );
}

export function parseProjectFile(jsonText: string): { project: Project | null; error?: string } {
  try {
    const parsed = JSON.parse(jsonText);
    const candidate = parsed?.project ?? parsed;
    const sanitized = sanitizeProject(candidate);
    if (!sanitized) {
      return {
        project: null,
        error: 'Invalid VEXORA project structure: missing project settings, tracks, or clips.',
      };
    }
    return { project: sanitized };
  } catch (err) {
    return {
      project: null,
      error: err instanceof Error ? err.message : 'Unable to parse project JSON file.',
    };
  }
}

export async function saveImportedPackToDb(pack: ImportedPackRecord): Promise<void> {
  memoryFallback.importedPacks.set(pack.id, pack);
  if (hasIndexedDb()) {
    await idbPut(STORES.importedPacks, pack);
  }
}

export async function listImportedPacksFromDb(): Promise<ImportedPackRecord[]> {
  if (hasIndexedDb()) {
    const items = await idbGetAll<ImportedPackRecord>(STORES.importedPacks);
    return items.sort((a, b) => b.importedAt - a.importedAt);
  }
  return Array.from(memoryFallback.importedPacks.values()).sort((a, b) => b.importedAt - a.importedAt);
}

export async function renameImportedPackInDb(packId: string, name: string): Promise<void> {
  const clean = name.trim();
  if (!clean) return;
  const all = await listImportedPacksFromDb();
  const target = all.find((p) => p.id === packId);
  if (!target) return;
  await saveImportedPackToDb({ ...target, name: clean });
}

export async function saveImportedAssetToDb(asset: ImportedAssetItem): Promise<void> {
  memoryFallback.importedAssets.set(asset.id, asset);
  if (hasIndexedDb()) {
    await idbPut(STORES.importedAssets, asset);
  }
}

export async function listImportedAssetsFromDb(): Promise<ImportedAssetItem[]> {
  if (hasIndexedDb()) {
    const items = await idbGetAll<ImportedAssetItem>(STORES.importedAssets);
    return items.sort((a, b) => b.createdAt - a.createdAt);
  }
  return Array.from(memoryFallback.importedAssets.values()).sort((a, b) => b.createdAt - a.createdAt);
}

export async function deleteImportedAssetFromDb(assetId: string): Promise<void> {
  const all = await listImportedAssetsFromDb();
  const found = all.find((a) => a.id === assetId);
  if (found?.blobKey) {
    await deleteMediaBlob(found.blobKey);
  }
  memoryFallback.importedAssets.delete(assetId);
  if (hasIndexedDb()) {
    await idbDelete(STORES.importedAssets, assetId);
  }
}

export async function deleteImportedPackFromDb(packId: string): Promise<void> {
  const assets = await listImportedAssetsFromDb();
  for (const a of assets.filter((x) => x.packId === packId)) {
    await deleteImportedAssetFromDb(a.id);
  }
  memoryFallback.importedPacks.delete(packId);
  if (hasIndexedDb()) {
    await idbDelete(STORES.importedPacks, packId);
  }
}
