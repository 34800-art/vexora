import { EffectCategory, EffectDefinition, EffectParameterSchema, EffectStyleTag } from '../types/vexora';

const P = {
  num: (
    key: string,
    label: string,
    defaultValue: number,
    min: number,
    max: number,
    step: number,
    tooltip: string,
    unit = '',
    keyframable = true
  ): EffectParameterSchema => ({
    key,
    label,
    type: 'number',
    defaultValue,
    min,
    max,
    step,
    unit,
    tooltip,
    keyframable,
  }),
  bool: (key: string, label: string, defaultValue: boolean, tooltip: string): EffectParameterSchema => ({
    key,
    label,
    type: 'boolean',
    defaultValue,
    tooltip,
    keyframable: false,
  }),
  color: (key: string, label: string, defaultValue: string, tooltip: string): EffectParameterSchema => ({
    key,
    label,
    type: 'color',
    defaultValue,
    tooltip,
    keyframable: false,
  }),
  select: (
    key: string,
    label: string,
    defaultValue: string,
    options: { label: string; value: string }[],
    tooltip: string
  ): EffectParameterSchema => ({
    key,
    label,
    type: 'select',
    defaultValue,
    options,
    tooltip,
    keyframable: false,
  }),
};

const BLEND_OPTS = [
  { label: 'Screen', value: 'screen' },
  { label: 'Add (Lighter)', value: 'lighter' },
  { label: 'Overlay', value: 'overlay' },
  { label: 'Normal', value: 'source-over' },
  { label: 'Soft Light', value: 'soft-light' },
];

const QUALITY_OPTS = [
  { label: 'High', value: 'high' },
  { label: 'Medium', value: 'medium' },
  { label: 'Fast', value: 'fast' },
];

export const EFFECT_CATEGORIES: ('All Effects' | 'Favorites' | EffectStyleTag | EffectCategory)[] = [
  'All Effects',
  'Favorites',
  'After Effects Style',
  'CapCut Style',
  'Alight Motion Style',
  'Blur',
  'Shake',
  'Motion',
  'Glitch',
  'Distortion',
  '3D Effects',
  'Color Correction',
  'Color Grading',
  'Lighting',
  'Glow',
  'Lens Effects',
  'Retro',
  'VHS',
  'RGB',
  'Film',
  'Noise',
  'Texture',
  'Outline',
  'Stylize',
  'Artistic',
  'Keying',
  'Masking',
  'Generate',
  'Particles',
  'Time Effects',
  'Audio Reactive',
  'Cinematic',
  'Transitions and Movement',
];

function def(
  id: string,
  name: string,
  category: EffectCategory,
  description: string,
  params: EffectParameterSchema[],
  styleTags: EffectStyleTag[] = ['After Effects Style'],
  animatedPreview = false
): EffectDefinition {
  return { id, name, category, description, params, styleTags, animatedPreview };
}

