import { describe, expect, it } from 'vitest';
import { FEATURE_STATUS_MATRIX, PROJECT_TEMPLATES } from '../data/presetsAndTemplates';
import { computeMotionEffectDelta } from '../effects/effectAlgorithms';
import { EFFECT_CATEGORIES, EFFECT_CATALOG, createEffectDefaultParams, getEffectDefinition } from '../effects/effectRegistry';
import { computeClipAudioGainAtTime, extractWaveformPeaks } from '../engine/audioEngine';
import { detectExportCapabilities, estimateExportSizeBytes, getProjectDuration } from '../engine/exporter';
import {
  clearAutosaveSnapshot,
  deleteCustomPresetFromDb,
  deleteProjectFromDb,
  listCustomPresetsFromDb,
  listProjectsFromDb,
  loadAutosaveSnapshot,
  loadProjectFromDb,
  loadSettingsFromDb,
  parseProjectFile,
  saveAutosaveSnapshot,
  saveCustomPresetToDb,
  saveProjectToDb,
  saveSettingsToDb,
  serializeProjectFile,
} from '../storage/indexedDb';
import { TRANSITION_CATALOG, TRANSITION_CATEGORIES } from '../transitions/transitionRegistry';
import { Clip } from '../types/vexora';
import { createDefaultClip, createDefaultSettings, createEmptyProject, sanitizeProject } from '../utils/defaults';
import { applyEasing, evaluateKeyframes, removeKeyframe, solveCubicBezier, upsertKeyframe } from '../utils/keyframes';
import { formatBytes, formatTimecode, hexToRgb, parseCubeLut, rgbToHsv } from '../utils/math';

