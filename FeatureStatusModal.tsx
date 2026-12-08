import React, { useState } from 'react';
import { CheckCircle2, Play, ShieldAlert, X } from 'lucide-react';
import { FEATURE_STATUS_MATRIX } from '../data/presetsAndTemplates';
import { EFFECT_CATALOG, createEffectDefaultParams } from '../effects/effectRegistry';
import { applyEffectsToCanvas } from '../effects/effectAlgorithms';
import { renderCompositionFrame } from '../engine/compositor';
import { createDefaultClip, createDefaultTextStyle, createEmptyProject } from '../utils/defaults';
import { evaluateKeyframes } from '../utils/keyframes';
import { parseProjectFile, serializeProjectFile } from '../storage/indexedDb';

interface TestResult {
  name: string;
  passed: boolean;
  detail: string;
}

export const FeatureStatusModal: React.FC<{
  open: boolean;
  onClose: () => void;
}> = ({ open, onClose }) => {
  const [results, setResults] = useState<TestResult[]>([]);
  const [running, setRunning] = useState(false);

  if (!open) return null;

  const runSelfTests = async () => {
    setRunning(true);
    const out: TestResult[] = [];

    const check = async (name: string, fn: () => Promise<void> | void) => {
      try {
        await fn();
        out.push({ name, passed: true, detail: 'Passed' });
      } catch (err) {
        out.push({ name, passed: false, detail: err instanceof Error ? err.message : String(err) });
      }
    };

    await check('1. Project Creation & Sanitization', () => {
      const p = createEmptyProject({ name: 'QA Test', width: 1280, height: 720, fps: 30 });
      const json = serializeProjectFile(p);
      const parsed = parseProjectFile(json);
      if (!parsed.project || parsed.project.settings.name !== 'QA Test') throw new Error('Round-trip failed');
    });

    await check('2. Effect Registry & Parameter Schemas', () => {
      if (EFFECT_CATALOG.length < 80) throw new Error(`Expected >=80 effects, found ${EFFECT_CATALOG.length}`);
      for (const eff of EFFECT_CATALOG) {
        if (!eff.id || !eff.name || eff.params.length === 0) throw new Error(`Invalid effect: ${eff.id}`);
      }
    });

    await check('3. Effect Pixel Rendering Pipeline', () => {
      const canvas = document.createElement('canvas');
      canvas.width = 64;
      canvas.height = 64;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#3b82f6';
      ctx.fillRect(0, 0, 64, 64);
      const blurDef = EFFECT_CATALOG.find((e) => e.id === 'gaussian-blur')!;
      const rgbDef = EFFECT_CATALOG.find((e) => e.id === 'rgb-split')!;
      applyEffectsToCanvas(
        canvas,
        [
          { id: '1', effectId: blurDef.id, name: blurDef.name, enabled: true, params: createEffectDefaultParams(blurDef) },
          { id: '2', effectId: rgbDef.id, name: rgbDef.name, enabled: true, params: createEffectDefaultParams(rgbDef) },
        ],
        { time: 0.5, duration: 4, audioEnergy: 0.5 }
      );
    });

    await check('4. Keyframe & Bezier Interpolation', () => {
      const val = evaluateKeyframes(
        [
          { id: 'a', time: 0, value: 0, easing: 'ease-in-out' },
          { id: 'b', time: 2, value: 100, easing: 'linear' },
        ],
        1,
        0
      );
      if (Math.abs(val - 50) > 1) throw new Error(`Expected ~50, got ${val}`);
    });

    await check('5. Multi-Layer Composition Render', async () => {
      const p = createEmptyProject({ width: 320, height: 180 });
      const textTrack = p.tracks.find((t) => t.type === 'text')!;
      const clip = createDefaultClip({
        trackId: textTrack.id,
        name: 'QA Title',
        kind: 'text',
        startTime: 0,
        duration: 4,
        textStyle: createDefaultTextStyle('VEXORA'),
      });
      p.clips.push(clip);
      const c = document.createElement('canvas');
      await renderCompositionFrame(c, p, { width: 320, height: 180, time: 1.0 });
      const px = c.getContext('2d')!.getImageData(160, 90, 1, 1).data;
      if (px[3] === 0) throw new Error('Blank render output');
    });

    setResults(out);
    setRunning(false);
  };

  return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-3xl rounded-2xl border border-[var(--vx-border)] bg-[var(--vx-surface)] text-[var(--vx-text)] shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--vx-border)]">
          <div>
            <h2 className="font-display text-lg font-bold">VEXORA Feature Status & Diagnostics</h2>
            <p className="text-xs text-[var(--vx-text-muted)]">
              Transparent implementation status and live browser engine diagnostics.
            </p>
          </div>
          <button
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-[var(--vx-surface-2)]"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border border-[var(--vx-border)] bg-[var(--vx-surface-2)]">
            <div>
              <h3 className="text-sm font-semibold">Live Browser Diagnostics</h3>
              <p className="text-xs text-[var(--vx-text-muted)]">
                Executes project serialization, effect pixel processing, keyframes, and composition rendering in this browser.
              </p>
            </div>
            <button
              onClick={runSelfTests}
              disabled={running}
              className="min-h-[40px] px-4 py-2 rounded-lg text-xs font-semibold text-white bg-gradient-to-r from-violet-600 to-blue-600 inline-flex items-center gap-2 disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              {running ? 'Running Checks...' : 'Run Engine Diagnostics'}
            </button>
          </div>

          {results.length > 0 && (
            <div className="space-y-2">
              {results.map((r) => (
                <div
                  key={r.name}
                  className="flex items-center justify-between px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-xs"
                >
                  <span className="font-medium flex items-center gap-2">
                    {r.passed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    ) : (
                      <ShieldAlert className="w-4 h-4 text-rose-500" />
                    )}
                    {r.name}
                  </span>
                  <span className={r.passed ? 'text-emerald-500 font-semibold' : 'text-rose-500 font-semibold'}>
                    {r.detail}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--vx-border)] text-[var(--vx-text-muted)]">
                  <th className="py-2 pr-3 font-semibold">Area</th>
                  <th className="py-2 pr-3 font-semibold">Feature</th>
                  <th className="py-2 pr-3 font-semibold">Status</th>
                  <th className="py-2 font-semibold">Engineering Notes</th>
                </tr>
              </thead>
              <tbody>
                {FEATURE_STATUS_MATRIX.map((item) => (
                  <tr key={item.feature} className="border-b border-[var(--vx-border)]">
                    <td className="py-2.5 pr-3 font-medium whitespace-nowrap">{item.area}</td>
                    <td className="py-2.5 pr-3 font-medium">{item.feature}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap font-semibold">
                      <span
                        className={
                          item.status === 'IMPLEMENTED AND TESTED'
                            ? 'text-emerald-500'
                            : item.status === 'IMPLEMENTED BUT NOT FULLY TESTED'
                              ? 'text-amber-500'
                              : 'text-slate-400'
                        }
                      >
                        {item.status}
                      </span>
                    </td>
                    <td className="py-2.5 text-[var(--vx-text-muted)]">{item.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
