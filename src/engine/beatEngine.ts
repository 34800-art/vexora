import {
  BeatAnimationPresetId,
  BeatDetectionSettings,
  BeatMarker,
  BeatSyncConfig,
  BeatTimeSignature,
  BeatType,
  Clip,
  Project,
  Track,
} from '../types/vexora';
import { clamp, lerp } from '../utils/math';
import { computeClipAudioGainAtTime, getCachedAudioBuffer } from './audioEngine';

export interface BeatPresetDefinition {
  id: BeatAnimationPresetId;
  name: string;
  description: string;
  defaults: Partial<BeatSyncConfig>;
}

export const BEAT_ANIMATION_PRESETS: BeatPresetDefinition[] = [
  {
    id: 'beat-zoom',
    name: 'Beat Zoom',
    description: 'Punches camera scale forward on every beat and eases smoothly back.',
    defaults: { preset: 'beat-zoom', scalePulse: 18, imageZoom: 10, decayMs: 220, intensity: 115 },
  },
  {
    id: 'beat-shake',
    name: 'Beat Shake',
    description: 'High-impact horizontal and vertical camera shake triggered on beats.',
    defaults: { preset: 'beat-shake', impactForce: 55, intensity: 120, decayMs: 180 },
  },
  {
    id: 'beat-flash',
    name: 'Beat Flash',
    description: 'Bright exposure flash synced with rhythmic beat peaks.',
    defaults: { preset: 'beat-flash', brightnessFlash: 48, flashColor: '#ffffff', decayMs: 160 },
  },
  {
    id: 'beat-blur',
    name: 'Beat Blur',
    description: 'Snap optical motion/gaussian blur burst right on the beat transient.',
    defaults: { preset: 'beat-blur', blurAmount: 16, decayMs: 190 },
  },
  {
    id: 'beat-rotation',
    name: 'Beat Rotation',
    description: 'Alternating crisp tilt swings left and right on each beat.',
    defaults: { preset: 'beat-rotation', rotationStep: 9, decayMs: 220 },
  },
  {
    id: 'beat-pulse',
    name: 'Beat Pulse',
    description: 'Balanced scale breathing paired with subtle rhythmic opacity throb.',
    defaults: { preset: 'beat-pulse', scalePulse: 12, opacityPulse: 24, decayMs: 260 },
  },
  {
    id: 'beat-bounce',
    name: 'Beat Bounce',
    description: 'Bouncy vertical hop + squash scale pop synced to kick drums.',
    defaults: { preset: 'beat-bounce', shapeBounce: 36, scalePulse: 10, decayMs: 210 },
  },
  {
    id: 'beat-rgb-split',
    name: 'Beat RGB Split',
    description: 'Chromatic red/blue prism channel separation pulsing on beat.',
    defaults: { preset: 'beat-rgb-split', rgbSplitAmount: 18, scalePulse: 6, decayMs: 180 },
  },
  {
    id: 'beat-glitch',
    name: 'Beat Glitch',
    description: 'Digital slice tear and RGB shift triggered precisely on rhythmic hits.',
    defaults: { preset: 'beat-glitch', glitchAmount: 72, rgbSplitAmount: 14, decayMs: 170 },
  },
  {
    id: 'beat-velocity',
    name: 'Beat Velocity',
    description: 'Velocity speed-ramp surge with dynamic zoom punch and micro blur.',
    defaults: { preset: 'beat-velocity', velocityBoost: 85, scalePulse: 14, blurAmount: 8, decayMs: 240 },
  },
  {
    id: 'beat-strobe',
    name: 'Beat Strobe',
    description: 'High-energy club strobe brightness flicker synchronized to beat grid.',
    defaults: { preset: 'beat-strobe', strobeRate: 80, brightnessFlash: 55, decayMs: 150 },
  },
  {
    id: 'beat-scale',
    name: 'Beat Scale',
    description: 'Clean precision scale pop ideal for lyrics, titles, and product overlays.',
    defaults: { preset: 'beat-scale', scalePulse: 22, decayMs: 240 },
  },
  {
    id: 'beat-spin',
    name: 'Beat Spin',
    description: 'Rapid alternating angular snap spin paired with subtle zoom.',
    defaults: { preset: 'beat-spin', rotationStep: 24, scalePulse: 10, decayMs: 260 },
  },
  {
    id: 'beat-impact',
    name: 'Beat Impact',
    description: 'Heavy drop combo combining camera slam, flash, RGB split, and blur.',
    defaults: {
      preset: 'beat-impact',
      impactForce: 75,
      scalePulse: 20,
      brightnessFlash: 35,
      blurAmount: 12,
      rgbSplitAmount: 12,
      decayMs: 230,
    },
  },
  {
    id: 'beat-transition',
    name: 'Beat Transition',
    description: 'Accelerates clip transitions and boosts cut energy tightly on beats.',
    defaults: { preset: 'beat-transition', transitionOnBeat: true, scalePulse: 12, brightnessFlash: 20, decayMs: 200 },
  },
];

