import { AudioSettings, Clip, Track } from '../types/vexora';
import { getAnimatedNumber } from '../utils/keyframes';
import { clamp } from '../utils/math';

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

export function computeClipAudioGainAtTime(clip: Clip, localTime: number, trackMuted: boolean): number {
  if (trackMuted || clip.audio.muted || clip.hidden) return 0;
  const baseVol = getAnimatedNumber(clip.keyframes, 'audio.volume', localTime, clip.audio.volume);
  const gainLinear = Math.pow(10, (clip.audio.gainDb || 0) / 20);
  let env = 1;
  if (clip.audio.fadeIn > 0 && localTime < clip.audio.fadeIn) {
    env *= clamp(localTime / clip.audio.fadeIn, 0, 1);
  }
  const timeToEnd = clip.duration - localTime;
  if (clip.audio.fadeOut > 0 && timeToEnd < clip.audio.fadeOut) {
    env *= clamp(timeToEnd / clip.audio.fadeOut, 0, 1);
  }
  return clamp(baseVol * gainLinear * env, 0, 4);
}

/**
 * Measures active audio amplitude at a timeline timestamp directly from decoded AudioBuffers
 * so Audio-Reactive effects work deterministically in both Preview and Offline Export!
 */
export function sampleProjectAudioEnergy(clips: Clip[], tracks: Track[], time: number): number {
  const anySolo = tracks.some((t) => t.solo);
  let energy = 0;
  for (const clip of clips) {
    if (!clip.mediaId) continue;
    const track = tracks.find((t) => t.id === clip.trackId);
    if (!track) continue;
    if (anySolo && !track.solo) continue;
    if (track.muted || clip.audio.muted) continue;
    if (time < clip.startTime || time > clip.startTime + clip.duration) continue;

    const buf = decodedBufferCache.get(clip.mediaId);
    if (!buf) continue;
    const localTime = time - clip.startTime;
    const gain = computeClipAudioGainAtTime(clip, localTime, track.muted);
    if (gain <= 0.001) continue;

    const srcTime = clip.sourceStart + localTime * (clip.speed || 1);
    const sampleIdx = Math.floor((srcTime % buf.duration) * buf.sampleRate);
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
  gainValue: number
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

  // Compressor / Limiter
  if (audio.compressorRatio > 1.05 || audio.limiterEnabled) {
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = audio.limiterEnabled ? Math.min(-1, audio.compressorThreshold) : audio.compressorThreshold;
    comp.ratio.value = audio.limiterEnabled ? Math.max(audio.compressorRatio, 12) : audio.compressorRatio;
    comp.attack.value = 0.005;
    comp.release.value = 0.15;
    tail.connect(comp);
    tail = comp;
  }

  // Stereo Panner
  if (Math.abs(audio.pan) > 0.01 && typeof ctx.createStereoPanner === 'function') {
    const panner = ctx.createStereoPanner();
    panner.pan.value = clamp(audio.pan, -1, 1);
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

    const anySolo = tracks.some((t) => t.solo);
    const now = ctx.currentTime;

    for (const clip of clips) {
      if (!clip.mediaId) continue;
      const track = tracks.find((t) => t.id === clip.trackId);
      if (!track) continue;
      if (anySolo && !track.solo) continue;
      if (track.muted || clip.audio.muted || clip.hidden) continue;

      const clipEnd = clip.startTime + clip.duration;
      if (clipEnd <= startTime) continue;

      const buf = decodedBufferCache.get(clip.mediaId);
      if (!buf) continue;

      // Support audio reversal
      let playBuf = buf;
      if (clip.audio.reverse) {
        const rev = ctx.createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate);
        for (let ch = 0; ch < buf.numberOfChannels; ch++) {
          const s = buf.getChannelData(ch);
          const d = rev.getChannelData(ch);
          for (let i = 0; i < s.length; i++) d[i] = s[s.length - 1 - i];
        }
        playBuf = rev;
      }

      const src = ctx.createBufferSource();
      src.buffer = playBuf;
      const rate = clamp((clip.audio.speed || 1) * Math.pow(2, (clip.audio.pitchSemitones || 0) / 12), 0.25, 4);
      src.playbackRate.value = rate;

      const delayStart = Math.max(0, clip.startTime - startTime);
      const offsetInClip = Math.max(0, startTime - clip.startTime);
      const offsetInBuf = Math.max(0, (clip.sourceStart + offsetInClip * rate) % Math.max(0.01, playBuf.duration));
      const remaining = Math.max(0.02, clip.duration - offsetInClip);

      const gainNode = ctx.createGain();
      const kfVol = getAnimatedNumber(clip.keyframes, 'audio.volume', offsetInClip, clip.audio.volume);
      const kfPan = getAnimatedNumber(clip.keyframes, 'audio.pan', offsetInClip, clip.audio.pan);
      const baseVol = clamp(kfVol * Math.pow(10, (clip.audio.gainDb || 0) / 20), 0, 4);
      gainNode.gain.setValueAtTime(baseVol, now + delayStart);

      if (clip.audio.fadeIn > 0 && offsetInClip < clip.audio.fadeIn) {
        gainNode.gain.setValueAtTime(0.0001, now + delayStart);
        gainNode.gain.linearRampToValueAtTime(baseVol, now + delayStart + (clip.audio.fadeIn - offsetInClip));
      }
      if (clip.audio.fadeOut > 0 && remaining > 0.05) {
        const fadeStart = now + delayStart + Math.max(0, remaining - clip.audio.fadeOut);
        gainNode.gain.setValueAtTime(baseVol, fadeStart);
        gainNode.gain.linearRampToValueAtTime(0.0001, now + delayStart + remaining);
      }

      buildAudioChain(ctx, src, gainNode, { ...clip.audio, pan: kfPan }, 1);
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
  const anySolo = tracks.some((t) => t.solo);
  const audioClips = clips.filter((c) => {
    if (!c.mediaId) return false;
    const t = tracks.find((tr) => tr.id === c.trackId);
    if (!t) return false;
    if (anySolo && !t.solo) return false;
    return !t.muted && !c.audio.muted && !c.hidden && decodedBufferCache.has(c.mediaId);
  });

  if (audioClips.length === 0) return null;

  const length = Math.ceil(totalDuration * sampleRate);
  const offline = new OfflineAudioContext(2, length, sampleRate);

  for (const clip of audioClips) {
    const buf = decodedBufferCache.get(clip.mediaId!);
    if (!buf) continue;
    const src = offline.createBufferSource();
    src.buffer = buf;
    const rate = clamp((clip.audio.speed || 1) * Math.pow(2, (clip.audio.pitchSemitones || 0) / 12), 0.25, 4);
    src.playbackRate.value = rate;

    const envGain = offline.createGain();
    const baseVol = clamp(clip.audio.volume * Math.pow(10, (clip.audio.gainDb || 0) / 20), 0, 4);
    envGain.gain.setValueAtTime(baseVol, clip.startTime);
    if (clip.audio.fadeIn > 0) {
      envGain.gain.setValueAtTime(0.0001, clip.startTime);
      envGain.gain.linearRampToValueAtTime(baseVol, clip.startTime + Math.min(clip.duration, clip.audio.fadeIn));
    }
    if (clip.audio.fadeOut > 0) {
      const fStart = Math.max(clip.startTime, clip.startTime + clip.duration - clip.audio.fadeOut);
      envGain.gain.setValueAtTime(baseVol, fStart);
      envGain.gain.linearRampToValueAtTime(0.0001, clip.startTime + clip.duration);
    }

    buildAudioChain(offline, src, envGain, clip.audio, 1);
    envGain.connect(offline.destination);
    src.start(clip.startTime, clamp(clip.sourceStart, 0, Math.max(0, buf.duration - 0.01)), clip.duration * rate);
  }

  return await offline.startRendering();
}
