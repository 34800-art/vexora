import { AudioSettings, AudioVolumeEnvelopePoint, Clip, Track } from '../types/vexora';
import { getAnimatedNumber } from '../utils/keyframes';
import { clamp, lerp } from '../utils/math';

const decodedBufferCache = new Map<string, AudioBuffer>();
let sharedAudioCtx: AudioContext | null = null;

export function getSharedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!sharedAudioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    sharedAudioCtx = new Ctx();
  }
  return sharedAudioCtx;
}

export async function decodeAudioBlob(mediaId: string, blob: Blob): Promise<AudioBuffer | null> {
  const cached = decodedBufferCache.get(mediaId);
  if (cached) return cached;
  const ctx = getSharedAudioContext();
  if (!ctx) return null;
  try {
    const arrayBuf = await blob.arrayBuffer();
    const audioBuf = await ctx.decodeAudioData(arrayBuf.slice(0));
    decodedBufferCache.set(mediaId, audioBuf);
    return audioBuf;
  } catch {
    return null;
  }
}

export function getCachedAudioBuffer(mediaId: string): AudioBuffer | undefined {
  return decodedBufferCache.get(mediaId);
}

export function extractWaveformPeaks(buffer: AudioBuffer, targetSamples = 140): number[] {
  const ch = buffer.getChannelData(0);
  const blockSize = Math.max(1, Math.floor(ch.length / targetSamples));
  const peaks: number[] = [];
  let maxPeak = 0.001;
  for (let i = 0; i < targetSamples; i++) {
    const start = i * blockSize;
    let peak = 0;
    for (let j = 0; j < blockSize && start + j < ch.length; j += Math.max(1, Math.floor(blockSize / 16))) {
      const v = Math.abs(ch[start + j]);
      if (v > peak) peak = v;
    }
    peaks.push(peak);
    if (peak > maxPeak) maxPeak = peak;
  }
  return peaks.map((p) => clamp(p / maxPeak, 0.04, 1));
}

export function applyFadeCurveShape(t: number, curve: AudioSettings['fadeCurve'] = 'linear'): number {
  const x = clamp(t, 0, 1);
  if (curve === 'exponential') return x * x;
  if (curve === 's-curve') return x * x * (3 - 2 * x);
  return x;
}

export function evaluateVolumeEnvelope(
  points: AudioVolumeEnvelopePoint[] | undefined,
  localTime: number
): number {
  if (!points || points.length === 0) return 1;
  const sorted = [...points].sort((a, b) => a.time - b.time);
  if (localTime <= sorted[0].time) return clamp(sorted[0].value, 0, 2);
  if (localTime >= sorted[sorted.length - 1].time) return clamp(sorted[sorted.length - 1].value, 0, 2);
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (localTime >= a.time && localTime <= b.time) {
      const span = Math.max(0.0001, b.time - a.time);
      const frac = (localTime - a.time) / span;
      return clamp(lerp(a.value, b.value, frac), 0, 2);
    }
  }
  return 1;
}

export function computePanAtTime(
  audio: AudioSettings,
  localTime: number,
  duration: number,
  kfPan?: number
): number {
  if (!audio.panAutoEnabled) {
    return clamp(kfPan ?? audio.pan ?? 0, -1, 1);
  }
  const pStart = clamp(audio.panStart ?? -0.8, -1, 1);
  const pEnd = clamp(audio.panEnd ?? 0.8, -1, 1);
  const t = clamp(localTime / Math.max(0.05, duration), 0, 1);
  const curve = audio.panCurve || 'linear';
  if (curve === 'sine') {
    const wave = 0.5 + 0.5 * Math.sin(t * Math.PI * 2 - Math.PI / 2);
    return clamp(lerp(pStart, pEnd, wave), -1, 1);
  }
  if (curve === 'ease-in-out') {
    const smooth = t * t * (3 - 2 * t);
    return clamp(lerp(pStart, pEnd, smooth), -1, 1);
  }
  return clamp(lerp(pStart, pEnd, t), -1, 1);
}