export function buildBeatSyncConfigForPreset(
  presetId: BeatAnimationPresetId,
  existing?: BeatSyncConfig
): BeatSyncConfig {
  const found = BEAT_ANIMATION_PRESETS.find((p) => p.id === presetId);
  return {
    enabled: true,
    beatFilter: existing?.beatFilter || 'all',
    audioTrackId: existing?.audioTrackId || 'all',
    intensity: 100,
    decayMs: 220,
    scalePulse: 0,
    brightnessFlash: 0,
    flashColor: '#ffffff',
    blurAmount: 0,
    rgbSplitAmount: 0,
    glitchAmount: 0,
    velocityBoost: 0,
    impactForce: 0,
    strobeRate: 0,
    textAppear: existing?.textAppear ?? false,
    shapeBounce: 0,
    imageZoom: 0,
    transitionOnBeat: false,
    particleReact: existing?.particleReact ?? 100,
    rotationStep: 0,
    opacityPulse: 0,
    ...(found?.defaults || {}),
    preset: presetId,
  };
}

export interface BeatSyncEvaluation {
  pulse: number; // 0..2 decayed pulse at current time
  strongPulse: number; // 0..2 decayed strong beat pulse
  beatCountSoFar: number;
  lastBeatTime: number;
  timeSinceBeat: number;
  shakeX: number;
  shakeY: number;
  blurPx: number;
  rgbSplitPx: number;
  glitchAmt: number;
  strobeAlpha: number;
}

