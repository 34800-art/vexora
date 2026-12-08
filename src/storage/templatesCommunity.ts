import {
  collection,
  deleteDoc,
  doc,
  documentId,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  Clip,
  MediaAsset,
  Project,
  ProjectSettings,
  TemplateSlotSpec,
  Track,
} from '../types/vexora';
import { createDefaultClip, createDefaultTrack, createEmptyProject } from '../utils/defaults';
import { clamp, generateId } from '../utils/math';

export interface CommunityTemplateRecord {
  id: string;
  name: string;
  description: string;
  category: string;
  tags: string[];
  visibility: 'public' | 'private';
  status: 'active' | 'flagged' | 'removed';
  creatorId: string;
  creatorUsername: string;
  creatorAvatarUrl?: string;
  coverImageUrl?: string;
  previewVideoUrl?: string;
  duration: number;
  width: number;
  height: number;
  aspectRatio: string;
  requiredMediaCount: number;
  requiredSlots: TemplateSlotSpec[];
  audioTitle?: string;
  audioArtist?: string;
  effectsUsed: string[];
  transitionsUsed: string[];
  projectSpec: {
    settings: ProjectSettings;
    tracks: Track[];
    clips: Clip[];
  };
  likesCount: number;
  commentsCount: number;
  usageCount: number;
  favoritesCount: number;
  createdAtMs: number;
  updatedAtMs: number;
  isBuiltInStarter?: boolean;
}

export interface CreatorProfileRecord {
  uid: string;
  username: string;
  displayName: string;
  bio?: string;
  avatarUrl?: string;
  followersCount: number;
  followingCount: number;
  templatesCount: number;
}

export const TEMPLATE_STYLE_CATEGORIES = [
  'Anime',
  'Velocity',
  'Cinematic',
  'Gaming',
  'Football',
  'Slow Motion',
  'Shake',
  'Photo Edit',
  '3D Edit',
  'Glitch',
  'Sad Edit',
  'Couple Edit',
  'Music Video',
  'Social Media',
  'Retro',
  'Vlog',
];

function tsToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return Date.now();
}

function stripUndefinedDeep<T>(val: T): T {
  if (Array.isArray(val)) {
    return val.map((v) => stripUndefinedDeep(v)) as unknown as T;
  }
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return val;
}

export function compressImageFileForFirestore(file: File, maxBytes = 95000): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxSide = 720;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(64, Math.round(img.width * scale));
        const h = Math.max(64, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(img, 0, 0, w, h);
        let quality = 0.82;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > maxBytes && quality > 0.25) {
          quality -= 0.12;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        URL.revokeObjectURL(url);
        resolve(dataUrl.slice(0, 118000));
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = (e) => {
      URL.revokeObjectURL(url);
      reject(e);
    };
    img.src = url;
  });
}

export function generateProjectCoverDataUrl(project: Project): string {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 270;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 480, 270);
    grad.addColorStop(0, '#1e1b4b');
    grad.addColorStop(0.55, '#4c1d95');
    grad.addColorStop(1, '#1d4ed8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 480, 270);

    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(28 + i * 112, 165, 96, 26);
    }

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(project.settings.name.slice(0, 24), 28, 108);
    ctx.fillStyle = '#c4b5fd';
    ctx.font = '14px sans-serif';
    ctx.fillText(
      `${project.settings.width}x${project.settings.height} · ${project.clips.length} layers`,
      28,
      138
    );
    return canvas.toDataURL('image/jpeg', 0.78);
  } catch {
    return '';
  }
}

