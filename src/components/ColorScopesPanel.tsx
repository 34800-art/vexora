import React, { useEffect, useRef, useState } from 'react';
import { Activity, RotateCcw } from 'lucide-react';
import { AdjustSettings } from '../types/vexora';
import { clamp } from '../utils/math';

export interface ColorScopesSnapshot {
  width: number;
  height: number;
  waveformCols: number;
  waveformRows: number;
  waveform: Uint16Array;
  paradeR: Uint16Array;
  paradeG: Uint16Array;
  paradeB: Uint16Array;
  vectorSize: number;
  vector: Uint16Array;
  avgLuma: number;
  peakLuma: number;
  minLuma: number;
}

export function computeColorScopesFromPixels(
  data: Uint8ClampedArray,
  width: number,
  height: number
): ColorScopesSnapshot {
  const waveformCols = 128;
  const waveformRows = 64;
  const vectorSize = 96;
  const waveform = new Uint16Array(waveformCols * waveformRows);
  const paradeR = new Uint16Array(waveformCols * waveformRows);
  const paradeG = new Uint16Array(waveformCols * waveformRows);
  const paradeB = new Uint16Array(waveformCols * waveformRows);
  const vector = new Uint16Array(vectorSize * vectorSize);

  const stepX = Math.max(1, Math.floor(width / 160));
  const stepY = Math.max(1, Math.floor(height / 96));
  let sumLuma = 0;
  let count = 0;
  let peakLuma = 0;
  let minLuma = 255;

  for (let y = 0; y < height; y += stepY) {
    for (let x = 0; x < width; x += stepX) {
      const i = (y * width + x) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const lum = r * 0.299 + g * 0.587 + b * 0.114;

      sumLuma += lum;
      count++;
      if (lum > peakLuma) peakLuma = lum;
      if (lum < minLuma) minLuma = lum;

      const col = clamp(Math.floor((x / Math.max(1, width)) * waveformCols), 0, waveformCols - 1);
      const yRow = clamp(waveformRows - 1 - Math.floor((lum / 255) * (waveformRows - 1)), 0, waveformRows - 1);
      const rRow = clamp(waveformRows - 1 - Math.floor((r / 255) * (waveformRows - 1)), 0, waveformRows - 1);
      const gRow = clamp(waveformRows - 1 - Math.floor((g / 255) * (waveformRows - 1)), 0, waveformRows - 1);
      const bRow = clamp(waveformRows - 1 - Math.floor((b / 255) * (waveformRows - 1)), 0, waveformRows - 1);

      waveform[yRow * waveformCols + col]++;
      paradeR[rRow * waveformCols + col]++;
      paradeG[gRow * waveformCols + col]++;
      paradeB[bRow * waveformCols + col]++;

      // Rec.709 / Rec.601 Cb / Cr projection centered in [0..vectorSize-1]
      const cb = -0.168736 * r - 0.331264 * g + 0.5 * b; // -128..128
      const cr = 0.5 * r - 0.418688 * g - 0.081312 * b; // -128..128
      const vx = clamp(Math.floor(((cb + 128) / 256) * vectorSize), 0, vectorSize - 1);
      const vy = clamp(vectorSize - 1 - Math.floor(((cr + 128) / 256) * vectorSize), 0, vectorSize - 1);
      vector[vy * vectorSize + vx]++;
    }
  }

  return {
    width,
    height,
    waveformCols,
    waveformRows,
    waveform,
    paradeR,
    paradeG,
    paradeB,
    vectorSize,
    vector,
    avgLuma: count > 0 ? Math.round((sumLuma / count / 255) * 100) : 0,
    peakLuma: count > 0 ? Math.round((peakLuma / 255) * 100) : 0,
    minLuma: count > 0 ? Math.round((minLuma / 255) * 100) : 0,
  };
}