export function computeMidSideGains(stereoWidth = 100, monoBlend = 0): { midGain: number; sideGain: number } {
  const widthScale = clamp(stereoWidth / 100, 0, 2.5);
  const monoFactor = 1 - clamp(monoBlend / 100, 0, 1);
  return {
    midGain: 1,
    sideGain: widthScale * monoFactor,
  };
}

export function computeDuckingGainAtTime(sidechainRms: number, audio: AudioSettings): number {
  if (!audio.duckingEnabled) return 1;
  const db = 20 * Math.log10(Math.max(1e-5, sidechainRms));
  const threshold = audio.duckingThreshold ?? -24;
  if (db <= threshold) return 1;
  const excess = clamp((db - threshold) / Math.max(3, Math.abs(threshold) * 0.5), 0, 1);
  const maxDuck = clamp((audio.duckingAmount ?? 55) / 100, 0, 0.95);
  return clamp(1 - maxDuck * Math.min(1, excess * 1.4 + 0.25), 0.05, 1);
}

export function computeAudioGateProfile(
  samples: Float32Array,
  sampleRate: number,
  thresholdDb = -42,
  rangeDb = -48,
  holdMs = 80,
  stepSec = 0.02
): Float32Array {
  const hop = Math.max(32, Math.floor(sampleRate * stepSec));
  const steps = Math.max(1, Math.ceil(samples.length / hop));
  const out = new Float32Array(steps);
  const minGain = Math.pow(10, clamp(rangeDb, -60, 0) / 20);
  const holdSteps = Math.max(1, Math.round((holdMs / 1000) / stepSec));
  let holdRemaining = 0;
  let curGain = 1;

  for (let s = 0; s < steps; s++) {
    const start = s * hop;
    const end = Math.min(samples.length, start + hop);
    let sumSq = 0;
    const len = Math.max(1, end - start);
    for (let i = start; i < end; i++) {
      sumSq += samples[i] * samples[i];
    }
    const rms = Math.sqrt(sumSq / len);
    const db = 20 * Math.log10(Math.max(1e-5, rms));
    let targetGain = minGain;
    if (db >= thresholdDb) {
      targetGain = 1;
      holdRemaining = holdSteps;
    } else if (holdRemaining > 0) {
      targetGain = 1;
      holdRemaining--;
    }
    const coeff = targetGain > curGain ? 0.65 : 0.25;
    curGain = curGain + (targetGain - curGain) * coeff;
    out[s] = clamp(curGain, minGain, 1);
  }
  return out;
}

export function createReversedRangeAudioBuffer(
  ctx: BaseAudioContext,
  buf: AudioBuffer,
  reverseStart = 0,
  reverseEnd = 1
): AudioBuffer {
  const rev = ctx.createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate);
  const sNorm = clamp(Math.min(reverseStart, reverseEnd), 0, 1);
  const eNorm = clamp(Math.max(reverseStart, reverseEnd), 0, 1);
  const startIdx = Math.floor(sNorm * buf.length);
  const endIdx = Math.min(buf.length - 1, Math.max(startIdx, Math.ceil(eNorm * buf.length) - 1));

  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const src = buf.getChannelData(ch);
    const dst = rev.getChannelData(ch);
    dst.set(src);
    for (let i = startIdx; i <= endIdx; i++) {
      dst[i] = src[endIdx - (i - startIdx)];
    }
  }
  return rev;
}