export async function ensureCreatorProfile(
  uid: string,
  displayName: string,
  email?: string | null,
  avatarUrl?: string | null
): Promise<CreatorProfileRecord> {
  const path = `profiles/${uid}`;
  try {
    const ref = doc(db, 'profiles', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const d = snap.data();
      return {
        uid,
        username: String(d.username || 'creator'),
        displayName: String(d.displayName || displayName || 'Creator'),
        bio: d.bio ? String(d.bio) : undefined,
        avatarUrl: d.avatarUrl ? String(d.avatarUrl) : undefined,
        followersCount: Number(d.followersCount || 0),
        followingCount: Number(d.followingCount || 0),
        templatesCount: Number(d.templatesCount || 0),
      };
    }

    const baseHandle = (displayName || email?.split('@')[0] || 'creator')
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '')
      .slice(0, 20) || 'creator';
    const username = `${baseHandle}_${uid.slice(0, 4)}`;
    const cleanName = (displayName || 'VEXORA Creator').slice(0, 60);

    const payload: Record<string, unknown> = {
      uid,
      username,
      displayName: cleanName,
      followersCount: 0,
      followingCount: 0,
      templatesCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (avatarUrl && avatarUrl.length <= 60000) {
      payload.avatarUrl = avatarUrl;
    }

    await setDoc(ref, payload);
    return {
      uid,
      username,
      displayName: cleanName,
      avatarUrl: payload.avatarUrl as string | undefined,
      followersCount: 0,
      followingCount: 0,
      templatesCount: 0,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

function mapDocToTemplate(id: string, d: Record<string, unknown>): CommunityTemplateRecord {
  const spec = (d.projectSpec || {}) as { settings?: ProjectSettings; tracks?: Track[]; clips?: Clip[] };
  return {
    id,
    name: String(d.name || 'Untitled Template'),
    description: String(d.description || ''),
    category: String(d.category || 'Cinematic'),
    tags: Array.isArray(d.tags) ? d.tags.map(String) : [],
    visibility: d.visibility === 'private' ? 'private' : 'public',
    status: (d.status as CommunityTemplateRecord['status']) || 'active',
    creatorId: String(d.creatorId || ''),
    creatorUsername: String(d.creatorUsername || 'creator'),
    creatorAvatarUrl: d.creatorAvatarUrl ? String(d.creatorAvatarUrl) : undefined,
    coverImageUrl: d.coverImageUrl ? String(d.coverImageUrl) : undefined,
    previewVideoUrl: d.previewVideoUrl ? String(d.previewVideoUrl) : undefined,
    duration: Number(d.duration || 5),
    width: Number(d.width || 1920),
    height: Number(d.height || 1080),
    aspectRatio: String(d.aspectRatio || '16:9'),
    requiredMediaCount: Number(d.requiredMediaCount || 0),
    requiredSlots: Array.isArray(d.requiredSlots) ? (d.requiredSlots as TemplateSlotSpec[]) : [],
    audioTitle: d.audioTitle ? String(d.audioTitle) : undefined,
    audioArtist: d.audioArtist ? String(d.audioArtist) : undefined,
    effectsUsed: Array.isArray(d.effectsUsed) ? d.effectsUsed.map(String) : [],
    transitionsUsed: Array.isArray(d.transitionsUsed) ? d.transitionsUsed.map(String) : [],
    projectSpec: {
      settings: spec.settings || createEmptyProject().settings,
      tracks: Array.isArray(spec.tracks) ? spec.tracks : [],
      clips: Array.isArray(spec.clips) ? spec.clips : [],
    },
    likesCount: Number(d.likesCount || 0),
    commentsCount: Number(d.commentsCount || 0),
    usageCount: Number(d.usageCount || 0),
    favoritesCount: Number(d.favoritesCount || 0),
    createdAtMs: tsToMs(d.createdAt),
    updatedAtMs: tsToMs(d.updatedAt),
  };
}

export async function listPublicTemplatesFromCloud(maxItems = 40): Promise<CommunityTemplateRecord[]> {
  const path = 'templates';
  try {
    const q = query(
      collection(db, path),
      where('visibility', '==', 'public'),
      where('status', '==', 'active'),
      orderBy('createdAt', 'desc'),
      orderBy(documentId()),
      limit(maxItems)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => mapDocToTemplate(docSnap.id, docSnap.data()));
  } catch (err) {
    // Handle index-building or simple query fallback cleanly without swallowing permission errors
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes('index')) {
      try {
        const fallbackQ = query(
          collection(db, path),
          where('visibility', '==', 'public'),
          limit(maxItems)
        );
        const snap = await getDocs(fallbackQ);
        return snap.docs
          .map((d) => mapDocToTemplate(d.id, d.data()))
          .filter((t) => t.status === 'active')
          .sort((a, b) => b.createdAtMs - a.createdAtMs);
      } catch (innerErr) {
        handleFirestoreError(innerErr, OperationType.LIST, path);
      }
    }
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function listMyTemplatesFromCloud(uid: string): Promise<CommunityTemplateRecord[]> {
  const path = 'templates';
  try {
    const q = query(collection(db, path), where('creatorId', '==', uid), limit(40));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapDocToTemplate(d.id, d.data()))
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function listMyFavoriteTemplateIds(uid: string): Promise<string[]> {
  const path = `users/${uid}/favorites`;
  try {
    const q = query(collection(db, 'users', uid, 'favorites'), where('userId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.id);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export interface PublishTemplateInput {
  existingTemplateId?: string;
  project: Project;
  title: string;
  description: string;
  category: string;
  tags: string[];
  visibility: 'public' | 'private';
  selectedSlotClipIds: string[];
  coverImageUrl?: string;
  previewVideoUrl?: string;
  audioTitle?: string;
  audioArtist?: string;
}

export async function publishOrUpdateTemplateInCloud(input: PublishTemplateInput): Promise<CommunityTemplateRecord> {
  const user = auth.currentUser;
  if (!user) throw new Error('You must sign in before publishing or saving templates.');

  const profile = await ensureCreatorProfile(
    user.uid,
    user.displayName || 'Creator',
    user.email,
    user.photoURL
  );

  const rawDuration = input.project.clips.reduce((m, c) => Math.max(m, c.startTime + c.duration), 0);
  const duration = clamp(Number((rawDuration || 5).toFixed(2)), 0.5, 600);
  const cleanTitle = input.title.trim().slice(0, 80);
  if (cleanTitle.length < 2) throw new Error('Template title must be at least 2 characters.');

  const cleanTags = input.tags
    .map((t) => t.trim().slice(0, 40))
    .filter(Boolean)
    .slice(0, 10);

  const selectedSet = new Set(input.selectedSlotClipIds);
  const requiredSlots: TemplateSlotSpec[] = input.project.clips
    .filter((c) => selectedSet.has(c.id))
    .slice(0, 20)
    .map((c) => ({
      clipId: c.id,
      name: c.name.slice(0, 40) || 'Media Slot',
      kind: c.kind === 'image' ? 'image' : c.kind === 'video' ? 'video' : 'any',
      duration: Number(c.duration.toFixed(2)),
      aspectRatio: input.project.settings.aspectRatio || '16:9',
    }));

  const effectsUsed = Array.from(
    new Set(
      input.project.clips.flatMap((c) => [
        ...c.effects.map((e) => e.name),
        ...c.filters.map((f) => f.name),
      ])
    )
  ).slice(0, 25);

  const transitionsUsed = Array.from(
    new Set(
      input.project.clips.flatMap((c) => [
        ...(c.transitionIn ? [c.transitionIn.transitionId] : []),
        ...(c.transitionOut ? [c.transitionOut.transitionId] : []),
        ...(c.transitionConfig ? [c.transitionConfig.transitionId] : []),
      ])
    )
  ).slice(0, 25);

  // Strip local binary/media IDs safely from projectSpec while preserving timeline structure, effects, filters, keyframes, transitions
  const sanitizedTracks = stripUndefinedDeep(input.project.tracks.slice(0, 20));
  const sanitizedClips = stripUndefinedDeep(
    input.project.clips.slice(0, 120).map((c) => ({
      ...c,
      mediaId: undefined,
    }))
  );

  const templateId = input.existingTemplateId || generateId('tpl');
  const docPath = `templates/${templateId}`;

  const cover = input.coverImageUrl?.trim()
    ? input.coverImageUrl.trim().slice(0, 120000)
    : generateProjectCoverDataUrl(input.project).slice(0, 120000);

  try {
    if (input.existingTemplateId) {
      const ref = doc(db, 'templates', templateId);
      const updatePayload: Record<string, unknown> = {
        name: cleanTitle,
        description: input.description.trim().slice(0, 500),
        category: (input.category.trim() || 'Cinematic').slice(0, 40),
        tags: cleanTags,
        visibility: input.visibility,
        requiredMediaCount: requiredSlots.length,
        requiredSlots,
        effectsUsed,
        transitionsUsed,
        duration,
        width: Math.round(input.project.settings.width),
        height: Math.round(input.project.settings.height),
        aspectRatio: String(input.project.settings.aspectRatio || '16:9').slice(0, 16),
        projectSpec: {
          settings: stripUndefinedDeep(input.project.settings),
          tracks: sanitizedTracks,
          clips: sanitizedClips,
        },
        updatedAt: serverTimestamp(),
      };
      if (cover) updatePayload.coverImageUrl = cover;
      if (input.previewVideoUrl?.trim()) updatePayload.previewVideoUrl = input.previewVideoUrl.trim().slice(0, 2000);
      if (input.audioTitle?.trim()) updatePayload.audioTitle = input.audioTitle.trim().slice(0, 100);
      if (input.audioArtist?.trim()) updatePayload.audioArtist = input.audioArtist.trim().slice(0, 100);

      await updateDoc(ref, updatePayload);
      const fresh = await getDoc(ref);
      return mapDocToTemplate(templateId, fresh.data()!);
    }

    const batch = writeBatch(db);
    const tplRef = doc(db, 'templates', templateId);
    const profileRef = doc(db, 'profiles', user.uid);

    const createPayload: Record<string, unknown> = {
      id: templateId,
      name: cleanTitle,
      description: input.description.trim().slice(0, 500),
      category: (input.category.trim() || 'Cinematic').slice(0, 40),
      tags: cleanTags,
      visibility: input.visibility,
      status: 'active',
      creatorId: user.uid,
      creatorUsername: profile.username.slice(0, 40),
      duration,
      width: Math.round(input.project.settings.width),
      height: Math.round(input.project.settings.height),
      aspectRatio: String(input.project.settings.aspectRatio || '16:9').slice(0, 16),
      requiredMediaCount: requiredSlots.length,
      requiredSlots,
      effectsUsed,
      transitionsUsed,
      projectSpec: {
        settings: stripUndefinedDeep(input.project.settings),
        tracks: sanitizedTracks,
        clips: sanitizedClips,
      },
      likesCount: 0,
      commentsCount: 0,
      usageCount: 0,
      favoritesCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (profile.avatarUrl) createPayload.creatorAvatarUrl = profile.avatarUrl.slice(0, 60000);
    if (cover) createPayload.coverImageUrl = cover;
    if (input.previewVideoUrl?.trim()) createPayload.previewVideoUrl = input.previewVideoUrl.trim().slice(0, 2000);
    if (input.audioTitle?.trim()) createPayload.audioTitle = input.audioTitle.trim().slice(0, 100);
    if (input.audioArtist?.trim()) createPayload.audioArtist = input.audioArtist.trim().slice(0, 100);

    batch.set(tplRef, createPayload);
    batch.update(profileRef, {
      templatesCount: profile.templatesCount + 1,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    const fresh = await getDoc(tplRef);
    return mapDocToTemplate(templateId, fresh.data()!);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, docPath);
  }
}

export async function toggleTemplateVisibilityInCloud(
  templateId: string,
  nextVisibility: 'public' | 'private'
): Promise<void> {
  const path = `templates/${templateId}`;
  try {
    await updateDoc(doc(db, 'templates', templateId), {
      visibility: nextVisibility,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteTemplateFromCloud(templateId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required.');
  const path = `templates/${templateId}`;
  try {
    await deleteDoc(doc(db, 'templates', templateId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function toggleTemplateFavoriteInCloud(
  templateId: string,
  currentlyFavorited: boolean,
  currentFavoritesCount: number
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required to save favorites.');
  const path = `users/${user.uid}/favorites/${templateId}`;
  try {
    const batch = writeBatch(db);
    const favRef = doc(db, 'users', user.uid, 'favorites', templateId);
    const tplRef = doc(db, 'templates', templateId);

    if (currentlyFavorited) {
      batch.delete(favRef);
      batch.update(tplRef, {
        favoritesCount: Math.max(0, currentFavoritesCount - 1),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(favRef, {
        userId: user.uid,
        templateId,
        createdAt: serverTimestamp(),
      });
      batch.update(tplRef, {
        favoritesCount: currentFavoritesCount + 1,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return !currentlyFavorited;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function incrementTemplateUsageInCloud(templateId: string, currentUsageCount: number): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const path = `templates/${templateId}`;
  try {
    await updateDoc(doc(db, 'templates', templateId), {
      usageCount: currentUsageCount + 1,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking analytics increment
  }
}

/**
 * Instantiates an editable VEXORA Project from a Community or Starter Template,
 * replacing placeholder media slots with the user's own uploaded video/image files
 * while preserving all timeline tracks, effects, filters, keyframes, text animations, and transitions!
 */
export function instantiateProjectFromTemplate(
  tpl: CommunityTemplateRecord,
  slotMediaMap: Record<string, MediaAsset>
): Project {
  const empty = createEmptyProject({
    ...tpl.projectSpec.settings,
    name: `${tpl.name} (Edit)`,
  });

  const tracks =
    tpl.projectSpec.tracks.length > 0
      ? structuredClone(tpl.projectSpec.tracks)
      : [createDefaultTrack('text', 1), createDefaultTrack('video', 1), createDefaultTrack('audio', 1)];

  const importedAssets = Object.values(slotMediaMap).filter(Boolean);
  const uniqueMedia: MediaAsset[] = [];
  const seenIds = new Set<string>();
  for (const a of importedAssets) {
    if (!seenIds.has(a.id)) {
      seenIds.add(a.id);
      uniqueMedia.push(a);
    }
  }

  const clips: Clip[] = tpl.projectSpec.clips.map((c) => {
    const replacement = slotMediaMap[c.id];
    const cloned = structuredClone(c);
    cloned.id = generateId('clp');
    if (replacement) {
      cloned.mediaId = replacement.id;
      cloned.kind = replacement.kind === 'image' ? 'image' : replacement.kind === 'audio' ? 'audio' : 'video';
      cloned.name = replacement.name.replace(/\.[^.]+$/, '') || cloned.name;
      cloned.sourceDuration = replacement.duration > 0 ? replacement.duration : cloned.duration;
    } else if (!cloned.mediaId && (cloned.kind === 'video' || cloned.kind === 'image')) {
      // Unfilled slot keeps editable visual placeholder generator so timeline timing & effects stay intact
      cloned.kind = 'generator';
      cloned.generatorColor = cloned.generatorColor || '#312e81';
    }
    return cloned;
  });

  return {
    ...empty,
    media: uniqueMedia,
    tracks,
    clips: clips.length > 0 ? clips : [createDefaultClip({ trackId: tracks[0].id, name: tpl.name, kind: 'text', startTime: 0, duration: tpl.duration })],
  };
}