export function evaluateBeatSyncPulse(
  markers: BeatMarker[] | undefined,
  time: number,
  config: BeatSyncConfig | undefined
): BeatSyncEvaluation {
  if (!config || !config.enabled || !markers || markers.length === 0) {
    return {
      pulse: 0,
      strongPulse: 0,
      beatCountSoFar: 0,
      lastBeatTime: -1,
      timeSinceBeat: 999,
      shakeX: 0,
      shakeY: 0,
      blurPx: 0,
      rgbSplitPx: 0,
      glitchAmt: 0,
      strobeAlpha: 0,
    };
  }

  const filterStrong = config.beatFilter === 'strong';
  const decaySec = Math.max(0.05, (config.decayMs || 220) / 1000);
  const intensityScale = clamp((config.intensity ?? 100) / 100, 0, 2);

  let latestMatch: BeatMarker | null = null;
  let latestStrong: BeatMarker | null = null;
  let count = 0;

  for (let i = 0; i < markers.length; i++) {
    const m = markers[i];
    if (m.time <= time + 0.008) {
      if (m.isStrong) latestStrong = m;
      if (!filterStrong || m.isStrong) {
        count++;
        latestMatch = m;
      }
    }
  }

  let pulse = 0;
  let lastBeatTime = -1;
  let timeSinceBeat = 999;

  if (latestMatch) {
    const dt = Math.max(0, time - latestMatch.time);
    lastBeatTime = latestMatch.time;
    timeSinceBeat = dt;
    if (dt < decaySec * 2.5) {
      const env = Math.exp(-dt / (decaySec * 0.42));
      pulse = env * clamp(0.45 + latestMatch.strength * 0.55, 0.2, 1.2) * intensityScale;
    }
  }

  let strongPulse = 0;
  if (latestStrong) {
    const dt = Math.max(0, time - latestStrong.time);
    if (dt < decaySec * 2.5) {
      const env = Math.exp(-dt / (decaySec * 0.45));
      strongPulse = env * clamp(0.55 + latestStrong.strength * 0.45, 0.2, 1.2) * intensityScale;
    }
  }

  const safePulse = clamp(pulse, 0, 2);
  const impact = (config.impactForce || 0) / 100;
  const shakeX = impact > 0.01 ? Math.sin(time * 74 + count) * safePulse * impact * 42 : 0;
  const shakeY = impact > 0.01 ? Math.cos(time * 63 + count * 1.7) * safePulse * impact * 32 : 0;
  const blurPx = clamp(safePulse * (config.blurAmount || 0), 0, 48);
  const rgbSplitPx = clamp(safePulse * (config.rgbSplitAmount || 0), 0, 42);
  const glitchAmt = clamp(safePulse * ((config.glitchAmount || 0) / 100), 0, 1);
  const strobeRate = (config.strobeRate || 0) / 100;
  const strobeAlpha =
    strobeRate > 0.05 && safePulse > 0.05
      ? Math.max(0, Math.sin(time * (28 + strobeRate * 45))) * safePulse * strobeRate * 0.75
      : 0;

  return {
    pulse: safePulse,
    strongPulse: clamp(strongPulse, 0, 2),
    beatCountSoFar: count,
    lastBeatTime,
    timeSinceBeat,
    shakeX,
    shakeY,
    blurPx,
    rgbSplitPx,
    glitchAmt,
    strobeAlpha,
  };
}

export function findNearestBeatTime(
  markers: BeatMarker[] | undefined,
  time: number,
  maxSnapSec: number
): BeatMarker | null {
  if (!markers || markers.length === 0) return null;
  let best: BeatMarker | null = null;
  let bestDist = maxSnapSec;
  for (let i = 0; i < markers.length; i++) {
    const d = Math.abs(markers[i].time - time);
    if (d <= bestDist) {
      bestDist = d;
      best = markers[i];
    }
  }
  return best;
}

export function getBeatsPerBar(timeSignature?: BeatTimeSignature): number {
  if (timeSignature === '3/4') return 3;
  if (timeSignature === '6/8') return 6;
  return 4;
}

export interface BeatGridLine {
  time: number;
  bar: number;
  beatInBar: number;
  isBarStart: boolean;
}

export function getMusicalBeatGridLines(
  durationSec: number,
  settings?: BeatDetectionSettings
): BeatGridLine[] {
  const bpm = settings?.bpmOverride && settings.bpmOverride > 20
    ? settings.bpmOverride
    : settings?.estimatedBpm && settings.estimatedBpm > 20
      ? settings.estimatedBpm
      : 120;
  const offset = settings?.beatOffset || 0;
  const bpb = getBeatsPerBar(settings?.timeSignature);
  const secPerBeat = 60 / clamp(bpm, 30, 300);
  const out: BeatGridLine[] = [];
  let idx = 0;
  for (let t = offset; t <= durationSec + 0.001 && out.length < 2000; t += secPerBeat) {
    if (t >= 0) {
      const bar = Math.floor(idx / bpb) + 1;
      const beatInBar = (idx % bpb) + 1;
      out.push({
        time: Number(t.toFixed(4)),
        bar,
        beatInBar,
        isBarStart: beatInBar === 1,
      });
    }
    idx++;
  }
  return out;
}