export function computeClipAudioGainAtTime(clip: Clip, localTime: number, trackMuted: boolean): number {
  if (trackMuted || clip.audio.muted || clip.hidden) return 0;
  const baseVol = getAnimatedNumber(clip.keyframes, 'audio.volume', localTime, clip.audio.volume);
  const gainLinear = Math.pow(10, (clip.audio.gainDb || 0) / 20);
  const envMult = evaluateVolumeEnvelope(clip.audio.volumeEnvelope, localTime);
  const fadeCurve = clip.audio.fadeCurve || 'linear';
  const fadeStart = clamp(clip.audio.fadeStartVol ?? 0, 0, 1);
  const fadeEnd = clamp(clip.audio.fadeEndVol ?? 0, 0, 1);

  let env = envMult;
  if (clip.audio.fadeIn > 0 && localTime < clip.audio.fadeIn) {
    const p = applyFadeCurveShape(localTime / clip.audio.fadeIn, fadeCurve);
    env *= lerp(fadeStart, 1, p);
  }
  const timeToEnd = clip.duration - localTime;
  if (clip.audio.fadeOut > 0 && timeToEnd < clip.audio.fadeOut) {
    const p = applyFadeCurveShape(timeToEnd / clip.audio.fadeOut, fadeCurve);
    env *= lerp(fadeEnd, 1, p);
  }
  return clamp(baseVol * gainLinear * env, 0, 4);
}

/**
 * Measures active audio amplitude at a timeline timestamp directly from decoded AudioBuffers
 * so Audio-Reactive effects & Audio Ducking sidechain work deterministically!
 */
interface FlattenedAudioEntry {
  clip: Clip;
  trackMuted: boolean;
}

function flattenAudioEntries(
  clips: Clip[],
  tracks: Track[],
  timeOffset = 0,
  speedMult = 1,
  parentGain = 1,
  onlyTrackId?: string
): FlattenedAudioEntry[] {
  const anySolo = tracks.some((t) => t.solo);
  const out: FlattenedAudioEntry[] = [];

  for (const clip of clips) {
    const track = tracks.find((t) => t.id === clip.trackId);
    if (!track) continue;
    if (onlyTrackId && onlyTrackId !== 'all' && clip.trackId !== onlyTrackId) continue;
    if (!onlyTrackId && anySolo && !track.solo) continue;
    if (track.muted || clip.audio.muted || clip.hidden) continue;

    if (clip.kind === 'compound' && clip.compoundData) {
      const cSpd = clamp(clip.speed || 1, 0.1, 8);
      const nested = flattenAudioEntries(
        clip.compoundData.clips,
        clip.compoundData.tracks,
        timeOffset + clip.startTime,
        speedMult * cSpd,
        parentGain * (clip.audio.volume ?? 1)
      );
      for (const n of nested) {
        const clampedStart = Math.max(timeOffset + clip.startTime, n.clip.startTime);
        const maxEnd = timeOffset + clip.startTime + clip.duration;
        const clampedEnd = Math.min(maxEnd, n.clip.startTime + n.clip.duration);
        if (clampedEnd > clampedStart + 0.01) {
          out.push({
            clip: {
              ...n.clip,
              startTime: clampedStart,
              duration: clampedEnd - clampedStart,
            },
            trackMuted: n.trackMuted,
          });
        }
      }
      continue;
    }

    if (!clip.mediaId) continue;
    out.push({
      clip: {
        ...clip,
        startTime: timeOffset + (clip.startTime / speedMult),
        duration: clip.duration / speedMult,
        audio: {
          ...clip.audio,
          volume: (clip.audio.volume ?? 1) * parentGain,
          speed: (clip.audio.speed || 1) * speedMult,
        },
      },
      trackMuted: track.muted,
    });
  }
  return out;
}

export function sampleProjectAudioEnergy(
  clips: Clip[],
  tracks: Track[],
  time: number,
  options?: { excludeClipId?: string; onlyTrackId?: string }
): number {
  const entries = flattenAudioEntries(clips, tracks, 0, 1, 1, options?.onlyTrackId);
  let energy = 0;
  for (const { clip, trackMuted } of entries) {
    if (!clip.mediaId) continue;
    if (options?.excludeClipId && clip.id === options.excludeClipId) continue;
    if (time < clip.startTime || time > clip.startTime + clip.duration) continue;

    const buf = decodedBufferCache.get(clip.mediaId);
    if (!buf) continue;
    const localTime = time - clip.startTime;
    const gain = computeClipAudioGainAtTime(clip, localTime, trackMuted);
    if (gain <= 0.001) continue;

    const pitchTotalSt = (clip.audio.pitchSemitones || 0) + (clip.audio.pitchCents || 0) / 100;
    const rate = clamp((clip.audio.speed || 1) * Math.pow(2, pitchTotalSt / 12), 0.25, 4);
    const srcTime = clip.sourceStart + localTime * rate;
    const sampleIdx = Math.floor((srcTime % Math.max(0.01, buf.duration)) * buf.sampleRate);
    const data = buf.getChannelData(0);
    let sumSq = 0;
    const win = 512;
    let cnt = 0;
    for (let i = 0; i < win && sampleIdx + i < data.length; i += 4) {
      const s = data[Math.max(0, sampleIdx + i)];
      sumSq += s * s;
      cnt++;
    }
    if (cnt > 0) {
      const rms = Math.sqrt(sumSq / cnt) * gain;
      energy = Math.max(energy, clamp(rms * 2.8, 0, 1));
    }
  }
  return energy;
}

function makeDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
  const nSamples = 1024;
  const buf = new ArrayBuffer(nSamples * 4);
  const curve = new Float32Array(buf);
  const k = amount * 60;
  for (let i = 0; i < nSamples; i++) {
    const x = (i * 2) / nSamples - 1;
    curve[i] = ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
  }
  return curve;
}

function createImpulseResponse(ctx: BaseAudioContext, seconds = 1.4): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 2.4);
    }
  }
  return impulse;
}

export function buildAudioChain(
  ctx: BaseAudioContext,
  sourceNode: AudioNode,
  destination: AudioNode,
  audio: AudioSettings,
  gainValue: number,
  options?: {
    panAutomations?: { time: number; pan: number }[];
  }
): void {
  let tail: AudioNode = sourceNode;

  // 3-Band EQ
  if (Math.abs(audio.eqLow) > 0.1) {
    const low = ctx.createBiquadFilter();
    low.type = 'lowshelf';
    low.frequency.value = 180;
    low.gain.value = audio.eqLow;
    tail.connect(low);
    tail = low;
  }
  if (Math.abs(audio.eqMid) > 0.1) {
    const mid = ctx.createBiquadFilter();
    mid.type = 'peaking';
    mid.frequency.value = 1000;
    mid.Q.value = 1.0;
    mid.gain.value = audio.eqMid;
    tail.connect(mid);
    tail = mid;
  }
  if (Math.abs(audio.eqHigh) > 0.1) {
    const high = ctx.createBiquadFilter();
    high.type = 'highshelf';
    high.frequency.value = 4500;
    high.gain.value = audio.eqHigh;
    tail.connect(high);
    tail = high;
  }

  // Noise reduction high-pass + gentle high-frequency hiss taming
  if (audio.noiseReduction > 0.05) {
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 60 + audio.noiseReduction * 140;
    tail.connect(hp);
    tail = hp;

    if (audio.noiseReduction > 0.25) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = Math.max(4500, 16000 - audio.noiseReduction * 8500);
      tail.connect(lp);
      tail = lp;
    }
  }

  // Distortion
  if (audio.distortion > 0.02) {
    const ws = ctx.createWaveShaper();
    ws.curve = makeDistortionCurve(audio.distortion);
    ws.oversample = '2x';
    tail.connect(ws);
    tail = ws;
  }

  // Stereo Width (Mid-Side matrix) + Mono Blend
  const stereoWidth = audio.stereoWidth ?? 100;
  const monoBlend = audio.monoBlend ?? 0;
  if (
    (Math.abs(stereoWidth - 100) > 1 || monoBlend > 1) &&
    typeof ctx.createChannelSplitter === 'function' &&
    typeof ctx.createChannelMerger === 'function'
  ) {
    const { sideGain } = computeMidSideGains(stereoWidth, monoBlend);
    const splitter = ctx.createChannelSplitter(2);
    const merger = ctx.createChannelMerger(2);

    const midL = ctx.createGain();
    const midR = ctx.createGain();
    midL.gain.value = 0.5;
    midR.gain.value = 0.5;

    const sideFromL = ctx.createGain();
    const sideFromR = ctx.createGain();
    sideFromL.gain.value = 0.5 * sideGain;
    sideFromR.gain.value = -0.5 * sideGain;

    const invSide = ctx.createGain();
    invSide.gain.value = -1;

    tail.connect(splitter);
    splitter.connect(midL, 0);
    splitter.connect(midR, 1);
    splitter.connect(sideFromL, 0);
    splitter.connect(sideFromR, 1);

    // M into both L and R
    midL.connect(merger, 0, 0);
    midR.connect(merger, 0, 0);
    midL.connect(merger, 0, 1);
    midR.connect(merger, 0, 1);

    // +S into L, -S into R
    sideFromL.connect(merger, 0, 0);
    sideFromR.connect(merger, 0, 0);
    sideFromL.connect(invSide);
    sideFromR.connect(invSide);
    invSide.connect(merger, 0, 1);

    tail = merger;
  }

  // Compressor
  if (audio.compressorRatio > 1.05) {
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = audio.compressorThreshold;
    comp.ratio.value = audio.compressorRatio;
    comp.attack.value = 0.005;
    comp.release.value = 0.15;
    tail.connect(comp);
    tail = comp;
  }

  // Dedicated Peak Limiter Controls (pre-gain + brickwall compressor + ceiling trim)
  if (audio.limiterEnabled) {
    const inputGainDb = clamp(audio.limiterInputGainDb ?? 0, 0, 18);
    if (inputGainDb > 0.05) {
      const pre = ctx.createGain();
      pre.gain.value = Math.pow(10, inputGainDb / 20);
      tail.connect(pre);
      tail = pre;
    }
    const ceiling = clamp(audio.limiterCeilingDb ?? -1, -18, 0);
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = ceiling;
    lim.knee.value = 0;
    lim.ratio.value = 20;
    lim.attack.value = 0.001;
    lim.release.value = clamp((audio.limiterReleaseMs ?? 120) / 1000, 0.02, 0.8);
    tail.connect(lim);
    tail = lim;
  }

  // Stereo Panner (Static + Balance + Pan Automation)
  const balanceOffset = clamp((audio.stereoBalance ?? 0) / 100, -1, 1);
  const staticPan = clamp((audio.pan || 0) + balanceOffset, -1, 1);
  if (
    (Math.abs(staticPan) > 0.01 || (options?.panAutomations && options.panAutomations.length > 0)) &&
    typeof ctx.createStereoPanner === 'function'
  ) {
    const panner = ctx.createStereoPanner();
    panner.pan.value = staticPan;
    if (options?.panAutomations && options.panAutomations.length > 0) {
      options.panAutomations.forEach((pt, idx) => {
        const val = clamp(pt.pan + balanceOffset, -1, 1);
        if (idx === 0) panner.pan.setValueAtTime(val, pt.time);
        else panner.pan.linearRampToValueAtTime(val, pt.time);
      });
    }
    tail.connect(panner);
    tail = panner;
  }

  const masterGain = ctx.createGain();
  masterGain.gain.value = gainValue;
  tail.connect(masterGain);

  // Delay / Echo parallel bus
  const echoLevel = clamp(audio.echoMix ?? (audio.delayTime > 0.02 ? 0.45 : 0), 0, 1);
  if (audio.delayTime > 0.02 && echoLevel > 0.01) {
    const delay = ctx.createDelay(2.0);
    delay.delayTime.value = clamp(audio.delayTime, 0.02, 1.5);
    const fb = ctx.createGain();
    fb.gain.value = clamp(audio.delayFeedback, 0, 0.85);
    const wet = ctx.createGain();
    wet.gain.value = echoLevel;
    masterGain.connect(delay);
    delay.connect(fb);
    fb.connect(delay);
    delay.connect(wet);
    wet.connect(destination);
  }

  // Reverb parallel bus
  if (audio.reverbMix > 0.02) {
    const conv = ctx.createConvolver();
    conv.buffer = createImpulseResponse(ctx, 1.4);
    const wet = ctx.createGain();
    wet.gain.value = clamp(audio.reverbMix, 0, 1);
    masterGain.connect(conv);
    conv.connect(wet);
    wet.connect(destination);
  }

  masterGain.connect(destination);
}