export const ColorScopesPanel: React.FC<{
  getPreviewCanvas?: () => HTMLCanvasElement | null;
  renderRevision?: number;
}> = ({ getPreviewCanvas, renderRevision = 0 }) => {
  const [scopeMode, setScopeMode] = useState<'waveform' | 'parade' | 'vectorscope'>('waveform');
  const [metrics, setMetrics] = useState({ avg: 0, peak: 0, min: 0 });
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const draw = () => {
      const target = canvasRef.current;
      if (!target) return;
      const ctx = target.getContext('2d');
      if (!ctx) return;
      const W = target.width;
      const H = target.height;

      ctx.fillStyle = '#07080d';
      ctx.fillRect(0, 0, W, H);

      // Subtle IRE graticule lines
      ctx.strokeStyle = 'rgba(148,163,184,0.14)';
      ctx.lineWidth = 1;
      for (let i = 1; i <= 4; i++) {
        const y = (i / 5) * H;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }

      const srcCanvas = getPreviewCanvas?.() || (document.querySelector('[data-vexora-preview-canvas="true"]') as HTMLCanvasElement | null);
      if (!srcCanvas || srcCanvas.width < 2 || srcCanvas.height < 2) {
        ctx.fillStyle = '#71717a';
        ctx.font = '11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Waiting for active frame', W / 2, H / 2);
        return;
      }

      // Sample scaled copy for fast real-time scope computation
      const sw = 160;
      const sh = 90;
      const tmp = document.createElement('canvas');
      tmp.width = sw;
      tmp.height = sh;
      const tctx = tmp.getContext('2d');
      if (!tctx) return;
      tctx.drawImage(srcCanvas, 0, 0, sw, sh);
      const px = tctx.getImageData(0, 0, sw, sh);
      const snap = computeColorScopesFromPixels(px.data, sw, sh);
      setMetrics({ avg: snap.avgLuma, peak: snap.peakLuma, min: snap.minLuma });

      if (scopeMode === 'waveform') {
        const cellW = W / snap.waveformCols;
        const cellH = H / snap.waveformRows;
        for (let r = 0; r < snap.waveformRows; r++) {
          for (let c = 0; c < snap.waveformCols; c++) {
            const val = snap.waveform[r * snap.waveformCols + c];
            if (val === 0) continue;
            const alpha = clamp(val / 6, 0.14, 0.95);
            ctx.fillStyle = `rgba(167, 139, 250, ${alpha.toFixed(2)})`;
            ctx.fillRect(c * cellW, r * cellH, Math.ceil(cellW), Math.ceil(cellH));
          }
        }
      } else if (scopeMode === 'parade') {
        const segW = W / 3;
        const cellW = segW / snap.waveformCols;
        const cellH = H / snap.waveformRows;
        const channels: [Uint16Array, number, string][] = [
          [snap.paradeR, 0, '248, 113, 113'],
          [snap.paradeG, segW, '74, 222, 128'],
          [snap.paradeB, segW * 2, '96, 165, 250'],
        ];
        for (const [arr, xOff, rgb] of channels) {
          for (let r = 0; r < snap.waveformRows; r++) {
            for (let c = 0; c < snap.waveformCols; c++) {
              const val = arr[r * snap.waveformCols + c];
              if (val === 0) continue;
              const alpha = clamp(val / 5, 0.16, 0.95);
              ctx.fillStyle = `rgba(${rgb}, ${alpha.toFixed(2)})`;
              ctx.fillRect(xOff + c * cellW, r * cellH, Math.ceil(cellW), Math.ceil(cellH));
            }
          }
        }
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.beginPath();
        ctx.moveTo(segW, 0); ctx.lineTo(segW, H);
        ctx.moveTo(segW * 2, 0); ctx.lineTo(segW * 2, H);
        ctx.stroke();
      } else {
        // Vectorscope circular graticule + chroma scatter
        const cx = W / 2;
        const cy = H / 2;
        const radius = Math.min(W, H) * 0.44;
        ctx.strokeStyle = 'rgba(148,163,184,0.22)';
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.moveTo(cx - radius, cy); ctx.lineTo(cx + radius, cy);
        ctx.moveTo(cx, cy - radius); ctx.lineTo(cx, cy + radius);
        ctx.stroke();

        // Skin tone line
        ctx.strokeStyle = 'rgba(251,191,36,0.32)';
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx - radius * 0.48, cy - radius * 0.66);
        ctx.stroke();

        const boxSize = Math.min(W, H) * 0.88;
        const x0 = cx - boxSize / 2;
        const y0 = cy - boxSize / 2;
        const step = boxSize / snap.vectorSize;
        for (let y = 0; y < snap.vectorSize; y++) {
          for (let x = 0; x < snap.vectorSize; x++) {
            const val = snap.vector[y * snap.vectorSize + x];
            if (val === 0) continue;
            const alpha = clamp(val / 5, 0.22, 0.95);
            const hue = Math.round(((Math.atan2(y - snap.vectorSize / 2, x - snap.vectorSize / 2) + Math.PI) / (Math.PI * 2)) * 360);
            ctx.fillStyle = `hsla(${hue}, 88%, 68%, ${alpha.toFixed(2)})`;
            ctx.fillRect(x0 + x * step, y0 + y * step, Math.ceil(step + 0.5), Math.ceil(step + 0.5));
          }
        }
      }
    };

    draw();
    const onRendered = () => draw();
    window.addEventListener('vexora-frame-rendered', onRendered);
    return () => window.removeEventListener('vexora-frame-rendered', onRendered);
  }, [scopeMode, renderRevision, getPreviewCanvas]);

  return (
    <div className="rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)] p-2.5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold">
          <Activity className="w-3.5 h-3.5 text-violet-400" />
          <span>Video Scopes</span>
        </div>
        <div className="flex items-center gap-1">
          {(['waveform', 'parade', 'vectorscope'] as const).map((m) => (
            <button
              key={m}
              onClick={() => setScopeMode(m)}
              className={`px-2 py-0.5 rounded text-[10px] font-semibold whitespace-nowrap shrink-0 ${
                scopeMode === m
                  ? 'bg-violet-600 text-white'
                  : 'bg-[var(--vx-surface)] text-[var(--vx-text-muted)] hover:text-[var(--vx-text)]'
              }`}
            >
              {m === 'waveform' ? 'Waveform' : m === 'parade' ? 'RGB Parade' : 'Vectorscope'}
            </button>
          ))}
        </div>
      </div>

      <canvas
        ref={canvasRef}
        width={280}
        height={132}
        className="w-full h-[132px] rounded-lg border border-[var(--vx-border)] bg-[#07080d]"
      />

      <div className="flex items-center justify-between text-[10px] text-[var(--vx-text-muted)] font-mono-num">
        <span>Min {metrics.min}%</span>
        <span>Avg {metrics.avg}%</span>
        <span>Peak {metrics.peak}%</span>
      </div>
    </div>
  );
};