export function generateBeatPatternMarkers(
  durationSec: number,
  settings: BeatDetectionSettings
): BeatMarker[] {
  const bpm = settings.bpmOverride && settings.bpmOverride > 20
    ? settings.bpmOverride
    : settings.estimatedBpm && settings.estimatedBpm > 20
      ? settings.estimatedBpm
      : 120;
  const offset = Math.max(0, settings.beatOffset || 0);
  const bpb = getBeatsPerBar(settings.timeSignature);
  const pattern = settings.beatPattern || 'four-on-floor';
  const color = settings.markerColor || '#f43f5e';
  const stepSec = pattern === 'buildup-ramp' ? 60 / bpm / 2 : 60 / bpm;
  const markers: BeatMarker[] = [];

  let stepIdx = 0;
  for (let t = offset; t <= durationSec && markers.length < 1500; t += stepSec) {
    const beatInBar = stepIdx % bpb;
    let include = true;
    let isStrong = beatInBar === 0;
    let beatType: BeatType = isStrong ? 'bar' : 'kick';
    let strength = isStrong ? 0.96 : 0.72;

    if (pattern === 'trap-kick-snare') {
      if (beatInBar === 0) {
        beatType = 'kick';
        isStrong = true;
        strength = 0.95;
      } else if (beatInBar === 2 % bpb) {
        beatType = 'snare';
        isStrong = true;
        strength = 0.88;
      } else {
        beatType = 'peak';
        isStrong = false;
        strength = 0.45;
      }
    } else if (pattern === 'halftime') {
      include = beatInBar === 0 || beatInBar === Math.floor(bpb / 2);
      isStrong = beatInBar === 0;
      beatType = beatInBar === 0 ? 'kick' : 'snare';
      strength = isStrong ? 0.96 : 0.82;
    } else if (pattern === 'buildup-ramp') {
      const progress = clamp(t / Math.max(1, durationSec), 0, 1);
      include = progress > 0.55 || stepIdx % 2 === 0;
      beatType = progress > 0.7 ? 'snare' : 'kick';
      strength = clamp(0.45 + progress * 0.55, 0.3, 1);
      isStrong = stepIdx % 4 === 0 || progress > 0.75;
    } else if (pattern === 'custom') {
      const steps = settings.customPatternSteps && settings.customPatternSteps.length > 0
        ? settings.customPatternSteps
        : [true, false, true, false];
      include = Boolean(steps[stepIdx % steps.length]);
      isStrong = stepIdx % steps.length === 0;
      beatType = isStrong ? 'kick' : 'manual';
      strength = isStrong ? 0.92 : 0.65;
    }

    if (include) {
      markers.push({
        id: `pat-${stepIdx}-${Math.round(t * 1000)}`,
        time: Number(t.toFixed(4)),
        strength: Number(strength.toFixed(3)),
        source: 'manual',
        isStrong,
        beatType,
        color,
        label: beatType === 'bar' ? `Bar ${Math.floor(stepIdx / bpb) + 1}` : beatType.toUpperCase(),
      });
    }
    stepIdx++;
  }
  return markers;
}

function estimateBpmFromOnsets(markers: BeatMarker[]): number {
  if (markers.length < 3) return 0;
  const minBpm = 65;
  const maxBpm = 185;
  const bins = new Float64Array(maxBpm - minBpm + 1);

  for (let i = 0; i < markers.length; i++) {
    for (let j = i + 1; j < Math.min(markers.length, i + 6); j++) {
      const dt = markers[j].time - markers[i].time;
      if (dt < 0.2 || dt > 2.2) continue;
      let bpm = 60 / dt;
      while (bpm < minBpm) bpm *= 2;
      while (bpm > maxBpm) bpm /= 2;
      const weight = (markers[i].strength + markers[j].strength) * 0.5 / Math.sqrt(j - i);
      const center = Math.round(bpm) - minBpm;
      for (let k = -2; k <= 2; k++) {
        const idx = center + k;
        if (idx >= 0 && idx < bins.length) {
          bins[idx] += weight * (1 - Math.abs(k) * 0.3);
        }
      }
    }
  }

  let bestIdx = 0;
  let bestVal = 0;
  for (let i = 0; i < bins.length; i++) {
    if (bins[i] > bestVal) {
      bestVal = bins[i];
      bestIdx = i;
    }
  }
  return bestVal > 0 ? minBpm + bestIdx : 0;
}

