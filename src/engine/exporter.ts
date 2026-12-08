import JSZip from 'jszip';
import { Muxer as Mp4Muxer, ArrayBufferTarget as Mp4Target } from 'mp4-muxer';
import { Muxer as WebmMuxer, ArrayBufferTarget as WebmTarget } from 'webm-muxer';
import { Project } from '../types/vexora';
import { renderOfflineAudioMix } from './audioEngine';
import { renderCompositionFrame } from './compositor';
import { ensureMediaLoaded } from './mediaLoader';

export type ExportFormat = 'mp4' | 'webm' | 'png-sequence' | 'wav';

export interface ExportConfig {
  fileName: string;
  format: ExportFormat;
  codec: 'avc1' | 'vp9' | 'vp8' | 'hevc' | 'png' | 'pcm';
  width: number;
  height: number;
  fps: number;
  bitrateMbps: number;
  audioSampleRate: 44100 | 48000 | 96000;
  audioQualityKbps: number;
  hardwareAcceleration: boolean;
}

export interface CodecSupportReport {
  mp4H264: boolean;
  mp4Hevc: boolean;
  webmVp9: boolean;
  webmVp8: boolean;
  aacAudio: boolean;
  opusAudio: boolean;
  mediaRecorderWebm: boolean;
}

export async function detectExportCapabilities(width = 1920, height = 1080, fps = 30): Promise<CodecSupportReport> {
  const report: CodecSupportReport = {
    mp4H264: false,
    mp4Hevc: false,
    webmVp9: false,
    webmVp8: false,
    aacAudio: false,
    opusAudio: false,
    mediaRecorderWebm: typeof MediaRecorder !== 'undefined' && (
      MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ||
      MediaRecorder.isTypeSupported('video/webm;codecs=vp8') ||
      MediaRecorder.isTypeSupported('video/webm')
    ),
  };

  if (typeof VideoEncoder !== 'undefined') {
    const checkVideo = async (codec: string) => {
      try {
        const res = await VideoEncoder.isConfigSupported({
          codec,
          width,
          height,
          bitrate: 8_000_000,
          framerate: fps,
        });
        return Boolean(res.supported);
      } catch {
        return false;
      }
    };
    report.mp4H264 = await checkVideo('avc1.42002a');
    report.mp4Hevc = await checkVideo('hev1.1.6.L93.B0');
    report.webmVp9 = await checkVideo('vp09.00.10.08');
    report.webmVp8 = await checkVideo('vp8');
  }

  if (typeof AudioEncoder !== 'undefined') {
    const checkAudio = async (codec: string) => {
      try {
        const res = await AudioEncoder.isConfigSupported({
          codec,
          sampleRate: 48000,
          numberOfChannels: 2,
          bitrate: 192_000,
        });
        return Boolean(res.supported);
      } catch {
        return false;
      }
    };
    report.aacAudio = await checkAudio('mp4a.40.2');
    report.opusAudio = await checkAudio('opus');
  }

  return report;
}

export function getProjectDuration(project: Project): number {
  if (!project.clips || project.clips.length === 0) return 0;
  return Math.max(...project.clips.map((c) => c.startTime + c.duration), 0);
}

export function estimateExportSizeBytes(durationSec: number, config: ExportConfig): number {
  if (config.format === 'wav') {
    return Math.round(durationSec * config.audioSampleRate * 2 * 2);
  }
  if (config.format === 'png-sequence') {
    const frames = Math.ceil(durationSec * config.fps);
    return Math.round(frames * config.width * config.height * 0.35);
  }
  const videoBytes = (config.bitrateMbps * 1_000_000 * durationSec) / 8;
  const audioBytes = (config.audioQualityKbps * 1_000 * durationSec) / 8;
  return Math.round(videoBytes + audioBytes);
}

