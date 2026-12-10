import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Diamond,
  Magnet,
  Music,
  Plus,
  Scissors,
  Sparkles,
  Trash2,
  Wand2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { getCachedAudioBuffer } from '../engine/audioEngine';
import { useVexora } from '../state/useVexoraStore';
import { BeatMarker } from '../types/vexora';
import { createDefaultBeatSettings, createDefaultBeatSyncConfig } from '../utils/defaults';
import { clamp } from '../utils/math';

export const BeatEditorPanel: React.FC = () => {
  const {
    project,
    selectedClipId,
    currentTime,
    setCurrentTime,
    updateBeatSettings,
    runAutoBeatDetection,
    addBeatMarkerAtPlayhead,
    updateBeatMarker,
    deleteBeatMarker,
    clearBeatMarkers,
    toggleBeatSnapping,
    autoCutClipAtBeats,
    snapSelectedKeyframesToBeats,
    snapClipTransitionsToBeats,
    applyBeatPulseToClip,
  } = useVexora();

  const [detectProgress, setDetectProgress] = useState<number | null>(null);
  const [strongCutOnly, setStrongCutOnly] = useState(false);
  const [waveZoom, setWaveZoom] = useState(1);
  const [draggingMarkerId, setDraggingMarkerId] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const settings = useMemo(
    () => project?.beatSettings || createDefaultBeatSettings(),
    [project?.beatSettings]
  );
  const markers = useMemo(() => project?.beatMarkers || [], [project?.beatMarkers]);
  const strongCount = useMemo(() => markers.filter((m) => m.isStrong).length, [markers]);
  const selectedClip = useMemo(
    () => project?.clips.find((c) => c.id === selectedClipId),
    [project?.clips, selectedClipId]
  );

  // Audio tracks & total span for waveform preview
  const audioTracks = useMemo(
    () => (project?.tracks || []).filter((t) => t.type === 'audio' || project?.clips.some((c) => c.trackId === t.id && c.mediaId && project.media.find((m) => m.id === c.mediaId)?.hasAudio)),
    [project?.tracks, project?.clips, project?.media]
  );

  const totalSpan = useMemo(() => {
    if (!project || project.clips.length === 0) return 15;
    return Math.max(8, ...project.clips.map((c) => c.startTime + c.duration), ...(markers.map((m) => m.time + 1)));
  }, [project, markers]);

  // Draw real audio waveform + beat markers onto the Beat Editor zoomable canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !project) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle studio grid backdrop
    ctx.fillStyle = '#090912';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
    ctx.lineWidth = 1;
    const stepGrid = Math.max(1, Math.floor(totalSpan / (10 * waveZoom)));
    for (let s = 0; s <= totalSpan; s += stepGrid) {
      const gx = (s / totalSpan) * w;
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
      ctx.stroke();
      ctx.fillStyle = 'rgba(148, 163, 184, 0.5)';
      ctx.font = '9px monospace';
      ctx.fillText(`${s}s`, gx + 2, 10);
    }

    // Center baseline
    ctx.strokeStyle = 'rgba(139, 92, 246, 0.25)';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.56);
    ctx.lineTo(w, h * 0.56);
    ctx.stroke();

    // Render waveform bars from project's decoded audio buffers / media waveform peaks
    const relevantClips = project.clips.filter((c) => {
      if (!c.mediaId) return false;
      if (settings.audioTrackId !== 'all' && c.trackId !== settings.audioTrackId) return false;
      return Boolean(getCachedAudioBuffer(c.mediaId) || project.media.find((m) => m.id === c.mediaId)?.waveform?.length);
    });

    const barCount = Math.floor(w / 2);
    const amplitudes = new Float32Array(barCount);
    for (const clip of relevantClips) {
      const buf = clip.mediaId ? getCachedAudioBuffer(clip.mediaId) : undefined;
      const asset = clip.mediaId ? project.media.find((m) => m.id === clip.mediaId) : undefined;
      const peaks = asset?.waveform || [];

      const bx0 = clamp(Math.floor((clip.startTime / totalSpan) * barCount), 0, barCount - 1);
      const bx1 = clamp(Math.ceil(((clip.startTime + clip.duration) / totalSpan) * barCount), 0, barCount - 1);
      for (let b = bx0; b <= bx1; b++) {
        const timelineT = (b / barCount) * totalSpan;
        const localFrac = clamp((timelineT - clip.startTime) / Math.max(0.05, clip.duration), 0, 1);
        let amp = 0;
        if (buf) {
          const data = buf.getChannelData(0);
          const srcT = clip.sourceStart + localFrac * clip.duration * (clip.speed || 1);
          const idx = clamp(Math.floor((srcT % Math.max(0.01, buf.duration)) * buf.sampleRate), 0, data.length - 1);
          let pk = 0;
          for (let k = 0; k < 256 && idx + k < data.length; k += 8) {
            pk = Math.max(pk, Math.abs(data[idx + k]));
          }
          amp = pk;
        } else if (peaks.length > 0) {
          const pIdx = clamp(Math.floor(localFrac * peaks.length), 0, peaks.length - 1);
          amp = peaks[pIdx] || 0;
        }
        amplitudes[b] = Math.max(amplitudes[b], amp);
      }
    }

    ctx.fillStyle = 'rgba(56, 189, 248, 0.55)';
    for (let b = 0; b < barCount; b++) {
      const amp = amplitudes[b];
      if (amp <= 0.002) continue;
      const barH = Math.max(2, amp * h * 0.58);
      ctx.fillRect(b * 2, h * 0.56 - barH / 2, 1.5, barH);
    }

    // Highlight active start/end window if bounded
    if (settings.startTime > 0 || settings.endTime > settings.startTime) {
      const x0 = (clamp(settings.startTime, 0, totalSpan) / totalSpan) * w;
      const x1 = settings.endTime > settings.startTime ? (clamp(settings.endTime, 0, totalSpan) / totalSpan) * w : w;
      ctx.fillStyle = 'rgba(139, 92, 246, 0.1)';
      ctx.fillRect(x0, 0, Math.max(2, x1 - x0), h);
    }

    // Draw Beat Markers on top
    const markerR = settings.markerSize === 'lg' ? 5 : settings.markerSize === 'sm' ? 3 : 4;
    for (const m of markers) {
      const mx = (m.time / totalSpan) * w;
      if (mx < -4 || mx > w + 4) continue;
      ctx.save();
      ctx.strokeStyle = m.color || settings.markerColor || '#f43f5e';
      ctx.globalAlpha = m.isStrong ? 0.95 : 0.6;
      ctx.lineWidth = m.isStrong ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(mx, m.isStrong ? 12 : 22);
      ctx.lineTo(mx, h);
      ctx.stroke();

      // Diamond handle at top
      ctx.fillStyle = m.isStrong ? '#fbbf24' : (m.color || settings.markerColor || '#f43f5e');
      ctx.beginPath();
      ctx.moveTo(mx, 14 - markerR);
      ctx.lineTo(mx + markerR, 14);
      ctx.lineTo(mx, 14 + markerR);
      ctx.lineTo(mx - markerR, 14);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Playhead needle
    const px = clamp((currentTime / totalSpan) * w, 0, w);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, h);
    ctx.stroke();
  }, [project, markers, settings, currentTime, totalSpan, waveZoom]);

  const timeFromClientX = (clientX: number): number => {
    const canvas = canvasRef.current;
    if (!canvas) return 0;
    const rect = canvas.getBoundingClientRect();
    const frac = clamp((clientX - rect.left) / Math.max(1, rect.width), 0, 1);
    return Number((frac * totalSpan).toFixed(3));
  };

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const tClick = timeFromClientX(e.clientX);
    const tolSec = Math.max(0.14, totalSpan / (120 * waveZoom));
    let hit: BeatMarker | null = null;
    let bestD = tolSec;
    for (const m of markers) {
      const d = Math.abs(m.time - tClick);
      if (d <= bestD) {
        bestD = d;
        hit = m;
      }
    }
    if (hit) {
      setDraggingMarkerId(hit.id);
      setCurrentTime(hit.time);
    } else {
      setCurrentTime(tClick);
    }
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!draggingMarkerId) return;
    const nextT = timeFromClientX(e.clientX);
    updateBeatMarker(draggingMarkerId, { time: nextT }, false);
    setCurrentTime(nextT);
  };

  const handleCanvasMouseUp = () => {
    if (draggingMarkerId) setDraggingMarkerId(null);
  };

  const handleRunDetect = async () => {
    if (detectProgress !== null) return;
    setDetectProgress(0);
    try {
      await runAutoBeatDetection((pct) => setDetectProgress(pct));
    } finally {
      setDetectProgress(null);
    }
  };

  if (!project) return null;

  return (
    <div className="space-y-3 text-xs pb-4">
      {/* Free Beat Engine Banner */}
      <div className="p-2.5 rounded-xl bg-gradient-to-r from-rose-500/15 via-violet-600/15 to-blue-600/15 border border-rose-500/35 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-bold text-rose-200">
            <Music className="w-4 h-4 text-rose-400" />
            <span>Auto Beat & Sync Studio</span>
          </div>
          <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold">
            100% FREE
          </span>
        </div>
        <p className="text-[11px] text-[var(--vx-text-muted)] leading-snug">
          Detects real transients, kicks & tempo from your track audio—never fake fixed intervals. Drag any beat marker directly on the waveform or ruler.
        </p>

        {/* Source Track + AUTO BEAT CTA */}
        <div className="flex flex-col sm:flex-row gap-2">
          <select
            value={settings.audioTrackId}
            onChange={(e) => updateBeatSettings({ audioTrackId: e.target.value })}
            className="flex-1 px-2.5 py-1.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface)] text-xs"
          >
            <option value="all">All Active Audio Tracks</option>
            {audioTracks.map((t) => (
              <option key={t.id} value={t.id}>
                Track: {t.name}
              </option>
            ))}
          </select>
          <button
            onClick={handleRunDetect}
            disabled={detectProgress !== null}
            className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-rose-500 to-violet-600 hover:brightness-110 text-white font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-60 shrink-0"
          >
            <Activity className="w-3.5 h-3.5" />
            <span>{detectProgress !== null ? `Analyzing ${detectProgress}%` : 'AUTO BEAT'}</span>
          </button>
        </div>

        {detectProgress !== null && (
          <div className="w-full h-1.5 rounded-full bg-[var(--vx-surface)] overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-rose-500 to-violet-500 transition-all duration-150"
              style={{ width: `${detectProgress}%` }}
            />
          </div>
        )}

        {/* BPM & Counts Summary */}
        <div className="grid grid-cols-3 gap-1.5 text-center pt-0.5">
          <div className="p-1.5 rounded-lg bg-[var(--vx-surface)] border border-[var(--vx-border)]">
            <div className="text-[10px] text-[var(--vx-text-muted)]">Tempo</div>
            <div className="font-mono-num font-bold text-rose-300">
              {settings.estimatedBpm > 0 ? `${settings.estimatedBpm} BPM` : '— BPM'}
            </div>
          </div>
          <div className="p-1.5 rounded-lg bg-[var(--vx-surface)] border border-[var(--vx-border)]">
            <div className="text-[10px] text-[var(--vx-text-muted)]">All Beats</div>
            <div className="font-mono-num font-bold text-white">{markers.length}</div>
          </div>
          <div className="p-1.5 rounded-lg bg-[var(--vx-surface)] border border-[var(--vx-border)]">
            <div className="text-[10px] text-[var(--vx-text-muted)]">Strong Peaks</div>
            <div className="font-mono-num font-bold text-amber-300">{strongCount}</div>
          </div>
        </div>
      </div>

      {/* Interactive Zoomable Waveform & Beat Marker Canvas */}
      <div className="p-2.5 rounded-xl bg-[var(--vx-surface-2)] border border-[var(--vx-border)] space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-bold text-[11px] text-cyan-300">Waveform & Beat Markers (Click Seek / Drag Marker)</span>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setWaveZoom((z) => clamp(Number((z - 0.5).toFixed(1)), 1, 6))}
              className="p-1 rounded bg-[var(--vx-surface)] border border-[var(--vx-border)]"
              title="Zoom Out Waveform"
            >
              <ZoomOut className="w-3 h-3" />
            </button>
            <span className="font-mono-num text-[10px] w-7 text-center">{waveZoom}x</span>
            <button
              onClick={() => setWaveZoom((z) => clamp(Number((z + 0.5).toFixed(1)), 1, 6))}
              className="p-1 rounded bg-[var(--vx-surface)] border border-[var(--vx-border)]"
              title="Zoom In Waveform"
            >
              <ZoomIn className="w-3 h-3" />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg border border-[var(--vx-border)] bg-[#090912]">
          <canvas
            ref={canvasRef}
            width={Math.round(320 * waveZoom)}
            height={112}
            onMouseDown={handleCanvasMouseDown}
            onMouseMove={handleCanvasMouseMove}
            onMouseUp={handleCanvasMouseUp}
            onMouseLeave={handleCanvasMouseUp}
            className="h-28 cursor-crosshair block"
            style={{ width: `${Math.round(100 * waveZoom)}%` }}
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => addBeatMarkerAtPlayhead(currentTime, true)}
            className="px-2 py-1 rounded bg-rose-500/20 border border-rose-500/40 text-rose-200 font-semibold text-[11px] inline-flex items-center gap-1"
            title="Shortcut: Press M while editing"
          >
            <Plus className="w-3 h-3" /> Beat @ Playhead (M)
          </button>
          <button
            onClick={() => addBeatMarkerAtPlayhead(currentTime, false)}
            className="px-2 py-1 rounded bg-[var(--vx-surface)] border border-[var(--vx-border)] text-[11px]"
          >
            + Sub-Beat
          </button>
          {markers.length > 0 && (
            <button
              onClick={() => clearBeatMarkers()}
              className="ml-auto px-2 py-1 rounded text-rose-400 hover:bg-rose-500/10 text-[11px] inline-flex items-center gap-1"
            >
              <Trash2 className="w-3 h-3" /> Clear All
            </button>
          )}
        </div>
      </div>

      {/* Detection Sensitivity, Detail Mode & Appearance Settings */}
      <div className="p-2.5 rounded-xl bg-[var(--vx-surface-2)] border border-[var(--vx-border)] space-y-2.5">
        <div className="font-bold text-[11px]">Detection & Marker Settings</div>

        <label className="block space-y-1">
          <div className="flex justify-between">
            <span>Beat Sensitivity</span>
            <span className="font-mono-num">{settings.sensitivity}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={settings.sensitivity}
            onChange={(e) => updateBeatSettings({ sensitivity: Number(e.target.value) })}
            className="vx-slider w-full"
          />
        </label>

        <label className="block space-y-1">
          <div className="flex justify-between">
            <span>Minimum Beat Strength</span>
            <span className="font-mono-num">{settings.minBeatStrength}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={90}
            value={settings.minBeatStrength}
            onChange={(e) => updateBeatSettings({ minBeatStrength: Number(e.target.value) })}
            className="vx-slider w-full"
          />
        </label>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[10px] text-[var(--vx-text-muted)] mb-1">Detail Mode</label>
            <select
              value={settings.detailMode}
              onChange={(e) => updateBeatSettings({ detailMode: e.target.value as 'strong' | 'detailed' })}
              className="w-full px-2 py-1.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface)]"
            >
              <option value="detailed">Detailed Beats</option>
              <option value="strong">Strong Beats Only</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] text-[var(--vx-text-muted)] mb-1">Marker Size</label>
            <select
              value={settings.markerSize}
              onChange={(e) => updateBeatSettings({ markerSize: e.target.value as 'sm' | 'md' | 'lg' })}
              className="w-full px-2 py-1.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface)]"
            >
              <option value="sm">Compact</option>
              <option value="md">Standard</option>
              <option value="lg">Large</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 items-center">
          <label className="space-y-0.5">
            <span className="block text-[10px] text-[var(--vx-text-muted)]">Start (s)</span>
            <input
              type="number"
              min={0}
              step={0.5}
              value={settings.startTime}
              onChange={(e) => updateBeatSettings({ startTime: Math.max(0, Number(e.target.value) || 0) })}
              className="w-full px-2 py-1 rounded border border-[var(--vx-border)] bg-[var(--vx-surface)] font-mono-num"
            />
          </label>
          <label className="space-y-0.5">
            <span className="block text-[10px] text-[var(--vx-text-muted)]">End (0=All)</span>
            <input
              type="number"
              min={0}
              step={0.5}
              value={settings.endTime}
              onChange={(e) => updateBeatSettings({ endTime: Math.max(0, Number(e.target.value) || 0) })}
              className="w-full px-2 py-1 rounded border border-[var(--vx-border)] bg-[var(--vx-surface)] font-mono-num"
            />
          </label>
          <label className="space-y-0.5">
            <span className="block text-[10px] text-[var(--vx-text-muted)]">Color</span>
            <input
              type="color"
              value={settings.markerColor}
              onChange={(e) => updateBeatSettings({ markerColor: e.target.value })}
              className="w-full h-7 rounded border border-[var(--vx-border)] bg-transparent cursor-pointer"
            />
          </label>
        </div>
      </div>

      {/* Beat Synchronization Tools (Snapping, Auto-Cut, Keyframe & Transition Sync) */}
      <div className="p-2.5 rounded-xl bg-[var(--vx-surface-2)] border border-[var(--vx-border)] space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-bold text-[11px] text-amber-300">Timeline Beat Sync Actions</span>
          <button
            onClick={toggleBeatSnapping}
            className={`px-2 py-0.5 rounded text-[10px] font-bold inline-flex items-center gap-1 ${
              project.beatSnapping !== false
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                : 'bg-[var(--vx-surface)] text-[var(--vx-text-muted)] border border-[var(--vx-border)]'
            }`}
          >
            <Magnet className="w-3 h-3" />
            <span>Snap: {project.beatSnapping !== false ? 'ON' : 'OFF'}</span>
          </button>
        </div>

        <label className="flex items-center justify-between text-[11px]">
          <span>Cut / Snap Using Strong Beats Only</span>
          <input
            type="checkbox"
            checked={strongCutOnly}
            onChange={(e) => setStrongCutOnly(e.target.checked)}
            className="accent-rose-500"
          />
        </label>

        <div className="grid grid-cols-1 gap-1.5">
          <button
            onClick={() => autoCutClipAtBeats(undefined, strongCutOnly)}
            disabled={!selectedClip || markers.length === 0}
            className="w-full py-1.5 px-2.5 rounded-lg bg-[var(--vx-surface)] hover:border-rose-500 border border-[var(--vx-border)] font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
          >
            <Scissors className="w-3.5 h-3.5 text-rose-400" />
            <span>Auto-Cut Selected Clip on Beats</span>
          </button>
          <button
            onClick={() => snapSelectedKeyframesToBeats(undefined, strongCutOnly)}
            disabled={!selectedClip || markers.length === 0}
            className="w-full py-1.5 px-2.5 rounded-lg bg-[var(--vx-surface)] hover:border-amber-500 border border-[var(--vx-border)] font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
          >
            <Diamond className="w-3.5 h-3.5 text-amber-400" />
            <span>Snap Clip Keyframes to Beats</span>
          </button>
          <button
            onClick={() => snapClipTransitionsToBeats()}
            disabled={!selectedClip || markers.length === 0}
            className="w-full py-1.5 px-2.5 rounded-lg bg-[var(--vx-surface)] hover:border-violet-500 border border-[var(--vx-border)] font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
          >
            <Wand2 className="w-3.5 h-3.5 text-violet-400" />
            <span>Align Clip Edges & Transitions to Beats</span>
          </button>
        </div>
      </div>

      {/* Selected Clip Beat-Synced Animations */}
      {selectedClip && selectedClip.kind !== 'audio' && (
        <div className="p-2.5 rounded-xl bg-[var(--vx-surface-2)] border border-violet-500/35 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-[11px] flex items-center gap-1 text-violet-300">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Pulse Clip: {selectedClip.name}</span>
            </span>
            <input
              type="checkbox"
              checked={Boolean(selectedClip.beatSync?.enabled)}
              onChange={(e) => applyBeatPulseToClip(selectedClip.id, { enabled: e.target.checked })}
              className="accent-violet-500"
            />
          </div>

          {selectedClip.beatSync?.enabled && (
            <div className="space-y-2">
              {(() => {
                const bs = selectedClip.beatSync || createDefaultBeatSyncConfig();
                return (
                  <>
                    <select
                      value={bs.beatFilter}
                      onChange={(e) => applyBeatPulseToClip(selectedClip.id, { beatFilter: e.target.value as 'all' | 'strong' })}
                      className="w-full px-2 py-1 rounded border border-[var(--vx-border)] bg-[var(--vx-surface)]"
                    >
                      <option value="all">Trigger on All Beats</option>
                      <option value="strong">Trigger on Strong Beats Only</option>
                    </select>
                    {([
                      ['Scale Pulse', 'scalePulse', 0, 60, '%'],
                      ['Flash Brightness', 'brightnessFlash', 0, 100, '%'],
                      ['Shape Bounce', 'shapeBounce', 0, 80, 'px'],
                      ['Image Beat Zoom', 'imageZoom', 0, 50, '%'],
                      ['Particle React', 'particleReact', 0, 200, '%'],
                      ['Rotation Kick', 'rotationStep', -45, 45, '°'],
                    ] as const).map(([label, key, min, max, unit]) => (
                      <label key={key} className="block space-y-0.5">
                        <div className="flex justify-between text-[11px]">
                          <span>{label}</span>
                          <span className="font-mono-num">{bs[key]}{unit}</span>
                        </div>
                        <input
                          type="range"
                          min={min}
                          max={max}
                          value={bs[key]}
                          onChange={(e) => applyBeatPulseToClip(selectedClip.id, { [key]: Number(e.target.value) })}
                          className="vx-slider w-full"
                        />
                      </label>
                    ))}
                  </>
                );
              })()}
            </div>
          )}
        </div>
      )}

      {/* Individual Beat Markers List for Exact Fine-Tuning */}
      {markers.length > 0 && (
        <div className="p-2.5 rounded-xl bg-[var(--vx-surface-2)] border border-[var(--vx-border)] space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-bold text-[11px]">Beat Markers ({markers.length})</span>
            <span className="text-[10px] text-[var(--vx-text-muted)]">Click to Jump</span>
          </div>
          <div className="max-h-40 overflow-y-auto space-y-1 pr-1">
            {markers.slice(0, 120).map((m, idx) => (
              <div
                key={m.id}
                onClick={() => setCurrentTime(m.time)}
                className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-[var(--vx-surface)] hover:border-rose-500/40 border border-transparent cursor-pointer"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: m.isStrong ? '#fbbf24' : m.color }}
                  />
                  <span className="font-mono-num text-[11px]">{m.time.toFixed(2)}s</span>
                  <span className="text-[10px] text-[var(--vx-text-muted)]">
                    #{idx + 1} · {Math.round(m.strength * 100)}%
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      updateBeatMarker(m.id, { isStrong: !m.isStrong });
                    }}
                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                      m.isStrong ? 'bg-amber-500/20 text-amber-300' : 'bg-[var(--vx-surface-2)] text-[var(--vx-text-muted)]'
                    }`}
                  >
                    {m.isStrong ? 'STRONG' : 'SUB'}
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteBeatMarker(m.id);
                    }}
                    className="text-rose-400 hover:text-rose-300 px-1 text-[10px]"
                    title="Delete beat marker"
                  >
                    ✕
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