function scheduleClipEnvelopeAndDucking(
  gainNode: GainNode,
  clip: Clip,
  allClips: Clip[],
  tracks: Track[],
  buf: AudioBuffer,
  audioCtxStartTime: number,
  offsetInClip: number,
  remaining: number,
  rate: number
): { panAutomations: { time: number; pan: number }[] } {
  const stepSec = 0.04;
  const totalSteps = Math.max(2, Math.ceil(remaining / stepSec));
  const panAutomations: { time: number; pan: number }[] = [];

  // Pre-compute Gate profile if enabled
  let gateProfile: Float32Array | null = null;
  if (clip.audio.gateEnabled) {
    gateProfile = computeAudioGateProfile(
      buf.getChannelData(0),
      buf.sampleRate,
      clip.audio.gateThresholdDb ?? -42,
      clip.audio.gateRangeDb ?? -48,
      clip.audio.gateHoldMs ?? 80,
      0.02
    );
  }

  let duckState = 1;
  const attackAlpha = clamp(stepSec / Math.max(0.01, (clip.audio.duckingAttackMs ?? 40) / 1000), 0.05, 1);
  const releaseAlpha = clamp(stepSec / Math.max(0.03, (clip.audio.duckingReleaseMs ?? 240) / 1000), 0.03, 1);

  for (let i = 0; i <= totalSteps; i++) {
    const dt = Math.min(remaining, i * stepSec);
    const localT = offsetInClip + dt;
    const timelineT = clip.startTime + localT;
    const ctxT = audioCtxStartTime + dt;

    let gain = computeClipAudioGainAtTime(clip, localT, false);

    // Apply Gate
    if (gateProfile) {
      const srcT = clip.sourceStart + localT * rate;
      const gIdx = clamp(Math.floor(((srcT % Math.max(0.01, buf.duration)) / 0.02)), 0, gateProfile.length - 1);
      gain *= gateProfile[gIdx];
    }

    // Apply Ducking sidechain from target track or other tracks
    if (clip.audio.duckingEnabled) {
      const scEnergy = sampleProjectAudioEnergy(allClips, tracks, timelineT, {
        excludeClipId: clip.id,
        onlyTrackId: clip.audio.duckingSourceTrackId || 'all',
      });
      const targetDuck = computeDuckingGainAtTime(scEnergy, clip.audio);
      const alpha = targetDuck < duckState ? attackAlpha : releaseAlpha;
      duckState = duckState + (targetDuck - duckState) * alpha;
      gain *= duckState;
    }

    const safeGain = clamp(gain, 0.0001, 4);
    if (i === 0) gainNode.gain.setValueAtTime(safeGain, ctxT);
    else gainNode.gain.linearRampToValueAtTime(safeGain, ctxT);

    if (clip.audio.panAutoEnabled) {
      panAutomations.push({
        time: ctxT,
        pan: computePanAtTime(clip.audio, localT, clip.duration),
      });
    }
  }

  return { panAutomations };
}