interface WheelProps {
  label: string;
  xVal: number; // -50..50
  yVal: number; // -50..50
  onChange: (nx: number, ny: number) => void;
  onReset: () => void;
}

const SingleColorWheel: React.FC<WheelProps> = ({ label, xVal, yVal, onChange, onReset }) => {
  const wheelRef = useRef<HTMLDivElement | null>(null);

  const handlePointer = (clientX: number, clientY: number) => {
    const el = wheelRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width / 2;
    let dx = (clientX - cx) / maxR;
    let dy = (clientY - cy) / maxR;
    const mag = Math.hypot(dx, dy);
    if (mag > 1) {
      dx /= mag;
      dy /= mag;
    }
    onChange(Math.round(dx * 50), Math.round(dy * 50));
  };

  return (
    <div className="flex flex-col items-center gap-1">
      <div className="flex items-center justify-between w-full px-1">
        <span className="text-[10px] font-semibold text-[var(--vx-text-muted)]">{label}</span>
        <button onClick={onReset} title={`Reset ${label}`} className="text-[var(--vx-text-muted)] hover:text-white">
          <RotateCcw className="w-2.5 h-2.5" />
        </button>
      </div>
      <div
        ref={wheelRef}
        onPointerDown={(e) => {
          (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
          handlePointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (e.buttons === 1) handlePointer(e.clientX, e.clientY);
        }}
        className="relative w-16 h-16 rounded-full border border-white/15 cursor-crosshair shadow-inner"
        style={{
          background:
            'radial-gradient(circle, rgba(255,255,255,0.22) 0%, rgba(12,12,18,0.85) 75%), conic-gradient(#ef4444, #eab308, #22c55e, #06b6d4, #3b82f6, #a855f7, #ef4444)',
        }}
      >
        <div
          className="absolute w-2.5 h-2.5 rounded-full bg-white border border-black shadow -translate-x-1/2 -translate-y-1/2 pointer-events-none"
          style={{
            left: `${50 + (xVal / 50) * 44}%`,
            top: `${50 + (yVal / 50) * 44}%`,
          }}
        />
      </div>
    </div>
  );
};

export const ColorWheelsControl: React.FC<{
  adjust: AdjustSettings;
  onUpdateAdjust: (patch: Partial<AdjustSettings>) => void;
}> = ({ adjust, onUpdateAdjust }) => {
  return (
    <div className="rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)] p-2.5 space-y-2">
      <div className="text-[11px] font-bold">3-Way Color Wheels (Lift / Gamma / Gain)</div>
      <div className="grid grid-cols-3 gap-2">
        <SingleColorWheel
          label="Lift"
          xVal={Math.round((adjust.shadows || 0) * 0.5)}
          yVal={Math.round((adjust.exposure || 0) * 0.5)}
          onChange={(nx, ny) => onUpdateAdjust({ shadows: nx * 2, exposure: ny * 2 })}
          onReset={() => onUpdateAdjust({ shadows: 0, exposure: 0 })}
        />
        <SingleColorWheel
          label="Gamma"
          xVal={Math.round((adjust.temperature || 0) * 0.5)}
          yVal={Math.round((adjust.tint || 0) * 0.5)}
          onChange={(nx, ny) => onUpdateAdjust({ temperature: nx * 2, tint: ny * 2 })}
          onReset={() => onUpdateAdjust({ temperature: 0, tint: 0 })}
        />
        <SingleColorWheel
          label="Gain"
          xVal={Math.round((adjust.highlights || 0) * 0.5)}
          yVal={Math.round((adjust.brightness || 0) * 0.5)}
          onChange={(nx, ny) => onUpdateAdjust({ highlights: nx * 2, brightness: ny * 2 })}
          onReset={() => onUpdateAdjust({ highlights: 0, brightness: 0 })}
        />
      </div>
    </div>
  );
};
