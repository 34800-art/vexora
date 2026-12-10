import { BeatDetectionSettings, BeatMarker, BeatSyncConfig, Clip, Project, Track } from '../types/vexora';
import { clamp, lerp } from '../utils/math';
import { computeClipAudioGainAtTime, getCachedAudioBuffer } from './audioEngine';

export interface BeatSyncEvaluation {
  pulse: number; // 0..2 decayed pulse at current time
  strongPulse: number; // 0..2 decayed strong beat pulse
  beatCountSoFar: number;
  lastBeatTime: number;
  timeSinceBeat: number;
}

export function evaluateBeatSyncPulse(
  markers: BeatMarker[] | undefined,
  time: number,
  config: BeatSyncConfig | undefined
): BeatSyncEvaluation {
  if (!config || !config.enabled || !markers || markers.length === 0) {
    return { pulse: 0, strongPulse: 0, beatCountSoFar: 0, lastBeatTime: -1, timeSinceBeat: 999 };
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

  return {
    pulse: clamp(pulse, 0, 2),
    strongPulse: clamp(strongPulse, 0, 2),
    beatCountSoFar: count,
    lastBeatTime,
    timeSinceBeat,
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

/**
 * Estimates tempo (BPM) from detected beat onset timestamps using a weighted
 * inter-onset interval histogram wrapped into 65..185 BPM.
 */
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

/**
 * Real PCM onset/beat detector.
 * Computes sub-band spectral energy flux (low-pass kick transient + full-band + high-hat attack)
 * with sliding adaptive mean/stddev peak picking and IOI BPM estimation.
 */
export function detectBeatsFromMonoPCM(
  samples: Float32Array,
  sampleRate: number,
  settings: BeatDetectionSettings,
  offsetSec = 0
): { markers: BeatMarker[]; estimatedBpm: number } {
  if (!samples || samples.length < sampleRate * 0.2 || sampleRate <= 0) {
    return { markers: [], estimatedBpm: 0 };
  }

  const hop = Math.max(64, Math.round(sampleRate * 0.01)); // 10ms resolution
  const win = Math.min(samples.length, hop * 4);
  const numFrames = Math.floor((samples.length - win) / hop) + 1;
  if (numFrames < 6) {
    return { markers: [], estimatedBpm: 0 };
  }

  // Extract low-band (kick/sub) via simple 1-pole lowpass (~180Hz) & high-band transient diff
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
      // Hann window weight approximation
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

  // Half-wave rectified novelty/flux curve combining bass kick & full-band transient
  const novelty = new Float32Array(numFrames);
  let maxNovelty = 0.00001;
  for (let f = 1; f < numFrames; f++) {
    const dLow = Math.max(0, lowE[f] - lowE[f - 1]);
    const dFull = Math.max(0, fullE[f] - fullE[f - 1]);
    const dHi = Math.max(0, hiE[f] - hiE[f - 1]);
    // Log-compressed attack + energy weight
    const nVal = (dLow * 1.85 + dFull * 1.1 + dHi * 0.45) * (0.35 + lowE[f] * 1.4 + fullE[f] * 0.8);
    novelty[f] = nVal;
    if (nVal > maxNovelty) maxNovelty = nVal;
  }

  // Reference 96th percentile so isolated extreme pops don't crush all other beat strengths
  const sortedNov = Float32Array.from(novelty).sort();
  const refPeak = Math.max(0.00001, sortedNov[Math.floor(sortedNov.length * 0.97)] || maxNovelty);

  const sensRatio = clamp(settings.sensitivity / 100, 0, 1);
  const kThresh = lerp(2.25, 0.42, sensRatio);
  const isStrongOnly = settings.detailMode === 'strong';
  const minGapFrames = Math.round((isStrongOnly ? 0.25 : 0.125) / (hop / sampleRate));
  const localRadius = 22; // ±220ms sliding adaptive window
  const minStrengthRatio = clamp(settings.minBeatStrength / 100, 0, 0.98);
  const absNoiseFloor = refPeak * 0.04;

  const rawPeaks: { frame: number; strength: number; lowRatio: number }[] = [];
  let lastPickedFrame = -minGapFrames;

  for (let f = 2; f < numFrames - 2; f++) {
    const cur = novelty[f];
    if (cur <= absNoiseFloor) continue;
    if (cur < novelty[f - 1] || cur < novelty[f + 1]) continue;
    if (f - lastPickedFrame < minGapFrames) {
      // Replace previous peak if within half-gap and substantially stronger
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
        rawPeaks.push({ frame: f, strength, lowRatio });
        lastPickedFrame = f;
      }
    }
  }

  // Classify strong beats vs normal beats using strength distribution & bass prominence
  const strengths = rawPeaks.map((p) => p.strength).sort((a, b) => a - b);
  const strongCutoff = strengths.length > 0 ? Math.max(0.45, strengths[Math.floor(strengths.length * 0.62)] || 0.6) : 0.6;

  const markers: BeatMarker[] = [];
  for (let i = 0; i < rawPeaks.length; i++) {
    const pk = rawPeaks[i];
    const isStrong = pk.strength >= strongCutoff || (pk.strength >= 0.35 && pk.lowRatio > 0.72);
    if (isStrongOnly && !isStrong && pk.strength < 0.5) continue;

    const time = Number((offsetSec + (pk.frame * hop) / sampleRate).toFixed(4));
    markers.push({
      id: `beat-${i}-${Math.round(time * 1000)}`,
      time,
      strength: Number(pk.strength.toFixed(3)),
      source: 'auto',
      isStrong,
      color: settings.markerColor || '#f43f5e',
    });
  }

  const estimatedBpm = estimateBpmFromOnsets(markers);
  return { markers, estimatedBpm };
}

export async function analyzeProjectAudioForBeats(
  project: Project,
  settings: BeatDetectionSettings,
  onProgress?: (pct: number) => void
): Promise<{ markers: BeatMarker[]; estimatedBpm: number; trackClipCount: number }> {
  onProgress?.(5);
  const anySolo = project.tracks.some((t) => t.solo);
  const candidateClips: Clip[] = project.clips.filter((c) => {
    if (!c.mediaId) return false;
    const track: Track | undefined = project.tracks.find((tr) => tr.id === c.trackId);
    if (!track) return false;
    if (settings.audioTrackId !== 'all' && track.id !== settings.audioTrackId) return false;
    if (settings.audioTrackId === 'all') {
      if (anySolo && !track.solo) return false;
      if (track.muted) return false;
    }
    if (c.audio.muted || c.hidden) return false;
    return Boolean(getCachedAudioBuffer(c.mediaId));
  });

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

  // Mix clips into analysis mono buffer deterministically with cooperative UI yields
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