/**
 * Live playback Web Audio scheduler for real-time audio clips + effects.
 */
export class LiveAudioPlayer {
  private activeNodes: AudioBufferSourceNode[] = [];
  private masterGain: GainNode | null = null;
  private isPlaying = false;

  start(clips: Clip[], tracks: Track[], startTime: number): void {
    this.stop();
    const ctx = getSharedAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    this.masterGain = ctx.createGain();
    this.masterGain.connect(ctx.destination);
    this.isPlaying = true;

    const flatEntries = flattenAudioEntries(clips, tracks);
    const now = ctx.currentTime;

    for (const { clip } of flatEntries) {
      if (!clip.mediaId) continue;
      const clipEnd = clip.startTime + clip.duration;
      if (clipEnd <= startTime) continue;

      const buf = decodedBufferCache.get(clip.mediaId);
      if (!buf) continue;

      // Support audio reversal (full or custom normalized range)
      const playBuf = clip.audio.reverse
        ? createReversedRangeAudioBuffer(ctx, buf, clip.audio.reverseStart ?? 0, clip.audio.reverseEnd ?? 1)
        : buf;

      const src = ctx.createBufferSource();
      src.buffer = playBuf;
      const pitchTotalSt = (clip.audio.pitchSemitones || 0) + (clip.audio.pitchCents || 0) / 100;
      const rate = clamp((clip.audio.speed || 1) * Math.pow(2, pitchTotalSt / 12), 0.25, 4);
      src.playbackRate.value = rate;

      const delayStart = Math.max(0, clip.startTime - startTime);
      const offsetInClip = Math.max(0, startTime - clip.startTime);
      const offsetInBuf = Math.max(0, (clip.sourceStart + offsetInClip * rate) % Math.max(0.01, playBuf.duration));
      const remaining = Math.max(0.02, clip.duration - offsetInClip);

      const gainNode = ctx.createGain();
      const kfPan = getAnimatedNumber(clip.keyframes, 'audio.pan', offsetInClip, clip.audio.pan);
      const { panAutomations } = scheduleClipEnvelopeAndDucking(
        gainNode,
        clip,
        clips,
        tracks,
        playBuf,
        now + delayStart,
        offsetInClip,
        remaining,
        rate
      );

      buildAudioChain(
        ctx,
        src,
        gainNode,
        { ...clip.audio, pan: kfPan },
        1,
        { panAutomations }
      );
      gainNode.connect(this.masterGain);

      try {
        src.start(now + delayStart, offsetInBuf, remaining * rate);
        this.activeNodes.push(src);
      } catch {
        // Ignore invalid buffer offset
      }
    }
  }