export const EFFECT_CATALOG: EffectDefinition[] = [
  // ================= A. BLUR EFFECTS =================
  def(
    'gaussian-blur',
    'Gaussian Blur',
    'Blur',
    'Smooth optical bell-curve blur across horizontal and vertical axes.',
    [
      P.num('blurAmount', 'Blur Amount', 12, 0, 100, 0.5, 'Controls overall Gaussian blur radius strength in pixels.', 'px'),
      P.num('horizontal', 'Horizontal Blur', 100, 0, 200, 1, 'Scales horizontal blur spread independently.', '%'),
      P.num('vertical', 'Vertical Blur', 100, 0, 200, 1, 'Scales vertical blur spread independently.', '%'),
      P.select('quality', 'Quality', 'high', QUALITY_OPTS, 'Controls sampling quality vs rendering speed.'),
      P.bool('repeatEdgePixels', 'Repeat Edge Pixels', true, 'Prevents dark vignetting around frame edges by clamping edge pixels.'),
    ],
    ['After Effects Style', 'CapCut Style']
  ),
  def(
    'box-blur',
    'Box Blur',
    'Blur',
    'Fast uniform rectangular kernel averaging blur.',
    [
      P.num('radius', 'Blur Radius', 8, 0, 60, 1, 'Sets the box averaging kernel radius.', 'px'),
      P.num('iterations', 'Iterations', 2, 1, 5, 1, 'Number of box passes; higher passes approximate Gaussian smoothness.'),
      P.bool('repeatEdgePixels', 'Repeat Edge Pixels', true, 'Extends border pixels outward to avoid transparent edges.'),
    ],
    ['After Effects Style']
  ),
  def(
    'directional-blur',
    'Directional Blur',
    'Blur',
    'Linear smear blur along an adjustable angle to simulate fast directional motion.',
    [
      P.num('length', 'Blur Length', 24, 0, 140, 1, 'Distance in pixels that pixels streak along the blur angle.', 'px'),
      P.num('angle', 'Direction Angle', 0, -180, 180, 1, 'Angle of directional streak in degrees.', '°'),
      P.num('samples', 'Samples', 12, 4, 24, 1, 'Number of samples taken along the directional vector.'),
    ],
    ['After Effects Style', 'Alight Motion Style']
  ),
  def(
    'radial-blur',
    'Radial Blur',
    'Blur',
    'Rotational or radial blur radiating around an adjustable focal center.',
    [
      P.num('amount', 'Amount', 18, 0, 100, 1, 'Controls strength of the radial blur streaks.', '%'),
      P.num('centerX', 'Center X', 50, 0, 100, 1, 'Horizontal focal center position.', '%'),
      P.num('centerY', 'Center Y', 50, 0, 100, 1, 'Vertical focal center position.', '%'),
      P.select('mode', 'Blur Type', 'spin', [
        { label: 'Spin', value: 'spin' },
        { label: 'Zoom', value: 'zoom' },
      ], 'Switches between circular spin blur and outward zoom blur.'),
    ],
    ['After Effects Style', 'CapCut Style']
  ),
  def(
    'zoom-blur',
    'Zoom Blur',
    'Blur',
    'High-speed inward/outward burst blur radiating from a focal point.',
    [
      P.num('strength', 'Zoom Strength', 25, 0, 100, 1, 'Controls how aggressively pixels streak toward the center.', '%'),
      P.num('centerX', 'Center X', 50, 0, 100, 1, 'Horizontal origin of zoom rays.', '%'),
      P.num('centerY', 'Center Y', 50, 0, 100, 1, 'Vertical origin of zoom rays.', '%'),
      P.num('samples', 'Samples', 12, 4, 24, 1, 'Sampling smoothness along zoom rays.'),
    ],
    ['CapCut Style', 'Alight Motion Style']
  ),
  def(
    'motion-blur',
    'Motion Blur',
    'Blur',
    'Simulates camera shutter motion streaks based on direction and shutter angle.',
    [
      P.num('shutterAngle', 'Shutter Angle', 180, 0, 360, 5, 'Virtual camera shutter opening; 180° is natural cinematic blur.', '°'),
      P.num('blurAmount', 'Blur Amount', 16, 0, 100, 1, 'Magnitude of trailing motion streak.', 'px'),
      P.num('direction', 'Motion Direction', 15, -180, 180, 1, 'Angle of simulated movement vector.', '°'),
      P.num('samples', 'Samples', 10, 4, 24, 1, 'Number of sub-frame steps integrated.'),
    ],
    ['After Effects Style', 'Alight Motion Style']
  ),
  def(
    'lens-blur',
    'Lens Blur',
    'Blur',
    'Optical depth-of-field blur emphasizing specular highlights.',
    [
      P.num('radius', 'Iris Radius', 14, 0, 60, 1, 'Aperture blur diameter.', 'px'),
      P.num('highlightBoost', 'Specular Boost', 25, 0, 100, 1, 'Boosts bright highlights into glowing aperture discs.', '%'),
      P.num('threshold', 'Highlight Threshold', 200, 100, 255, 1, 'Luminance level where bokeh bloom triggers.'),
    ],
    ['After Effects Style', 'Cinematic']
  ),
  def(
    'bokeh-blur',
    'Bokeh Blur',
    'Blur',
    'Softens the image while rendering luminous circular bokeh highlights.',
    [
      P.num('radius', 'Blur Radius', 16, 0, 60, 1, 'Base out-of-focus blur strength.', 'px'),
      P.num('bokehIntensity', 'Bokeh Glow', 45, 0, 100, 1, 'Brightness of expanded circular bokeh discs.', '%'),
      P.num('threshold', 'Luminance Threshold', 190, 80, 255, 1, 'Minimum brightness required to form bokeh rings.'),
    ],
    ['CapCut Style', 'Cinematic']
  ),
  def(
    'surface-blur',
    'Surface Blur',
    'Blur',
    'Edge-preserving smoothing that softens skin and flat surfaces while keeping sharp outlines.',
    [
      P.num('radius', 'Radius', 6, 1, 20, 1, 'Neighborhood sampling radius.', 'px'),
      P.num('threshold', 'Edge Threshold', 28, 5, 100, 1, 'Color difference limit before preserving edges.'),
    ],
    ['After Effects Style']
  ),
  def(
    'bilateral-blur',
    'Bilateral Blur',
    'Blur',
    'Spatial + color-range weighted smoothing for clean painterly noise reduction.',
    [
      P.num('spatialSigma', 'Spatial Radius', 5, 1, 16, 1, 'Spatial neighborhood size.', 'px'),
      P.num('rangeSigma', 'Color Range', 32, 5, 100, 1, 'Intensity sensitivity for edge preservation.'),
    ],
    ['After Effects Style']
  ),
  def(
    'fast-blur',
    'Fast Blur',
    'Blur',
    'Hardware-accelerated ultra-fast box approximation blur for previews and soft glows.',
    [
      P.num('amount', 'Blur Amount', 10, 0, 80, 1, 'Blur strength in pixels.', 'px'),
    ],
    ['After Effects Style']
  ),
  def(
    'spin-blur',
    'Spin Blur',
    'Blur',
    'Circular rotational blur spinning around an adjustable anchor point.',
    [
      P.num('angle', 'Spin Angle', 22, 0, 90, 1, 'Angular smear range in degrees.', '°'),
      P.num('centerX', 'Center X', 50, 0, 100, 1, 'Horizontal spin pivot.', '%'),
      P.num('centerY', 'Center Y', 50, 0, 100, 1, 'Vertical spin pivot.', '%'),
    ],
    ['CapCut Style', 'Alight Motion Style']
  ),
  def(
    'focus-blur',
    'Focus Blur',
    'Blur',
    'Keeps a sharp circular focus area while smoothly blurring the surroundings.',
    [
      P.num('blurAmount', 'Outer Blur', 18, 0, 60, 1, 'Blur strength outside the focal zone.', 'px'),
      P.num('focusSize', 'Focus Radius', 38, 5, 90, 1, 'Size of the sharp unblurred center area.', '%'),
      P.num('feather', 'Transition Feather', 25, 1, 60, 1, 'Softness of transition from sharp to blurred.', '%'),
      P.num('centerX', 'Focus X', 50, 0, 100, 1, 'Horizontal focus coordinate.', '%'),
      P.num('centerY', 'Focus Y', 50, 0, 100, 1, 'Vertical focus coordinate.', '%'),
    ],
    ['CapCut Style']
  ),
  def(
    'tilt-shift',
    'Tilt Shift',
    'Blur',
    'Miniature lens effect keeping a horizontal or angled band sharp while blurring top and bottom.',
    [
      P.num('blurAmount', 'Blur Strength', 18, 0, 60, 1, 'Blur intensity outside the focus band.', 'px'),
      P.num('bandPosition', 'Focus Band Y', 50, 10, 90, 1, 'Vertical position of the sharp focal plane.', '%'),
      P.num('bandWidth', 'Band Width', 24, 5, 70, 1, 'Thickness of the sharp focus strip.', '%'),
      P.num('angle', 'Plane Angle', 0, -45, 45, 1, 'Tilt angle of the focal strip.', '°'),
    ],
    ['Cinematic', 'After Effects Style']
  ),
  def(
    'pixel-motion-blur',
    'Pixel Motion Blur',
    'Blur',
    'Multi-sample directional smear simulating high-velocity pixel motion vectors.',
    [
      P.num('shutterSamples', 'Samples', 12, 4, 24, 1, 'Integration sample count.'),
      P.num('strength', 'Vector Strength', 20, 0, 100, 1, 'Pixel streak distance.', 'px'),
      P.num('angle', 'Flow Angle', 0, -180, 180, 1, 'Primary motion vector direction.', '°'),
    ],
    ['After Effects Style']
  ),
  def(
    'radial-zoom',
    'Radial Zoom',
    'Blur',
    'Combines optical radial zoom streaks with subtle center brightness boost.',
    [
      P.num('strength', 'Zoom Intensity', 30, 0, 100, 1, 'Zoom streak length.', '%'),
      P.num('centerX', 'Center X', 50, 0, 100, 1, 'Horizontal focus.', '%'),
      P.num('centerY', 'Center Y', 50, 0, 100, 1, 'Vertical focus.', '%'),
    ],
    ['CapCut Style']
  ),
  def(
    'background-blur',
    'Background Blur',
    'Blur',
    'Softens peripheral background edges to isolate center subjects.',
    [
      P.num('blurAmount', 'Blur Strength', 20, 0, 70, 1, 'Background blur radius.', 'px'),
      P.num('centerClear', 'Subject Zone', 42, 10, 85, 1, 'Protected central region radius.', '%'),
    ],
    ['CapCut Style']
  ),
  def(
    'dream-blur',
    'Dream Blur',
    'Blur',
    'Soft pastel Orton-style glow blended over a crisp base image.',
    [
      P.num('radius', 'Dream Radius', 22, 1, 70, 1, 'Soft diffusion radius.', 'px'),
      P.num('mix', 'Dream Mix', 45, 0, 100, 1, 'Opacity of soft dream overlay.', '%'),
      P.num('brightness', 'Glow Lift', 15, 0, 60, 1, 'Extra luminosity added to soft layer.', '%'),
    ],
    ['CapCut Style', 'Alight Motion Style']
  ),

  // ================= B. SHAKE & MOTION EFFECTS =================
  def(
    'camera-shake',
    'Camera Shake',
    'Shake',
    'Authentic multi-axis camera shake with frequency, damping, and deterministic seed.',
    [
      P.num('intensity', 'Intensity', 35, 0, 100, 1, 'Controls how far the image moves during shake peaks.', '%'),
      P.num('speed', 'Speed', 1.2, 0.1, 5, 0.1, 'Overall playback speed multiplier of the shake wave.', 'x'),
      P.num('frequency', 'Frequency', 14, 1, 40, 0.5, 'Controls how quickly the camera oscillates per second.', 'Hz'),
      P.num('horizontal', 'Horizontal Amount', 24, 0, 120, 1, 'Maximum horizontal pixel displacement.', 'px'),
      P.num('vertical', 'Vertical Amount', 18, 0, 120, 1, 'Maximum vertical pixel displacement.', 'px'),
      P.num('rotation', 'Rotation Amount', 3.5, 0, 25, 0.5, 'Maximum angular tilt in degrees.', '°'),
      P.num('zoomAmount', 'Zoom Amount', 8, 0, 35, 1, 'Auto-zoom compensation & punch to prevent black borders.', '%'),
      P.num('randomness', 'Randomness', 65, 0, 100, 1, 'Blends smooth sine waves with organic pseudo-random noise.', '%'),
      P.num('smoothness', 'Smoothness', 45, 0, 100, 1, 'Low-pass smoothing applied to jitter spikes.', '%'),
      P.num('damping', 'Damping', 0, 0, 100, 1, 'Controls how quickly the shake settles over the clip duration.', '%'),
      P.num('seed', 'Seed', 42, 1, 999, 1, 'Deterministic random seed for reproducible motion.'),
    ],
    ['After Effects Style', 'Alight Motion Style', 'CapCut Style'],
    true
  ),
  def(
    'handheld-shake',
    'Handheld Shake',
    'Shake',
    'Natural organic breathing and operator micro-sway.',
    [
      P.num('swayAmount', 'Sway Amount', 18, 0, 80, 1, 'Amplitude of handheld drift.', 'px'),
      P.num('frequency', 'Breathing Speed', 2.2, 0.2, 10, 0.1, 'Cycle rate of camera drift.', 'Hz'),
      P.num('rotation', 'Tilt Drift', 1.8, 0, 10, 0.2, 'Subtle horizon roll angle.', '°'),
      P.num('seed', 'Seed', 7, 1, 999, 1, 'Noise seed.'),
    ],
    ['Cinematic', 'After Effects Style'],
    true
  ),
  def(
    'directional-shake',
    'Directional Shake',
    'Shake',
    'Punches the frame back and forth along a single chosen angle.',
    [
      P.num('amount', 'Throw Distance', 28, 0, 120, 1, 'Displacement amplitude along angle.', 'px'),
      P.num('angle', 'Angle', 0, -180, 180, 1, 'Shake axis angle.', '°'),
      P.num('frequency', 'Frequency', 16, 1, 45, 1, 'Oscillations per second.', 'Hz'),
    ],
    ['Alight Motion Style', 'CapCut Style'],
    true
  ),
  def(
    'random-shake',
    'Random Shake',
    'Shake',
    'High-energy stochastic position and rotation jitter.',
    [
      P.num('amount', 'Jitter Range', 22, 0, 100, 1, 'Max displacement radius.', 'px'),
      P.num('frequency', 'Rate', 24, 1, 60, 1, 'Updates per second.', 'Hz'),
      P.num('seed', 'Seed', 101, 1, 999, 1, 'Random generator seed.'),
    ],
    ['Alight Motion Style'],
    true
  ),
  def(
    'smooth-shake',
    'Smooth Shake',
    'Shake',
    'Silky harmonic camera float ideal for edits and music videos.',
    [
      P.num('amplitude', 'Amplitude', 20, 0, 80, 1, 'Motion travel distance.', 'px'),
      P.num('frequency', 'Frequency', 4, 0.5, 20, 0.5, 'Wave frequency.', 'Hz'),
      P.num('rotation', 'Roll', 2.5, 0, 15, 0.5, 'Gentle rotational roll.', '°'),
    ],
    ['CapCut Style', 'Alight Motion Style'],
    true
  ),
  def(
    'rotation-shake',
    'Rotation Shake',
    'Shake',
    'Oscillating rotational camera whip around the frame center.',
    [
      P.num('angle', 'Max Angle', 8, 0, 45, 0.5, 'Maximum swing angle.', '°'),
      P.num('frequency', 'Frequency', 10, 0.5, 35, 0.5, 'Swing cycles per second.', 'Hz'),
      P.num('zoomComp', 'Edge Zoom', 12, 0, 40, 1, 'Auto-zoom to hide rotating corners.', '%'),
    ],
    ['Alight Motion Style'],
    true
  ),
  def(
    'position-shake',
    'Position Shake',
    'Shake',
    'Pure X/Y translational vibration without rotational tilt.',
    [
      P.num('xAmount', 'X Amplitude', 24, 0, 120, 1, 'Horizontal throw.', 'px'),
      P.num('yAmount', 'Y Amplitude', 12, 0, 120, 1, 'Vertical throw.', 'px'),
      P.num('frequency', 'Frequency', 18, 1, 50, 1, 'Speed of oscillation.', 'Hz'),
    ],
    ['After Effects Style'],
    true
  ),
  def(
    'zoom-shake',
    'Zoom Shake',
    'Shake',
    'Pulsing rhythmic scale pump synced to speed and damping.',
    [
      P.num('zoomDepth', 'Zoom Depth', 18, 0, 60, 1, 'Maximum scale pump amount.', '%'),
      P.num('frequency', 'Beat Rate', 6, 0.5, 24, 0.5, 'Pulses per second.', 'Hz'),
    ],
    ['CapCut Style', 'Alight Motion Style'],
    true
  ),
  def(
    'impact-shake',
    'Impact Shake',
    'Shake',
    'Heavy initial hit that rapidly decays via exponential damping.',
    [
      P.num('impactForce', 'Impact Force', 45, 0, 140, 1, 'Initial collision displacement.', 'px'),
      P.num('damping', 'Decay Speed', 70, 5, 100, 1, 'How fast the impact settles to zero.', '%'),
      P.num('frequency', 'Snap Frequency', 26, 5, 60, 1, 'Vibration speed.', 'Hz'),
    ],
    ['CapCut Style', 'Alight Motion Style'],
    true
  ),
  def(
    'earthquake',
    'Earthquake',
    'Shake',
    'Violent low-and-high frequency seismic tremor with rotational shudder.',
    [
      P.num('magnitude', 'Magnitude', 55, 0, 100, 1, 'Overall seismic strength.', '%'),
      P.num('frequency', 'Tremor Speed', 28, 5, 60, 1, 'Rumble rate.', 'Hz'),
      P.num('seed', 'Seed', 88, 1, 999, 1, 'Deterministic seed.'),
    ],
    ['CapCut Style'],
    true
  ),
  def(
    'micro-shake',
    'Micro Shake',
    'Shake',
    'Subtle high-frequency nervous camera vibration.',
    [
      P.num('amount', 'Micro Offset', 6, 0, 25, 0.5, 'Subtle pixel jitter.', 'px'),
      P.num('frequency', 'Frequency', 32, 5, 60, 1, 'Vibration rate.', 'Hz'),
    ],
    ['After Effects Style'],
    true
  ),
  def(
    'cinematic-camera',
    'Cinematic Camera Movement',
    'Motion',
    'Smooth automated push-in and subtle lateral float.',
    [
      P.num('zoomScale', 'Push-In Zoom', 15, 0, 80, 1, 'Total scale increase over time.', '%'),
      P.num('panX', 'Horizontal Drift', 20, -100, 100, 1, 'Slow camera pan offset.', 'px'),
      P.num('panY', 'Vertical Drift', -10, -100, 100, 1, 'Slow tilt offset.', 'px'),
    ],
    ['Cinematic', 'After Effects Style'],
    true
  ),
  def(
    'bounce',
    'Bounce',
    'Motion',
    'Elastic vertical bounce oscillation.',
    [
      P.num('height', 'Bounce Height', 32, 0, 150, 1, 'Vertical hop distance.', 'px'),
      P.num('frequency', 'Bounce Rate', 3, 0.5, 12, 0.5, 'Bounces per second.', 'Hz'),
    ],
    ['CapCut Style', 'Alight Motion Style'],
    true
  ),
  def(
    'wiggle',
    'Wiggle',
    'Motion',
    'Classic After Effects-style procedural Perlin wiggle on position and rotation.',
    [
      P.num('frequency', 'Wiggle Freq', 3, 0.2, 20, 0.2, 'Wiggles per second.', 'Hz'),
      P.num('amplitude', 'Wiggle Amp', 24, 0, 120, 1, 'Maximum travel distance.', 'px'),
      P.num('rotation', 'Rotation Wiggle', 4, 0, 30, 0.5, 'Rotational swing.', '°'),
      P.num('seed', 'Seed', 19, 1, 999, 1, 'Noise seed.'),
    ],
    ['After Effects Style'],
    true
  ),
  def(
    'jitter',
    'Jitter',
    'Motion',
    'Stepped stop-motion style frame jitter.',
    [
      P.num('amount', 'Jitter Distance', 12, 0, 60, 1, 'Offset magnitude.', 'px'),
      P.num('stepRate', 'Update Rate', 12, 1, 30, 1, 'Positional holds per second.', 'fps'),
    ],
    ['Alight Motion Style'],
    true
  ),
  def(
    'motion-trails',
    'Motion Trails',
    'Motion',
    'Renders semi-transparent echo copies trailing behind moving transforms.',
    [
      P.num('trails', 'Trail Copies', 5, 2, 12, 1, 'Number of ghosted trail frames.'),
      P.num('spacing', 'Trail Offset', 14, 2, 60, 1, 'Spatial separation between trail echoes.', 'px'),
      P.num('decay', 'Fade Decay', 65, 10, 95, 1, 'Opacity dropoff per trail step.', '%'),
    ],
    ['Alight Motion Style', 'After Effects Style'],
    true
  ),
  def(
    'motion-echo',
    'Motion Echo',
    'Motion',
    'Chromatic offset echo trail behind the main layer.',
    [
      P.num('echoes', 'Echo Count', 4, 1, 10, 1, 'Number of delayed echo layers.'),
      P.num('offsetX', 'Offset X', 16, -80, 80, 1, 'Horizontal echo step.', 'px'),
      P.num('offsetY', 'Offset Y', 8, -80, 80, 1, 'Vertical echo step.', 'px'),
      P.num('opacity', 'Echo Opacity', 45, 5, 90, 1, 'Starting opacity of first echo.', '%'),
    ],
    ['After Effects Style'],
    true
  ),
  def(
    'smooth-zoom',
    'Smooth Zoom',
    'Motion',
    'Eased continuous zoom-in or zoom-out motion.',
    [
      P.num('targetZoom', 'Zoom Amount', 128, 50, 250, 1, 'Ending scale percentage.', '%'),
      P.num('centerX', 'Anchor X', 50, 0, 100, 1, 'Horizontal zoom pivot.', '%'),
      P.num('centerY', 'Anchor Y', 50, 0, 100, 1, 'Vertical zoom pivot.', '%'),
    ],
    ['CapCut Style'],
    true
  ),
  def(
    'dynamic-zoom',
    'Dynamic Zoom',
    'Motion',
    'Rapid elastic zoom pulse with subtle radial blur.',
    [
      P.num('zoomAmount', 'Peak Zoom', 135, 80, 220, 1, 'Zoom peak percentage.', '%'),
      P.num('blurAmount', 'Zoom Blur', 12, 0, 50, 1, 'Radial blur blended at zoom peak.', '%'),
      P.num('speed', 'Cycle Speed', 1.5, 0.2, 5, 0.1, 'Speed of zoom curve.', 'x'),
    ],
    ['CapCut Style', 'Alight Motion Style'],
    true
  ),

  // ================= C. GLITCH & RGB EFFECTS =================
  def(
    'rgb-split',
    'RGB Split',
    'RGB',
    'Independently shifts Red, Green, and Blue channels across X and Y axes.',
    [
      P.num('redX', 'Red Offset X', 12, -80, 80, 1, 'Horizontal shift of Red channel.', 'px'),
      P.num('redY', 'Red Offset Y', 0, -80, 80, 1, 'Vertical shift of Red channel.', 'px'),
      P.num('greenX', 'Green Offset X', 0, -80, 80, 1, 'Horizontal shift of Green channel.', 'px'),
      P.num('greenY', 'Green Offset Y', 0, -80, 80, 1, 'Vertical shift of Green channel.', 'px'),
      P.num('blueX', 'Blue Offset X', -12, -80, 80, 1, 'Horizontal shift of Blue channel.', 'px'),
      P.num('blueY', 'Blue Offset Y', 0, -80, 80, 1, 'Vertical shift of Blue channel.', 'px'),
      P.num('intensity', 'Split Intensity', 100, 0, 100, 1, 'Overall blend strength of channel separation.', '%'),
    ],
    ['CapCut Style', 'Alight Motion Style', 'After Effects Style']
  ),
  def(
    'chromatic-aberration',
    'Chromatic Aberration',
    'Lens Effects',
    'Optical radial lens dispersion pulling Red and Blue edges outward from center.',
    [
      P.num('redShift', 'Red Separation', 10, -40, 40, 0.5, 'Radial stretch applied to Red wavelength.', 'px'),
      P.num('blueShift', 'Blue Separation', -10, -40, 40, 0.5, 'Radial stretch applied to Blue wavelength.', 'px'),
      P.num('centerX', 'Lens Center X', 50, 0, 100, 1, 'Optical axis X.', '%'),
      P.num('centerY', 'Lens Center Y', 50, 0, 100, 1, 'Optical axis Y.', '%'),
      P.num('intensity', 'Intensity', 85, 0, 100, 1, 'Blend mix of dispersion.', '%'),
    ],
    ['After Effects Style', 'Cinematic']
  ),
  def(
    'digital-glitch',
    'Digital Glitch',
    'Glitch',
    'Block tearing, RGB separation, scanline jitter, and digital artifacting.',
    [
      P.num('intensity', 'Intensity', 55, 0, 100, 1, 'Master severity of glitch blocks and displacement.', '%'),
      P.num('frequency', 'Frequency', 12, 1, 30, 1, 'How often glitch bursts trigger.', 'Hz'),
      P.num('blockSize', 'Block Size', 28, 4, 120, 2, 'Height of displaced horizontal corruption slices.', 'px'),
      P.num('horizontalDistortion', 'Horizontal Tear', 36, 0, 120, 1, 'Max horizontal slice jump.', 'px'),
      P.num('rgbSeparation', 'RGB Separation', 14, 0, 60, 1, 'Color channel offset during glitch.', 'px'),
      P.num('scanlineAmount', 'Scanline Amount', 30, 0, 100, 1, 'Dark scanline banding strength.', '%'),
      P.num('seed', 'Seed', 17, 1, 999, 1, 'Random pattern seed.'),
    ],
    ['CapCut Style', 'After Effects Style'],
    true
  ),
  def(
    'vhs-glitch',
    'VHS Glitch',
    'Glitch',
    'Analog magnetic tape distortion with chroma bleed and tracking tear.',
    [
      P.num('intensity', 'Tape Damage', 50, 0, 100, 1, 'Amount of horizontal tape warble and snow.', '%'),
      P.num('trackingBand', 'Tracking Bar', 35, 0, 100, 1, 'Strength of scrolling analog static band.', '%'),
      P.num('chromaBleed', 'Chroma Bleed', 10, 0, 40, 1, 'Horizontal color smear.', 'px'),
    ],
    ['CapCut Style', 'Retro'],
    true
  ),
  def(
    'signal-glitch',
    'Signal Glitch',
    'Glitch',
    'Broadcast RF drop-out waves and desynced horizontal bars.',
    [
      P.num('intensity', 'Drop-out Strength', 45, 0, 100, 1, 'Severity of RF interference.', '%'),
      P.num('speed', 'Signal Speed', 3, 0.2, 10, 0.2, 'Wave scroll speed.', 'x'),
    ],
    ['After Effects Style'],
    true
  ),
  def(
    'pixel-glitch',
    'Pixel Glitch',
    'Glitch',
    'Mosaic block scrambling across random rectangular tiles.',
    [
      P.num('blockSize', 'Tile Size', 24, 4, 96, 2, 'Width/height of scrambled pixel tiles.', 'px'),
      P.num('density', 'Corruption Density', 25, 0, 100, 1, 'Percentage of frame tiles scrambled.', '%'),
      P.num('seed', 'Seed', 33, 1, 999, 1, 'Pattern seed.'),
    ],
    ['Alight Motion Style'],
    true
  ),
  def(
    'scanline-glitch',
    'Scanline Glitch',
    'Glitch',
    'Alternating horizontal raster line shifts with crisp CRT striping.',
    [
      P.num('offset', 'Line Shift', 18, 0, 80, 1, 'Alternating odd/even line offset.', 'px'),
      P.num('lineHeight', 'Line Thickness', 3, 1, 16, 1, 'Pixel height of each scanline.', 'px'),
      P.num('darkness', 'Scanline Opacity', 35, 0, 90, 1, 'Darkening of gap lines.', '%'),
    ],
    ['Retro', 'Glitch'],
    true
  ),
  def(
    'datamosh',
    'Datamosh Style',
    'Glitch',
    'Macroblock smear and P-frame displacement artifacts.',
    [
      P.num('smearLength', 'Block Smear', 42, 0, 120, 2, 'Horizontal macroblock drag distance.', 'px'),
      P.num('blockSize', 'Macroblock Size', 16, 4, 64, 2, 'MPEG-style grid size.', 'px'),
      P.num('threshold', 'Trigger Threshold', 40, 0, 100, 1, 'Percentage of macroblocks displaced.', '%'),
    ],
    ['After Effects Style', 'Glitch'],
    true
  ),
  def(
    'color-channel-shift',
    'Color Channel Shift',
    'RGB',
    'Rotates and offsets R/G/B color planes independently.',
    [
      P.num('shiftAmount', 'Channel Offset', 16, 0, 60, 1, 'Pixel separation radius.', 'px'),
      P.num('angle', 'Shift Angle', 30, 0, 360, 5, 'Direction of split.', '°'),
    ],
    ['Alight Motion Style']
  ),
  def(
    'rgb-wave',
    'RGB Wave',
    'RGB',
    'Sinusoidal wave modulation applied differently to Red, Green, and Blue channels.',
    [
      P.num('amplitude', 'Wave Amplitude', 14, 0, 60, 1, 'Horizontal wave displacement.', 'px'),
      P.num('frequency', 'Wave Frequency', 6, 1, 30, 1, 'Number of waves vertically.'),
      P.num('speed', 'Speed', 2, 0, 10, 0.2, 'Animation phase speed.', 'x'),
    ],
    ['Alight Motion Style'],
    true
  ),
  def(
    'rgb-offset',
    'RGB Offset',
    'RGB',
    'Clean linear horizontal and vertical RGB fringe separation.',
    [
      P.num('offsetX', 'Horizontal Offset', 10, -60, 60, 1, 'Horizontal fringe distance.', 'px'),
      P.num('offsetY', 'Vertical Offset', 4, -60, 60, 1, 'Vertical fringe distance.', 'px'),
    ],
    ['CapCut Style']
  ),
  def(
    'screen-tear',
    'Screen Tear',
    'Glitch',
    'V-sync style horizontal frame split and lateral offset.',
    [
      P.num('tearY', 'Tear Position Y', 52, 5, 95, 1, 'Vertical location of primary tear.', '%'),
      P.num('shift', 'Lateral Shift', 45, -150, 150, 1, 'Horizontal displacement below tear.', 'px'),
      P.num('count', 'Tear Count', 2, 1, 6, 1, 'Number of frame tears.'),
    ],
    ['Glitch'],
    true
  ),
  def(
    'digital-noise-glitch',
    'Digital Noise',
    'Noise',
    'Color-speckled high-frequency CMOS sensor noise.',
    [
      P.num('amount', 'Noise Amount', 28, 0, 100, 1, 'Intensity of colored digital grain.', '%'),
      P.num('colorNoise', 'Chroma Noise', 70, 0, 100, 1, 'Saturation of noise speckles.', '%'),
    ],
    ['After Effects Style'],
    true
  ),
  def(
    'flicker',
    'Flicker',
    'Lighting',
    'Rapid exposure pulsing simulating fluorescent lights or strobe flashes.',
    [
      P.num('intensity', 'Flicker Depth', 40, 0, 100, 1, 'Brightness variation depth.', '%'),
      P.num('speed', 'Flicker Speed', 18, 1, 60, 1, 'Cycles per second.', 'Hz'),
    ],
    ['CapCut Style', 'Alight Motion Style'],
    true
  ),
  def(
    'displacement-glitch',
    'Displacement Glitch',
    'Glitch',
    'Fractal noise horizontal slicing for jagged glitch distortions.',
    [
      P.num('amount', 'Displacement', 35, 0, 100, 1, 'Slice push strength.', 'px'),
      P.num('scale', 'Slice Scale', 18, 2, 80, 1, 'Vertical noise scale.'),
    ],
    ['After Effects Style'],
    true
  ),
  def(
    'pixel-sorting',
    'Pixel Sorting',
    'Glitch',
    'Sorts bright or dark pixels along rows creating iconic streaks.',
    [
      P.num('threshold', 'Luminance Threshold', 140, 20, 240, 2, 'Brightness range selected for sorting.'),
      P.num('strength', 'Sort Length', 65, 10, 100, 1, 'Percentage of span sorted.', '%'),
      P.bool('vertical', 'Vertical Sort', false, 'Sort columns vertically instead of horizontal rows.'),
    ],
    ['After Effects Style', 'Glitch']
  ),
  def(
    'digital-corruption',
    'Digital Corruption',
    'Glitch',
    'Severe bit-crush, posterized blocks, and channel inversion slices.',
    [
      P.num('severity', 'Corruption', 45, 0, 100, 1, 'Amount of corrupted bands.', '%'),
      P.num('seed', 'Seed', 91, 1, 999, 1, 'Pattern seed.'),
    ],
    ['Glitch'],
    true
  ),
  def(
    'ghosting',
    'Ghosting',
    'Glitch',
    'Translucent double-vision offset with cyan/magenta tint.',
    [
      P.num('distance', 'Ghost Offset', 24, 0, 100, 1, 'Separation of ghost layer.', 'px'),
      P.num('opacity', 'Ghost Opacity', 45, 0, 100, 1, 'Visibility of ghost image.', '%'),
    ],
    ['After Effects Style']
  ),
  def(
    'interference',
    'Interference',
    'Glitch',
    'Scrolling analog RF sine bars and snow static.',
    [
      P.num('strength', 'Interference', 40, 0, 100, 1, 'Wave band contrast.', '%'),
      P.num('bars', 'Band Count', 8, 1, 30, 1, 'Number of interference bands.'),
    ],
    ['Retro', 'Glitch'],
    true
  ),

  // ================= D. DISTORTION EFFECTS =================
  def(
    'wave-warp',
    'Wave Warp',
    'Distortion',
    'Smooth sinusoidal geometric warping across horizontal or vertical axes.',
    [
      P.num('waveHeight', 'Wave Height', 18, 0, 100, 1, 'Peak displacement amplitude in pixels.', 'px'),
      P.num('waveWidth', 'Wave Width', 120, 20, 400, 5, 'Distance between wave crests.', 'px'),
      P.num('direction', 'Direction', 0, -180, 180, 1, 'Angle of wave propagation.', '°'),
      P.num('speed', 'Wave Speed', 2, 0, 10, 0.2, 'Animation phase velocity.', 'x'),
    ],
    ['After Effects Style', 'Alight Motion Style'],
    true
  ),
  def(
    'turbulent-displace',
    'Turbulent Displace',
    'Distortion',
    'Organic fractal turbulence warping fluidly like smoke, fire, or heat.',
    [
      P.num('amount', 'Amount', 28, 0, 120, 1, 'Maximum pixel displacement distance.', 'px'),
      P.num('size', 'Size', 60, 10, 250, 2, 'Scale of turbulence noise cells.', 'px'),
      P.num('complexity', 'Complexity', 3, 1, 5, 1, 'Octaves of fractal detail.'),
      P.num('evolution', 'Evolution', 0, 0, 360, 2, 'Animates turbulence pattern over time.', '°'),
      P.num('speed', 'Auto Speed', 1, 0, 5, 0.1, 'Continuous evolution speed.', 'x'),
    ],
    ['After Effects Style', 'Alight Motion Style'],
    true
  ),
  def(
    'ripple',
    'Ripple',
    'Distortion',
    'Concentric water-drop ripples radiating from a selectable epicenter.',
    [
      P.num('amount', 'Amplitude', 16, 0, 80, 1, 'Height of concentric ripples.', 'px'),
      P.num('frequency', 'Frequency', 18, 2, 60, 1, 'Number of concentric rings.'),
      P.num('centerX', 'Center X', 50, 0, 100, 1, 'Horizontal ripple origin.', '%'),
      P.num('centerY', 'Center Y', 50, 0, 100, 1, 'Vertical ripple origin.', '%'),
      P.num('speed', 'Speed', 3, 0, 12, 0.2, 'Outward wave speed.', 'x'),
    ],
    ['CapCut Style', 'Alight Motion Style'],
    true
  ),
  def(
    'twirl',
    'Twirl',
    'Distortion',
    'Vortex swirl rotation strongest at the center and fading smoothly to the radius edge.',
    [
      P.num('angle', 'Twirl Angle', 90, -360, 360, 2, 'Total twist angle at center.', '°'),
      P.num('radius', 'Twirl Radius', 55, 5, 100, 1, 'Outer boundary of vortex.', '%'),
      P.num('centerX', 'Center X', 50, 0, 100, 1, 'Horizontal vortex center.', '%'),
      P.num('centerY', 'Center Y', 50, 0, 100, 1, 'Vertical vortex center.', '%'),
    ],
    ['After Effects Style', 'Alight Motion Style']
  ),
  def(
    'spherize',
    'Spherize',
    'Distortion',
    'Maps the center onto a 3D convex or concave sphere.',
    [
      P.num('amount', 'Sphere Curvature', 65, -100, 100, 1, 'Positive bulges outward; negative pinches inward.', '%'),
      P.num('radius', 'Radius', 55, 10, 100, 1, 'Affected circular radius.', '%'),
    ],
    ['After Effects Style']
  ),
  def(
    'bulge',
    'Bulge',
    'Distortion',
    'Magnifying-glass outward spherical bulge.',
    [
      P.num('strength', 'Bulge Strength', 55, 0, 100, 1, 'Outward magnification power.', '%'),
      P.num('radius', 'Radius', 50, 10, 100, 1, 'Bulge diameter.', '%'),
      P.num('centerX', 'Center X', 50, 0, 100, 1, 'Horizontal center.', '%'),
      P.num('centerY', 'Center Y', 50, 0, 100, 1, 'Vertical center.', '%'),
    ],
    ['CapCut Style', 'Alight Motion Style']
  ),
  def(
    'pinch',
    'Pinch',
    'Distortion',
    'Pulls pixels inward toward a focal point.',
    [
      P.num('strength', 'Pinch Strength', 55, 0, 100, 1, 'Inward compression power.', '%'),
      P.num('radius', 'Radius', 50, 10, 100, 1, 'Affected area radius.', '%'),
      P.num('centerX', 'Center X', 50, 0, 100, 1, 'Horizontal center.', '%'),
      P.num('centerY', 'Center Y', 50, 0, 100, 1, 'Vertical center.', '%'),
    ],
    ['Alight Motion Style']
  ),
  def(
    'fisheye',
    'Fisheye',
    'Lens Effects',
    'Ultra-wide GoPro/skate-camera barrel lens distortion.',
    [
      P.num('amount', 'Fisheye Curve', 65, 0, 100, 1, 'Barrel curvature intensity.', '%'),
      P.num('zoom', 'Edge Crop Zoom', 100, 60, 160, 1, 'Scales image to eliminate curved borders.', '%'),
    ],
    ['CapCut Style', 'Lens Effects']
  ),
  def(
    'lens-distortion',
    'Lens Distortion',
    'Lens Effects',
    'Corrects or exaggerates barrel and pincushion optical lens curvature.',
    [
      P.num('curvature', 'Curvature', -35, -100, 100, 1, 'Negative = barrel; Positive = pincushion.', '%'),
      P.num('scale', 'Scale Fill', 105, 60, 160, 1, 'Zoom compensation.', '%'),
    ],
    ['After Effects Style', 'Cinematic']
  ),
  def(
    'displacement-map',
    'Displacement Map',
    'Distortion',
    'Shifts pixels horizontally and vertically using internal luminance or turbulence.',
    [
      P.num('horizDisp', 'Horizontal Disp', 24, -100, 100, 1, 'Max X displacement from luminance.', 'px'),
      P.num('vertDisp', 'Vertical Disp', 24, -100, 100, 1, 'Max Y displacement from luminance.', 'px'),
      P.select('channel', 'Source Channel', 'luma', [
        { label: 'Luminance', value: 'luma' },
        { label: 'Red Channel', value: 'red' },
        { label: 'Green Channel', value: 'green' },
      ], 'Channel used to drive pixel offset.'),
    ],
    ['After Effects Style']
  ),
  def(
    'perspective-warp',
    'Perspective Warp',
    'Distortion',
    'Tilts horizontal and vertical perspective planes.',
    [
      P.num('tiltX', 'Horizontal Tilt', 20, -60, 60, 1, 'Horizontal perspective trapezoid skew.', '%'),
      P.num('tiltY', 'Vertical Tilt', 0, -60, 60, 1, 'Vertical perspective trapezoid skew.', '%'),
    ],
    ['After Effects Style']
  ),
  def(
    'mesh-warp',
    'Mesh Warp',
    'Distortion',
    'Bilinear wave grid deformation across the frame.',
    [
      P.num('bendX', 'Horizontal Bend', 22, -80, 80, 1, 'Curvature along X grid.', '%'),
      P.num('bendY', 'Vertical Bend', 12, -80, 80, 1, 'Curvature along Y grid.', '%'),
    ],
    ['After Effects Style']
  ),
  def(
    'liquify',
    'Liquify',
    'Distortion',
    'Fluid push-and-swirl surface deformation.',
    [
      P.num('pushX', 'Fluid Push X', 28, -100, 100, 1, 'Horizontal fluid flow.', 'px'),
      P.num('pushY', 'Fluid Push Y', -18, -100, 100, 1, 'Vertical fluid flow.', 'px'),
      P.num('radius', 'Brush Radius', 45, 10, 100, 1, 'Size of fluid warp zone.', '%'),
    ],
    ['After Effects Style', 'Alight Motion Style']
  ),
  def(
    'heat-distortion',
    'Heat Distortion',
    'Distortion',
    'Rising shimmering air-wave refraction.',
    [
      P.num('intensity', 'Heat Shimmer', 22, 0, 80, 1, 'Refraction strength.', 'px'),
      P.num('speed', 'Rise Speed', 3, 0.2, 10, 0.2, 'Upward shimmer speed.', 'x'),
    ],
    ['Cinematic', 'After Effects Style'],
    true
  ),
  def(
    'water-distortion',
    'Water Distortion',
    'Distortion',
    'Liquid underwater caustics and refracting wave surface.',
    [
      P.num('waveDepth', 'Wave Depth', 18, 0, 70, 1, 'Refraction displacement.', 'px'),
      P.num('speed', 'Current Speed', 2, 0.1, 8, 0.1, 'Flow rate.', 'x'),
    ],
    ['CapCut Style'],
    true
  ),
  def(
    'rolling-distortion',
    'Rolling Distortion',
    'Distortion',
    'Rolling shutter horizontal lean and wobble.',
    [
      P.num('skewAmount', 'Shutter Skew', 25, -80, 80, 1, 'Horizontal scan shear.', 'px'),
      P.num('speed', 'Wobble Speed', 4, 0, 15, 0.5, 'Scan wobble speed.', 'Hz'),
    ],
    ['Retro', 'Distortion'],
    true
  ),
  def(
    'mirror-distortion',
    'Mirror',
    'Distortion',
    'Symmetrical horizontal, vertical, or quad reflection mirror.',
    [
      P.select('axis', 'Mirror Axis', 'horizontal', [
        { label: 'Horizontal (Left -> Right)', value: 'horizontal' },
        { label: 'Vertical (Top -> Bottom)', value: 'vertical' },
        { label: 'Quad Kaleido', value: 'quad' },
      ], 'Reflection symmetry mode.'),
    ],
    ['CapCut Style', 'Alight Motion Style']
  ),
  def(
    'kaleidoscope',
    'Kaleidoscope',
    'Distortion',
    'Multi-facet angular mirror mandala symmetry.',
    [
      P.num('segments', 'Segments', 6, 3, 16, 1, 'Number of mirrored radial wedges.'),
      P.num('rotation', 'Rotation', 0, 0, 360, 2, 'Angular spin of mandala.', '°'),
    ],
    ['Alight Motion Style', 'After Effects Style']
  ),
  def(
    'stretch',
    'Stretch',
    'Distortion',
    'Directional elastic aspect stretching.',
    [
      P.num('stretchX', 'Stretch X', 125, 40, 250, 1, 'Horizontal stretch percentage.', '%'),
      P.num('stretchY', 'Stretch Y', 85, 40, 250, 1, 'Vertical stretch percentage.', '%'),
    ],
    ['Alight Motion Style']
  ),
  def(
    'skew',
    'Skew',
    'Distortion',
    '2D affine slant along X and Y axes.',
    [
      P.num('skewX', 'Skew X', 18, -60, 60, 1, 'Horizontal slant angle.', '°'),
      P.num('skewY', 'Skew Y', 0, -60, 60, 1, 'Vertical slant angle.', '°'),
    ],
    ['After Effects Style']
  ),

  // ================= E. COLOR CORRECTION =================
  def(
    'brightness',
    'Brightness',
    'Color Correction',
    'Linear luminance offset shifting shadows, midtones, and highlights equally.',
    [P.num('amount', 'Brightness', 18, -100, 100, 1, 'Brightness adjustment.', '%')],
    ['After Effects Style', 'CapCut Style']
  ),
  def(
    'contrast',
    'Contrast',
    'Color Correction',
    'Expands or compresses tonal separation around middle gray.',
    [P.num('amount', 'Contrast', 25, -100, 100, 1, 'Contrast strength.', '%')],
    ['After Effects Style', 'CapCut Style']
  ),
  def(
    'exposure',
    'Exposure',
    'Color Correction',
    'Photographic stop-based light gain adjustment.',
    [P.num('stops', 'Exposure (EV)', 0.5, -3, 3, 0.05, 'Exposure stops (+/- EV).', 'EV')],
    ['After Effects Style', 'Cinematic']
  ),
  def(
    'gamma',
    'Gamma',
    'Color Correction',
    'Non-linear midtone brightness curve preserving black and white points.',
    [P.num('gamma', 'Gamma', 1.2, 0.2, 3, 0.05, 'Midtone power curve.')],
    ['After Effects Style']
  ),
  def(
    'saturation',
    'Saturation',
    'Color Correction',
    'Scales color intensity across all hues uniformly.',
    [P.num('amount', 'Saturation', 35, -100, 100, 1, '-100 is monochrome; +100 doubles chroma.', '%')],
    ['After Effects Style', 'CapCut Style']
  ),
  def(
    'vibrance',
    'Vibrance',
    'Color Correction',
    'Smart saturation boosting muted colors while protecting skin tones from clipping.',
    [P.num('amount', 'Vibrance', 40, -100, 100, 1, 'Intelligent saturation boost.', '%')],
    ['After Effects Style']
  ),
  def(
    'temperature',
    'Temperature',
    'Color Correction',
    'Shifts white balance between cool blue and warm amber.',
    [P.num('kelvinShift', 'Warmth', 25, -100, 100, 1, 'Negative = Cool Blue; Positive = Warm Amber.', '%')],
    ['After Effects Style', 'CapCut Style']
  ),
  def(
    'tint',
    'Tint',
    'Color Correction',
    'Adjusts green-magenta white balance axis.',
    [P.num('tintShift', 'Green / Magenta', 15, -100, 100, 1, 'Negative = Green; Positive = Magenta.', '%')],
    ['After Effects Style']
  ),
  def(
    'white-balance',
    'White Balance',
    'Color Correction',
    'Combined Temperature + Tint color cast correction.',
    [
      P.num('temperature', 'Temperature', 15, -100, 100, 1, 'Warm/cool color temperature.', '%'),
      P.num('tint', 'Tint', 0, -100, 100, 1, 'Green/magenta tint balance.', '%'),
    ],
    ['After Effects Style', 'Cinematic']
  ),
  def(
    'highlights',
    'Highlights',
    'Color Correction',
    'Recovers or boosts bright upper tonal range.',
    [P.num('amount', 'Highlights', -25, -100, 100, 1, 'Bright region tonal adjustment.', '%')],
    ['After Effects Style']
  ),
  def(
    'shadows',
    'Shadows',
    'Color Correction',
    'Lifts or deepens dark shadow detail without blowing highlights.',
    [P.num('amount', 'Shadows', 30, -100, 100, 1, 'Dark region tonal lift.', '%')],
    ['After Effects Style']
  ),
  def(
    'whites',
    'Whites',
    'Color Correction',
    'Adjusts peak white clipping point.',
    [P.num('amount', 'Whites', 20, -100, 100, 1, 'Upper white point offset.', '%')],
    ['After Effects Style']
  ),
  def(
    'blacks',
    'Blacks',
    'Color Correction',
    'Sets true black floor depth.',
    [P.num('amount', 'Blacks', -15, -100, 100, 1, 'Deepest black floor offset.', '%')],
    ['After Effects Style']
  ),
  def(
    'hue-shift',
    'Hue Shift',
    'Color Correction',
    'Rotates all colors around the 360° color wheel.',
    [P.num('angle', 'Hue Angle', 45, -180, 180, 1, 'Rotation around the hue wheel.', '°')],
    ['Alight Motion Style', 'After Effects Style']
  ),
  def(
    'color-balance',
    'Color Balance',
    'Color Correction',
    'Independent Red, Green, and Blue gain sliders.',
    [
      P.num('red', 'Red Balance', 12, -100, 100, 1, 'Red channel bias.', '%'),
      P.num('green', 'Green Balance', 0, -100, 100, 1, 'Green channel bias.', '%'),
      P.num('blue', 'Blue Balance', -12, -100, 100, 1, 'Blue channel bias.', '%'),
    ],
    ['After Effects Style']
  ),
  def(
    'levels',
    'Levels',
    'Color Correction',
    'Remaps input black, midtone gamma, and white points.',
    [
      P.num('blackIn', 'Input Black', 10, 0, 200, 1, 'Pixels darker than this become pure black.'),
      P.num('gamma', 'Midtone Gamma', 1.0, 0.2, 3, 0.05, 'Midpoint tonal curve.'),
      P.num('whiteIn', 'Input White', 240, 55, 255, 1, 'Pixels brighter than this become pure white.'),
    ],
    ['After Effects Style']
  ),
  def(
    'curves',
    'Curves',
    'Color Correction',
    'Parametric S-curve tonal shaping across Shadows, Midtones, and Highlights.',
    [
      P.num('shadows', 'Shadows Curve', -12, -50, 50, 1, 'Low-end curve bend.', '%'),
      P.num('midtones', 'Midtones Curve', 8, -50, 50, 1, 'Center curve lift.', '%'),
      P.num('highlights', 'Highlights Curve', 14, -50, 50, 1, 'High-end curve boost.', '%'),
    ],
    ['After Effects Style', 'Cinematic']
  ),
  def(
    'channel-mixer',
    'Channel Mixer',
    'Color Correction',
    'Blends Red, Green, and Blue proportions into each output channel.',
    [
      P.num('redWeight', 'Red Output', 100, 0, 200, 1, 'Red channel gain.', '%'),
      P.num('greenWeight', 'Green Output', 100, 0, 200, 1, 'Green channel gain.', '%'),
      P.num('blueWeight', 'Blue Output', 100, 0, 200, 1, 'Blue channel gain.', '%'),
    ],
    ['After Effects Style']
  ),
  def(
    'color-replace',
    'Color Replace',
    'Color Correction',
    'Replaces a target hue range with a newly selected color.',
    [
      P.color('sourceColor', 'Target Color', '#3b82f6', 'Color hue to replace.'),
      P.color('targetColor', 'New Color', '#a855f7', 'Replacement color.'),
      P.num('tolerance', 'Hue Tolerance', 35, 5, 120, 1, 'Range of similar hues affected.', '°'),
    ],
    ['After Effects Style']
  ),
  def(
    'selective-color',
    'Selective Color',
    'Color Correction',
    'Keeps a chosen target hue in full color while desaturating everything else (Sin City look).',
    [
      P.color('keepColor', 'Keep Color', '#ef4444', 'Color to preserve in full saturation.'),
      P.num('tolerance', 'Hue Range', 42, 5, 120, 1, 'Hue matching width.', '°'),
    ],
    ['CapCut Style', 'Cinematic']
  ),

  // ================= F. COLOR GRADING =================
  def(
    'cinematic-grade',
    'Cinematic Color Grade',
    'Color Grading',
    'Full master color grade combining exposure, contrast, lift/gamma/gain, and saturation.',
    [
      P.num('exposure', 'Exposure', 0.1, -2, 2, 0.05, 'Exposure EV shift.', 'EV'),
      P.num('contrast', 'Contrast', 18, -50, 80, 1, 'Filmic S-curve contrast.', '%'),
      P.num('temperature', 'Temperature', 8, -100, 100, 1, 'Warmth bias.', '%'),
      P.num('tint', 'Tint', 0, -100, 100, 1, 'Green/magenta shift.', '%'),
      P.num('highlights', 'Highlights', -10, -100, 100, 1, 'Highlight rolloff.', '%'),
      P.num('shadows', 'Shadows', 10, -100, 100, 1, 'Shadow lift.', '%'),
      P.num('saturation', 'Saturation', 12, -100, 100, 1, 'Global chroma.', '%'),
      P.num('lift', 'Lift (Shadows)', -5, -50, 50, 1, 'Dark level bias.', '%'),
      P.num('gamma', 'Gamma (Midtones)', 1.05, 0.5, 2, 0.05, 'Midtone curve.'),
      P.num('gain', 'Gain (Highlights)', 1.08, 0.5, 2, 0.05, 'Highlight multiplier.'),
    ],
    ['Cinematic', 'After Effects Style']
  ),
  def(
    'teal-orange',
    'Teal and Orange',
    'Color Grading',
    'Hollywood blockbuster grade pushing shadows toward cool teal and skin/highlights toward warm orange.',
    [
      P.num('intensity', 'Grade Intensity', 70, 0, 100, 1, 'Strength of teal/orange split.', '%'),
      P.num('contrast', 'Contrast', 15, -40, 60, 1, 'Punch contrast.', '%'),
    ],
    ['Cinematic', 'CapCut Style']
  ),
  def(
    'filmic-color',
    'Filmic Color',
    'Color Grading',
    'Softens digital clipping with lifted matte blacks and rich midtones.',
    [
      P.num('fade', 'Black Fade', 16, 0, 60, 1, 'Matte lift in deepest shadows.', '%'),
      P.num('contrast', 'Contrast', 15, -30, 60, 1, 'Midtone punch.', '%'),
      P.num('saturation', 'Saturation', -10, -60, 40, 1, 'Subtle filmic desaturation.', '%'),
    ],
    ['Cinematic']
  ),
  def(
    'vintage-grade',
    'Vintage Grade',
    'Color Grading',
    'Warm amber highlights with faded sepia-green shadows.',
    [
      P.num('warmth', 'Warmth', 40, 0, 100, 1, 'Golden vintage shift.', '%'),
      P.num('fade', 'Fade', 25, 0, 70, 1, 'Washed-out shadow lift.', '%'),
    ],
    ['Retro', 'CapCut Style']
  ),
  def(
    'warm-grade',
    'Warm Grade',
    'Color Grading',
    'Golden-hour warmth across midtones and highlights.',
    [P.num('amount', 'Warmth', 45, 0, 100, 1, 'Intensity of golden tint.', '%')],
    ['CapCut Style']
  ),
  def(
    'cool-grade',
    'Cool Grade',
    'Color Grading',
    'Crisp arctic blue tone for moody tech and winter visuals.',
    [P.num('amount', 'Coolness', 45, 0, 100, 1, 'Intensity of cyan-blue tint.', '%')],
    ['CapCut Style']
  ),
  def(
    'moody-grade',
    'Moody Grade',
    'Color Grading',
    'Desaturated dark atmospheric look with deep shadows.',
    [
      P.num('desaturate', 'Desaturation', 45, 0, 100, 1, 'Mutes bright colors.', '%'),
      P.num('shadowCrush', 'Shadow Crush', 22, 0, 60, 1, 'Deepens dark areas.', '%'),
    ],
    ['Cinematic', 'CapCut Style']
  ),
  def(
    'bleach-bypass',
    'Bleach Bypass',
    'Color Grading',
    'Gritty high-contrast silver-retained cinema look.',
    [
      P.num('intensity', 'Strength', 75, 0, 100, 1, 'Blend of desaturated high-contrast silver pass.', '%'),
    ],
    ['Cinematic', 'After Effects Style']
  ),
  def(
    'cross-process',
    'Cross Process',
    'Color Grading',
    'Experimental chemical film look with green-cyan shadows and yellow-magenta highlights.',
    [
      P.num('intensity', 'Intensity', 65, 0, 100, 1, 'Strength of cross-processed curves.', '%'),
    ],
    ['Retro']
  ),
  def(
    'split-toning',
    'Split Toning',
    'Color Grading',
    'Applies custom tint colors independently to Shadows and Highlights.',
    [
      P.color('shadowColor', 'Shadow Tint', '#1e3a8a', 'Color injected into shadows.'),
      P.color('highlightColor', 'Highlight Tint', '#f59e0b', 'Color injected into highlights.'),
      P.num('balance', 'Balance', 50, 0, 100, 1, 'Midpoint between shadows and highlights.', '%'),
      P.num('intensity', 'Intensity', 55, 0, 100, 1, 'Overall tint saturation.', '%'),
    ],
    ['After Effects Style', 'Cinematic']
  ),
  def(
    'lut-application',
    'LUT Application',
    'Color Grading',
    'Applies built-in cinematic color lookup presets or imported .cube 3D LUT files.',
    [
      P.select('presetLut', 'LUT Preset', 'kodak-2383', [
        { label: 'Kodak 2383 Print', value: 'kodak-2383' },
        { label: 'Fuji Eterna Soft', value: 'fuji-eterna' },
        { label: 'Cyber Night Neon', value: 'cyber-night' },
        { label: 'Noir Silver', value: 'noir-silver' },
        { label: 'Clip Imported .cube LUT', value: 'custom' },
      ], 'Select a built-in LUT or use an imported .cube LUT attached to the clip.'),
      P.num('intensity', 'LUT Intensity', 85, 0, 100, 1, 'Blend amount of LUT.', '%'),
    ],
    ['Cinematic', 'After Effects Style']
  ),
  def(
    'film-emulation',
    'Film Emulation',
    'Color Grading',
    'Combines celluloid S-curve color response with subtle warm halation.',
    [
      P.num('strength', 'Emulation Mix', 70, 0, 100, 1, 'Film color curve strength.', '%'),
      P.num('halation', 'Highlight Halation', 25, 0, 100, 1, 'Warm red glow around bright highlights.', '%'),
    ],
    ['Cinematic', 'Film']
  ),
  def(
    'color-lookup',
    'Color Lookup',
    'Color Grading',
    'Applies stylized 3-point tonal lookup curves.',
    [
      P.select('look', 'Lookup Style', 'crimson-dusk', [
        { label: 'Crimson Dusk', value: 'crimson-dusk' },
        { label: 'Emerald Matrix', value: 'emerald-matrix' },
        { label: 'Golden Sepia', value: 'golden-sepia' },
        { label: 'Cobalt Ice', value: 'cobalt-ice' },
      ], 'Color lookup table style.'),
      P.num('intensity', 'Mix', 80, 0, 100, 1, 'Effect mix.', '%'),
    ],
    ['After Effects Style']
  ),

  // ================= G. LIGHTING & GLOW =================
  def(
    'glow',
    'Glow',
    'Glow',
    'Thresholded luminance bloom radiating colored light around bright areas.',
    [
      P.num('threshold', 'Threshold', 165, 0, 255, 1, 'Brightness cutoff above which pixels begin glowing.'),
      P.num('radius', 'Radius', 20, 1, 80, 1, 'Spread radius of the light aura.', 'px'),
      P.num('intensity', 'Intensity', 85, 0, 200, 1, 'Brightness multiplier of the glow.', '%'),
      P.num('spread', 'Spread', 35, 0, 100, 1, 'Boosts halo density.', '%'),
      P.color('color', 'Glow Tint', '#a855f7', 'Optional tint color blended into the glow.'),
      P.select('blendMode', 'Blend Mode', 'screen', BLEND_OPTS, 'Compositing mode for glow layer.'),
    ],
    ['After Effects Style', 'Alight Motion Style', 'CapCut Style']
  ),
  def(
    'advanced-glow',
    'Advanced Glow',
    'Glow',
    'Dual-pass core + wide atmospheric halo glow for dramatic motion graphics.',
    [
      P.num('threshold', 'Threshold', 150, 0, 255, 1, 'Luminance trigger threshold.'),
      P.num('coreRadius', 'Core Radius', 8, 1, 40, 1, 'Tight inner glow radius.', 'px'),
      P.num('haloRadius', 'Halo Radius', 36, 5, 100, 1, 'Wide outer glow radius.', 'px'),
      P.num('intensity', 'Intensity', 110, 0, 250, 1, 'Combined glow strength.', '%'),
      P.color('color', 'Tint Color', '#3b82f6', 'Color tint applied to outer halo.'),
    ],
    ['After Effects Style']
  ),
  def(
    'neon-glow',
    'Neon Glow',
    'Glow',
    'High-saturation electric neon edge and highlight bloom.',
    [
      P.num('intensity', 'Neon Power', 120, 0, 250, 1, 'Glow brightness.', '%'),
      P.num('radius', 'Aura Radius', 24, 2, 70, 1, 'Spread distance.', 'px'),
      P.color('color', 'Neon Hue', '#c026d3', 'Electric neon color.'),
    ],
    ['CapCut Style', 'Alight Motion Style']
  ),
  def(
    'outer-glow',
    'Outer Glow',
    'Glow',
    'Soft radial aura around bright shapes and text.',
    [
      P.num('radius', 'Radius', 22, 1, 80, 1, 'Glow blur size.', 'px'),
      P.num('intensity', 'Intensity', 90, 0, 200, 1, 'Opacity and brightness.', '%'),
      P.color('color', 'Color', '#8b5cf6', 'Glow color.'),
    ],
    ['After Effects Style']
  ),
  def(
    'inner-glow',
    'Inner Glow',
    'Glow',
    'Warm luminous edge vignette glowing inward from frame borders.',
    [
      P.num('size', 'Edge Size', 25, 5, 80, 1, 'Inward reach of glow.', '%'),
      P.num('intensity', 'Intensity', 60, 0, 100, 1, 'Glow opacity.', '%'),
      P.color('color', 'Color', '#60a5fa', 'Edge glow color.'),
    ],
    ['Alight Motion Style']
  ),
  def(
    'bloom',
    'Bloom',
    'Lighting',
    'Photographic highlight halation softening specular peaks.',
    [
      P.num('threshold', 'Threshold', 180, 60, 255, 1, 'Minimum brightness for bloom.'),
      P.num('radius', 'Bloom Radius', 26, 2, 80, 1, 'Spread size.', 'px'),
      P.num('intensity', 'Strength', 75, 0, 180, 1, 'Bloom mix.', '%'),
    ],
    ['Cinematic', 'After Effects Style']
  ),
  def(
    'light-rays',
    'Light Rays',
    'Lighting',
    'Volumetric shafts of light radiating outward from bright highlights.',
    [
      P.num('length', 'Ray Length', 55, 5, 100, 1, 'How far light beams extend.', '%'),
      P.num('centerX', 'Source X', 50, 0, 100, 1, 'Horizontal light origin.', '%'),
      P.num('centerY', 'Source Y', 25, 0, 100, 1, 'Vertical light origin.', '%'),
      P.num('intensity', 'Brightness', 70, 0, 150, 1, 'Ray brightness.', '%'),
      P.color('color', 'Ray Color', '#fde68a', 'Light shaft color.'),
    ],
    ['After Effects Style', 'Cinematic']
  ),
  def(
    'god-rays',
    'God Rays',
    'Lighting',
    'Dramatic volumetric atmospheric light streaks piercing through scenes.',
    [
      P.num('density', 'Ray Density', 65, 10, 100, 1, 'Ray thickness.', '%'),
      P.num('centerX', 'Sun X', 35, 0, 100, 1, 'Light source X.', '%'),
      P.num('centerY', 'Sun Y', 15, 0, 100, 1, 'Light source Y.', '%'),
      P.color('color', 'Sun Tint', '#fef08a', 'Beam hue.'),
    ],
    ['Cinematic']
  ),
  def(
    'lens-flare',
    'Lens Flare',
    'Lens Effects',
    'Optical anamorphic streak and hexagonal aperture ghosts.',
    [
      P.num('posX', 'Flare X', 28, 0, 100, 1, 'Horizontal flare position.', '%'),
      P.num('posY', 'Flare Y', 25, 0, 100, 1, 'Vertical flare position.', '%'),
      P.num('intensity', 'Brightness', 80, 0, 150, 1, 'Flare brightness.', '%'),
      P.num('anamorphicStreak', 'Anamorphic Streak', 60, 0, 100, 1, 'Horizontal blue cinema streak length.', '%'),
      P.color('color', 'Flare Color', '#60a5fa', 'Primary flare hue.'),
    ],
    ['Cinematic', 'After Effects Style']
  ),
  def(
    'light-leaks',
    'Light Leaks',
    'Lighting',
    'Organic warm film light burn washing across frame edges.',
    [
      P.num('intensity', 'Leak Intensity', 65, 0, 100, 1, 'Light leak brightness.', '%'),
      P.num('position', 'Sweep Position', 30, 0, 100, 1, 'Horizontal placement of burn.', '%'),
      P.color('color', 'Leak Color', '#f97316', 'Warm leak hue.'),
    ],
    ['CapCut Style', 'Retro']
  ),
  def(
    'light-sweep',
    'Light Sweep',
    'Lighting',
    'Animated specular highlight beam sweeping across logos, text, and footage.',
    [
      P.num('center', 'Sweep Progress', 50, -20, 120, 1, 'Position along sweep path.', '%'),
      P.num('width', 'Beam Width', 18, 4, 60, 1, 'Width of light band.', '%'),
      P.num('angle', 'Beam Angle', 30, -80, 80, 1, 'Slant angle of light sweep.', '°'),
      P.num('intensity', 'Intensity', 85, 0, 150, 1, 'Highlight brightness.', '%'),
      P.bool('animate', 'Auto Sweep', true, 'Continuously animates the sweep over time.'),
    ],
    ['After Effects Style'],
    true
  ),
  def(
    'spotlight',
    'Spotlight',
    'Lighting',
    'Focused theatrical spotlight cone illuminating a chosen target while dimming surroundings.',
    [
      P.num('posX', 'Target X', 50, 0, 100, 1, 'Spotlight horizontal target.', '%'),
      P.num('posY', 'Target Y', 50, 0, 100, 1, 'Spotlight vertical target.', '%'),
      P.num('radius', 'Cone Radius', 36, 5, 90, 1, 'Lit circle radius.', '%'),
      P.num('ambientDim', 'Background Dim', 75, 0, 100, 1, 'How dark the unlit surround becomes.', '%'),
    ],
    ['Cinematic']
  ),
  def(
    'flash',
    'Flash',
    'Lighting',
    'Pumping bright camera strobe flash.',
    [
      P.num('intensity', 'Flash Power', 70, 0, 100, 1, 'Peak white flash opacity.', '%'),
      P.color('color', 'Flash Color', '#ffffff', 'Flash color.'),
    ],
    ['CapCut Style'],
    true
  ),
  def(
    'exposure-flash',
    'Exposure Flash',
    'Lighting',
    'Overexposes highlights and brightness in rhythmic bursts.',
    [
      P.num('boost', 'Exposure Spike', 1.8, 0, 4, 0.1, 'Peak EV boost.', 'EV'),
      P.num('rate', 'Pulse Rate', 4, 0.5, 16, 0.5, 'Flashes per second.', 'Hz'),
    ],
    ['Alight Motion Style'],
    true
  ),
  def(
    'volumetric-lighting',
    'Volumetric Lighting',
    'Lighting',
    'Hazy atmospheric beam diffusion adding depth and glow.',
    [
      P.num('haze', 'Atmospheric Haze', 45, 0, 100, 1, 'Foggy glow scattering.', '%'),
      P.color('color', 'Light Color', '#93c5fd', 'Ambient beam tint.'),
    ],
    ['Cinematic']
  ),
  def(
    'drop-shadow',
    'Drop Shadow',
    'Lighting',
    'Projects a soft directional shadow behind transparent text, shapes, or keyed clips.',
    [
      P.color('color', 'Shadow Color', '#000000', 'Color of projected shadow.'),
      P.num('opacity', 'Opacity', 75, 0, 100, 1, 'Shadow transparency.', '%'),
      P.num('distance', 'Distance', 18, 0, 100, 1, 'Offset distance from object.', 'px'),
      P.num('angle', 'Angle', 135, -180, 180, 1, 'Direction of light cast.', '°'),
      P.num('blur', 'Softness Blur', 16, 0, 60, 1, 'Shadow edge feather.', 'px'),
    ],
    ['After Effects Style']
  ),

  // ================= H. RETRO & VHS =================
  def(
    'vhs',
    'VHS',
    'VHS',
    'Authentic 1990s VHS tape playback with chroma smear, scanlines, noise, and tracking jitter.',
    [
      P.num('intensity', 'VHS Wear', 60, 0, 100, 1, 'Overall tape degradation.', '%'),
      P.num('chromaShift', 'Chroma Bleed', 8, 0, 30, 1, 'Horizontal analog color lag.', 'px'),
      P.num('scanlines', 'Scanline Strength', 35, 0, 90, 1, 'CRT horizontal line contrast.', '%'),
      P.bool('dateStamp', 'Show Date Stamp', true, 'Overlays classic camcorder OSD timestamp.'),
    ],
    ['CapCut Style', 'Retro'],
    true
  ),
  def(
    'vhs-tracking',
    'VHS Tracking',
    'VHS',
    'Scrolling horizontal tape tracking static bar and jitter.',
    [
      P.num('barHeight', 'Bar Height', 14, 4, 40, 1, 'Thickness of tracking static band.', '%'),
      P.num('speed', 'Scroll Speed', 1.5, 0.2, 6, 0.2, 'Tracking scroll speed.', 'x'),
      P.num('noise', 'Static Intensity', 70, 0, 100, 1, 'Snow noise inside bar.', '%'),
    ],
    ['Retro'],
    true
  ),
  def(
    'retro-film',
    'Retro Film',
    'Film',
    'Warm analog film fade paired with vignette and subtle grain.',
    [
      P.num('fade', 'Film Fade', 30, 0, 80, 1, 'Lifted vintage shadows.', '%'),
      P.num('grain', 'Grain Amount', 24, 0, 80, 1, 'Celluloid grain density.', '%'),
      P.num('vignette', 'Vignette', 40, 0, 100, 1, 'Corner darkening.', '%'),
    ],
    ['Retro', 'Film']
  ),
  def(
    'old-camera',
    'Old Camera',
    'Retro',
    'Sepia monochrome, heavy vignette, flicker, and dust specks.',
    [
      P.num('sepia', 'Sepia Tone', 80, 0, 100, 1, 'Warm aged monochrome mix.', '%'),
      P.num('dust', 'Dust & Scratches', 45, 0, 100, 1, 'Frequency of film imperfections.', '%'),
    ],
    ['Retro'],
    true
  ),
  def(
    'film-grain',
    'Film Grain',
    'Film',
    'Organic photographic silver-halide grain texture.',
    [
      P.num('amount', 'Amount', 28, 0, 100, 1, 'Grain visibility.', '%'),
      P.num('grainSize', 'Grain Size', 1.5, 1, 5, 0.5, 'Pixel clump size.', 'px'),
      P.num('roughness', 'Roughness', 65, 10, 100, 1, 'Contrast of grain speckles.', '%'),
      P.bool('monochrome', 'Monochrome Grain', true, 'Grayscale luminance grain vs colored chroma noise.'),
      P.bool('animated', 'Animate Grain', true, 'Regenerates grain pattern each frame.'),
    ],
    ['Cinematic', 'After Effects Style', 'Film'],
    true
  ),
  def(
    'film-scratches',
    'Film Scratches',
    'Film',
    'Vertical celluloid projector scratches dancing across the frame.',
    [
      P.num('count', 'Scratch Density', 5, 1, 20, 1, 'Number of vertical lines.'),
      P.num('opacity', 'Opacity', 55, 10, 100, 1, 'Line visibility.', '%'),
    ],
    ['Film', 'Retro'],
    true
  ),
  def(
    'dust',
    'Dust',
    'Texture',
    'Floating film gate dust motes and hairs.',
    [
      P.num('density', 'Dust Density', 40, 5, 100, 1, 'Number of dust particles.', '%'),
      P.num('opacity', 'Opacity', 60, 10, 100, 1, 'Dust contrast.', '%'),
    ],
    ['Film', 'Retro'],
    true
  ),
  def(
    'film-flicker',
    'Film Flicker',
    'Film',
    'Authentic projector shutter exposure fluctuation.',
    [
      P.num('amount', 'Flicker Range', 22, 0, 60, 1, 'Exposure fluctuation amplitude.', '%'),
      P.num('speed', 'Shutter Rate', 18, 2, 48, 1, 'Flicker frequency.', 'Hz'),
    ],
    ['Film'],
    true
  ),
  def(
    '8mm-film',
    '8mm Film',
    'Film',
    'Rounded Super-8 gate vignette, heavy grain, warm shift, and gate weave.',
    [
      P.num('grain', '8mm Grain', 45, 0, 100, 1, 'Coarse 8mm grain.', '%'),
      P.num('gateWeave', 'Gate Weave', 6, 0, 20, 1, 'Subtle projector frame wobble.', 'px'),
    ],
    ['Retro', 'Film'],
    true
  ),
  def(
    '16mm-film',
    '16mm Film',
    'Film',
    'Documentary 16mm texture with balanced halation and organic grain.',
    [
      P.num('grain', '16mm Grain', 30, 0, 100, 1, 'Grain strength.', '%'),
      P.num('contrast', 'Film Contrast', 18, -20, 50, 1, 'Print contrast.', '%'),
    ],
    ['Film', 'Cinematic'],
    true
  ),
  def(
    '35mm-film',
    '35mm Film',
    'Film',
    'Fine-grain theatrical 35mm cinema stock look.',
    [
      P.num('grain', 'Fine Grain', 16, 0, 60, 1, 'Subtle 35mm grain.', '%'),
      P.num('halation', 'Halation', 20, 0, 80, 1, 'Highlight glow.', '%'),
    ],
    ['Film', 'Cinematic']
  ),
  def(
    'crt-screen',
    'CRT Screen',
    'Retro',
    'Curved tube monitor RGB phosphor triad mask and scanlines.',
    [
      P.num('scanlines', 'Scanline Contrast', 45, 0, 100, 1, 'Horizontal CRT beam lines.', '%'),
      P.num('curvature', 'Tube Bulge', 28, 0, 80, 1, 'CRT glass curvature.', '%'),
      P.num('phosphorGlow', 'Phosphor Bloom', 35, 0, 100, 1, 'RGB phosphor glow.', '%'),
    ],
    ['Retro']
  ),
  def(
    'scanlines',
    'Scanlines',
    'Retro',
    'Crisp horizontal television raster lines.',
    [
      P.num('spacing', 'Line Spacing', 4, 2, 16, 1, 'Pixel spacing between lines.', 'px'),
      P.num('opacity', 'Line Opacity', 45, 0, 95, 1, 'Darkness of raster gaps.', '%'),
    ],
    ['Retro', 'CapCut Style']
  ),
  def(
    'analog-noise',
    'Analog Noise',
    'Noise',
    'Television snow and horizontal sync static.',
    [
      P.num('amount', 'Snow Amount', 35, 0, 100, 1, 'Static snow density.', '%'),
    ],
    ['Retro', 'Noise'],
    true
  ),
  def(
    'retro-color',
    'Retro Color',
    'Retro',
    '1980s saturated magenta-cyan print look.',
    [P.num('intensity', 'Strength', 60, 0, 100, 1, 'Retro palette shift.', '%')],
    ['Retro']
  ),
  def(
    'vintage-fade',
    'Vintage Fade',
    'Retro',
    'Lifted matte blacks and gentle warm contrast drop.',
    [P.num('fade', 'Fade Level', 35, 0, 85, 1, 'Shadow lift floor.', '%')],
    ['Retro', 'CapCut Style']
  ),
  def(
    'date-stamp',
    'Date Stamp',
    'Retro',
    'Classic orange digital camcorder date/time imprint.',
    [
      P.select('format', 'Stamp Format', '1998-07-14', [
        { label: "'98 07 14", value: '1998-07-14' },
        { label: 'REC 00:00:00', value: 'REC' },
        { label: 'Current Year', value: '2026-12-08' },
      ], 'Displayed camcorder overlay format.'),
    ],
    ['Retro', 'CapCut Style']
  ),
  def(
    'tape-distortion',
    'Tape Distortion',
    'VHS',
    'Wavy analog cassette pitch warble.',
    [
      P.num('warble', 'Horizontal Warble', 18, 0, 70, 1, 'Line-by-line wave jitter.', 'px'),
    ],
    ['VHS', 'Retro'],
    true
  ),
  def(
    'old-tv',
    'Old TV',
    'Retro',
    'Combines monochrome/washed tube color, scanlines, snow, and curved vignette.',
    [
      P.num('wear', 'TV Age', 65, 0, 100, 1, 'Strength of CRT wear.', '%'),
    ],
    ['Retro'],
    true
  ),

  // ================= I. TEXTURE & NOISE =================
  def(
    'gaussian-noise',
    'Gaussian Noise',
    'Noise',
    'Bell-curve distributed luminance noise.',
    [P.num('amount', 'Amount', 22, 0, 100, 1, 'Standard deviation of noise.', '%')],
    ['After Effects Style'],
    true
  ),
  def(
    'static',
    'Static',
    'Noise',
    'Coarse black-and-white TV static interference.',
    [P.num('amount', 'Static Mix', 30, 0, 100, 1, 'Static blend opacity.', '%')],
    ['Noise'],
    true
  ),
  def(
    'paper-texture',
    'Paper Texture',
    'Texture',
    'Procedural organic fiber paper grain multiplied over the frame.',
    [P.num('intensity', 'Fiber Depth', 45, 0, 100, 1, 'Strength of paper texture.', '%')],
    ['Texture', 'Artistic']
  ),
  def(
    'mosaic',
    'Mosaic',
    'Texture',
    'Divides the image into solid-colored rectangular tiles.',
    [
      P.num('blockWidth', 'Horizontal Block', 16, 2, 120, 2, 'Tile width in pixels.', 'px'),
      P.num('blockHeight', 'Vertical Block', 16, 2, 120, 2, 'Tile height in pixels.', 'px'),
    ],
    ['After Effects Style', 'CapCut Style']
  ),
  def(
    'pixelate',
    'Pixelate',
    'Stylize',
    'Square retro pixel reduction.',
    [P.num('pixelSize', 'Pixel Size', 12, 2, 80, 1, 'Size of square pixels.', 'px')],
    ['CapCut Style', 'Alight Motion Style']
  ),
  def(
    'halftone',
    'Halftone',
    'Texture',
    'Classic print newspaper dot-matrix screening.',
    [
      P.num('dotSize', 'Grid Size', 8, 4, 28, 1, 'Spacing of halftone dot grid.', 'px'),
      P.bool('color', 'Color CMYK Dots', false, 'Preserve color dots vs black ink on white.'),
    ],
    ['Artistic', 'After Effects Style']
  ),
  def(
    'crosshatch',
    'Crosshatch',
    'Artistic',
    'Diagonal pen-and-ink hatching lines driven by shadow density.',
    [
      P.num('spacing', 'Line Spacing', 7, 3, 20, 1, 'Distance between ink strokes.', 'px'),
      P.num('strength', 'Ink Contrast', 75, 10, 100, 1, 'Hatching darkness.', '%'),
    ],
    ['Artistic']
  ),
  def(
    'dither',
    'Dither',
    'Texture',
    'Ordered Bayer matrix retro bitmap dithering.',
    [
      P.num('levels', 'Color Levels', 4, 2, 16, 1, 'Quantization levels per channel.'),
    ],
    ['Stylize', 'Retro']
  ),
  def(
    'posterize',
    'Posterize',
    'Stylize',
    'Reduces continuous tonal gradients into flat graphic color bands.',
    [
      P.num('levels', 'Color Levels', 5, 2, 32, 1, 'Number of tonal steps per RGB channel.'),
    ],
    ['After Effects Style', 'Stylize']
  ),
  def(
    'emboss',
    'Emboss',
    'Texture',
    '3D bas-relief directional convolution carving edges into stone/metal relief.',
    [
      P.num('depth', 'Relief Depth', 100, 10, 250, 5, 'Height of embossed edges.', '%'),
      P.num('mix', 'Blend Mix', 85, 0, 100, 1, 'Mix with original color.', '%'),
    ],
    ['After Effects Style']
  ),
  def(
    'edge-detection',
    'Edge Detection',
    'Stylize',
    'Sobel gradient operator isolating sharp contours.',
    [
      P.num('sensitivity', 'Edge Sensitivity', 120, 20, 300, 5, 'Multiplier on gradient magnitude.', '%'),
      P.bool('invert', 'Invert (Sketch)', false, 'Dark lines on white background.'),
    ],
    ['After Effects Style']
  ),
  def(
    'sharpen',
    'Sharpen',
    'Texture',
    'Convolution high-pass kernel increasing micro-edge crispness.',
    [P.num('amount', 'Sharpen Amount', 45, 0, 150, 1, 'Strength of edge enhancement.', '%')],
    ['After Effects Style', 'CapCut Style']
  ),
  def(
    'unsharp-mask',
    'Unsharp Mask',
    'Texture',
    'Pro edge contrast enhancement subtracting a blurred copy above a threshold.',
    [
      P.num('amount', 'Amount', 70, 0, 200, 1, 'Edge boost strength.', '%'),
      P.num('threshold', 'Threshold', 12, 0, 80, 1, 'Ignores subtle film grain below this delta.'),
    ],
    ['After Effects Style']
  ),

  // ================= J. STYLIZE & ARTISTIC =================
  def(
    'cartoon',
    'Cartoon',
    'Stylize',
    'Posterized cel-shading combined with bold dark Sobel ink outlines.',
    [
      P.num('colorLevels', 'Cel Bands', 6, 3, 16, 1, 'Flat color quantization levels.'),
      P.num('edgeStrength', 'Ink Outlines', 75, 0, 100, 1, 'Thickness/darkness of cartoon lines.', '%'),
    ],
    ['CapCut Style', 'Stylize']
  ),
  def(
    'sketch',
    'Sketch',
    'Artistic',
    'Graphite pencil contour drawing on light paper.',
    [
      P.num('detail', 'Line Detail', 110, 20, 250, 5, 'Edge sensitivity.', '%'),
    ],
    ['Artistic', 'CapCut Style']
  ),
  def(
    'pencil-drawing',
    'Pencil Drawing',
    'Artistic',
    'Soft shaded charcoal/pencil illustration.',
    [
      P.num('strokeContrast', 'Stroke Contrast', 90, 20, 200, 5, 'Pencil line intensity.', '%'),
      P.num('paperTint', 'Paper Warmth', 30, 0, 100, 1, 'Warm cream paper background.', '%'),
    ],
    ['Artistic']
  ),
  def(
    'oil-painting',
    'Oil Painting',
    'Artistic',
    'Simplified color-region painterly brushstrokes.',
    [
      P.num('brushSize', 'Brush Size', 4, 2, 10, 1, 'Radius of oil paint regions.', 'px'),
      P.num('levels', 'Pigment Richness', 12, 4, 32, 1, 'Quantized pigment steps.'),
    ],
    ['Artistic']
  ),
  def(
    'watercolor',
    'Watercolor',
    'Artistic',
    'Soft pigment bleed with paper texture and delicate contour edges.',
    [
      P.num('bleed', 'Pigment Bleed', 55, 0, 100, 1, 'Soft wash blend.', '%'),
      P.num('saturation', 'Color Wash', 25, -50, 80, 1, 'Pigment vibrancy.', '%'),
    ],
    ['Artistic']
  ),
  def(
    'duotone',
    'Duotone',
    'Stylize',
    'Maps shadows and highlights to a bold two-color gradient.',
    [
      P.color('darkColor', 'Shadow Color', '#1e1b4b', 'Color mapped to dark tones.'),
      P.color('lightColor', 'Highlight Color', '#c084fc', 'Color mapped to bright tones.'),
    ],
    ['CapCut Style', 'Alight Motion Style']
  ),
  def(
    'tritone',
    'Tritone',
    'Stylize',
    'Maps Shadows, Midtones, and Highlights to three custom colors.',
    [
      P.color('shadowColor', 'Shadows', '#09090b', 'Dark color.'),
      P.color('midColor', 'Midtones', '#7c3aed', 'Midtone color.'),
      P.color('highlightColor', 'Highlights', '#fef08a', 'Bright color.'),
    ],
    ['After Effects Style']
  ),
  def(
    'threshold',
    'Threshold',
    'Stylize',
    'Converts the image into stark pure black and pure white.',
    [P.num('cutoff', 'Threshold', 128, 1, 254, 1, 'Luminance cutoff point.')],
    ['After Effects Style']
  ),
  def(
    'invert',
    'Invert',
    'Stylize',
    'Photographic negative color inversion.',
    [P.num('mix', 'Invert Mix', 100, 0, 100, 1, 'Blend amount of negative colors.', '%')],
    ['After Effects Style', 'CapCut Style']
  ),
  def(
    'solarize',
    'Solarize',
    'Stylize',
    'Sabattier darkroom effect inverting tones above a luminance threshold.',
    [P.num('threshold', 'Solarize Threshold', 128, 10, 245, 1, 'Point where tonal curve reverses.')],
    ['After Effects Style']
  ),
  def(
    'edge-glow',
    'Edge Glow',
    'Outline',
    'Isolates sharp contours and illuminates them with colored neon glow.',
    [
      P.color('color', 'Glow Color', '#38bdf8', 'Neon outline color.'),
      P.num('sensitivity', 'Edge Threshold', 100, 20, 250, 5, 'Contour sensitivity.', '%'),
      P.num('glowMix', 'Original Blend', 35, 0, 100, 1, 'Background image visibility.', '%'),
    ],
    ['Alight Motion Style', 'CapCut Style']
  ),
  def(
    'neon-outline',
    'Neon Outline',
    'Outline',
    'High-contrast glowing wireframe outline.',
    [
      P.color('color', 'Line Color', '#e879f9', 'Neon outline hue.'),
      P.num('sensitivity', 'Line Strength', 130, 30, 300, 5, 'Outline brightness.', '%'),
    ],
    ['CapCut Style', 'Outline']
  ),
  def(
    'silhouette',
    'Silhouette',
    'Stylize',
    'Crushes foreground luminance into a solid silhouette color.',
    [
      P.color('color', 'Silhouette Color', '#09090b', 'Fill color.'),
      P.num('threshold', 'Cutoff', 110, 10, 245, 1, 'Brightness threshold.'),
    ],
    ['Stylize']
  ),
  def(
    'color-outline',
    'Color Outline',
    'Outline',
    'Draws colored edge contours directly over the original footage.',
    [
      P.color('color', 'Outline Color', '#ffffff', 'Contour stroke color.'),
      P.num('sensitivity', 'Sensitivity', 95, 20, 250, 5, 'Edge detection gain.', '%'),
    ],
    ['Outline', 'CapCut Style']
  ),
  def(
    'comic-book',
    'Comic Book',
    'Artistic',
    'Combines halftone dots, posterized color, and bold black ink outlines.',
    [
      P.num('dotSize', 'Halftone Size', 6, 3, 18, 1, 'Print dot grid size.', 'px'),
      P.num('ink', 'Ink Strength', 80, 0, 100, 1, 'Black outline opacity.', '%'),
    ],
    ['Artistic', 'CapCut Style']
  ),
  def(
    'pixel-art',
    'Pixel Art',
    'Stylize',
    '8-bit pixelation combined with limited color quantization.',
    [
      P.num('pixelSize', 'Pixel Grid', 10, 3, 48, 1, 'Block dimension.', 'px'),
      P.num('paletteLevels', 'Palette Depth', 5, 2, 16, 1, 'Color quantization steps.'),
    ],
    ['Stylize', 'Retro']
  ),

  // ================= K. 3D & PERSPECTIVE EFFECTS =================
  def(
    '3d-rotation',
    '3D Rotation',
    '3D Effects',
    'Rotates the layer in true 3D perspective space around X, Y, and Z axes.',
    [
      P.num('rotateX', 'Rotate X (Pitch)', 12, -180, 180, 1, 'Forward/backward 3D tilt.', '°'),
      P.num('rotateY', 'Rotate Y (Yaw)', -22, -180, 180, 1, 'Left/right 3D turn.', '°'),
      P.num('rotateZ', 'Rotate Z (Roll)', 0, -180, 180, 1, 'In-plane rotation.', '°'),
      P.num('perspective', 'Perspective FOV', 45, 15, 110, 1, 'Camera field of view; lower = flatter, higher = dramatic.', '°'),
    ],
    ['After Effects Style', 'Alight Motion Style']
  ),
  def(
    '3d-transform',
    '3D Transform',
    '3D Effects',
    'Full 3D position Z-depth and orientation controls.',
    [
      P.num('rotateX', 'Tilt X', 0, -180, 180, 1, '3D X-axis angle.', '°'),
      P.num('rotateY', 'Turn Y', 18, -180, 180, 1, '3D Y-axis angle.', '°'),
      P.num('positionZ', 'Depth Z', 0, -400, 400, 5, 'Moves layer closer or farther from 3D camera.'),
      P.num('perspective', 'Camera FOV', 45, 15, 110, 1, 'Lens perspective angle.', '°'),
    ],
    ['After Effects Style', 'Alight Motion Style']
  ),
  def(
    'depth-of-field',
    'Depth of Field',
    '3D Effects',
    'Simulates shallow 3D lens focal plane blur across upper/lower depth planes.',
    [
      P.num('blurAmount', 'Aperture Blur', 16, 0, 50, 1, 'Out-of-focus blur strength.', 'px'),
      P.num('focusPlane', 'Focal Plane', 50, 0, 100, 1, 'In-focus plane position.', '%'),
    ],
    ['Cinematic', '3D Effects']
  ),

  // ================= M. KEYING & MASKING =================
  def(
    'chroma-key',
    'Chroma Key',
    'Keying',
    'Removes a selected green/blue/custom screen color with spill suppression.',
    [
      P.color('keyColor', 'Key Color', '#16a34a', 'Background color to make transparent.'),
      P.num('similarity', 'Similarity', 38, 5, 120, 1, 'Hue & color distance tolerance.', '%'),
      P.num('smoothness', 'Edge Feather', 15, 0, 60, 1, 'Softens transition around subject edges.', '%'),
      P.num('spillSuppression', 'Spill Suppression', 55, 0, 100, 1, 'Neutralizes reflected green/blue tint on skin and edges.', '%'),
    ],
    ['After Effects Style', 'CapCut Style']
  ),
  def(
    'green-screen',
    'Green Screen',
    'Keying',
    'One-click tuned green-screen background remover with edge cleanup.',
    [
      P.num('tolerance', 'Key Tolerance', 42, 5, 120, 1, 'Range of greens removed.', '%'),
      P.num('spillRemove', 'Despill', 60, 0, 100, 1, 'Removes green color bounce from hair and edges.', '%'),
    ],
    ['CapCut Style', 'Keying']
  ),
  def(
    'color-key',
    'Color Key',
    'Keying',
    'Euclidean RGB color keying for graphic overlays and solid backgrounds.',
    [
      P.color('keyColor', 'Key Color', '#000000', 'Target RGB color to remove.'),
      P.num('tolerance', 'Tolerance', 30, 1, 150, 1, 'RGB distance threshold.'),
    ],
    ['After Effects Style']
  ),
  def(
    'luma-key',
    'Luma Key',
    'Keying',
    'Keys out bright skies or dark black backgrounds based on luminance.',
    [
      P.select('mode', 'Key Mode', 'key-darker', [
        { label: 'Key Out Darker', value: 'key-darker' },
        { label: 'Key Out Brighter', value: 'key-brighter' },
      ], 'Choose whether darks or brights become transparent.'),
      P.num('threshold', 'Threshold', 35, 0, 255, 1, 'Luminance cutoff.'),
      P.num('feather', 'Feather', 15, 0, 80, 1, 'Softness rolloff.'),
    ],
    ['After Effects Style']
  ),
  def(
    'vignette',
    'Vignette',
    'Masking',
    'Softly darkens or tints frame corners to draw attention to the center.',
    [
      P.num('amount', 'Amount', 55, 0, 100, 1, 'Darkening intensity at corners.', '%'),
      P.num('size', 'Midpoint Size', 62, 15, 100, 1, 'Radius of bright center.', '%'),
      P.num('feather', 'Feather', 55, 5, 100, 1, 'Softness of falloff.', '%'),
      P.num('roundness', 'Roundness', 50, 0, 100, 1, '0 = rectangular; 100 = circular.', '%'),
      P.color('color', 'Vignette Color', '#000000', 'Edge shade color.'),
    ],
    ['Cinematic', 'CapCut Style', 'After Effects Style']
  ),
  def(
    'matte-choker',
    'Matte Choker',
    'Keying',
    'Contracts or expands alpha mask edges to remove halos on keyed footage.',
    [
      P.num('choke', 'Choke', 18, -50, 50, 1, 'Positive shrinks alpha edge; negative expands.', '%'),
      P.num('softness', 'Edge Softness', 10, 0, 50, 1, 'Smooths alpha boundary.', '%'),
    ],
    ['After Effects Style']
  ),

  // ================= N. GENERATE & PARTICLES =================
  def(
    'solid-color',
    'Solid Color',
    'Generate',
    'Fills or blends a uniform solid color backdrop.',
    [
      P.color('color', 'Fill Color', '#7c3aed', 'Solid color value.'),
      P.num('opacity', 'Blend Opacity', 100, 0, 100, 1, 'Opacity over source.', '%'),
    ],
    ['After Effects Style']
  ),
  def(
    'gradient',
    'Gradient',
    'Generate',
    'Generates a smooth multi-stop linear or radial gradient.',
    [
      P.color('startColor', 'Start Color', '#7c3aed', 'First gradient stop.'),
      P.color('endColor', 'End Color', '#2563eb', 'Second gradient stop.'),
      P.num('angle', 'Angle', 45, 0, 360, 5, 'Linear gradient direction.', '°'),
      P.num('opacity', 'Mix Opacity', 100, 0, 100, 1, 'Blend over layer.', '%'),
    ],
    ['After Effects Style', 'Alight Motion Style']
  ),
  def(
    'fractal-noise',
    'Fractal Noise',
    'Generate',
    'Generates animated procedural cloud/smoke fractal noise.',
    [
      P.num('scale', 'Noise Scale', 45, 8, 200, 2, 'Cell size of clouds.', 'px'),
      P.num('contrast', 'Contrast', 120, 20, 250, 5, 'Noise contrast.', '%'),
      P.num('evolution', 'Evolution', 0, 0, 360, 5, 'Pattern evolution angle.', '°'),
      P.num('opacity', 'Mix Opacity', 70, 0, 100, 1, 'Blend opacity.', '%'),
    ],
    ['After Effects Style'],
    true
  ),
  def(
    'grid',
    'Grid',
    'Generate',
    'Overlays a crisp customizable geometric coordinate grid.',
    [
      P.num('cellSize', 'Cell Size', 48, 12, 200, 2, 'Grid square spacing.', 'px'),
      P.num('lineWidth', 'Line Width', 2, 1, 10, 1, 'Thickness of grid lines.', 'px'),
      P.color('color', 'Grid Color', '#8b5cf6', 'Line color.'),
      P.num('opacity', 'Opacity', 65, 0, 100, 1, 'Grid visibility.', '%'),
    ],
    ['After Effects Style']
  ),
  def(
    'checkerboard',
    'Checkerboard',
    'Generate',
    'Procedural dual-color checkerboard pattern.',
    [
      P.num('size', 'Square Size', 32, 8, 160, 2, 'Square width.', 'px'),
      P.color('colorA', 'Color A', '#1e1b4b', 'First tile color.'),
      P.color('colorB', 'Color B', '#3b82f6', 'Second tile color.'),
      P.num('opacity', 'Opacity', 80, 0, 100, 1, 'Pattern opacity.', '%'),
    ],
    ['After Effects Style']
  ),
  def(
    'particle-generator',
    'Particle Generator',
    'Particles',
    'Animated floating bokeh, embers, or snow particles composited over the frame.',
    [
      P.num('count', 'Particle Count', 45, 5, 160, 5, 'Number of simultaneous particles.'),
      P.num('size', 'Particle Size', 6, 1, 24, 1, 'Base particle radius.', 'px'),
      P.num('speed', 'Drift Speed', 1.2, 0.1, 5, 0.1, 'Movement velocity.', 'x'),
      P.color('color', 'Particle Color', '#c4b5fd', 'Particle glow color.'),
    ],
    ['CapCut Style', 'After Effects Style'],
    true
  ),
  def(
    'wave-pattern',
    'Wave Pattern',
    'Generate',
    'Animated concentric or linear plasma wave rings.',
    [
      P.num('frequency', 'Wave Frequency', 10, 2, 40, 1, 'Wave density.'),
      P.color('color', 'Wave Color', '#60a5fa', 'Primary wave hue.'),
      P.num('opacity', 'Mix Opacity', 65, 0, 100, 1, 'Overlay strength.', '%'),
    ],
    ['Alight Motion Style'],
    true
  ),
  def(
    'color-bars',
    'Color Bars',
    'Generate',
    'SMPTE broadcast calibration color bars.',
    [P.num('opacity', 'Mix Opacity', 100, 0, 100, 1, 'Opacity over source.', '%')],
    ['After Effects Style', 'Retro']
  ),

  // ================= L. TIME & AUDIO REACTIVE & ADDITIONAL =================
  def(
    'strobe',
    'Strobe',
    'Time Effects',
    'Stepped posterize-time / flash strobe rhythm.',
    [
      P.num('rate', 'Strobe Rate', 8, 1, 30, 1, 'Flashes per second.', 'Hz'),
      P.num('duty', 'Flash Ratio', 35, 10, 90, 5, 'Percentage of cycle lit.', '%'),
    ],
    ['After Effects Style', 'CapCut Style'],
    true
  ),
  def(
    'posterize-time',
    'Posterize Time',
    'Time Effects',
    'Locks frame evaluation to a lower cinematic or stop-motion frame rate.',
    [
      P.num('targetFps', 'Target FPS', 12, 1, 30, 1, 'Quantized frame rate.', 'fps'),
    ],
    ['After Effects Style', 'Time Effects']
  ),
  def(
    'audio-reactive-pulse',
    'Audio Reactive Pulse',
    'Audio Reactive',
    'Automatically scales and brightens the clip in sync with active audio beat energy.',
    [
      P.num('sensitivity', 'Beat Sensitivity', 65, 0, 150, 1, 'How strongly audio amplitude drives zoom.', '%'),
      P.num('maxZoom', 'Max Scale Boost', 18, 0, 50, 1, 'Maximum zoom pulse.', '%'),
    ],
    ['Alight Motion Style', 'CapCut Style'],
    true
  ),
  def(
    'audio-reactive-glow',
    'Audio Reactive Glow',
    'Audio Reactive',
    'Modulates neon glow intensity dynamically from soundtrack volume.',
    [
      P.num('sensitivity', 'Audio Gain', 80, 0, 200, 1, 'Response multiplier.', '%'),
      P.color('color', 'Pulse Color', '#8b5cf6', 'Glow hue.'),
    ],
    ['Alight Motion Style'],
    true
  ),
  def(
    'bevel-emboss',
    'Bevel and Emboss',
    'Outline',
    'Adds sculpted highlight and shadow bevels along frame or layer edges.',
    [
      P.num('size', 'Bevel Width', 10, 2, 40, 1, 'Thickness of edge bevel.', 'px'),
      P.num('intensity', 'Intensity', 70, 0, 100, 1, 'Highlight/shadow strength.', '%'),
    ],
    ['After Effects Style']
  ),
  def(
    'stroke-outline',
    'Stroke / Frame Border',
    'Outline',
    'Draws a clean colored border stroke around the clip frame.',
    [
      P.num('width', 'Border Width', 8, 1, 60, 1, 'Stroke thickness.', 'px'),
      P.color('color', 'Stroke Color', '#ffffff', 'Border color.'),
    ],
    ['CapCut Style', 'Outline']
  ),
  def(
    'crop-effect',
    'Letterbox / Cinema Bars',
    'Cinematic',
    'Adds clean widescreen cinematic matte bars (2.39:1 / 21:9) at top and bottom.',
    [
      P.num('barHeight', 'Bar Height', 12, 0, 35, 0.5, 'Percentage of top and bottom masked.', '%'),
      P.color('color', 'Bar Color', '#000000', 'Matte bar color.'),
    ],
    ['Cinematic', 'CapCut Style']
  ),
];

export function getEffectDefinition(effectId: string): EffectDefinition | undefined {
  return EFFECT_CATALOG.find((e) => e.id === effectId);
}

export function createEffectDefaultParams(defItem: EffectDefinition): Record<string, number | boolean | string> {
  const out: Record<string, number | boolean | string> = {};
  for (const param of defItem.params) {
    out[param.key] = param.defaultValue;
  }
  return out;
}

export function registerCustomEffect(definition: EffectDefinition): void {
  if (!EFFECT_CATALOG.some((e) => e.id === definition.id)) {
    EFFECT_CATALOG.push(definition);
  }
}