function encodeAudioBufferToWav(buffer: AudioBuffer): Blob {
  const numCh = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const length = buffer.length * numCh * 2;
  const arrayBuf = new ArrayBuffer(44 + length);
  const view = new DataView(arrayBuf);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + length, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numCh, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numCh * 2, true);
  view.setUint16(32, numCh * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, length, true);

  let offset = 44;
  const channels: Float32Array[] = [];
  for (let c = 0; c < numCh; c++) channels.push(buffer.getChannelData(c));
  for (let i = 0; i < buffer.length; i++) {
    for (let c = 0; c < numCh; c++) {
      const s = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([arrayBuf], { type: 'audio/wav' });
}

export interface ExportProgress {
  progress: number; // 0..100
  stage: string;
  currentFrame: number;
  totalFrames: number;
}

export async function exportProject(
  project: Project,
  config: ExportConfig,
  onProgress: (info: ExportProgress) => void,
  signal?: AbortSignal
): Promise<{ blob: Blob; filename: string; mimeType: string }> {
  const duration = getProjectDuration(project);
  if (duration <= 0.05) {
    throw new Error('Timeline is empty. Add at least one clip before exporting.');
  }

  // Ensure all referenced media blobs are loaded into memory
  for (const m of project.media) {
    if (m.kind === 'video' || m.kind === 'image' || m.kind === 'audio') {
      await ensureMediaLoaded(m.id, m.kind);
    }
  }

  const safeName = (config.fileName || project.settings.name || 'vexora_export').replace(/[^a-zA-Z0-9._-]/g, '_');

  // 1. WAV Audio-Only Export
  if (config.format === 'wav') {
    onProgress({ progress: 20, stage: 'Mixing audio tracks...', currentFrame: 0, totalFrames: 1 });
    const mixed = await renderOfflineAudioMix(project.clips, project.tracks, duration, config.audioSampleRate);
    if (!mixed) {
      throw new Error('No active unmuted audio clips found on the timeline to export.');
    }
    if (signal?.aborted) throw new Error('Export cancelled');
    onProgress({ progress: 90, stage: 'Encoding 16-bit PCM WAV...', currentFrame: 1, totalFrames: 1 });
    const blob = encodeAudioBufferToWav(mixed);
    onProgress({ progress: 100, stage: 'Complete', currentFrame: 1, totalFrames: 1 });
    return { blob, filename: `${safeName}.wav`, mimeType: 'audio/wav' };
  }

  const w = config.width % 2 === 0 ? config.width : config.width - 1;
  const h = config.height % 2 === 0 ? config.height : config.height - 1;
  const fps = Math.max(1, config.fps);
  const totalFrames = Math.max(1, Math.ceil(duration * fps));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;

  // 2. PNG Sequence ZIP Export
  if (config.format === 'png-sequence') {
    const zip = new JSZip();
    for (let f = 0; f < totalFrames; f++) {
      if (signal?.aborted) throw new Error('Export cancelled');
      const t = f / fps;
      await renderCompositionFrame(canvas, project, { width: w, height: h, time: t, seekVideos: true });
      const blob = await new Promise<Blob>((res, rej) =>
        canvas.toBlob((b) => (b ? res(b) : rej(new Error('PNG encode failed'))), 'image/png')
      );
      zip.file(`frame_${String(f + 1).padStart(5, '0')}.png`, blob);
      onProgress({
        progress: Math.round(((f + 1) / totalFrames) * 90),
        stage: `Rendering PNG frame ${f + 1} / ${totalFrames}`,
        currentFrame: f + 1,
        totalFrames,
      });
    }
    onProgress({ progress: 94, stage: 'Compressing PNG archive...', currentFrame: totalFrames, totalFrames });
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    onProgress({ progress: 100, stage: 'Complete', currentFrame: totalFrames, totalFrames });
    return { blob: zipBlob, filename: `${safeName}_png_sequence.zip`, mimeType: 'application/zip' };
  }

  // 3. MP4 or WebM via WebCodecs + Muxer (Preferred deterministic frame-accurate encoder)
  const caps = await detectExportCapabilities(w, h, fps);
  const wantMp4 = config.format === 'mp4';

  if (wantMp4 && !caps.mp4H264 && config.codec !== 'hevc') {
    throw new Error('H.264 MP4 WebCodecs encoding is not supported in this browser. Please select WebM or PNG Sequence instead.');
  }
  if (config.codec === 'hevc' && !caps.mp4Hevc) {
    throw new Error('H.265/HEVC encoding is not supported by this browser/hardware. Use H.264 MP4 or WebM VP9.');
  }

  const useWebCodecs = typeof VideoEncoder !== 'undefined' && (
    (wantMp4 && (caps.mp4H264 || caps.mp4Hevc)) ||
    (!wantMp4 && (caps.webmVp9 || caps.webmVp8))
  );

  if (useWebCodecs) {
    onProgress({ progress: 2, stage: 'Mixing timeline audio...', currentFrame: 0, totalFrames });
    const mixedAudio = await renderOfflineAudioMix(project.clips, project.tracks, duration, config.audioSampleRate).catch(() => null);
    const hasAudio = Boolean(mixedAudio && (wantMp4 ? caps.aacAudio : caps.opusAudio));

    const mp4Target = wantMp4 ? new Mp4Target() : null;
    const webmTarget = !wantMp4 ? new WebmTarget() : null;

    const mp4Muxer = wantMp4
      ? new Mp4Muxer({
          target: mp4Target!,
          video: {
            codec: config.codec === 'hevc' ? 'hevc' : 'avc',
            width: w,
            height: h,
          },
          audio: hasAudio ? { codec: 'aac', numberOfChannels: 2, sampleRate: config.audioSampleRate } : undefined,
          fastStart: 'in-memory',
        })
      : null;

    const webmMuxer = !wantMp4
      ? new WebmMuxer({
          target: webmTarget!,
          video: {
            codec: caps.webmVp9 && config.codec === 'vp9' ? 'V_VP9' : 'V_VP8',
            width: w,
            height: h,
            frameRate: fps,
          },
          audio: hasAudio ? { codec: 'A_OPUS', numberOfChannels: 2, sampleRate: config.audioSampleRate } : undefined,
        })
      : null;

    let encodeError: Error | null = null;
    const videoEncoder = new VideoEncoder({
      output: (chunk, meta) => {
        if (mp4Muxer) mp4Muxer.addVideoChunk(chunk, meta);
        if (webmMuxer) webmMuxer.addVideoChunk(chunk, meta);
      },
      error: (err) => {
        encodeError = err instanceof Error ? err : new Error(String(err));
      },
    });

    const videoCodecString = wantMp4
      ? (config.codec === 'hevc' ? 'hev1.1.6.L93.B0' : 'avc1.42002a')
      : (caps.webmVp9 && config.codec === 'vp9' ? 'vp09.00.10.08' : 'vp8');

    videoEncoder.configure({
      codec: videoCodecString,
      width: w,
      height: h,
      bitrate: Math.max(500_000, config.bitrateMbps * 1_000_000),
      framerate: fps,
      hardwareAcceleration: config.hardwareAcceleration ? 'prefer-hardware' : 'prefer-software',
    });

    const frameDurationUs = Math.round(1_000_000 / fps);

    for (let f = 0; f < totalFrames; f++) {
      if (signal?.aborted) {
        videoEncoder.close();
        throw new Error('Export cancelled');
      }
      if (encodeError) throw encodeError;

      const t = f / fps;
      await renderCompositionFrame(canvas, project, { width: w, height: h, time: t, seekVideos: true });
      const vf = new VideoFrame(canvas, {
        timestamp: f * frameDurationUs,
        duration: frameDurationUs,
      });
      videoEncoder.encode(vf, { keyFrame: f % Math.max(1, Math.round(fps * 2)) === 0 });
      vf.close();

      // Throttle encoder queue to avoid memory exhaustion
      if (videoEncoder.encodeQueueSize > 8) {
        await videoEncoder.flush();
      }

      onProgress({
        progress: Math.round(((f + 1) / totalFrames) * (hasAudio ? 85 : 95)),
        stage: `Encoding frame ${f + 1} / ${totalFrames}`,
        currentFrame: f + 1,
        totalFrames,
      });
    }

    await videoEncoder.flush();
    videoEncoder.close();

    if (hasAudio && mixedAudio && typeof AudioEncoder !== 'undefined' && typeof AudioData !== 'undefined') {
      onProgress({ progress: 90, stage: 'Encoding audio track...', currentFrame: totalFrames, totalFrames });
      const audioEncoder = new AudioEncoder({
        output: (chunk, meta) => {
          if (mp4Muxer) mp4Muxer.addAudioChunk(chunk, meta);
          if (webmMuxer) webmMuxer.addAudioChunk(chunk, meta);
        },
        error: (err) => {
          encodeError = err instanceof Error ? err : new Error(String(err));
        },
      });
      audioEncoder.configure({
        codec: wantMp4 ? 'mp4a.40.2' : 'opus',
        sampleRate: mixedAudio.sampleRate,
        numberOfChannels: 2,
        bitrate: config.audioQualityKbps * 1000,
      });

      const chunkSamples = 1024;
      const ch0 = mixedAudio.getChannelData(0);
      const ch1 = mixedAudio.numberOfChannels > 1 ? mixedAudio.getChannelData(1) : ch0;
      for (let off = 0; off < mixedAudio.length; off += chunkSamples) {
        if (signal?.aborted) break;
        const count = Math.min(chunkSamples, mixedAudio.length - off);
        const planar = new Float32Array(count * 2);
        planar.set(ch0.subarray(off, off + count), 0);
        planar.set(ch1.subarray(off, off + count), count);
        const ad = new AudioData({
          format: 'f32-planar',
          sampleRate: mixedAudio.sampleRate,
          numberOfFrames: count,
          numberOfChannels: 2,
          timestamp: Math.round((off / mixedAudio.sampleRate) * 1_000_000),
          data: planar,
        });
        audioEncoder.encode(ad);
        ad.close();
      }
      await audioEncoder.flush();
      audioEncoder.close();
    }

    onProgress({ progress: 98, stage: 'Finalizing container...', currentFrame: totalFrames, totalFrames });
    if (mp4Muxer && mp4Target) {
      mp4Muxer.finalize();
      const blob = new Blob([mp4Target.buffer], { type: 'video/mp4' });
      onProgress({ progress: 100, stage: 'Complete', currentFrame: totalFrames, totalFrames });
      return { blob, filename: `${safeName}.mp4`, mimeType: 'video/mp4' };
    }
    if (webmMuxer && webmTarget) {
      webmMuxer.finalize();
      const blob = new Blob([webmTarget.buffer], { type: 'video/webm' });
      onProgress({ progress: 100, stage: 'Complete', currentFrame: totalFrames, totalFrames });
      return { blob, filename: `${safeName}.webm`, mimeType: 'video/webm' };
    }
  }

  // 4. Fallback: MediaRecorder real-time WebM stream capture
  if (!caps.mediaRecorderWebm) {
    throw new Error('Neither WebCodecs nor MediaRecorder WebM encoding is available in this browser.');
  }

  const stream = canvas.captureStream(fps);
  const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm;codecs=vp8';
  const recorder = new MediaRecorder(stream, {
    mimeType: mime,
    videoBitsPerSecond: Math.max(500_000, config.bitrateMbps * 1_000_000),
  });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const donePromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
    recorder.onerror = () => reject(new Error('MediaRecorder encoding failed.'));
  });

  recorder.start(250);
  for (let f = 0; f < totalFrames; f++) {
    if (signal?.aborted) {
      recorder.stop();
      throw new Error('Export cancelled');
    }
    await renderCompositionFrame(canvas, project, { width: w, height: h, time: f / fps, seekVideos: true });
    await new Promise((r) => setTimeout(r, 1000 / fps));
    onProgress({
      progress: Math.round(((f + 1) / totalFrames) * 95),
      stage: `Recording frame ${f + 1} / ${totalFrames}`,
      currentFrame: f + 1,
      totalFrames,
    });
  }
  recorder.stop();
  const blob = await donePromise;
  onProgress({ progress: 100, stage: 'Complete', currentFrame: totalFrames, totalFrames });
  return { blob, filename: `${safeName}.webm`, mimeType: 'video/webm' };
}