  stop(): void {
    this.isPlaying = false;
    for (const node of this.activeNodes) {
      try {
        node.stop();
        node.disconnect();
      } catch {
        // Already stopped
      }
    }
    this.activeNodes = [];
    if (this.masterGain) {
      try {
        this.masterGain.disconnect();
      } catch {
        // Ignore
      }
      this.masterGain = null;
    }
  }

  getActive(): boolean {
    return this.isPlaying;
  }
}

export async function renderOfflineAudioMix(
  clips: Clip[],
  tracks: Track[],
  totalDuration: number,
  sampleRate: number
): Promise<AudioBuffer | null> {
  if (typeof OfflineAudioContext === 'undefined' || totalDuration <= 0.05) return null;
  const flatEntries = flattenAudioEntries(clips, tracks);
  const audioClips = flatEntries
    .map((e) => e.clip)
    .filter((c) => Boolean(c.mediaId && decodedBufferCache.has(c.mediaId)));

  if (audioClips.length === 0) return null;

  const length = Math.ceil(totalDuration * sampleRate);
  const offline = new OfflineAudioContext(2, length, sampleRate);

  for (const clip of audioClips) {
    const buf = decodedBufferCache.get(clip.mediaId!);
    if (!buf) continue;
    const playBuf = clip.audio.reverse
      ? createReversedRangeAudioBuffer(offline, buf, clip.audio.reverseStart ?? 0, clip.audio.reverseEnd ?? 1)
      : buf;

    const src = offline.createBufferSource();
    src.buffer = playBuf;
    const pitchTotalSt = (clip.audio.pitchSemitones || 0) + (clip.audio.pitchCents || 0) / 100;
    const rate = clamp((clip.audio.speed || 1) * Math.pow(2, pitchTotalSt / 12), 0.25, 4);
    src.playbackRate.value = rate;

    const envGain = offline.createGain();
    const { panAutomations } = scheduleClipEnvelopeAndDucking(
      envGain,
      clip,
      clips,
      tracks,
      playBuf,
      clip.startTime,
      0,
      clip.duration,
      rate
    );

    buildAudioChain(offline, src, envGain, clip.audio, 1, { panAutomations });
    envGain.connect(offline.destination);
    src.start(clip.startTime, clamp(clip.sourceStart, 0, Math.max(0, playBuf.duration - 0.01)), clip.duration * rate);
  }

  return await offline.startRendering();
}
