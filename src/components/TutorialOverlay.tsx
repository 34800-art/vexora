import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Lightbulb, RotateCcw, Sparkles, X } from 'lucide-react';
import { INTERACTIVE_TUTORIALS } from '../data/tutorialsData';
import { useVexora } from '../state/useVexoraStore';
import { saveProjectToDb } from '../storage/indexedDb';
import { createDefaultClip, createDefaultShapeStyle } from '../utils/defaults';

interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

export const TutorialOverlay: React.FC = () => {
  const {
    activeTutorialId,
    tutorialStepIndex,
    setTutorialStepIndex,
    stopTutorial,
    screen,
    setScreen,
    project,
    createNewProject,
    openExistingProject,
    setSelectedClipId,
    openEditorLeftTab,
    openEditorRightTab,
    notify,
  } = useVexora();

  const [highlightBox, setHighlightBox] = useState<RectBox | null>(null);

  const tutorial = useMemo(
    () => INTERACTIVE_TUTORIALS.find((t) => t.id === activeTutorialId) || null,
    [activeTutorialId]
  );

  const step = tutorial ? tutorial.steps[tutorialStepIndex] || tutorial.steps[0] : null;

  // Sync required screen & panel tabs automatically when advancing tutorial steps
  useEffect(() => {
    if (!tutorial || !step) return;
    if (step.requiredScreen === 'home' && screen !== 'home') {
      setScreen('home');
    } else if (step.requiredScreen === 'templates' && screen !== 'templates') {
      setScreen('templates');
    } else if (step.requiredScreen === 'editor') {
      if (!project) {
        // Ensure a starter canvas clip exists so every editor tutorial step is genuinely interactive
        (async () => {
          const fresh = await createNewProject({ name: 'Tutorial Practice Edit' });
          const vidTrack = fresh.tracks.find((t) => t.type === 'video') || fresh.tracks[0];
          const demoClip = createDefaultClip({
            trackId: vidTrack.id,
            name: 'Practice Sample Layer',
            kind: 'shape',
            startTime: 0,
            duration: 4,
            shapeStyle: createDefaultShapeStyle('star'),
          });
          const secondClip = createDefaultClip({
            trackId: vidTrack.id,
            name: 'Practice Layer 2',
            kind: 'shape',
            startTime: 4,
            duration: 4,
            shapeStyle: {
              ...createDefaultShapeStyle('rectangle'),
              fillColor: '#38bdf8',
            },
          });
          const populated = await saveProjectToDb({
            ...fresh,
            clips: tutorial.id === 'how-to-compound-clips' ? [demoClip, secondClip] : [demoClip],
            updatedAt: Date.now(),
          });
          await openExistingProject(populated);
          setSelectedClipId(demoClip.id);
        })();
      } else if (screen !== 'editor') {
        setScreen('editor');
      }
      if (step.leftTab) openEditorLeftTab(step.leftTab);
      if (step.rightTab) openEditorRightTab(step.rightTab);
    }
  }, [
    tutorial,
    step,
    screen,
    project,
    setScreen,
    createNewProject,
    openExistingProject,
    setSelectedClipId,
    openEditorLeftTab,
    openEditorRightTab,
  ]);

  // Poll DOM target rect smoothly so spotlight follows responsive resizing or panel openings
  useEffect(() => {
    if (!step) {
      setHighlightBox(null);
      return;
    }

    const measure = () => {
      const el = document.querySelector(step.targetSelector) as HTMLElement | null;
      if (!el) {
        setHighlightBox(null);
        return;
      }
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) {
        setHighlightBox(null);
        return;
      }
      setHighlightBox({
        top: Math.max(4, r.top - 5),
        left: Math.max(4, r.left - 5),
        width: r.width + 10,
        height: r.height + 10,
      });
    };

    measure();
    const interval = setInterval(measure, 250);
    window.addEventListener('resize', measure);
    return () => {
      clearInterval(interval);
      window.removeEventListener('resize', measure);
    };
  }, [step, screen]);

  if (!tutorial || !step) return null;

  const totalSteps = tutorial.steps.length;
  const pct = Math.round(((tutorialStepIndex + 1) / totalSteps) * 100);
  const isLast = tutorialStepIndex >= totalSteps - 1;

  // Smart card placement opposite the highlighted box vertically if near bottom
  const placeTop = highlightBox && highlightBox.top > window.innerHeight * 0.55;

  return (
    <div className="fixed inset-0 z-[130] pointer-events-none">
      {/* Spotlight Bounding Outline */}
      {highlightBox && (
        <div
          style={{
            top: highlightBox.top,
            left: highlightBox.left,
            width: highlightBox.width,
            height: highlightBox.height,
          }}
          className="fixed rounded-xl border-2 border-violet-400 shadow-[0_0_0_9999px_rgba(4,4,10,0.45),0_0_24px_rgba(139,92,246,0.75)] transition-all duration-200 pointer-events-none"
        />
      )}

      {/* Floating Beginner Coach HUD */}
      <div
        className={`fixed left-1/2 -translate-x-1/2 ${
          placeTop ? 'top-16' : 'bottom-6'
        } w-[min(94vw,460px)] rounded-2xl border border-violet-500/60 bg-[#0d0d16]/95 backdrop-blur-md text-white shadow-2xl p-4 space-y-3 pointer-events-auto`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-violet-300">
              <Sparkles className="w-3.5 h-3.5 text-violet-400" />
              <span className="truncate">{tutorial.title}</span>
            </div>
            <h4 className="font-display text-sm sm:text-base font-extrabold mt-0.5">{step.title}</h4>
          </div>
          <button
            onClick={stopTutorial}
            title="Skip Tutorial"
            className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
            <span>Skip</span>
          </button>
        </div>

        {/* Progress Indicator */}
        <div className="space-y-1">
          <div className="flex justify-between text-[10px] font-mono-num text-slate-300">
            <span>Step {tutorialStepIndex + 1} of {totalSteps}</span>
            <span>{pct}%</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
            <div
              style={{ width: `${pct}%` }}
              className="h-full bg-gradient-to-r from-violet-500 to-blue-500 transition-all duration-300"
            />
          </div>
        </div>

        <p className="text-xs text-slate-200 leading-relaxed">{step.explanation}</p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
          <div className="p-2 rounded-xl bg-white/5 border border-white/10">
            <div className="font-bold text-blue-300 mb-0.5">Visual Cue</div>
            <div className="text-slate-300">{step.visualExample}</div>
          </div>
          <div className="p-2 rounded-xl bg-violet-500/15 border border-violet-400/30">
            <div className="font-bold text-violet-300 mb-0.5 inline-flex items-center gap-1">
              <Lightbulb className="w-3 h-3" /> Practice Task
            </div>
            <div className="text-slate-100">{step.practiceTask}</div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
          <div className="flex items-center gap-1">
            <button
              onClick={() => setTutorialStepIndex(0)}
              title="Restart Tutorial"
              className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-[11px] font-semibold inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Restart</span>
            </button>
            <button
              onClick={() => setTutorialStepIndex((i) => Math.max(0, i - 1))}
              disabled={tutorialStepIndex === 0}
              className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/15 disabled:opacity-35 text-[11px] font-semibold inline-flex items-center gap-1"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Previous Step</span>
            </button>
          </div>

          <button
            onClick={() => {
              if (isLast) {
                stopTutorial();
                notify(`Completed "${tutorial.title}" interactive tutorial!`, 'success');
              } else {
                setTutorialStepIndex((i) => i + 1);
              }
            }}
            className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 hover:opacity-95 text-white text-xs font-bold inline-flex items-center gap-1 shadow-lg shadow-violet-600/25"
          >
            <span>{isLast ? 'Finish Tutorial' : 'Next Step'}</span>
            {!isLast && <ChevronRight className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>
    </div>
  );
};
