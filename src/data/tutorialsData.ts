export interface TutorialStepSpec {
  id: string;
  title: string;
  explanation: string;
  visualExample: string;
  practiceTask: string;
  requiredScreen: 'home' | 'editor' | 'templates';
  leftTab?: string;
  rightTab?: string;
  targetSelector: string;
}

export interface InteractiveTutorialSpec {
  id: string;
  title: string;
  category: string;
  duration: string;
  description: string;
  featured?: boolean;
  steps: TutorialStepSpec[];
}

export const INTERACTIVE_TUTORIALS: InteractiveTutorialSpec[] = [
  {
    id: 'how-to-add-and-edit-effects',
    title: 'How to Add and Edit Effects',
    category: 'Effects Mastery',
    duration: '19 Interactive Steps',
    featured: true,
    description:
      'Complete beginner-friendly guided walkthrough teaching clip-attached effects, standalone effect tracks, target selection, parameters, blending, opacity, keyframes, Before/After compare, saving, and exporting.',
    steps: [
      {
        id: 'fx-1',
        title: '1. Open a project',
        explanation:
          'Start from the VEXORA Home Screen. You can either click New Project to create a fresh canvas or click any saved project in Recent Projects.',
        visualExample: 'Highlighted: New Project & Recent Projects card on Home Screen.',
        practiceTask: 'Click New Project or select an existing project (or click Next Step to auto-open a studio canvas).',
        requiredScreen: 'home',
        targetSelector: '[data-tutorial-target="home-new-project-btn"]',
      },
      {
        id: 'fx-2',
        title: '2. Import a video or image',
        explanation:
          'Inside the VEXORA studio editor, open the Media tab in the Left Library Panel and click Import Media to load video clips, photos, PNGs, or music from your device.',
        visualExample: 'Highlighted: Import Media button in the Media Library bin.',
        practiceTask: 'Click Import Media to choose a video or photo from your computer/phone.',
        requiredScreen: 'editor',
        leftTab: 'media',
        targetSelector: '[data-tutorial-target="media-import-btn"]',
      },
      {
        id: 'fx-3',
        title: '3. Drag the media onto the timeline',
        explanation:
          'Drag any imported asset onto the multitrack timeline below—or click + Add to add it at the playhead on a Video or Image track.',
        visualExample: 'Highlighted: First item in Media Bin ready to drag onto Timeline.',
        practiceTask: 'Drag your footage onto Video 1, or click Next Step to continue with the active timeline layer.',
        requiredScreen: 'editor',
        leftTab: 'media',
        targetSelector: '[data-tutorial-target="media-item-first"]',
      },
      {
        id: 'fx-4',
        title: '4. Open the Effects Library',
        explanation:
          'Click the visible Effects button in the top toolbar (or the Effects tab in the left panel) to reveal VEXORA’s full real-time effects catalog.',
        visualExample: 'Highlighted: Effects button in the editor top toolbar.',
        practiceTask: 'Click Effects to switch to the visual Effects Library.',
        requiredScreen: 'editor',
        leftTab: 'effects',
        targetSelector: '[data-tutorial-target="toolbar-effects-btn"]',
      },
      {
        id: 'fx-5',
        title: '5. Browse effect categories',
        explanation:
          'Use the scrollable category bar to explore Blur, Shake, Motion, Glitch, Color Grading, Glow, Retro/VHS, 3D Effects, and Favorites.',
        visualExample: 'Highlighted: Horizontal Effect Categories strip.',
        practiceTask: 'Click through 2 or 3 categories such as Glow, Glitch, or Cinematic.',
        requiredScreen: 'editor',
        leftTab: 'effects',
        targetSelector: '[data-tutorial-target="effects-category-bar"]',
      },
      {
        id: 'fx-6',
        title: '6. Search for an effect',
        explanation:
          'Know the look you want? Type words like "Glow", "Shake", "RGB", or "Blur" into the search bar to filter effects instantaneously.',
        visualExample: 'Highlighted: Effects Library search box.',
        practiceTask: 'Type "Glow" or "Blur" into the Effects search input.',
        requiredScreen: 'editor',
        leftTab: 'effects',
        targetSelector: '[data-tutorial-target="effects-search-input"]',
      },
      {
        id: 'fx-7',
        title: '7. Preview an effect before applying it',
        explanation:
          'Every effect shows a live-rendered thumbnail. Click the Preview button on any effect card to test its motion and sliders before committing it to your timeline.',
        visualExample: 'Highlighted: Preview button inside an effect card.',
        practiceTask: 'Click Preview on any effect card to inspect how its pixels respond.',
        requiredScreen: 'editor',
        leftTab: 'effects',
        targetSelector: '[data-tutorial-target="effect-preview-btn"]',
      },
      {
        id: 'fx-8',
        title: '8. Apply the effect to a video clip',
        explanation:
          'Make sure your clip on the timeline is selected, then click To Clip to attach the effect directly onto that clip’s personal effect stack.',
        visualExample: 'Highlighted: To Clip button attaches the effect directly to the selected clip.',
        practiceTask: 'Select your timeline clip and click To Clip on an effect.',
        requiredScreen: 'editor',
        leftTab: 'effects',
        targetSelector: '[data-tutorial-target="effect-apply-clip-btn"]',
      },
      {
        id: 'fx-9',
        title: '9. Clip Stack vs Separate Effect Layer underneath',
        explanation:
          'VEXORA supports TWO ways to add effects: attached to the clip itself ("To Clip"), OR as its own independent timeline clip ("+ Track") you can trim and reposition freely.',
        visualExample: 'Highlighted: + Track button creates an independent Effect clip on an Effects track.',
        practiceTask: 'Click + Track on an effect card to add a standalone Effect Layer on the timeline.',
        requiredScreen: 'editor',
        leftTab: 'effects',
        targetSelector: '[data-tutorial-target="effect-add-layer-btn"]',
      },
      {
        id: 'fx-10',
        title: '10. Select the target layer or overlay',
        explanation:
          'When using a separate Effect Track layer, choose which layer receives the effect: Selected Clip, Video Track, Image Layer, Overlay, Text, Adjustment (Layers Below), or All Layers.',
        visualExample: 'Highlighted: Track Target dropdown selector.',
        practiceTask: 'Open the Track Target selector and pick Selected Clip or Adjustment.',
        requiredScreen: 'editor',
        leftTab: 'effects',
        targetSelector: '[data-tutorial-target="effects-target-select"]',
      },
      {
        id: 'fx-11',
        title: '11. Open the effect settings',
        explanation:
          'Click any clip or Effect Layer on the timeline and view the FX tab in the Right Inspector Panel to open its dedicated parameter controls.',
        visualExample: 'Highlighted: Right Inspector FX tab.',
        practiceTask: 'Expand an effect card in the Right Inspector to reveal all sliders.',
        requiredScreen: 'editor',
        rightTab: 'effects',
        targetSelector: '[data-tutorial-target="inspector-effect-settings"]',
      },
      {
        id: 'fx-12',
        title: '12. Adjust intensity, speed, blur, color & other parameters',
        explanation:
          'Drag the sliders (Intensity, Radius, Speed, Color tint, Chroma shift, etc.) and watch the live composition update immediately in the Preview viewport.',
        visualExample: 'Highlighted: Real-time effect parameter sliders inside Right Inspector.',
        practiceTask: 'Move one or two effect sliders left and right while watching the preview.',
        requiredScreen: 'editor',
        rightTab: 'effects',
        targetSelector: '[data-tutorial-target="inspector-effect-settings"]',
      },
      {
        id: 'fx-13',
        title: '13. Change the blending mode',
        explanation:
          'Change how the clip or effect layer blends with layers below using 18 studio modes—including Normal, Multiply, Screen, Overlay, Soft Light, Add, and Linear Burn.',
        visualExample: 'Highlighted: Blend Mode selector and Blend Strength slider.',
        practiceTask: 'Switch the Blend Mode dropdown to Overlay, Screen, or Multiply.',
        requiredScreen: 'editor',
        rightTab: 'effects',
        targetSelector: '[data-tutorial-target="inspector-effect-blend"]',
      },
      {
        id: 'fx-14',
        title: '14. Adjust effect / layer opacity',
        explanation:
          'Use the Opacity and Blend Strength sliders to dial down an intense look until it mixes cleanly into the rest of your edit.',
        visualExample: 'Highlighted: Layer Opacity slider.',
        practiceTask: 'Set Layer Opacity between 60% and 90% to refine the strength.',
        requiredScreen: 'editor',
        rightTab: 'effects',
        targetSelector: '[data-tutorial-target="inspector-effect-opacity"]',
      },
      {
        id: 'fx-15',
        title: '15. Change the effect duration on the timeline',
        explanation:
          'Drag the left or right trim handles of any clip or Effect Track layer on the timeline to shorten, extend, or time when the effect turns on and off.',
        visualExample: 'Highlighted: Clip & Effect Layer bars on the Multitrack Timeline.',
        practiceTask: 'Drag the right edge handle of a timeline clip left or right to resize its duration.',
        requiredScreen: 'editor',
        targetSelector: '[data-tutorial-target="timeline-panel"]',
      },
      {
        id: 'fx-16',
        title: '16. Add keyframes to animate the effect',
        explanation:
          'Click the diamond Keyframe icon next to any property, move the playhead to another timestamp, and change the slider value to automatically animate motion or intensity over time.',
        visualExample: 'Highlighted: Keyframe diamond toggle icon beside Transform/Effect sliders.',
        practiceTask: 'Click the diamond icon at 0s, scrub forward 1 second, and raise a slider.',
        requiredScreen: 'editor',
        rightTab: 'transform',
        targetSelector: '[data-tutorial-target="inspector-keyframe-btn"]',
      },
      {
        id: 'fx-17',
        title: '17. Compare preview Before and After',
        explanation:
          'Click the Before / After button above the preview canvas to view a real-time interactive split curtain comparing your raw footage (left) vs graded FX output (right).',
        visualExample: 'Highlighted: Before / After comparison button in Preview toolbar.',
        practiceTask: 'Toggle Before / After ON and drag the split slider across the image.',
        requiredScreen: 'editor',
        targetSelector: '[data-tutorial-target="preview-compare-btn"]',
      },
      {
        id: 'fx-18',
        title: '18. Save the project',
        explanation:
          'Click Save in the top toolbar (or press Ctrl/Cmd+S) to commit all tracks, keyframes, overlays, and effects persistently to VEXORA local project storage.',
        visualExample: 'Highlighted: Save button on top toolbar.',
        practiceTask: 'Click Save once to store your project safely.',
        requiredScreen: 'editor',
        targetSelector: '[data-tutorial-target="toolbar-save-btn"]',
      },
      {
        id: 'fx-19',
        title: '19. Export the finished video',
        explanation:
          'Click Export to render your final composition frame-by-frame into MP4 (H.264), WebM, lossless PNG sequence ZIP, or mastered WAV audio.',
        visualExample: 'Highlighted: Export button in top-right toolbar.',
        practiceTask: 'Click Export to inspect codec options and render your video.',
        requiredScreen: 'editor',
        targetSelector: '[data-tutorial-target="toolbar-export-btn"]',
      },
    ],
  },
  {
    id: 'how-to-add-overlays',
    title: 'How to Add Overlays & Graphics',
    category: 'Compositing',
    duration: '5 Steps',
    description: 'Import PNGs, GIFs, video overlays, stickers, and text above your main video track.',
    steps: [
      { id: 'ov-1', title: 'Open Overlays Panel', explanation: 'Click the teal Overlays button on the top toolbar.', visualExample: 'Top Overlays button.', practiceTask: 'Click Overlays.', requiredScreen: 'editor', leftTab: 'overlays', targetSelector: '[data-tutorial-target="toolbar-overlays-btn"]' },
      { id: 'ov-2', title: 'Add Stickers, Shapes or Imported Assets', explanation: 'Pick a vector badge, shape, GIF, PNG logo, or video overlay to place on Overlay 1 above Video 1.', visualExample: 'Left Overlays gallery.', practiceTask: 'Click any badge or upload a transparent PNG.', requiredScreen: 'editor', leftTab: 'overlays', targetSelector: '[data-tutorial-target="left-library-panel"]' },
      { id: 'ov-3', title: 'Reposition & Resize Directly on Preview', explanation: 'Drag your overlay directly inside the Preview viewport or fine-tune in Transform.', visualExample: 'Transform controls.', practiceTask: 'Resize and center or move to a corner.', requiredScreen: 'editor', rightTab: 'transform', targetSelector: '[data-tutorial-target="inspector-transform-presets"]' },
      { id: 'ov-4', title: 'Blend & Set Opacity', explanation: 'Switch Blend Mode to Screen or Add for light flare overlays or adjust Opacity.', visualExample: 'Blend & Opacity section.', practiceTask: 'Test Screen or Overlay blending.', requiredScreen: 'editor', rightTab: 'effects', targetSelector: '[data-tutorial-target="inspector-effect-blend"]' },
      { id: 'ov-5', title: 'Trim Duration on Timeline', explanation: 'Drag the left/right edges of your overlay clip to time its appearance.', visualExample: 'Overlay track bar.', practiceTask: 'Resize your overlay bar.', requiredScreen: 'editor', targetSelector: '[data-tutorial-target="timeline-panel"]' },
    ],
  },
  {
    id: 'how-to-use-filters',
    title: 'How to Use Color Filters',
    category: 'Color Grading',
    duration: '4 Steps',
    description: 'Browse 12 color categories and fine-tune Brightness, Contrast, Warmth, and Intensity.',
    steps: [
      { id: 'fl-1', title: 'Open Filters Library', explanation: 'Click Filters in the top toolbar to open the 12-category color catalog.', visualExample: 'Top Filters button.', practiceTask: 'Click Filters.', requiredScreen: 'editor', leftTab: 'filters', targetSelector: '[data-tutorial-target="toolbar-filters-btn"]' },
      { id: 'fl-2', title: 'Apply Filter to Clip or + Track', explanation: 'Attach a filter directly To Clip or create a dedicated Filter Track layer.', visualExample: 'Left Filters browser.', practiceTask: 'Choose Cinematic, Anime, Vintage, or Moody and apply.', requiredScreen: 'editor', leftTab: 'filters', targetSelector: '[data-tutorial-target="left-library-panel"]' },
      { id: 'fl-3', title: 'Customize Intensity & Color Balance', explanation: 'Adjust Intensity, Saturation, Warmth, and Tint sliders inside the FX inspector.', visualExample: 'Filter sliders in Inspector.', practiceTask: 'Tune Warmth and Contrast.', requiredScreen: 'editor', rightTab: 'effects', targetSelector: '[data-tutorial-target="inspector-effect-settings"]' },
      { id: 'fl-4', title: 'Compare Before / After', explanation: 'Use the split curtain compare button above the preview player.', visualExample: 'Before / After button.', practiceTask: 'Compare original vs graded colors.', requiredScreen: 'editor', targetSelector: '[data-tutorial-target="preview-compare-btn"]' },
    ],
  },
  {
    id: 'how-to-add-transitions',
    title: 'How to Add Transitions',
    category: 'Editing Flow',
    duration: '4 Steps',
    description: 'Create smooth zooms, glitches, whips, and fades between clips or on Transition tracks.',
    steps: [
      { id: 'tr-1', title: 'Open Transitions Panel', explanation: 'Click the Transitions tab or toolbar button.', visualExample: 'Transitions tab.', practiceTask: 'Open Transitions.', requiredScreen: 'editor', leftTab: 'transitions', targetSelector: '[data-tutorial-target="left-tab-transitions"]' },
      { id: 'tr-2', title: 'Apply In / Out or Drag to Transition Track', explanation: 'Click In, Out, or Track to insert transitions on clips or standalone Transition tracks.', visualExample: 'Transition cards.', practiceTask: 'Add a Zoom or Glitch transition.', requiredScreen: 'editor', leftTab: 'transitions', targetSelector: '[data-tutorial-target="left-library-panel"]' },
      { id: 'tr-3', title: 'Adjust Transition Duration & Easing', explanation: 'Fine-tune duration, direction, and easing curve in Blend & Time.', visualExample: 'Inspector Blend & Time tab.', practiceTask: 'Change easing to Ease In-Out.', requiredScreen: 'editor', rightTab: 'layer', targetSelector: '[data-tutorial-target="inspector-panel"]' },
      { id: 'tr-4', title: 'Preview Smooth Cut', explanation: 'Scrub across the transition on the timeline to inspect every frame.', visualExample: 'Timeline playhead.', practiceTask: 'Scrub through your transition.', requiredScreen: 'editor', targetSelector: '[data-tutorial-target="timeline-panel"]' },
    ],
  },
  {
    id: 'how-to-use-blending-modes',
    title: 'How to Use Blending Modes',
    category: 'Compositing',
    duration: '3 Steps',
    description: 'Master all 18 blend modes including Multiply, Screen, Overlay, and Linear Burn.',
    steps: [
      { id: 'bm-1', title: 'Stack Two Visual Layers', explanation: 'Place an overlay, glow, or shape on a track above your main footage.', visualExample: 'Multitrack timeline.', practiceTask: 'Select the upper clip.', requiredScreen: 'editor', targetSelector: '[data-tutorial-target="timeline-panel"]' },
      { id: 'bm-2', title: 'Choose Any of 18 Blend Modes', explanation: 'Try Screen/Add for light, Multiply/Linear Burn for dark shadows, or Overlay for punchy contrast.', visualExample: 'Blend Mode selector.', practiceTask: 'Switch Blend Mode & adjust Blend Strength %.', requiredScreen: 'editor', rightTab: 'effects', targetSelector: '[data-tutorial-target="inspector-effect-blend"]' },
      { id: 'bm-3', title: 'Fine-Tune Opacity', explanation: 'Dial Layer Opacity and Blend Strength for smooth integration.', visualExample: 'Opacity slider.', practiceTask: 'Test 75% Blend Strength.', requiredScreen: 'editor', rightTab: 'effects', targetSelector: '[data-tutorial-target="inspector-effect-opacity"]' },
    ],
  },
  {
    id: 'how-to-transform-clips',
    title: 'How to Transform, Skew & Align Clips',
    category: 'Motion Basics',
    duration: '3 Steps',
    description: 'Use one-tap presets, Skew X/Y, Perspective slant, Anchor offsets, and Crop edges.',
    steps: [
      { id: 'tf-1', title: 'Select a Layer', explanation: 'Click any visual layer on the timeline to display canvas handles and Inspector Transform controls.', visualExample: 'Timeline clip.', practiceTask: 'Select a clip.', requiredScreen: 'editor', targetSelector: '[data-tutorial-target="timeline-panel"]' },
      { id: 'tf-2', title: 'Use Quick Alignment Presets', explanation: 'Click Center, Fit Screen, Fill Screen, Rotate +90°, or PiP Overlay for instant framing.', visualExample: 'Transform presets grid.', practiceTask: 'Click PiP Overlay then Center.', requiredScreen: 'editor', rightTab: 'transform', targetSelector: '[data-tutorial-target="inspector-transform-presets"]' },
      { id: 'tf-3', title: 'Adjust Anchor, Skew & Crop', explanation: 'Scroll down inside Transform for Anchor X/Y, Skew X/Y, Perspective Slant, and edge cropping.', visualExample: 'Transform inspector.', practiceTask: 'Try adding 8° Skew X.', requiredScreen: 'editor', rightTab: 'transform', targetSelector: '[data-tutorial-target="inspector-panel"]' },
    ],
  },
  {
    id: 'how-to-animate-keyframes',
    title: 'How to Animate with Keyframes',
    category: 'Animation',
    duration: '3 Steps',
    description: 'Animate position, scale, rotation, opacity, masks, and effect sliders over time.',
    steps: [
      { id: 'kf-1', title: 'Set Your First Keyframe', explanation: 'Click the diamond icon beside Position X, Scale, Rotation, or Opacity.', visualExample: 'Keyframe diamond button.', practiceTask: 'Click the diamond next to Position X.', requiredScreen: 'editor', rightTab: 'transform', targetSelector: '[data-tutorial-target="inspector-keyframe-btn"]' },
      { id: 'kf-2', title: 'Scrub Forward & Change Value', explanation: 'Move the timeline playhead later in the clip and change the slider value to record keyframe #2.', visualExample: 'Timeline diamonds.', practiceTask: 'Drag a diamond directly on the timeline clip bar to retime.', requiredScreen: 'editor', targetSelector: '[data-tutorial-target="timeline-panel"]' },
      { id: 'kf-3', title: 'Copy & Paste Keyframes', explanation: 'Use Copy KF and Paste KF in the timeline bar to transfer animation curves onto another clip.', visualExample: 'Timeline toolbar.', practiceTask: 'Test Copy KF / Paste KF.', requiredScreen: 'editor', targetSelector: '[data-tutorial-target="timeline-panel"]' },
    ],
  },
  {
    id: 'how-to-use-graph-editor',
    title: 'How to Use the Graph Editor',
    category: 'Animation',
    duration: '3 Steps',
    description: 'Sculpt snappy Velocity curves and smooth Cubic Bezier easing.',
    steps: [
      { id: 'ge-1', title: 'Create At Least Two Keyframes', explanation: 'Add 2+ keyframes on Scale, Position, or an Effect slider first.', visualExample: 'Keyframe diamond.', practiceTask: 'Ensure your clip has 2 keyframes.', requiredScreen: 'editor', rightTab: 'transform', targetSelector: '[data-tutorial-target="inspector-keyframe-btn"]' },
      { id: 'ge-2', title: 'Open Timeline Graph Editor', explanation: 'Click Graph Editor in the timeline action bar.', visualExample: 'Graph Editor toggle button.', practiceTask: 'Open the Graph Editor panel.', requiredScreen: 'editor', targetSelector: '[data-tutorial-target="timeline-graph-btn"]' },
      { id: 'ge-3', title: 'Switch Easing & Drag Bezier Handles', explanation: 'Pick Ease In-Out or drag the cubic control handles for pro velocity curves.', visualExample: 'Interactive curve graph.', practiceTask: 'Drag the purple Bezier handle inside the graph.', requiredScreen: 'editor', targetSelector: '[data-tutorial-target="timeline-panel"]' },
    ],
  },
  {
    id: 'how-to-make-camera-shake',
    title: 'How to Make a Camera Shake Edit',
    category: 'Viral Edits',
    duration: '4 Steps',
    description: 'Build rhythmic impact camera shake paired with motion blur and RGB split.',
    steps: [
      { id: 'cs-1', title: 'Open Effects Search', explanation: 'Open Effects and search for "Shake" or "Impact Shake".', visualExample: 'Effects search box.', practiceTask: 'Search for "Shake".', requiredScreen: 'editor', leftTab: 'effects', targetSelector: '[data-tutorial-target="effects-search-input"]' },
      { id: 'cs-2', title: 'Apply Impact Shake + RGB Split', explanation: 'Click To Clip on Impact Shake (or Camera Shake) to build an energetic hit.', visualExample: 'Apply button.', practiceTask: 'Apply a Shake effect.', requiredScreen: 'editor', leftTab: 'effects', targetSelector: '[data-tutorial-target="effect-apply-clip-btn"]' },
      { id: 'cs-3', title: 'Keyframe Decay & Frequency', explanation: 'Set high Impact Force at the beat start and lower it 0.4s later using Keyframes.', visualExample: 'Inspector FX sliders.', practiceTask: 'Lower frequency and increase damping for clean bounce.', requiredScreen: 'editor', rightTab: 'effects', targetSelector: '[data-tutorial-target="inspector-effect-settings"]' },
      { id: 'cs-4', title: 'Trim Shake Layer Duration', explanation: 'If added as an Effect Track layer, trim its bar so it punches strictly on the beat drop.', visualExample: 'Timeline panel.', practiceTask: 'Trim Effect Track bar.', requiredScreen: 'editor', targetSelector: '[data-tutorial-target="timeline-panel"]' },
    ],
  },
  {
    id: 'how-to-make-velocity-edit',
    title: 'How to Make a Velocity Edit',
    category: 'Viral Edits',
    duration: '4 Steps',
    description: 'Combine clip splitting, playback speed ramps, directional blur, and smooth Bezier curves.',
    steps: [
      { id: 'vl-1', title: 'Split Clip at Beat Points', explanation: 'Move the playhead to each beat and click Split (or press S).', visualExample: 'Timeline Split button.', practiceTask: 'Split a clip into two segments.', requiredScreen: 'editor', targetSelector: '[data-tutorial-target="timeline-split-btn"]' },
      { id: 'vl-2', title: 'Adjust Speed Per Segment', explanation: 'Set fast 2.0x speed leading into a beat, then drop to 0.4x slow-mo on the highlight.', visualExample: 'Inspector Blend & Time tab.', practiceTask: 'Adjust Playback Speed slider.', requiredScreen: 'editor', rightTab: 'layer', targetSelector: '[data-tutorial-target="inspector-panel"]' },
      { id: 'vl-3', title: 'Add Directional Blur & Flash', explanation: 'Add Directional Blur during fast parts for optical velocity flow.', visualExample: 'Effects library.', practiceTask: 'Search Directional Blur.', requiredScreen: 'editor', leftTab: 'effects', targetSelector: '[data-tutorial-target="toolbar-effects-btn"]' },
      { id: 'vl-4', title: 'Smooth Zoom Keyframes in Graph Editor', explanation: 'Animate Scale from 115% -> 100% using ease-out inside Graph Editor.', visualExample: 'Graph Editor button.', practiceTask: 'Open Graph Editor.', requiredScreen: 'editor', targetSelector: '[data-tutorial-target="timeline-graph-btn"]' },
    ],
  },
  {
    id: 'how-to-use-masks',
    title: 'How to Use Masks & Pen Paths',
    category: 'Compositing',
    duration: '4 Steps',
    description: 'Cut out shapes, radial reveals, or click custom Pen Path vertices directly on preview.',
    steps: [
      { id: 'mk-1', title: 'Open Mask / Track Inspector', explanation: 'Select any visual layer or add a standalone Mask Track from 3D & Masks.', visualExample: 'Inspector Mask section.', practiceTask: 'Pick Rectangle, Ellipse, Polygon, or Pen Mask.', requiredScreen: 'editor', rightTab: 'mask', targetSelector: '[data-tutorial-target="inspector-mask-section"]' },
      { id: 'mk-2', title: 'Add Pen Vertices Directly on Preview', explanation: 'When Pen Path Mask is selected, hold Shift + Click on the preview canvas to add vertices.', visualExample: 'Preview canvas.', practiceTask: 'Shift+Click points or toggle Feather & Expansion.', requiredScreen: 'editor', rightTab: 'mask', targetSelector: '[data-tutorial-target="preview-compare-btn"]' },
      { id: 'mk-3', title: 'Feather & Invert Cutout', explanation: 'Increase Mask Feather for dreamy vignettes or click Invert Mask for split cutouts.', visualExample: 'Mask sliders.', practiceTask: 'Adjust Feather to 25px.', requiredScreen: 'editor', rightTab: 'mask', targetSelector: '[data-tutorial-target="inspector-mask-section"]' },
      { id: 'mk-4', title: 'Animate Mask Movement', explanation: 'Keyframe Mask X/Y position or Rotation for dynamic wipe reveals.', visualExample: 'Mask sliders.', practiceTask: 'Enable a keyframe on Mask X.', requiredScreen: 'editor', rightTab: 'mask', targetSelector: '[data-tutorial-target="inspector-mask-section"]' },
    ],
  },
  {
    id: 'how-to-mix-audio',
    title: 'How to Edit Audio, EQ & Echo',
    category: 'Audio Studio',
    duration: '3 Steps',
    description: 'Balance volume, fade in/out, reduce noise, sculpt 3-Band EQ, and dial Echo/Reverb.',
    steps: [
      { id: 'au-1', title: 'Import & Add Audio Track', explanation: 'Import MP3/WAV music or use video audio directly on Audio tracks.', visualExample: 'Left Audio tab.', practiceTask: 'Select an audio or video clip.', requiredScreen: 'editor', leftTab: 'audio', targetSelector: '[data-tutorial-target="left-tab-audio"]' },
      { id: 'au-2', title: 'Clean Up with Noise Reduction & EQ', explanation: 'Raise Noise Reduction to cut rumble/hiss and boost EQ High/Low.', visualExample: 'Audio DSP inspector.', practiceTask: 'Adjust EQ Low, Echo Wet Mix & Fade In.', requiredScreen: 'editor', rightTab: 'audio', targetSelector: '[data-tutorial-target="inspector-audio-section"]' },
      { id: 'au-3', title: 'Mix Tracks with Mute & Solo', explanation: 'Use M (Mute) and S (Solo) buttons in timeline track headers.', visualExample: 'Timeline track controls.', practiceTask: 'Test muting or soloing a track.', requiredScreen: 'editor', targetSelector: '[data-tutorial-target="timeline-panel"]' },
    ],
  },
  {
    id: 'how-to-animate-text',
    title: 'How to Add & Animate Text',
    category: 'Typography',
    duration: '3 Steps',
    description: 'Drop animated kinetic titles, customize fonts/gradients/outlines, and layer shadows.',
    steps: [
      { id: 'tx-1', title: 'Add Animated Text Layer', explanation: 'Open Text in the left panel and choose Pop, Tracking, Typewriter, or Glitch Burst.', visualExample: 'Left Text tab.', practiceTask: 'Click any animated text preset.', requiredScreen: 'editor', leftTab: 'text', targetSelector: '[data-tutorial-target="left-tab-text"]' },
      { id: 'tx-2', title: 'Customize Font, Gradient & Outline', explanation: 'Edit copy, choose custom fonts, gradient fills, and stroke outlines in Inspector.', visualExample: 'Inspector Text tab.', practiceTask: 'Enable Use Gradient Fill or change copy.', requiredScreen: 'editor', rightTab: 'style', targetSelector: '[data-tutorial-target="inspector-panel"]' },
      { id: 'tx-3', title: 'Add Drop Shadow or 3D Depth', explanation: 'Enable 3D Space in Transform to tilt text in cinema perspective.', visualExample: '3D Inspector section.', practiceTask: 'Switch to Transform and inspect 3D.', requiredScreen: 'editor', rightTab: 'transform', targetSelector: '[data-tutorial-target="inspector-3d-section"]' },
    ],
  },
  {
    id: 'how-to-compound-clips',
    title: 'How to Compound Clips',
    category: 'Workflow',
    duration: '4 Steps',
    description:
      'Combine two or more timeline clips into a reusable nested Compound Clip, edit inside its sub-timeline, or uncompound back into individual layers.',
    steps: [
      {
        id: 'cc-1',
        title: '1. Select Two or More Clips',
        explanation:
          'Click your first clip on the timeline, then hold Shift (or Ctrl/Cmd) and click your second clip so both are selected together (you will see "2 selected" in the timeline toolbar).',
        visualExample: 'Highlighted: Multitrack Timeline clips.',
        practiceTask: 'Click Clip 1, then hold Shift (or Ctrl/Cmd) and click Clip 2.',
        requiredScreen: 'editor',
        targetSelector: '[data-tutorial-target="timeline-panel"]',
      },
      {
        id: 'cc-2',
        title: '2. Click Compound (or Right-Click -> CREATE COMPOUND CLIP)',
        explanation:
          'With 2+ clips selected, click the green Compound button in the timeline toolbar—or right-click either selected clip and choose CREATE COMPOUND CLIP.',
        visualExample: 'Highlighted: Compound button in Timeline toolbar.',
        practiceTask: 'Click Compound to combine the selected clips into one Compound Clip.',
        requiredScreen: 'editor',
        targetSelector: '[data-tutorial-target="timeline-compound-btn"]',
      },
      {
        id: 'cc-3',
        title: '3. Edit Inside the Nested Timeline',
        explanation:
          'Double-click your Compound Clip (or right-click -> Open Compound Clip) to edit the clips inside it separately. Click BACK TO MAIN TIMELINE at the top-left of the timeline when done.',
        visualExample: 'Highlighted: Timeline workspace & nested breadcrumb.',
        practiceTask: 'Double-click the Compound Clip to inspect its nested timeline, then return.',
        requiredScreen: 'editor',
        targetSelector: '[data-tutorial-target="timeline-panel"]',
      },
      {
        id: 'cc-4',
        title: '4. Rename, Duplicate, or Uncompound',
        explanation:
          'Right-click any Compound Clip—or select it and check the Right Inspector—to Rename, Duplicate, or Uncompound it back into individual timeline clips.',
        visualExample: 'Highlighted: Right Inspector panel.',
        practiceTask: 'Select your Compound Clip and view its container controls in the Inspector.',
        requiredScreen: 'editor',
        rightTab: 'transform',
        targetSelector: '[data-tutorial-target="inspector-panel"]',
      },
    ],
  },
  {
    id: 'how-to-use-adjustment-layers',
    title: 'How to Use Adjustment Layers',
    category: 'Workflow',
    duration: '3 Steps',
    description: 'Apply global LUTs, cinema bars, film grain, or glow across multiple underlying clips at once.',
    steps: [
      { id: 'aj-1', title: 'Create an Adjustment Track Layer', explanation: 'Add an Adjustment Track (+ Track -> Adjustment) or set an Effect Layer target to Adjustment (Layers Below).', visualExample: 'Timeline + Track menu.', practiceTask: 'Select Adjustment 1 or add an Effect track.', requiredScreen: 'editor', targetSelector: '[data-tutorial-target="timeline-add-track"]' },
      { id: 'aj-2', title: 'Add Global Effects or Filters', explanation: 'With Track Target set to Adjustment (Layers Below), add Bloom, Film Grain, or Teal & Orange.', visualExample: 'Track Target selector.', practiceTask: 'Apply a Filter or Effect with target Adjustment.', requiredScreen: 'editor', leftTab: 'effects', targetSelector: '[data-tutorial-target="effects-target-select"]' },
      { id: 'aj-3', title: 'Verify with Before / After', explanation: 'Click Before / After to see all stacked tracks transform together cleanly.', visualExample: 'Before / After button.', practiceTask: 'Toggle Before / After.', requiredScreen: 'editor', targetSelector: '[data-tutorial-target="preview-compare-btn"]' },
    ],
  },
  {
    id: 'how-to-use-3d-tools',
    title: 'How to Use 3D Camera & Objects',
    category: '3D Motion',
    duration: '3 Steps',
    description: 'Rotate footage in WebGL 3D space, configure lights & Depth of Field, and spawn 3D Objects.',
    steps: [
      { id: 'd3-1', title: 'Spawn 3D Objects or Select Clip', explanation: 'Open 3D & Masks in the Left Panel to spawn 3D Cubes, Prisms, Orbs, or Orbit Rings.', visualExample: 'Left 3D & Masks tab.', practiceTask: 'Click 3D Cyber Cube or Orbit Rings.', requiredScreen: 'editor', leftTab: 'studio3d', targetSelector: '[data-tutorial-target="left-tab-3d"]' },
      { id: 'd3-2', title: 'Adjust XYZ Rotation, Lighting & DOF', explanation: 'In Right Inspector Transform -> 3D Space, enable 3D and tweak Rotate X/Y/Z, Light Intensity, and Depth of Field Blur.', visualExample: 'Inspector 3D section.', practiceTask: 'Enable 3D Space and tilt Rotate Y.', requiredScreen: 'editor', rightTab: 'transform', targetSelector: '[data-tutorial-target="inspector-3d-section"]' },
      { id: 'd3-3', title: 'Keyframe 3D Orbit Motion', explanation: 'Set keyframes on 3D Rotate Y or Depth Z for smooth 3D card flips.', visualExample: 'Keyframe toggle.', practiceTask: 'Add keyframes to 3D Rotate Y.', requiredScreen: 'editor', rightTab: 'transform', targetSelector: '[data-tutorial-target="inspector-keyframe-btn"]' },
    ],
  },
  {
    id: 'how-to-use-and-publish-templates',
    title: 'How to Use & Publish Templates',
    category: 'Community',
    duration: '3 Steps',
    description: 'Discover community templates, swap in your own videos, or publish your own VEXORA template.',
    steps: [
      { id: 'tp-1', title: 'Open VEXORA Templates Discovery', explanation: 'Click Templates on the Home Screen to open the searchable template discovery hub.', visualExample: 'Home Templates button.', practiceTask: 'Open Templates.', requiredScreen: 'home', targetSelector: '[data-tutorial-target="home-templates-btn"]' },
      { id: 'tp-2', title: 'Search, Preview & Swap Media Slots', explanation: 'Use the Search Bar & Categories, preview live frames, then click Use Template to drop your own videos/images in.', visualExample: 'Templates hub.', practiceTask: 'Preview any template.', requiredScreen: 'templates', targetSelector: '[data-tutorial-target="templates-add-btn"]' },
      { id: 'tp-3', title: 'Publish Your Own with + Add Your Template', explanation: 'Sign in with Google, pick an existing project, choose which video/image slots others replace, and publish Public or Private.', visualExample: '+ Add Your Template button.', practiceTask: 'Click + Add Your Template to inspect the publisher.', requiredScreen: 'templates', targetSelector: '[data-tutorial-target="templates-add-btn"]' },
    ],
  },
  {
    id: 'how-to-export-videos',
    title: 'How to Export Videos',
    category: 'Delivery',
    duration: '3 Steps',
    description: 'Verify hardware codecs and export H.264 MP4, WebM, PNG Sequences, or WAV audio.',
    steps: [
      { id: 'ex-1', title: 'Save Your Final Composition', explanation: 'Click Save on the top toolbar before rendering.', visualExample: 'Top Save button.', practiceTask: 'Click Save.', requiredScreen: 'editor', targetSelector: '[data-tutorial-target="toolbar-save-btn"]' },
      { id: 'ex-2', title: 'Open Export Modal', explanation: 'Click the purple-blue Export button at top right (or press Ctrl/Cmd+E).', visualExample: 'Export button.', practiceTask: 'Click Export.', requiredScreen: 'editor', targetSelector: '[data-tutorial-target="toolbar-export-btn"]' },
      { id: 'ex-3', title: 'Choose Format, Resolution & Export', explanation: 'Select MP4, WebM, PNG Sequence, or WAV, verify bitrate and FPS, and download your render.', visualExample: 'Export Pipeline button.', practiceTask: 'Inspect codec compatibility in the modal.', requiredScreen: 'editor', targetSelector: '[data-tutorial-target="toolbar-export-btn"]' },
    ],
  },
];
