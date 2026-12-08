import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useVexora } from '../state/useVexoraStore';

const RESOLUTION_PRESETS = [
  { label: '4K UHD (3840 × 2160)', w: 3840, h: 2160, ratio: '16:9' },
  { label: '2K QHD (2560 × 1440)', w: 2560, h: 1440, ratio: '16:9' },
  { label: 'Full HD (1920 × 1080)', w: 1920, h: 1080, ratio: '16:9' },
  { label: 'HD (1280 × 720)', w: 1280, h: 720, ratio: '16:9' },
  { label: 'Vertical HD (1080 × 1920)', w: 1080, h: 1920, ratio: '9:16' },
  { label: 'Square (1080 × 1080)', w: 1080, h: 1080, ratio: '1:1' },
  { label: 'Vertical 4K (2160 × 3840)', w: 2160, h: 3840, ratio: '9:16' },
  { label: 'Custom Resolution', w: 0, h: 0, ratio: 'Custom' },
];

const FPS_OPTIONS = [12, 15, 24, 25, 30, 50, 60, 90, 120];
const ASPECT_OPTIONS = ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9', 'Custom'];

export const NewProjectModal: React.FC<{
  open: boolean;
  onClose: () => void;
}> = ({ open, onClose }) => {
  const { settings, createNewProject } = useVexora();

  const [name, setName] = useState(settings.general.defaultProjectName || 'Untitled Project');
  const [location, setLocation] = useState(settings.general.defaultLocation || 'Local Studio Workspace');
  const [presetKey, setPresetKey] = useState(`${settings.editor.defaultWidth}x${settings.editor.defaultHeight}`);
  const [width, setWidth] = useState(settings.editor.defaultWidth);
  const [height, setHeight] = useState(settings.editor.defaultHeight);
  const [aspectRatio, setAspectRatio] = useState(settings.editor.defaultAspectRatio);
  const [fps, setFps] = useState(settings.editor.defaultFps);
  const [customFps, setCustomFps] = useState(false);
  const [backgroundColor, setBackgroundColor] = useState('#000000');
  const [audioSampleRate, setAudioSampleRate] = useState<44100 | 48000 | 96000>(settings.editor.defaultAudioSampleRate);
  const [previewQuality, setPreviewQuality] = useState<'full' | 'half' | 'quarter'>(settings.editor.defaultPreviewQuality);

  useEffect(() => {
    if (!open) return;
    setName(settings.general.defaultProjectName || 'Untitled Project');
    setLocation(settings.general.defaultLocation || 'Local Studio Workspace');
    const pk = `${settings.editor.defaultWidth}x${settings.editor.defaultHeight}`;
    const hasPreset = RESOLUTION_PRESETS.some((r) => `${r.w}x${r.h}` === pk);
    setPresetKey(hasPreset ? pk : '0x0');
    setWidth(settings.editor.defaultWidth);
    setHeight(settings.editor.defaultHeight);
    setAspectRatio(settings.editor.defaultAspectRatio);
    setFps(settings.editor.defaultFps);
    setCustomFps(!FPS_OPTIONS.includes(settings.editor.defaultFps));
    setAudioSampleRate(settings.editor.defaultAudioSampleRate);
    setPreviewQuality(settings.editor.defaultPreviewQuality);
  }, [open, settings]);

  if (!open) return null;

  const handlePresetChange = (val: string) => {
    setPresetKey(val);
    const found = RESOLUTION_PRESETS.find((r) => `${r.w}x${r.h}` === val);
    if (found && found.w > 0) {
      setWidth(found.w);
      setHeight(found.h);
      setAspectRatio(found.ratio);
    }
  };

  const handleAspectChange = (ratio: string) => {
    setAspectRatio(ratio);
    if (ratio === '16:9') setHeight(Math.round((width * 9) / 16));
    else if (ratio === '9:16') setHeight(Math.round((width * 16) / 9));
    else if (ratio === '1:1') setHeight(width);
    else if (ratio === '4:3') setHeight(Math.round((width * 3) / 4));
    else if (ratio === '3:4') setHeight(Math.round((width * 4) / 3));
    else if (ratio === '21:9') setHeight(Math.round((width * 9) / 21));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await createNewProject({
      name: name.trim() || 'Untitled Project',
      location: location.trim() || 'Local Studio Workspace',
      width: Math.max(120, Math.min(7680, Number(width) || 1920)),
      height: Math.max(120, Math.min(4320, Number(height) || 1080)),
      aspectRatio,
      fps: Math.max(1, Math.min(240, Number(fps) || 30)),
      backgroundColor,
      audioSampleRate,
      previewQuality,
      format: 'vexora',
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/75 p-4 overflow-y-auto">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-2xl rounded-2xl border border-[var(--vx-border)] bg-[var(--vx-surface)] text-[var(--vx-text)] shadow-2xl overflow-hidden my-auto"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--vx-border)]">
          <div>
            <h2 className="font-display text-lg font-bold">New VEXORA Project</h2>
            <p className="text-xs text-[var(--vx-text-muted)]">
              Configure sequence resolution, frame timing, canvas matte, and audio sampling.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-[var(--vx-surface-2)] text-[var(--vx-text-muted)]"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 max-h-[72vh] overflow-y-auto">
          <div>
            <label className="block text-xs font-semibold mb-1">Project Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
              required
            />
            <p className="mt-1 text-[11px] text-[var(--vx-text-muted)]">Identifies your project in Recent Projects and exported filenames.</p>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Project Location</label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
            />
            <p className="mt-1 text-[11px] text-[var(--vx-text-muted)]">Stored locally in IndexedDB; exportable anytime as a .vexora bundle.</p>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Resolution Preset</label>
            <select
              value={presetKey}
              onChange={(e) => handlePresetChange(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-sm"
            >
              {RESOLUTION_PRESETS.map((r) => (
                <option key={r.label} value={`${r.w}x${r.h}`}>
                  {r.label}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-[var(--vx-text-muted)]">Sets the master composition pixel dimensions.</p>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Aspect Ratio</label>
            <select
              value={aspectRatio}
              onChange={(e) => handleAspectChange(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-sm"
            >
              {ASPECT_OPTIONS.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-[var(--vx-text-muted)]">16:9 widescreen, 9:16 vertical reels/shorts, 1:1 social square, 21:9 cinema.</p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Custom Width (px)</label>
              <input
                type="number"
                min={120}
                max={7680}
                value={width}
                onChange={(e) => {
                  setWidth(Number(e.target.value));
                  setPresetKey('0x0');
                }}
                className="w-full px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Custom Height (px)</label>
              <input
                type="number"
                min={120}
                max={4320}
                value={height}
                onChange={(e) => {
                  setHeight(Number(e.target.value));
                  setPresetKey('0x0');
                }}
                className="w-full px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-sm font-mono-num"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Frame Rate (FPS)</label>
            <div className="flex gap-2">
              <select
                value={customFps ? 'custom' : String(fps)}
                onChange={(e) => {
                  if (e.target.value === 'custom') setCustomFps(true);
                  else {
                    setCustomFps(false);
                    setFps(Number(e.target.value));
                  }
                }}
                className="flex-1 px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-sm font-mono-num"
              >
                {FPS_OPTIONS.map((f) => (
                  <option key={f} value={f}>{f} FPS</option>
                ))}
                <option value="custom">Custom FPS</option>
              </select>
              {customFps && (
                <input
                  type="number"
                  min={1}
                  max={240}
                  value={fps}
                  onChange={(e) => setFps(Number(e.target.value))}
                  className="w-24 px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-sm font-mono-num"
                />
              )}
            </div>
            <p className="mt-1 text-[11px] text-[var(--vx-text-muted)]">24 fps for cinema, 30 fps standard, 60–120 fps for ultra-smooth motion.</p>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Background Color</label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={backgroundColor}
                onChange={(e) => setBackgroundColor(e.target.value)}
                className="w-11 h-10 rounded-lg border border-[var(--vx-border)] bg-transparent cursor-pointer"
              />
              <input
                type="text"
                value={backgroundColor}
                onChange={(e) => setBackgroundColor(e.target.value)}
                className="flex-1 px-3 py-2 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-sm font-mono-num"
              />
            </div>
            <p className="mt-1 text-[11px] text-[var(--vx-text-muted)]">Base canvas matte color visible behind transparent or scaled clips.</p>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Audio Sample Rate</label>
            <select
              value={audioSampleRate}
              onChange={(e) => setAudioSampleRate(Number(e.target.value) as 44100 | 48000 | 96000)}
              className="w-full px-3 py-2.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-sm font-mono-num"
            >
              <option value={44100}>44,100 Hz (CD Standard)</option>
              <option value={48000}>48,000 Hz (Video Production)</option>
              <option value={96000}>96,000 Hz (Studio Master)</option>
            </select>
            <p className="mt-1 text-[11px] text-[var(--vx-text-muted)]">48 kHz is recommended for synchronized video and audio mixing.</p>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Preview Quality</label>
            <select
              value={previewQuality}
              onChange={(e) => setPreviewQuality(e.target.value as 'full' | 'half' | 'quarter')}
              className="w-full px-3 py-2.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-sm"
            >
              <option value="full">Full (100% Native)</option>
              <option value="half">Half (50% Faster Scrubbing)</option>
              <option value="quarter">Quarter (25% Mobile / Battery)</option>
            </select>
            <p className="mt-1 text-[11px] text-[var(--vx-text-muted)]">Scales live preview resolution without affecting final export quality.</p>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Project Format</label>
            <input
              type="text"
              readOnly
              value="VEXORA Project (.vexora)"
              className="w-full px-3 py-2.5 rounded-lg border border-[var(--vx-border)] bg-[var(--vx-surface-2)] text-sm opacity-75"
            />
            <p className="mt-1 text-[11px] text-[var(--vx-text-muted)]">Cross-device timeline, effect stack, and keyframe schema.</p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-[var(--vx-border)] bg-[var(--vx-surface-2)]">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 py-2 rounded-lg border border-[var(--vx-border)] text-sm font-medium hover:bg-[var(--vx-surface)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="min-h-[40px] px-5 py-2 rounded-lg text-sm font-semibold text-white bg-gradient-to-r from-violet-600 to-blue-600 hover:opacity-95 shadow-lg shadow-violet-600/20"
          >
            Create & Open Editor
          </button>
        </div>
      </form>
    </div>
  );
};