export function detectBeatsFromMonoPCM(
  samples: Float32Array,
  sampleRate: number,
  settings: BeatDetectionSettings,
  offsetSec = 0
): { markers: BeatMarker[]; estimatedBpm: number } {
  if (!samples || samples.length < sampleRate * 0.2 || sampleRate <= 0) {
    return { markers: [], estimatedBpm: 0 };
  }

  const hop = Math.max(64, Math.round(sampleRate * 0.01));
  const win = Math.min(samples.length, hop * 4);
  const numFrames = Math.floor((samples.length - win) / hop) + 1;
  if (numFrames < 6) {
    return { markers: [], estimatedBpm: 0 };
  }

  const rc = 1 / (2 * Math.PI * 180);
  const dtSample = 1 / sampleRate;
  const lpAlpha = dtSample / (rc + dtSample);

  const lowE = new Float32Array(numFrames);
  const fullE = new Float32Array(numFrames);
  const hiE = new Float32Array(numFrames);

  let lpState = 0;
  let prevSample = 0;
  const lowArr = new Float32Array(samples.length);
  const hiArr = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const x = samples[i];
    lpState = lpState + lpAlpha * (x - lpState);
    lowArr[i] = lpState;
    hiArr[i] = x - prevSample;
    prevSample = x;
  }

  for (let f = 0; f < numFrames; f++) {
    const start = f * hop;
    let sLow = 0;
    let sFull = 0;
    let sHi = 0;
    for (let j = 0; j < win; j++) {
      const idx = start + j;
      const w = 0.5 * (1 - Math.cos((2 * Math.PI * j) / (win - 1)));
      const lv = lowArr[idx] * w;
      const fv = samples[idx] * w;
      const hv = hiArr[idx] * w;
      sLow += lv * lv;
      sFull += fv * fv;
      sHi += hv * hv;
    }
    lowE[f] = Math.sqrt(sLow / win);
    fullE[f] = Math.sqrt(sFull / win);
    hiE[f] = Math.sqrt(sHi / win);
  }

  const novelty = new Float32Array(numFrames);
  let maxNovelty = 0.00001;
  for (let f = 1; f < numFrames; f++) {
    const dLow = Math.max(0, lowE[f] - lowE[f - 1]);
    const dFull = Math.max(0, fullE[f] - fullE[f - 1]);
    const dHi = Math.max(0, hiE[f] - hiE[f - 1]);
    const nVal = (dLow * 1.85 + dFull * 1.1 + dHi * 0.45) * (0.35 + lowE[f] * 1.4 + fullE[f] * 0.8);
    novelty[f] = nVal;
    if (nVal > maxNovelty) maxNovelty = nVal;
  }

  const sortedNov = Float32Array.from(novelty).sort();
  const refPeak = Math.max(0.00001, sortedNov[Math.floor(sortedNov.length * 0.97)] || maxNovelty);

  const sensRatio = clamp(settings.sensitivity / 100, 0, 1);
  const kThresh = lerp(2.25, 0.42, sensRatio);
  const isStrongOnly = settings.detailMode === 'strong';
  const minGapFrames = Math.round((isStrongOnly ? 0.25 : 0.125) / (hop / sampleRate));
  const localRadius = 22;
  const minStrengthRatio = clamp(settings.minBeatStrength / 100, 0, 0.98);
  const absNoiseFloor = refPeak * 0.04;

  const rawPeaks: { frame: number; strength: number; lowRatio: number; hiRatio: number }[] = [];
  let lastPickedFrame = -minGapFrames;

  for (let f = 2; f < numFrames - 2; f++) {
    const cur = novelty[f];
    if (cur <= absNoiseFloor) continue;
    if (cur < novelty[f - 1] || cur < novelty[f + 1]) continue;
    if (f - lastPickedFrame < minGapFrames) {
      if (rawPeaks.length > 0 && f - rawPeaks[rawPeaks.length - 1].frame <= Math.max(2, Math.floor(minGapFrames * 0.45))) {
        const prevPeak = rawPeaks[rawPeaks.length - 1];
        const normCur = clamp(cur / refPeak, 0, 1);
        if (normCur > prevPeak.strength * 1.25) {
          prevPeak.frame = f;
          prevPeak.strength = normCur;
          lastPickedFrame = f;
        }
      }
      continue;
    }

    const wStart = Math.max(0, f - localRadius);
    const wEnd = Math.min(numFrames - 1, f + localRadius);
    let sum = 0;
    let count = 0;
    for (let k = wStart; k <= wEnd; k++) {
      sum += novelty[k];
      count++;
    }
    const mean = sum / Math.max(1, count);
    let varSum = 0;
    for (let k = wStart; k <= wEnd; k++) {
      const d = novelty[k] - mean;
      varSum += d * d;
    }
    const std = Math.sqrt(varSum / Math.max(1, count));
    const adaptiveThreshold = mean + std * kThresh;

    if (cur > adaptiveThreshold) {
      const strength = clamp(cur / refPeak, 0.05, 1);
      if (strength >= minStrengthRatio) {
        const lowRatio = clamp(lowE[f] / Math.max(0.0001, fullE[f]), 0, 1);
        const hiRatio = clamp(hiE[f] / Math.max(0.0001, fullE[f]), 0, 1);
        rawPeaks.push({ frame: f, strength, lowRatio, hiRatio });
        lastPickedFrame = f;
      }
    }
  }

  const strengths = rawPeaks.map((p) => p.strength).sort((a, b) => a - b);
  const strongCutoff = strengths.length > 0 ? Math.max(0.45, strengths[Math.floor(strengths.length * 0.62)] || 0.6) : 0.6;

  const markers: BeatMarker[] = [];
  for (let i = 0; i < rawPeaks.length; i++) {
    const pk = rawPeaks[i];
    const isStrong = pk.strength >= strongCutoff || (pk.strength >= 0.35 && pk.lowRatio > 0.72);
    if (isStrongOnly && !isStrong && pk.strength < 0.5) continue;

    const beatType: BeatType = pk.lowRatio > 0.65 ? 'kick' : pk.hiRatio > 0.55 ? 'snare' : 'peak';
    const time = Number((offsetSec + (settings.beatOffset || 0) + (pk.frame * hop) / sampleRate).toFixed(4));
    markers.push({
      id: `beat-${i}-${Math.round(time * 1000)}`,
      time,
      strength: Number(pk.strength.toFixed(3)),
      source: 'auto',
      isStrong,
      beatType,
      color: settings.markerColor || '#f43f5e',
      label: beatType === 'kick' ? 'Kick' : beatType === 'snare' ? 'Snare' : 'Hit',
    });
  }

  const estimatedBpm = settings.bpmOverride && settings.bpmOverride > 20
    ? settings.bpmOverride
    : estimateBpmFromOnsets(markers);
  return { markers, estimatedBpm };
}

