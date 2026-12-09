import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Crown, Download, Loader2, Lock, X } from 'lucide-react';
import {
  CodecSupportReport,
  ExportConfig,
  ExportFormat,
  ExportProgress,
  detectExportCapabilities,
  estimateExportSizeBytes,
  exportProject,
  getProjectDuration,
} from '../engine/exporter';
import { getProjectPremiumUsage } from '../storage/premiumService';
import { useVexora } from '../state/useVexoraStore';
import { formatBytes } from '../utils/math';

export const ExportModal: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const { project, settings, notify, premiumStatus, openPremiumModal } = useVexora();

  const [fileName, setFileName] = useState(project?.settings.name || 'VEXORA_Export');
  const [format, setFormat] = useState<ExportFormat>(settings.exportDefaults.format);
  const [codec, setCodec] = useState<ExportConfig['codec']>(settings.exportDefaults.codec);
  const [width, setWidth] = useState(project?.settings.width || 1920);
  const [height, setHeight] = useState(project?.settings.height || 1080);
  const [fps, setFps] = useState(project?.settings.fps || 30);
  const [bitrateMbps, setBitrateMbps] = useState(settings.exportDefaults.bitrateMbps || 12);
  const [audioSampleRate, setAudioSampleRate] = useState<44100 | 48000 | 96000>(
    project?.settings.audioSampleRate || 48000
  );
  const [audioQualityKbps, setAudioQualityKbps] = useState<number>(settings.exportDefaults.audioQualityKbps || 192);
  const [hardwareAccel, setHardwareAccel] = useState(settings.performance.hardwareAcceleration);

  const [caps, setCaps] = useState<CodecSupportReport | null>(null);
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [completedFile, setCompletedFile] = useState<{ url: string; filename: string; size: number } | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open || !project) return;
    setFileName(project.settings.name || 'VEXORA_Export');
    setFormat(settings.exportDefaults.format);
    setCodec(settings.exportDefaults.codec);
    setWidth(project.settings.width);
    setHeight(project.settings.height);
    setFps(project.settings.fps);
    setBitrateMbps(settings.exportDefaults.bitrateMbps || 12);
    setAudioSampleRate(settings.audio.sampleRate || project.settings.audioSampleRate || 48000);
    setAudioQualityKbps(settings.exportDefaults.audioQualityKbps || 192);
    setHardwareAccel(settings.performance.hardwareAcceleration);
    setErrorMsg(null);
    setProgress(null);
    setCompletedFile(null);
    detectExportCapabilities(project.settings.width, project.settings.height, project.settings.fps).then((rep) => {
      setCaps(rep);
      if (settings.exportDefaults.format === 'mp4' && !rep.mp4H264 && rep.mediaRecorderWebm) {
        setFormat('webm');
        setCodec('vp8');
      }
    });
  }, [open, project, settings]);

  const duration = useMemo(() => (project ? getProjectDuration(project) : 0), [project]);
  const premiumUsage = useMemo(() => getProjectPremiumUsage(project), [project]);
  const exportLocked = !premiumStatus.unlocked && premiumUsage.hasPremium;
  const estimatedSize = useMemo(
    () =>
      estimateExportSizeBytes(duration, {
        fileName,
        format,
        codec,
        width,
        height,
        fps,
        bitrateMbps,
        audioSampleRate,
        audioQualityKbps,
        hardwareAcceleration: hardwareAccel,
      }),
    [duration, fileName, format, codec, width, height, fps, bitrateMbps, audioSampleRate, audioQualityKbps, hardwareAccel]
  );

  if (!open || !project) return null;

  const handleStartExport = async () => {
    if (exportLocked) {
      openPremiumModal(`Export requires VEXORA Premium Pass (${premiumUsage.summary.slice(0, 3).join(', ')})`);
      return;
    }
    setErrorMsg(null);
    setCompletedFile(null);
    setExporting(true);
    const ac = new AbortController();
    abortRef.current = ac;

    try {
      const res = await exportProject(
        project,
        {
          fileName,
          format,
          codec,
          width,
          height,
          fps,
          bitrateMbps,
          audioSampleRate,
          audioQualityKbps,
          hardwareAcceleration: hardwareAccel,
        },
        (p) => setProgress(p),
        ac.signal
      );

      const url = URL.createObjectURL(res.blob);
      setCompletedFile({ url, filename: res.filename, size: res.blob.size });

      const a = document.createElement('a');
      a.href = url;
      a.download = res.filename;
      a.click();
      notify(`Exported "${res.filename}" (${formatBytes(res.blob.size)})`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMsg(msg);
      notify(msg, 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    setExporting(false);
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 overflow-y-auto">
      <div className="w-full max-w-xl rounded-2xl border border-[var(--vx-border)] bg-[var(--vx-surface)] text-[var(--vx-text)] shadow-2xl overflow-hidden my-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--vx-border)]">
          <div>
            <h2 className="font-display text-lg font-bold">Export Composition</h2>
            <p className="text-xs text-[var(--vx-text-muted)]">
              Renders every frame with effects, transitions, text, masks, 3D transforms, and mixed audio.
            </p>
          </div>
          <button
            onClick={onClose}
            disabled={exporting}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-[var(--vx-surface-2)] disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4 max-h-[74vh] overflow-y-auto text-xs">
          {exportLocked && (
            <div className="p-3.5 rounded-xl border border-amber-500/50 bg-amber-500/10 space-y-2">
              <div className="flex items-center gap-2 font-bold text-amber-300">
                <Lock className="w-4 h-4 shrink-0" />
                <span>Premium Features Used in This Project</span>
              </div>
              <p className="text-[11px] text-amber-100/85 leading-relaxed">
                Unlock the $3 VEXORA Premium Pass to export compositions using these premium tools, or remove/disable them to export for free:
              </p>
              <div className="flex flex-wrap gap-1">
                {premiumUsage.summary.slice(0, 8).map((item) => (
                  <span key={item} className="px-2 py-0.5 rounded bg-black/40 border border-amber-500/30 text-[10px] text-amber-200">
                    {item}
                  </span>
                ))}
                {premiumUsage.summary.length > 8 && (
                  <span className="px-2 py-0.5 text-[10px] text-amber-300 font-semibold">
                    +{premiumUsage.summary.length - 8} more
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => openPremiumModal(`Export uses ${premiumUsage.summary.length} Premium feature(s)`)}
                className="min-h-[36px] px-4 py-1.5 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-extrabold text-xs inline-flex items-center gap-1.5"
              >
                <Crown className="w-3.5 h-3.5" />
                <span>Unlock Premium Pass ($3)</span>
              </button>
            </div>
          )}

          {/* Codec Capability Matrix */}
          {caps && (
            <div className="p-3 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)] space-y-1">
              <div className="font-semibold text-[var(--vx-text)]">Browser Codec Support Detected</div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[var(--vx-text-muted)]">
                <span>MP4 H.264: <strong className={caps.mp4H264 ? 'text-emerald-400' : 'text-amber-400'}>{caps.mp4H264 ? 'Supported' : 'Unsupported'}</strong></span>
                <span>WebM VP9: <strong className={caps.webmVp9 ? 'text-emerald-400' : 'text-amber-400'}>{caps.webmVp9 ? 'Supported' : 'Fallback VP8'}</strong></span>
                <span>HEVC/H.265: <strong className={caps.mp4Hevc ? 'text-emerald-400' : 'text-slate-400'}>{caps.mp4Hevc ? 'Supported' : 'Not available in browser'}</strong></span>
                <span>PNG ZIP & WAV: <strong className="text-emerald-400">Always Supported</strong></span>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block font-semibold mb-1">File Name</label>
              <input
                type="text"
                value={fileName}
                onChange={(e) => setFileName(e.target.value)}
                disabled={exporting}
                className="w-full px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)]"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">Export Format</label>
              <select
                value={format}
                onChange={(e) => {
                  const f = e.target.value as ExportFormat;
                  setFormat(f);
                  if (f === 'mp4') setCodec('avc1');
                  else if (f === 'webm') setCodec(caps?.webmVp9 ? 'vp9' : 'vp8');
                  else if (f === 'png-sequence') setCodec('png');
                  else setCodec('pcm');
                }}
                disabled={exporting}
                className="w-full px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)]"
              >
                <option value="mp4">MP4 Video (H.264 / HEVC)</option>
                <option value="webm">WebM Video (VP9 / VP8)</option>
                <option value="png-sequence">PNG Image Sequence (.zip)</option>
                <option value="wav">Audio Only (16-bit PCM WAV)</option>
              </select>
            </div>

            {(format === 'mp4' || format === 'webm') && (
              <div>
                <label className="block font-semibold mb-1">Video Codec</label>
                <select
                  value={codec}
                  onChange={(e) => setCodec(e.target.value as ExportConfig['codec'])}
                  disabled={exporting}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)]"
                >
                  {format === 'mp4' ? (
                    <>
                      <option value="avc1">H.264 (AVC)</option>
                      <option value="hevc" disabled={!caps?.mp4Hevc}>H.265 / HEVC {!caps?.mp4Hevc ? '(Unsupported)' : ''}</option>
                    </>
                  ) : (
                    <>
                      <option value="vp9">VP9 (High Efficiency)</option>
                      <option value="vp8">VP8 (Broad Compatibility)</option>
                    </>
                  )}
                </select>
              </div>
            )}

            {format !== 'wav' && (
              <div>
                <label className="block font-semibold mb-1">Resolution Preset</label>
                <select
                  value={`${width}x${height}`}
                  onChange={(e) => {
                    const [w, h] = e.target.value.split('x').map(Number);
                    setWidth(w);
                    setHeight(h);
                  }}
                  disabled={exporting}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] font-mono-num"
                >
                  <option value={`${project.settings.width}x${project.settings.height}`}>
                    Project Native ({project.settings.width}×{project.settings.height})
                  </option>
                  <option value="3840x2160">3840 × 2160 (4K)</option>
                  <option value="1920x1080">1920 × 1080 (1080p)</option>
                  <option value="1280x720">1280 × 720 (720p)</option>
                  <option value="1080x1920">1080 × 1920 (Vertical)</option>
                </select>
              </div>
            )}

            {format !== 'wav' && (
              <div>
                <label className="block font-semibold mb-1">Frame Rate (FPS)</label>
                <select
                  value={fps}
                  onChange={(e) => setFps(Number(e.target.value))}
                  disabled={exporting}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] font-mono-num"
                >
                  {[24, 25, 30, 50, 60].map((f) => (
                    <option key={f} value={f}>{f} FPS</option>
                  ))}
                </select>
              </div>
            )}

            {(format === 'mp4' || format === 'webm') && (
              <div>
                <label className="block font-semibold mb-1">Video Bitrate (Mbps): {bitrateMbps} Mbps</label>
                <input
                  type="range"
                  min={2}
                  max={40}
                  value={bitrateMbps}
                  onChange={(e) => setBitrateMbps(Number(e.target.value))}
                  disabled={exporting}
                  className="vx-slider w-full mt-2"
                />
              </div>
            )}

            <div>
              <label className="block font-semibold mb-1">Audio Sample Rate</label>
              <select
                value={audioSampleRate}
                onChange={(e) => setAudioSampleRate(Number(e.target.value) as 44100 | 48000 | 96000)}
                disabled={exporting}
                className="w-full px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] font-mono-num"
              >
                <option value={44100}>44,100 Hz</option>
                <option value={48000}>48,000 Hz</option>
                <option value={96000}>96,000 Hz</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold mb-1">Audio Bitrate</label>
              <select
                value={audioQualityKbps}
                onChange={(e) => setAudioQualityKbps(Number(e.target.value))}
                disabled={exporting}
                className="w-full px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] font-mono-num"
              >
                <option value={128}>128 kbps</option>
                <option value={192}>192 kbps (Recommended)</option>
                <option value={256}>256 kbps</option>
                <option value={320}>320 kbps</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs pt-1">
            <input
              type="checkbox"
              checked={hardwareAccel}
              onChange={(e) => setHardwareAccel(e.target.checked)}
              disabled={exporting}
              className="w-4 h-4 accent-violet-600"
            />
            <span>Prefer GPU / Hardware Encoding Acceleration (when supported by device)</span>
          </label>

          <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-[var(--vx-surface-2)] text-[11px] font-mono-num">
            <span>Timeline Duration: {duration.toFixed(2)}s</span>
            <span>Estimated Size: ~{formatBytes(estimatedSize)}</span>
          </div>

          {exporting && progress && (
            <div className="space-y-2 p-3 rounded-xl border border-violet-500/40 bg-violet-500/10">
              <div className="flex items-center justify-between font-semibold">
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-violet-400" />
                  {progress.stage}
                </span>
                <span className="font-mono-num">{progress.progress}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-black/40 overflow-hidden">
                <div
                  style={{ width: `${progress.progress}%` }}
                  className="h-full bg-gradient-to-r from-violet-500 to-blue-500 transition-all"
                />
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {completedFile && (
            <div className="p-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-emerald-300 font-semibold">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Ready: {completedFile.filename} ({formatBytes(completedFile.size)})</span>
              </div>
              <a
                href={completedFile.url}
                download={completedFile.filename}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold shrink-0"
              >
                Download Again
              </a>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-[var(--vx-border)] bg-[var(--vx-surface-2)]">
          {exporting ? (
            <button
              onClick={handleCancel}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold"
            >
              Cancel Export
            </button>
          ) : (
            <>
              <button
                onClick={onClose}
                className="min-h-[40px] px-4 py-2 rounded-lg border border-[var(--vx-border)] text-xs font-medium"
              >
                Close
              </button>
              <button
                onClick={handleStartExport}
                disabled={duration <= 0.05 || exportLocked}
                className="min-h-[40px] px-5 py-2 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-40"
              >
                {exportLocked ? <Lock className="w-4 h-4" /> : <Download className="w-4 h-4" />}
                <span>{exportLocked ? 'Unlock Premium to Export' : 'Start Export'}</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