describe('VEXORA Core Studio Suite', () => {
  it('1. Opens on Home Screen by default in user settings', () => {
    const def = createDefaultSettings();
    expect(def.general.startupScreen).toBe('home');
    expect(def.general.theme).toBe('dark');
    expect(def.editor.defaultWidth).toBe(1920);
    expect(def.editor.defaultHeight).toBe(1080);
  });

  it('2. Creates custom project with resolution, aspect ratio, FPS, and tracks', () => {
    const prj = createEmptyProject({
      name: 'Motion Reel',
      width: 1080,
      height: 1920,
      aspectRatio: '9:16',
      fps: 60,
      audioSampleRate: 96000,
    });
    expect(prj.settings.name).toBe('Motion Reel');
    expect(prj.settings.width).toBe(1080);
    expect(prj.settings.height).toBe(1920);
    expect(prj.settings.fps).toBe(60);
    expect(prj.tracks.length).toBeGreaterThanOrEqual(4);
    expect(prj.tracks.some((t) => t.type === 'video')).toBe(true);
    expect(prj.tracks.some((t) => t.type === 'audio')).toBe(true);
    expect(prj.tracks.some((t) => t.type === 'text')).toBe(true);
  });

  it('3. Persists, lists, loads, and deletes projects in storage', async () => {
    const prj = createEmptyProject({ name: 'Persistence Test' });
    await saveProjectToDb(prj);
    const loaded = await loadProjectFromDb(prj.id);
    expect(loaded).not.toBeNull();
    expect(loaded?.settings.name).toBe('Persistence Test');

    const all = await listProjectsFromDb();
    expect(all.some((p) => p.id === prj.id)).toBe(true);

    await deleteProjectFromDb(prj.id);
    const afterDelete = await loadProjectFromDb(prj.id);
    expect(afterDelete).toBeNull();
  });

  it('4. Serializes, parses, and sanitizes .vexora project files safely', () => {
    const prj = createEmptyProject({ name: 'Roundtrip Project', width: 2560, height: 1440, fps: 24 });
    const track = prj.tracks[0];
    prj.clips.push(createDefaultClip({ trackId: track.id, name: 'Title', kind: 'text', startTime: 0, duration: 3.5 }));
    const serialized = serializeProjectFile(prj);
    const parsed = parseProjectFile(serialized);

    expect(parsed.error).toBeUndefined();
    expect(parsed.project?.settings.name).toBe('Roundtrip Project');
    expect(parsed.project?.clips.length).toBe(1);

    const invalid = parseProjectFile('{not valid json');
    expect(invalid.project).toBeNull();
    expect(invalid.error).toBeDefined();
    expect(sanitizeProject({ broken: true })).toBeNull();
  });

  it('5. Parses 3D .cube LUTs and formats color/timecode utilities', () => {
    const cubeText = [
      'TITLE "Test Cinema LUT"',
      'LUT_3D_SIZE 2',
      '0.0 0.0 0.0',
      '1.0 0.0 0.0',
      '0.0 1.0 0.0',
      '1.0 1.0 0.0',
      '0.0 0.0 1.0',
      '1.0 0.0 1.0',
      '0.0 1.0 1.0',
      '1.0 1.0 1.0',
    ].join('\n');
    const lut = parseCubeLut(cubeText);
    expect(lut).not.toBeNull();
    expect(lut?.size).toBe(2);
    expect(lut?.table.length).toBe(24);
    expect(hexToRgb('#8b5cf6')).toEqual({ r: 139, g: 92, b: 246 });
    expect(rgbToHsv(255, 0, 0).h).toBeCloseTo(0, 1);
    expect(formatTimecode(62.5, 30)).toBe('00:01:02:15');
    expect(formatBytes(1024 * 1024 * 2)).toBe('2.0 MB');
  });

  it('6. Computes timeline project duration across clips accurately', () => {
    const prj = createEmptyProject();
    const tId = prj.tracks[0].id;
    expect(getProjectDuration(prj)).toBe(0);
    prj.clips.push(createDefaultClip({ trackId: tId, name: 'A', kind: 'shape', startTime: 1, duration: 4 }));
    prj.clips.push(createDefaultClip({ trackId: tId, name: 'B', kind: 'text', startTime: 4, duration: 6.5 }));
    expect(getProjectDuration(prj)).toBe(10.5);
  });

  it('7. Registers >= 80 real effects with schemas, categories, and tooltips', () => {
    expect(EFFECT_CATALOG.length).toBeGreaterThanOrEqual(80);
    expect(EFFECT_CATEGORIES.length).toBeGreaterThan(20);
    for (const def of EFFECT_CATALOG) {
      expect(def.id.length).toBeGreaterThan(0);
      expect(def.description.length).toBeGreaterThan(5);
      expect(def.params.length).toBeGreaterThan(0);
      for (const param of def.params) {
        expect(param.label.length).toBeGreaterThan(0);
        expect(param.tooltip.length).toBeGreaterThan(0);
      }
    }
    const shake = getEffectDefinition('camera-shake');
    expect(shake).toBeDefined();
    const defaults = createEffectDefaultParams(shake!);
    expect(typeof defaults.intensity).toBe('number');
  });

  it('8. Computes deterministic motion & camera shake deltas from stacked effects', () => {
    const shakeDef = getEffectDefinition('camera-shake')!;
    const params = { ...createEffectDefaultParams(shakeDef), intensity: 80, randomness: 50, zoomAmount: 10 };
    const d1 = computeMotionEffectDelta(
      [{ id: 'ef1', effectId: 'camera-shake', name: 'Camera Shake', enabled: true, params }],
      0.75,
      4,
      0
    );
    const d2 = computeMotionEffectDelta(
      [{ id: 'ef1', effectId: 'camera-shake', name: 'Camera Shake', enabled: true, params }],
      0.75,
      4,
      0
    );
    expect(d1).toEqual(d2);
    expect(Math.abs(d1.dx) + Math.abs(d1.dy)).toBeGreaterThan(0);
    expect(d1.dScale).toBeGreaterThan(1);

    const disabledDelta = computeMotionEffectDelta(
      [{ id: 'ef1', effectId: 'camera-shake', name: 'Camera Shake', enabled: false, params }],
      0.75,
      4,
      0
    );
    expect(disabledDelta.dx).toBe(0);
    expect(disabledDelta.dScale).toBe(1);
  });

  it('9. Evaluates keyframe linear, ease, and cubic Bezier interpolation', () => {
    const kfs = [
      { id: 'k1', time: 0, value: 0, easing: 'linear' as const },
      { id: 'k2', time: 2, value: 100, easing: 'linear' as const },
    ];
    expect(evaluateKeyframes(kfs, 0, -1)).toBe(0);
    expect(evaluateKeyframes(kfs, 1, -1)).toBeCloseTo(50, 3);
    expect(evaluateKeyframes(kfs, 2, -1)).toBe(100);
    expect(evaluateKeyframes(kfs, 5, -1)).toBe(100);

    const bez = solveCubicBezier(0.5, 0.42, 0, 0.58, 1);
    expect(bez).toBeGreaterThan(0.45);
    expect(bez).toBeLessThan(0.55);
    expect(applyEasing(0.5, 'ease-in')).toBeCloseTo(0.125, 4);

    let map = upsertKeyframe({}, 'transform.x', { id: 'a', time: 0.5, value: 25, easing: 'ease-out' });
    map = upsertKeyframe(map, 'transform.x', { id: 'b', time: 1.5, value: 120, easing: 'linear' });
    expect(map['transform.x'].length).toBe(2);
    map = removeKeyframe(map, 'transform.x', 'a');
    expect(map['transform.x'].length).toBe(1);
  });

  it('10. Provides complete transitions catalog across categories', () => {
    expect(TRANSITION_CATALOG.length).toBeGreaterThanOrEqual(15);
    expect(TRANSITION_CATEGORIES).toContain('Slide');
    expect(TRANSITION_CATEGORIES).toContain('Glitch');
    for (const tr of TRANSITION_CATALOG) {
      expect(tr.defaultDuration).toBeGreaterThan(0);
      expect(tr.description.length).toBeGreaterThan(4);
    }
  });

  it('11. Calculates audio gain envelopes, dB boost, fade-in/out, and waveforms', () => {
    const clip: Clip = createDefaultClip({
      trackId: 't1',
      name: 'Audio',
      kind: 'audio',
      startTime: 0,
      duration: 4,
    });
    clip.audio.volume = 1;
    clip.audio.fadeIn = 1;
    clip.audio.fadeOut = 1;

    expect(computeClipAudioGainAtTime(clip, 0.5, false)).toBeCloseTo(0.5, 2);
    expect(computeClipAudioGainAtTime(clip, 2.0, false)).toBeCloseTo(1.0, 2);
    expect(computeClipAudioGainAtTime(clip, 3.5, false)).toBeCloseTo(0.5, 2);
    expect(computeClipAudioGainAtTime(clip, 2.0, true)).toBe(0);

    const mockAudioBuffer = {
      getChannelData: () => new Float32Array([0, 0.5, -1, 0.25, 0.1, -0.8, 0.3, 0]),
    } as unknown as AudioBuffer;
    const peaks = extractWaveformPeaks(mockAudioBuffer, 4);
    expect(peaks.length).toBe(4);
    expect(Math.max(...peaks)).toBeLessThanOrEqual(1);
    expect(Math.min(...peaks)).toBeGreaterThan(0);
  });

  it('12. Estimates export sizes and reports codec capabilities without throwing', async () => {
    const estMp4 = estimateExportSizeBytes(10, {
      fileName: 'test',
      format: 'mp4',
      codec: 'avc1',
      width: 1920,
      height: 1080,
      fps: 30,
      bitrateMbps: 12,
      audioSampleRate: 48000,
      audioQualityKbps: 192,
      hardwareAcceleration: true,
    });
    expect(estMp4).toBeGreaterThan(10_000_000);

    const estWav = estimateExportSizeBytes(10, {
      fileName: 'test',
      format: 'wav',
      codec: 'pcm',
      width: 1920,
      height: 1080,
      fps: 30,
      bitrateMbps: 12,
      audioSampleRate: 48000,
      audioQualityKbps: 192,
      hardwareAcceleration: false,
    });
    expect(estWav).toBe(10 * 48000 * 4);

    const caps = await detectExportCapabilities(1280, 720, 30);
    expect(typeof caps.mp4H264).toBe('boolean');
    expect(typeof caps.webmVp9).toBe('boolean');
  });

  it('13. Persists and restores user settings and custom presets', async () => {
    const customSettings = createDefaultSettings();
    customSettings.general.theme = 'light';
    customSettings.editor.defaultFps = 60;
    await saveSettingsToDb(customSettings);
    const loaded = await loadSettingsFromDb();
    expect(loaded.general.theme).toBe('light');
    expect(loaded.editor.defaultFps).toBe(60);

    const preset = {
      id: 'prs_test_1',
      name: 'Unit Test Preset',
      category: 'Custom',
      description: 'Test preset',
      effects: [{ effectId: 'glow', name: 'Glow', enabled: true, params: { intensity: 70 } }],
      createdAt: Date.now(),
    };
    await saveCustomPresetToDb(preset);
    const presets = await listCustomPresetsFromDb();
    expect(presets.some((p) => p.id === 'prs_test_1')).toBe(true);
    await deleteCustomPresetFromDb('prs_test_1');
  });

  it('14. Saves, recovers, and clears autosave recovery snapshots', async () => {
    const prj = createEmptyProject({ name: 'Crash Recovery Project' });
    await saveAutosaveSnapshot(prj);
    const snap = await loadAutosaveSnapshot();
    expect(snap?.settings.name).toBe('Crash Recovery Project');
    await clearAutosaveSnapshot();
    expect(await loadAutosaveSnapshot()).toBeNull();
  });

  it('15. Starter templates build valid multi-track projects and Feature Status Matrix is complete', () => {
    expect(PROJECT_TEMPLATES.length).toBeGreaterThanOrEqual(3);
    for (const tpl of PROJECT_TEMPLATES) {
      const built = tpl.build();
      expect(built.clips.length).toBeGreaterThan(0);
      expect(built.tracks.length).toBeGreaterThan(1);
    }
    expect(FEATURE_STATUS_MATRIX.length).toBeGreaterThanOrEqual(10);
    expect(FEATURE_STATUS_MATRIX.some((f) => f.status === 'NOT YET IMPLEMENTED')).toBe(true);
  });

  it('16. Exposes all 15 Settings categories and persists Appearance, Notifications, Account, and Privacy', async () => {
    const { SETTINGS_CATEGORIES } = await import('../components/SettingsView');
    const labels = SETTINGS_CATEGORIES.map((c) => c.label);
    const expected = [
      'General',
      'Appearance',
      'Editor',
      'Performance',
      'Media',
      'Audio',
      'Export',
      'Interface',
      'Keyboard Shortcuts',
      'Device Settings',
      'Storage',
      'Notifications',
      'Account',
      'Privacy',
      'About VEXORA',
    ];
    for (const label of expected) {
      expect(labels).toContain(label);
    }
    expect(SETTINGS_CATEGORIES.length).toBe(15);

    const { loadSettingsSync, mergeWithDefaultSettings } = await import('../storage/indexedDb');
    const updated = createDefaultSettings();
    updated.general.theme = 'light';
    updated.general.interfaceScale = 1.1;
    updated.notifications.soundChime = true;
    updated.account.displayName = 'Alex Rivera';
    updated.account.username = 'alex_cuts';
    updated.privacy.saveRecentHistory = false;
    await saveSettingsToDb(updated);

    const reloaded = await loadSettingsFromDb();
    const syncReloaded = loadSettingsSync();
    const mergedPartial = mergeWithDefaultSettings({ general: { ...updated.general, theme: 'light' } });

    expect(reloaded.general.theme).toBe('light');
    expect(reloaded.general.interfaceScale).toBe(1.1);
    expect(reloaded.notifications.soundChime).toBe(true);
    expect(reloaded.account.displayName).toBe('Alex Rivera');
    expect(reloaded.account.username).toBe('alex_cuts');
    expect(reloaded.privacy.saveRecentHistory).toBe(false);
    expect(syncReloaded.account.username).toBe('alex_cuts');
    expect(mergedPartial.privacy.crashRecoverySnapshots).toBe(true);
  });

  it('17. Supports all 11 timeline track types via createDefaultTrack', async () => {
    const { createDefaultTrack } = await import('../utils/defaults');
    const allTypes = [
      'video',
      'image',
      'overlay',
      'text',
      'audio',
      'effect',
      'filter',
      'transition',
      'adjustment',
      'mask',
      '3d',
    ] as const;
    for (const type of allTypes) {
      const trk = createDefaultTrack(type, 1);
      expect(trk.type).toBe(type);
      expect(trk.name.length).toBeGreaterThan(2);
    }
  });

  it('18. Registers all 26 blend modes including linear-burn', async () => {
    const { BLEND_MODE_CATALOG } = await import('../utils/blendModes');
    expect(BLEND_MODE_CATALOG.length).toBe(26);
    const values = BLEND_MODE_CATALOG.map((m) => m.value);
    expect(values).toContain('source-over');
    expect(values).toContain('multiply');
    expect(values).toContain('screen');
    expect(values).toContain('overlay');
    expect(values).toContain('soft-light');
    expect(values).toContain('linear-burn');
  });

  it('19. Provides 23 color filter categories and non-destructive presets', async () => {
    const { FILTER_CATEGORIES, FILTER_CATALOG } = await import('../data/filtersCatalog');
    const categoriesOnly = FILTER_CATEGORIES.filter((c) => c !== 'All Filters' && c !== 'Favorites');
    expect(categoriesOnly.length).toBe(23);
    expect(FILTER_CATALOG.length).toBeGreaterThanOrEqual(75);
    for (const cat of categoriesOnly) {
      expect(FILTER_CATALOG.some((f) => f.category === cat)).toBe(true);
    }
  });

  it('20. Evaluates doesEffectTargetMatchClip scoping accurately', async () => {
    const { doesEffectTargetMatchClip } = await import('../engine/compositor');
    const vidClip = createDefaultClip({ trackId: 't_v', name: 'Vid', kind: 'video', startTime: 0, duration: 4 });
    const imgClip = createDefaultClip({ trackId: 't_i', name: 'Img', kind: 'image', startTime: 0, duration: 4 });
    const txtClip = createDefaultClip({ trackId: 't_t', name: 'Txt', kind: 'text', startTime: 0, duration: 4 });
    const ovClip = createDefaultClip({ trackId: 't_o', name: 'Ov', kind: 'overlay', startTime: 0, duration: 4 });

    const fxClip = createDefaultClip({ trackId: 't_fx', name: 'FX', kind: 'effect-layer', startTime: 0, duration: 4 });

    fxClip.effectTarget = { scope: 'selected-clip', targetClipId: vidClip.id };
    expect(doesEffectTargetMatchClip(vidClip, fxClip, imgClip.id)).toBe(true);
    expect(doesEffectTargetMatchClip(imgClip, fxClip, imgClip.id)).toBe(false);

    fxClip.effectTarget = { scope: 'selected-video' };
    expect(doesEffectTargetMatchClip(vidClip, fxClip)).toBe(true);
    expect(doesEffectTargetMatchClip(imgClip, fxClip)).toBe(false);

    fxClip.effectTarget = { scope: 'selected-image' };
    expect(doesEffectTargetMatchClip(imgClip, fxClip)).toBe(true);

    fxClip.effectTarget = { scope: 'selected-overlay' };
    expect(doesEffectTargetMatchClip(ovClip, fxClip)).toBe(true);

    fxClip.effectTarget = { scope: 'selected-text' };
    expect(doesEffectTargetMatchClip(txtClip, fxClip)).toBe(true);

    fxClip.effectTarget = { scope: 'selected-multi' };
    expect(doesEffectTargetMatchClip(vidClip, fxClip, null, [vidClip.id, txtClip.id])).toBe(true);
    expect(doesEffectTargetMatchClip(imgClip, fxClip, null, [vidClip.id, txtClip.id])).toBe(false);

    fxClip.effectTarget = { scope: 'adjustment-layer' };
    expect(doesEffectTargetMatchClip(vidClip, fxClip)).toBe(false);
  });

  it('21. Instantiates editable template projects while preserving effects and replacing media slots', async () => {
    const { instantiateProjectFromTemplate } = await import('../storage/templatesCommunity');
    const sourceProj = createEmptyProject({ name: 'Velocity Template Base', width: 1080, height: 1920, fps: 60 });
    const vidTrack = sourceProj.tracks.find((t) => t.type === 'video') || sourceProj.tracks[0];
    const slotClip = createDefaultClip({ trackId: vidTrack.id, name: 'Main Hero', kind: 'video', startTime: 0, duration: 4 });
    slotClip.effects = [{ id: 'fx_1', effectId: 'glow', name: 'Glow', enabled: true, params: { intensity: 75 } }];

    const projectFromTpl = instantiateProjectFromTemplate(
      {
        id: 'tpl_unit_1',
        name: 'Hero Velocity',
        description: 'Test template',
        category: 'Velocity',
        tags: ['velocity'],
        visibility: 'public',
        status: 'active',
        creatorId: 'user_1',
        creatorUsername: 'alex',
        duration: 4,
        width: 1080,
        height: 1920,
        aspectRatio: '9:16',
        requiredMediaCount: 1,
        requiredSlots: [{ clipId: slotClip.id, name: 'Main Hero', kind: 'video', duration: 4, aspectRatio: '9:16' }],
        effectsUsed: ['Glow'],
        transitionsUsed: [],
        projectSpec: {
          settings: sourceProj.settings,
          tracks: sourceProj.tracks,
          clips: [slotClip],
        },
        likesCount: 0,
        commentsCount: 0,
        usageCount: 0,
        favoritesCount: 0,
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
      },
      {
        [slotClip.id]: {
          id: 'med_user_1',
          name: 'my_football_goal.mp4',
          kind: 'video',
          mimeType: 'video/mp4',
          size: 2048000,
          duration: 6,
          width: 1080,
          height: 1920,
          thumbnailUrl: '',
          createdAt: Date.now(),
        },
      }
    );

    expect(projectFromTpl.media.length).toBe(1);
    expect(projectFromTpl.media[0].id).toBe('med_user_1');
    expect(projectFromTpl.clips[0].mediaId).toBe('med_user_1');
    expect(projectFromTpl.clips[0].effects[0].effectId).toBe('glow');
  });

  it('22. Exposes all 17 interactive studio tutorials including 19-step How to Add and Edit Effects', async () => {
    const { INTERACTIVE_TUTORIALS } = await import('../data/tutorialsData');
    expect(INTERACTIVE_TUTORIALS.length).toBe(17);
    const effectsTut = INTERACTIVE_TUTORIALS.find((t) => t.id === 'how-to-add-and-edit-effects');
    expect(effectsTut).toBeDefined();
    expect(effectsTut?.title).toBe('How to Add and Edit Effects');
    expect(effectsTut?.steps.length).toBe(19);
    for (const tut of INTERACTIVE_TUTORIALS) {
      expect(tut.steps.length).toBeGreaterThanOrEqual(3);
      for (const step of tut.steps) {
        expect(step.targetSelector.startsWith('[data-tutorial-target="')).toBe(true);
      }
    }
  });

  it('23. Registers all newly upgraded Premium effects with descriptions, interactive schemas, and isPremium flags', () => {
    const requiredIds = [
      'gaussian-blur',
      'directional-blur',
      'radial-blur',
      'zoom-blur',
      'motion-blur',
      'box-blur',
      'lens-blur',
      'tilt-shift',
      'bokeh-blur',
      'dream-blur',
      'ripple',
      'wave-warp',
      'turbulent-displace',
      'twirl',
      'bulge',
      'pinch',
      'liquify',
      'fisheye',
      'mirror-distortion',
      'kaleidoscope',
      'corner-pin',
      'perspective-warp',
      'displacement-map',
      'rgb-split',
      'chromatic-aberration',
      'digital-glitch',
      'vhs',
      'scanlines',
      'pixelate',
      'mosaic',
      'posterize',
      'halftone',
      'noise',
      'film-grain',
      'glow',
      'bloom',
      'neon-glow',
      'drop-shadow',
      'inner-shadow',
      'light-leaks',
      'lens-flare',
      'god-rays',
      'vignette',
      'strobe',
      'film-burn',
      'brightness-contrast',
      'exposure',
      'hue-saturation',
      'color-balance',
      'temperature-tint',
      'levels',
      'curves',
      'vibrance',
      'black-and-white',
      'sepia',
      'invert',
      'threshold',
      'solarize',
      'duotone',
      'selective-color',
      'edge-detection',
      'emboss',
      'oil-painting',
      'watercolor',
      'sketch',
      'cartoon',
      'sharpen-details',
      'reflection',
      'camera-shake',
      '3d-transform',
      'motion-echo',
      'time-displacement',
      'pixel-motion',
    ];
    for (const id of requiredIds) {
      const def = getEffectDefinition(id);
      expect(def, `Missing effect: ${id}`).toBeDefined();
      expect(def?.isPremium).toBe(true);
      expect(def?.description.length).toBeGreaterThan(8);
    }
    expect(getEffectDefinition('curves')?.params.some((p) => p.type === 'curves')).toBe(true);
    expect(getEffectDefinition('liquify')?.params.some((p) => p.type === 'liquify-pad')).toBe(true);
    expect(getEffectDefinition('corner-pin')?.params.some((p) => p.type === 'corner-pin-pad')).toBe(true);
  });

  it('24. Provides all 29 Premium transitions covering Section H catalog', () => {
    expect(TRANSITION_CATALOG.length).toBeGreaterThanOrEqual(29);
    const requiredTransitionIds = [
      'cross-dissolve',
      'fade-out',
      'fade-to-white',
      'zoom-in',
      'zoom-out',
      'slide',
      'push',
      'directional-wipe',
      'spin',
      'whip-pan',
      'blur-transition',
      'motion-blur-transition',
      'flash-transition',
      'light-leak-transition',
      'glitch-transition',
      'rgb-split-transition',
      'ripple-transition',
      'liquid-transition',
      'shatter-transition',
      'mosaic-transition',
      'pixel-transition',
      '3d-cube-turn',
      'film-burn-transition',
      'directional-blur-transition',
      'circular-wipe',
      'shape-reveal',
    ];
    for (const id of requiredTransitionIds) {
      const tr = TRANSITION_CATALOG.find((t) => t.id === id);
      expect(tr, `Missing transition: ${id}`).toBeDefined();
      expect(tr?.isPremium).toBe(true);
    }
  });

  it('25. Provides all 18 named Premium Filters marked isPremium', async () => {
    const { FILTER_CATALOG } = await import('../data/filtersCatalog');
    const requiredFilterNames = [
      'Cinematic Teal and Orange',
      'Vintage Film',
      'Warm Sunset',
      'Cold Blue',
      'Moody Dark',
      'Dreamy Soft',
      'Neon Night',
      'Black and White Classic',
      'Faded Film',
      'Retro 90s',
      'VHS Retro',
      'Portrait Soft',
      'Landscape Pop',
      'High Contrast',
      'Matte Look',
      'Golden Hour',
      'Pastel',
      'Cyberpunk',
    ];
    for (const name of requiredFilterNames) {
      const found = FILTER_CATALOG.find((f) => f.name === name);
      expect(found, `Missing premium filter: ${name}`).toBeDefined();
      expect(found?.isPremium).toBe(true);
    }
  });

  it('26. Detects Premium effects, filters, and transitions in getProjectPremiumUsage without blocking free edits', async () => {
    const { getProjectPremiumUsage } = await import('../storage/premiumService');
    const freeProject = createEmptyProject({ name: 'Free Cut & Text' });
    const track = freeProject.tracks[0];
    const freeClip = createDefaultClip({
      trackId: track.id,
      name: 'Basic Text & Free Filter',
      kind: 'text',
      startTime: 0,
      duration: 4,
    });
    freeClip.filters = [
      {
        id: 'flt_free',
        filterId: 'portrait-natural-glow',
        name: 'Natural Glow',
        enabled: true,
        intensity: 80,
        opacity: 1,
        brightness: 8,
        contrast: 6,
        saturation: 6,
        warmth: 12,
        tint: 4,
        blendMode: 'source-over',
      },
    ];
    freeProject.clips.push(freeClip);
    expect(getProjectPremiumUsage(freeProject).hasPremium).toBe(false);

    const premProject = createEmptyProject({ name: 'Pro FX Edit' });
    const premClip = createDefaultClip({
      trackId: premProject.tracks[0].id,
      name: 'FX Clip',
      kind: 'shape',
      startTime: 0,
      duration: 4,
    });
    premClip.effects = [
      { id: 'ef_1', effectId: 'corner-pin', name: 'Corner Pin', enabled: true, params: { topLeftX: 10 } },
    ];
    premClip.transitionIn = {
      transitionId: 'film-burn-transition',
      duration: 0.5,
      direction: 'left',
      intensity: 1,
      easing: 'ease-in-out',
    };
    premProject.clips.push(premClip);
    const usage = getProjectPremiumUsage(premProject);
    expect(usage.hasPremium).toBe(true);
    expect(usage.effects).toContain('Corner Pin');
    expect(usage.transitions).toContain('Film Burn Transition');
  });

  it('27. Uses https://gokutenshi.gumroad.com/l/bqrhw checkout URL and never unlocks without server verification', async () => {
    const {
      VEXORA_GUMROAD_CHECKOUT_URL,
      FREE_PREMIUM_STATUS,
      fetchPremiumConfig,
      verifyGumroadPurchase,
    } = await import('../storage/premiumService');

    expect(VEXORA_GUMROAD_CHECKOUT_URL).toBe('https://gokutenshi.gumroad.com/l/bqrhw');
    const fallbackCfg = await fetchPremiumConfig();
    expect(fallbackCfg.checkoutUrl).toBe('https://gokutenshi.gumroad.com/l/bqrhw');
    expect(FREE_PREMIUM_STATUS.unlocked).toBe(false);

    const origFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          unlocked: false,
          plan: 'free',
          uid: 'user_123',
          email: 'buyer@example.com',
          autoVerificationAvailable: true,
          reason: 'no_purchase_found',
          message: 'No completed VEXORA Premium purchase was found on Gumroad.',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )) as typeof fetch;

    try {
      const result = await verifyGumroadPurchase('mock-id-token', 'RETURNED_SALE_ID');
      expect(result.unlocked).toBe(false);
      expect(result.plan).toBe('free');
      expect(result.reason).toBe('no_purchase_found');
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('28. Evaluates sorted & unsorted keyframes, Bezier curves, and Anchor Point properties accurately', async () => {
    const {
      defaultBezierForEasing,
      getAnimatedNumber,
      getKeyframePropertyLabel,
      buildAnimationPresetKeyframes,
    } = await import('../utils/keyframes');

    expect(getKeyframePropertyLabel('transform.anchorX')).toBe('Anchor Point X');
    expect(getKeyframePropertyLabel('transform.anchorY')).toBe('Anchor Point Y');

    // Sorted fast-path with custom Bezier
    const sortedKfs = [
      { id: 'k1', time: 0, value: -0.25, easing: 'bezier' as const, bezier: { x1: 0.16, y1: 1, x2: 0.3, y2: 1 } },
      { id: 'k2', time: 2, value: 0.25, easing: 'linear' as const },
    ];
    expect(evaluateKeyframes(sortedKfs, 0, 0)).toBe(-0.25);
    expect(evaluateKeyframes(sortedKfs, 2, 0)).toBe(0.25);
    const midBezier = evaluateKeyframes(sortedKfs, 1, 0);
    expect(midBezier).toBeGreaterThan(0.15); // snappy curve jumps early

    // Unsorted fallback
    const unsortedKfs = [
      { id: 'u2', time: 4, value: 100, easing: 'linear' as const },
      { id: 'u1', time: 0, value: 0, easing: 'linear' as const },
    ];
    expect(evaluateKeyframes(unsortedKfs, 2, -1)).toBeCloseTo(50, 3);

    // Anchor Point animated lookup
    const kfMap = {
      'transform.anchorX': sortedKfs,
      'transform.anchorY': [{ id: 'ky', time: 1, value: 0.15, easing: 'hold' as const }],
    };
    expect(getAnimatedNumber(kfMap, 'transform.anchorX', 0, 0)).toBe(-0.25);
    expect(getAnimatedNumber(kfMap, 'transform.anchorY', 1, 0)).toBe(0.15);

    // Default Bezier helpers & editable presets
    expect(defaultBezierForEasing('linear')).toEqual({ x1: 0, y1: 0, x2: 1, y2: 1 });
    expect(defaultBezierForEasing('ease-out').x2).toBe(0.58);

    const clip = createDefaultClip({ trackId: 't1', name: 'Motion Layer', kind: 'shape', startTime: 0, duration: 4 });
    const presetMap = buildAnimationPresetKeyframes('elastic', clip);
    expect((presetMap['transform.scaleX'] || []).length).toBeGreaterThanOrEqual(3);
  });
});