function collectAudioCandidateClips(
  clips: Clip[],
  tracks: Track[],
  settings: BeatDetectionSettings,
  timeOffset = 0,
  speedMult = 1
): Clip[] {
  const out: Clip[] = [];
  const anySolo = tracks.some((t) => t.solo);
  for (const c of clips) {
    const track = tracks.find((tr) => tr.id === c.trackId);
    if (!track) continue;
    if (settings.audioTrackId !== 'all' && track.id !== settings.audioTrackId) continue;
    if (settings.audioTrackId === 'all') {
      if (anySolo && !track.solo) continue;
      if (track.muted) continue;
    }
    if (c.audio.muted || c.hidden) continue;

    if (c.kind === 'compound' && c.compoundData) {
      out.push(
        ...collectAudioCandidateClips(
          c.compoundData.clips,
          c.compoundData.tracks,
          { ...settings, audioTrackId: 'all' },
          timeOffset + c.startTime,
          speedMult * (c.speed || 1)
        )
      );
      continue;
    }

    if (c.mediaId && getCachedAudioBuffer(c.mediaId)) {
      out.push({
        ...c,
        startTime: timeOffset + c.startTime / speedMult,
        duration: c.duration / speedMult,
      });
    }
  }
  return out;
}

export async function analyzeProjectAudioForBeats(
  project: Project,
  settings: BeatDetectionSettings,
  onProgress?: (pct: number) => void
): Promise<{ markers: BeatMarker[]; estimatedBpm: number; trackClipCount: number }> {
  onProgress?.(5);
  const candidateClips = collectAudioCandidateClips(project.clips, project.tracks, settings);

  if (candidateClips.length === 0) {
    onProgress?.(100);
    return { markers: [], estimatedBpm: 0, trackClipCount: 0 };
  }

  let minT = Infinity;
  let maxT = 0;
  for (const c of candidateClips) {
    minT = Math.min(minT, c.startTime);
    maxT = Math.max(maxT, c.startTime + c.duration);
  }

  const startSec = Math.max(0, settings.startTime > 0 ? settings.startTime : minT);
  const endSec = settings.endTime > startSec ? Math.min(maxT, settings.endTime) : maxT;
  const spanSec = endSec - startSec;
  if (spanSec <= 0.15) {
    onProgress?.(100);
    return { markers: [], estimatedBpm: 0, trackClipCount: candidateClips.length };
  }

  const analysisSr = 22050;
  const totalSamples = Math.ceil(spanSec * analysisSr);
  const mono = new Float32Array(totalSamples);

  for (let ci = 0; ci < candidateClips.length; ci++) {
    const clip = candidateClips[ci];
    const buf = getCachedAudioBuffer(clip.mediaId!);
    if (!buf) continue;
    const track = project.tracks.find((tr) => tr.id === clip.trackId);
    const trackMuted = track ? track.muted && settings.audioTrackId === 'all' : false;

    const cStart = Math.max(startSec, clip.startTime);
    const cEnd = Math.min(endSec, clip.startTime + clip.duration);
    if (cEnd <= cStart) continue;

    const rate = clamp((clip.audio.speed || 1) * Math.pow(2, (clip.audio.pitchSemitones || 0) / 12), 0.25, 4);
    const ch0 = buf.getChannelData(0);
    const ch1 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : null;
    const startIdx = Math.max(0, Math.floor((cStart - startSec) * analysisSr));
    const endIdx = Math.min(totalSamples - 1, Math.floor((cEnd - startSec) * analysisSr));

    const chunkSize = 44100;
    for (let i = startIdx; i <= endIdx; i++) {
      const timelineT = startSec + i / analysisSr;
      const localT = timelineT - clip.startTime;
      const gain = computeClipAudioGainAtTime(clip, localT, trackMuted);
      if (gain <= 0.001) continue;

      let srcT = clip.sourceStart + localT * rate;
      if (clip.audio.reverse) {
        srcT = clip.sourceStart + Math.max(0, clip.duration * rate - localT * rate);
      }
      const srcIdx = Math.floor((srcT % Math.max(0.01, buf.duration)) * buf.sampleRate);
      if (srcIdx >= 0 && srcIdx < ch0.length) {
        const s = ch1 ? (ch0[srcIdx] + ch1[srcIdx]) * 0.5 : ch0[srcIdx];
        mono[i] += s * gain;
      }

      if ((i - startIdx) % chunkSize === 0) {
        const pct = 10 + Math.round(((ci + (i - startIdx) / Math.max(1, endIdx - startIdx)) / candidateClips.length) * 65);
        onProgress?.(pct);
        await new Promise((r) => setTimeout(r, 0));
      }
    }
  }

  onProgress?.(82);
  await new Promise((r) => setTimeout(r, 0));
  const result = detectBeatsFromMonoPCM(mono, analysisSr, settings, startSec);
  onProgress?.(100);
  return {
    ...result,
    trackClipCount: candidateClips.length,
  };
}
