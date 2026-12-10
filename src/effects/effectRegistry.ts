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
  curves: (key: string, label: string, defaultValue: string, tooltip: string): EffectParameterSchema => ({
    key,
    label,
    type: 'curves',
    defaultValue,
    tooltip,
    keyframable: false,
  }),
  liquifyPad: (key: string, label: string, defaultValue: string, tooltip: string): EffectParameterSchema => ({
    key,
    label,
    type: 'liquify-pad',
    defaultValue,
    tooltip,
    keyframable: false,
  }),
  cornerPinPad: (key: string, label: string, defaultValue: string, tooltip: string): EffectParameterSchema => ({
    key,
    label,
    type: 'corner-pin-pad',
    defaultValue,
    tooltip,
    keyframable: false,
  }),
  layerSelect: (key: string, label: string, tooltip: string): EffectParameterSchema => ({
    key,
    label,
    type: 'layer-select',
    defaultValue: '',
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

export const EFFECT_CATEGORIES: ('All Effects' | 'FREE EFFECTS' | 'Favorites' | EffectStyleTag | EffectCategory)[] = [
  'All Effects',
  'FREE EFFECTS',
  'Favorites',
  'BLUR',
  'DISTORTION',
  'LIGHTING',
  'COLOR',
  'STYLIZATION',
  'MOTION',
  'GLITCH',
  'TEXT EFFECTS',
  'SHADOWS AND GLOW',
  'SHARPENING',
  'NOISE AND TEXTURE',
  'MASKING',
  'COMPOSITING',
  'CHROMATIC EFFECTS',
  'CAMERA EFFECTS',
  'ATMOSPHERIC EFFECTS',
  'GEOMETRIC EFFECTS',
  'AUDIO REACTIVE EFFECTS',
  'CUSTOM EFFECTS',
  'Free Studio FX',
  'After Effects Style',
  'CapCut Style',
  'Alight Motion Style',
];

const SHARPEN_IDS = new Set(['sharpen', 'sharpen-details', 'unsharp-mask']);
const CHROMATIC_IDS = new Set(['rgb-split', 'chromatic-aberration', 'color-channel-shift', 'rgb-wave', 'rgb-offset', 'rgb-shift', 'chroma-delay', 'color-bleed']);
const GEOMETRIC_IDS = new Set(['kaleidoscope', 'mirror-distortion', 'stretch', 'skew', 'corner-pin', 'perspective-warp', 'polar-coordinates', 'crop-effect', 'grid', 'checkerboard']);

export function matchesEffectCategory(eff: EffectDefinition, category: string): boolean {
  if (category === 'All Effects' || category === 'FREE EFFECTS') return true;
  if (eff.category === category || eff.styleTags.includes(category as EffectStyleTag)) return true;

  switch (category) {
    case 'BLUR':
      return eff.category === 'Blur';
    case 'DISTORTION':
      return eff.category === 'Distortion';
    case 'LIGHTING':
      return eff.category === 'Lighting' || eff.category === 'Environment';
    case 'COLOR':
      return eff.category === 'Color Correction' || eff.category === 'Color Grading';
    case 'STYLIZATION':
      return eff.category === 'Stylize' || eff.category === 'Artistic' || eff.category === 'Retro' || eff.category === 'Film';
    case 'MOTION':
      return eff.category === 'Motion' || eff.category === 'Shake' || eff.category === 'Time Effects' || eff.category === 'Transitions and Movement';
    case 'GLITCH':
      return eff.category === 'Glitch' || eff.category === 'VHS' || eff.category === 'RGB';
    case 'TEXT EFFECTS':
      return eff.category === 'Text & Graphics' || eff.category === 'Outline';
    case 'SHADOWS AND GLOW':
      return eff.category === 'Glow' || eff.id.includes('shadow') || eff.id.includes('glow');
    case 'SHARPENING':
      return SHARPEN_IDS.has(eff.id);
    case 'NOISE AND TEXTURE':
      return eff.category === 'Noise' || eff.category === 'Texture';
    case 'MASKING':
      return eff.category === 'Masking' || eff.category === 'Keying';
    case 'COMPOSITING':
      return eff.category === 'Compositing' || eff.category === 'Generate';
    case 'CHROMATIC EFFECTS':
      return eff.category === 'RGB' || CHROMATIC_IDS.has(eff.id);
    case 'CAMERA EFFECTS':
      return eff.category === 'Lens Effects' || eff.category === 'Cinematic' || eff.category === '3D Effects' || eff.id.includes('camera');
    case 'ATMOSPHERIC EFFECTS':
      return eff.category === 'Environment' || eff.category === 'Particles';
    case 'GEOMETRIC EFFECTS':
      return GEOMETRIC_IDS.has(eff.id);
    case 'AUDIO REACTIVE EFFECTS':
      return eff.category === 'Audio Reactive';
    case 'CUSTOM EFFECTS':
      return eff.id.startsWith('custom-') || eff.category === 'CUSTOM EFFECTS';
    default:
      return false;
  }
}

function def(
  id: string,
  name: string,
  category: EffectCategory,
  description: string,
  params: EffectParameterSchema[],
  styleTags: EffectStyleTag[] = ['After Effects Style'],
  animatedPreview = false,
  isPremium = false
): EffectDefinition {
  return { id, name, category, description, params, styleTags, animatedPreview, isPremium: Boolean(isPremium) };
}

export const EFFECT_CATALOG: EffectDefinition[] = [
  // ================= A. BLUR EFFECTS =================
  def(
    'gaussian-blur',
    'Gaussian Blur',
    'Blur',
    'Softens the image evenly in every direction using smooth Gaussian convolution.',
    [
      P.num('blurAmount', 'Blur Radius', 12, 0, 100, 0.5, 'Controls overall Gaussian blur radius strength in pixels.', 'px'),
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
    'Uses an averaging blur kernel to soften details evenly along horizontal and vertical radii.',
    [
      P.num('horizontalRadius', 'Horizontal Radius', 8, 0, 60, 1, 'Sets the horizontal box averaging radius.', 'px'),
      P.num('verticalRadius', 'Vertical Radius', 8, 0, 60, 1, 'Sets the vertical box averaging radius.', 'px'),
      P.num('iterations', 'Iterations', 2, 1, 5, 1, 'Number of averaging passes; higher passes smooth corners.'),
      P.bool('repeatEdgePixels', 'Repeat Edge Pixels', true, 'Extends border pixels outward to avoid transparent edges.'),
    ],
    ['After Effects Style']
  ),
  def(
    'directional-blur',
    'Directional Blur',
    'Blur',
    'Creates linear motion-like smear blur along a chosen angle.',
    [
      P.num('angle', 'Angle', 0, -180, 180, 1, 'Direction angle of the blur streak in degrees.', '°'),
      P.num('length', 'Distance', 24, 0, 140, 1, 'Streak distance in pixels along the chosen angle.', 'px'),
      P.num('intensity', 'Intensity', 100, 0, 100, 1, 'Overall mix intensity of directional blur.', '%'),
      P.num('samples', 'Samples', 12, 4, 24, 1, 'Number of samples taken along the directional vector.'),
    ],
    ['After Effects Style', 'Alight Motion Style']
  ),
  def(
    'radial-blur',
    'Radial Blur',
    'Blur',
    'Creates blur radiating around an adjustable center point.',
    [
      P.num('centerX', 'Center X', 50, 0, 100, 1, 'Horizontal focal center position.', '%'),
      P.num('centerY', 'Center Y', 50, 0, 100, 1, 'Vertical focal center position.', '%'),
      P.num('amount', 'Amount', 18, 0, 100, 1, 'Controls strength of the radial blur streaks.', '%'),
      P.select('quality', 'Quality', 'high', QUALITY_OPTS, 'Controls radial sample count and smoothness.'),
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
    'Creates high-speed optical streaks that move outward from a center point.',
    [
      P.num('centerX', 'Center X', 50, 0, 100, 1, 'Horizontal origin of zoom rays.', '%'),
      P.num('centerY', 'Center Y', 50, 0, 100, 1, 'Vertical origin of zoom rays.', '%'),
      P.num('strength', 'Zoom Amount', 25, 0, 100, 1, 'Controls how far pixels streak outward from the center.', '%'),
      P.num('intensity', 'Intensity', 100, 0, 100, 1, 'Blend intensity of the zoom blur effect.', '%'),
      P.num('samples', 'Samples', 12, 4, 24, 1, 'Sampling smoothness along zoom rays.'),
    ],
    ['CapCut Style', 'Alight Motion Style']
  ),
  def(
    'motion-blur',
    'Motion Blur',
    'Blur',
    'Simulates movement by blurring objects along their motion direction and camera shutter angle.',
    [
      P.num('shutterAngle', 'Shutter Angle', 180, 0, 360, 5, 'Virtual camera shutter opening; 180° gives cinematic blur.', '°'),
      P.num('samples', 'Samples', 10, 4, 24, 1, 'Number of sub-frame steps integrated.'),
      P.num('intensity', 'Intensity', 100, 0, 150, 1, 'Multiplier on motion streak strength.', '%'),
      P.num('blurAmount', 'Distance', 16, 0, 100, 1, 'Base magnitude of trailing motion streak.', 'px'),
      P.num('direction', 'Motion Direction', 15, -180, 180, 1, 'Angle of simulated movement vector.', '°'),
    ],
    ['After Effects Style', 'Alight Motion Style']
  ),
  def(
    'lens-blur',
    'Lens Blur',
    'Blur',
    'Optical camera iris blur emphasizing specular highlight bloom and blade curvature.',
    [
      P.num('radius', 'Radius', 14, 0, 60, 1, 'Aperture blur diameter.', 'px'),
      P.num('highlightBoost', 'Highlight Brightness', 35, 0, 100, 1, 'Boosts bright highlights into glowing aperture discs.', '%'),
      P.num('bladeCurvature', 'Blade Curvature', 65, 0, 100, 1, 'Shapes iris from sharp polygon to smooth circular aperture.', '%'),
      P.num('threshold', 'Highlight Threshold', 195, 100, 255, 1, 'Luminance level where specular bloom triggers.'),
    ],
    ['After Effects Style', 'Cinematic']
  ),
  def(
    'bokeh-blur',
    'Bokeh Blur',
    'Blur',
    'Softens the frame while turning bright light sources into luminous circular bokeh discs.',
    [
      P.num('radius', 'Bokeh Size', 16, 2, 60, 1, 'Diameter of blurred bokeh circles.', 'px'),
      P.num('threshold', 'Brightness Threshold', 185, 80, 255, 1, 'Minimum brightness required to form bokeh rings.'),
      P.num('bokehIntensity', 'Intensity', 55, 0, 100, 1, 'Brightness and mix of circular bokeh highlights.', '%'),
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
    'Miniature lens effect keeping a chosen focal strip sharp while softly blurring edges.',
    [
      P.num('bandPosition', 'Focus Position', 50, 10, 90, 1, 'Vertical position of the sharp focal plane.', '%'),
      P.num('blurAmount', 'Blur Strength', 18, 0, 60, 1, 'Blur intensity outside the focus band.', 'px'),
      P.num('bandWidth', 'Transition Size', 26, 5, 70, 1, 'Width & feather size of the transition from sharp to blurred.', '%'),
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
      P.num('shutterSamples', 'Frame Samples', 12, 4, 24, 1, 'Integration sample count.'),
      P.num('strength', 'Strength', 20, 0, 100, 1, 'Pixel streak distance.', 'px'),
      P.num('angle', 'Flow Angle', 0, -180, 180, 1, 'Primary motion vector direction.', '°'),
    ],
    ['After Effects Style']
  ),
  def(
    'pixel-motion',
    'Pixel Motion',
    'Motion',
    'Synthesizes smooth optical-flow motion trails between sub-frame pixel displacements.',
    [
      P.num('strength', 'Strength', 28, 0, 100, 1, 'Velocity streak amplitude.', 'px'),
      P.num('smoothness', 'Smoothness', 65, 0, 100, 1, 'Temporal vector blending smoothness.', '%'),
      P.num('frameSamples', 'Frame Samples', 12, 4, 24, 1, 'Number of interpolated motion samples per frame.'),
      P.num('angle', 'Motion Angle', 0, -180, 180, 1, 'Directional motion bias angle.', '°'),
    ],
    ['After Effects Style', 'Alight Motion Style']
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
    'Independently shifts Red, Green, and Blue channels along adjustable offsets and angle.',
    [
      P.num('redX', 'Red Offset', 12, -80, 80, 1, 'Horizontal/directional shift of Red channel.', 'px'),
      P.num('greenX', 'Green Offset', 0, -80, 80, 1, 'Horizontal/directional shift of Green channel.', 'px'),
      P.num('blueX', 'Blue Offset', -12, -80, 80, 1, 'Horizontal/directional shift of Blue channel.', 'px'),
      P.num('angle', 'Angle', 0, -180, 180, 1, 'Direction angle along which RGB planes separate.', '°'),
      P.num('redY', 'Red Offset Y', 0, -80, 80, 1, 'Extra vertical shift of Red channel.', 'px'),
      P.num('greenY', 'Green Offset Y', 0, -80, 80, 1, 'Extra vertical shift of Green channel.', 'px'),
      P.num('blueY', 'Blue Offset Y', 0, -80, 80, 1, 'Extra vertical shift of Blue channel.', 'px'),
      P.num('intensity', 'Split Intensity', 100, 0, 100, 1, 'Overall blend strength of channel separation.', '%'),
    ],
    ['CapCut Style', 'Alight Motion Style', 'After Effects Style']
  ),
  def(
    'chromatic-aberration',
    'Chromatic Aberration',
    'Lens Effects',
    'Optical radial lens dispersion pulling Red, Green, and Blue wavelengths outward.',
    [
      P.num('redShift', 'Red Offset', 10, -40, 40, 0.5, 'Radial stretch applied to Red wavelength.', 'px'),
      P.num('greenShift', 'Green Offset', 0, -40, 40, 0.5, 'Radial stretch applied to Green wavelength.', 'px'),
      P.num('blueShift', 'Blue Offset', -10, -40, 40, 0.5, 'Radial stretch applied to Blue wavelength.', 'px'),
      P.num('intensity', 'Intensity', 85, 0, 100, 1, 'Blend mix of optical dispersion.', '%'),
      P.num('centerX', 'Lens Center X', 50, 0, 100, 1, 'Optical axis X.', '%'),
      P.num('centerY', 'Lens Center Y', 50, 0, 100, 1, 'Optical axis Y.', '%'),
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
    'Creates rhythmic geometric waves across the image with selectable waveform profiles.',
    [
      P.select('waveType', 'Wave Type', 'sine', [
        { label: 'Sine', value: 'sine' },
        { label: 'Triangle', value: 'triangle' },
        { label: 'Square', value: 'square' },
        { label: 'Sawtooth', value: 'sawtooth' },
      ], 'Shape profile of the distortion wave.'),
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
      P.num('radius', 'Radius', 75, 10, 120, 1, 'Maximum outward reach of ripples.', '%'),
      P.num('amount', 'Amplitude', 16, 0, 80, 1, 'Height of concentric ripples.', 'px'),
      P.num('frequency', 'Frequency', 18, 2, 60, 1, 'Number of concentric rings.'),
      P.num('speed', 'Speed', 3, 0, 12, 0.2, 'Outward wave speed.', 'x'),
      P.num('centerX', 'Center X', 50, 0, 100, 1, 'Horizontal ripple origin.', '%'),
      P.num('centerY', 'Center Y', 50, 0, 100, 1, 'Vertical ripple origin.', '%'),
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
      P.num('amount', 'Amount', 65, -100, 100, 1, 'Positive bulges outward; negative pinches inward.', '%'),
      P.num('radius', 'Radius', 55, 10, 100, 1, 'Affected circular radius.', '%'),
      P.num('centerX', 'Center X', 50, 0, 100, 1, 'Horizontal sphere center.', '%'),
      P.num('centerY', 'Center Y', 50, 0, 100, 1, 'Vertical sphere center.', '%'),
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
    'Shifts pixels horizontally and vertically using a luminance, color channel, or procedural map source.',
    [
      P.select('channel', 'Map Source', 'luma', [
        { label: 'Self Luminance', value: 'luma' },
        { label: 'Red Channel', value: 'red' },
        { label: 'Green Channel', value: 'green' },
        { label: 'Procedural Noise', value: 'noise' },
        { label: 'Wave Pattern', value: 'wave' },
      ], 'Source map used to drive pixel offset.'),
      P.num('horizDisp', 'Horizontal Displacement', 24, -100, 100, 1, 'Max X displacement from map values.', 'px'),
      P.num('vertDisp', 'Vertical Displacement', 24, -100, 100, 1, 'Max Y displacement from map values.', 'px'),
      P.select('edgeBehavior', 'Edge Behavior', 'clamp', [
        { label: 'Clamp Edges', value: 'clamp' },
        { label: 'Wrap Tile', value: 'wrap' },
        { label: 'Mirror Reflect', value: 'mirror' },
      ], 'Controls how pixels displaced outside the frame edge behave.'),
    ],
    ['After Effects Style']
  ),
  def(
    'corner-pin',
    'Corner Pin',
    'Distortion',
    'Maps all four corners independently to warp the clip onto angled screens, billboards, or perspective surfaces.',
    [
      P.cornerPinPad('cornerPad', 'Interactive 4-Corner Pin', 'sync', 'Drag the 4 corner handles below or adjust exact coordinates.'),
      P.num('topLeftX', 'Top Left X', 6, -30, 130, 0.5, 'Horizontal position of top-left corner.', '%'),
      P.num('topLeftY', 'Top Left Y', 8, -30, 130, 0.5, 'Vertical position of top-left corner.', '%'),
      P.num('topRightX', 'Top Right X', 94, -30, 130, 0.5, 'Horizontal position of top-right corner.', '%'),
      P.num('topRightY', 'Top Right Y', 8, -30, 130, 0.5, 'Vertical position of top-right corner.', '%'),
      P.num('bottomRightX', 'Bottom Right X', 100, -30, 130, 0.5, 'Horizontal position of bottom-right corner.', '%'),
      P.num('bottomRightY', 'Bottom Right Y', 100, -30, 130, 0.5, 'Vertical position of bottom-right corner.', '%'),
      P.num('bottomLeftX', 'Bottom Left X', 0, -30, 130, 0.5, 'Horizontal position of bottom-left corner.', '%'),
      P.num('bottomLeftY', 'Bottom Left Y', 100, -30, 130, 0.5, 'Vertical position of bottom-left corner.', '%'),
    ],
    ['After Effects Style', 'Alight Motion Style']
  ),
  def(
    'perspective-warp',
    'Perspective Warp',
    'Distortion',
    'Changes horizontal and vertical perspective planes with adjustable distortion scaling.',
    [
      P.num('tiltX', 'Vertical Perspective', 20, -60, 60, 1, 'Vertical perspective trapezoid tilt.', '%'),
      P.num('tiltY', 'Horizontal Perspective', 0, -60, 60, 1, 'Horizontal perspective trapezoid tilt.', '%'),
      P.num('distortionScale', 'Distortion Scale', 100, 40, 200, 1, 'Overall perspective projection scale.', '%'),
    ],
    ['After Effects Style', '3D Effects']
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
    'Allows interactive brush deformation to push, pull, or swirl image pixels.',
    [
      P.liquifyPad('strokesJson', 'Interactive Liquify Brush', '[]', 'Paint directly on the pad below to warp pixels, or use Reset Strokes.'),
      P.num('brushSize', 'Brush Size', 28, 8, 80, 1, 'Diameter of interactive brush strokes.', '%'),
      P.num('strength', 'Strength', 55, 5, 100, 1, 'Deformation strength per stroke.', '%'),
      P.select('direction', 'Brush Mode', 'push', [
        { label: 'Push Forward', value: 'push' },
        { label: 'Pull / Pinch', value: 'pull' },
        { label: 'Swirl Vortex', value: 'swirl' },
      ], 'Chooses how the liquify brush deforms pixels.'),
      P.num('pushX', 'Quick Push X', 0, -100, 100, 1, 'Optional center fluid offset X.', 'px'),
      P.num('pushY', 'Quick Push Y', 0, -100, 100, 1, 'Optional center fluid offset Y.', 'px'),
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
    'Symmetrical reflection across an adjustable axis, angle, and center offset.',
    [
      P.select('axis', 'Reflection Axis', 'horizontal', [
        { label: 'Horizontal (Left -> Right)', value: 'horizontal' },
        { label: 'Vertical (Top -> Bottom)', value: 'vertical' },
        { label: 'Quad Kaleido', value: 'quad' },
        { label: 'Diagonal Split', value: 'diagonal' },
      ], 'Reflection symmetry mode.'),
      P.num('angle', 'Angle', 0, -180, 180, 1, 'Rotates the mirror reflection axis.', '°'),
      P.num('centerOffset', 'Center Offset', 0, -45, 45, 1, 'Shifts the mirror seam away from center.', '%'),
    ],
    ['CapCut Style', 'Alight Motion Style']
  ),
  def(
    'kaleidoscope',
    'Kaleidoscope',
    'Distortion',
    'Multi-facet angular mirror mandala symmetry with adjustable zoom.',
    [
      P.num('segments', 'Segments', 6, 3, 16, 1, 'Number of mirrored radial wedges.'),
      P.num('rotation', 'Rotation', 0, 0, 360, 2, 'Angular spin of mandala.', '°'),
      P.num('zoom', 'Zoom', 100, 40, 220, 2, 'Magnification inside radial wedges.', '%'),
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
    'brightness-contrast',
    'Brightness and Contrast',
    'Color Correction',
    'Adjusts overall tonal brightness and contrast separation simultaneously.',
    [
      P.num('brightness', 'Brightness', 12, -100, 100, 1, 'Shifts overall image luminance brighter or darker.', '%'),
      P.num('contrast', 'Contrast', 20, -100, 100, 1, 'Expands or softens difference between dark and light tones.', '%'),
    ],
    ['After Effects Style', 'CapCut Style']
  ),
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
    'Photographic exposure stops, black-level offset, and gamma correction.',
    [
      P.num('stops', 'Exposure (EV)', 0.5, -3, 3, 0.05, 'Exposure stops (+/- EV).', 'EV'),
      P.num('offset', 'Offset', 0, -0.5, 0.5, 0.01, 'Shifts black floor and overall luminance linearly.'),
      P.num('gamma', 'Gamma Correction', 1.0, 0.2, 3, 0.05, 'Adjusts midtone response curve.'),
    ],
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
    'hue-saturation',
    'Hue and Saturation',
    'Color Correction',
    'Adjusts color hue rotation, saturation intensity, and overall lightness.',
    [
      P.num('hue', 'Hue', 0, -180, 180, 1, 'Rotates colors around the 360° hue wheel.', '°'),
      P.num('saturation', 'Saturation', 25, -100, 100, 1, 'Increases or mutes color intensity.', '%'),
      P.num('lightness', 'Lightness', 0, -100, 100, 1, 'Raises or lowers tonal lightness.', '%'),
    ],
    ['After Effects Style', 'CapCut Style']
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
    [
      P.num('amount', 'Vibrance', 40, -100, 100, 1, 'Intelligent saturation boost focused on muted hues.', '%'),
      P.num('saturation', 'Saturation', 0, -100, 100, 1, 'Additional global saturation multiplier.', '%'),
    ],
    ['After Effects Style']
  ),
  def(
    'temperature-tint',
    'Temperature and Tint',
    'Color Correction',
    'Adjusts color temperature warmth/coolness alongside green/magenta tint.',
    [
      P.num('temperature', 'Temperature', 18, -100, 100, 1, 'Negative = Cool Blue; Positive = Warm Amber.', '%'),
      P.num('tint', 'Tint', 0, -100, 100, 1, 'Negative = Green; Positive = Magenta.', '%'),
    ],
    ['After Effects Style', 'CapCut Style']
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
    'black-and-white',
    'Black and White',
    'Color Correction',
    'Converts footage to sculpted monochrome with individual Red, Yellow, Green, Cyan, Blue, and Magenta luminance weights.',
    [
      P.num('red', 'Reds', 40, -200, 300, 2, 'Controls brightness of red tones in monochrome.', '%'),
      P.num('yellow', 'Yellows', 60, -200, 300, 2, 'Controls brightness of yellow/skin tones.', '%'),
      P.num('green', 'Greens', 40, -200, 300, 2, 'Controls brightness of green foliage tones.', '%'),
      P.num('cyan', 'Cyans', 60, -200, 300, 2, 'Controls brightness of cyan tones.', '%'),
      P.num('blue', 'Blues', 20, -200, 300, 2, 'Darkens or brightens blue skies.', '%'),
      P.num('magenta', 'Magentas', 80, -200, 300, 2, 'Controls brightness of magenta/purple tones.', '%'),
      P.color('tintColor', 'Monochrome Tint', '#d4c5a9', 'Optional warm sepia or cool silver tint color.'),
      P.num('tintAmount', 'Tint Mix', 0, 0, 100, 1, 'Blends the chosen tint color into grayscale.', '%'),
    ],
    ['After Effects Style', 'Cinematic']
  ),
  def(
    'sepia',
    'Sepia',
    'Color Correction',
    'Applies classic warm archival brown-silver photographic sepia toning.',
    [
      P.num('intensity', 'Sepia Intensity', 85, 0, 100, 1, 'Controls blend strength of archival sepia toning.', '%'),
      P.num('warmth', 'Tone Warmth', 20, -40, 60, 1, 'Shifts sepia balance between antique amber and cool silver-brown.', '%'),
      P.num('contrast', 'Contrast Boost', 10, -40, 60, 1, 'Enhances tonal contrast alongside sepia toning.', '%'),
    ],
    ['Cinematic', 'CapCut Style']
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
    'Adjusts Red, Green, and Blue balance independently across Shadows, Midtones, and Highlights.',
    [
      P.num('shadowRed', 'Shadow Red', 0, -100, 100, 1, 'Red/Cyan bias in dark shadows.', '%'),
      P.num('shadowGreen', 'Shadow Green', 0, -100, 100, 1, 'Green/Magenta bias in dark shadows.', '%'),
      P.num('shadowBlue', 'Shadow Blue', 8, -100, 100, 1, 'Blue/Yellow bias in dark shadows.', '%'),
      P.num('midtoneRed', 'Midtone Red', 10, -100, 100, 1, 'Red/Cyan bias in midtones.', '%'),
      P.num('midtoneGreen', 'Midtone Green', 0, -100, 100, 1, 'Green/Magenta bias in midtones.', '%'),
      P.num('midtoneBlue', 'Midtone Blue', -8, -100, 100, 1, 'Blue/Yellow bias in midtones.', '%'),
      P.num('highlightRed', 'Highlight Red', 8, -100, 100, 1, 'Red/Cyan bias in bright highlights.', '%'),
      P.num('highlightGreen', 'Highlight Green', 4, -100, 100, 1, 'Green/Magenta bias in bright highlights.', '%'),
      P.num('highlightBlue', 'Highlight Blue', -10, -100, 100, 1, 'Blue/Yellow bias in bright highlights.', '%'),
    ],
    ['After Effects Style']
  ),
  def(
    'levels',
    'Levels',
    'Color Correction',
    'Remaps input black, gray midtone point, white point, and output floor/ceiling.',
    [
      P.num('blackIn', 'Black Point', 10, 0, 200, 1, 'Input pixels darker than this clip to black.'),
      P.num('gamma', 'Gray Point', 1.0, 0.2, 3, 0.05, 'Midpoint tonal gamma curve.'),
      P.num('whiteIn', 'White Point', 240, 55, 255, 1, 'Input pixels brighter than this clip to white.'),
      P.num('outputBlack', 'Output Black', 0, 0, 200, 1, 'Lifts darkest output black level.'),
      P.num('outputWhite', 'Output White', 255, 55, 255, 1, 'Compresses brightest output white level.'),
    ],
    ['After Effects Style']
  ),
  def(
    'curves',
    'Curves',
    'Color Correction',
    'Interactive RGB, Red, Green, and Blue spline curves for precision tonal and color grading.',
    [
      P.select('channelMode', 'Curve Channel', 'rgb', [
        { label: 'Master RGB', value: 'rgb' },
        { label: 'Red Channel', value: 'red' },
        { label: 'Green Channel', value: 'green' },
        { label: 'Blue Channel', value: 'blue' },
      ], 'Choose which curve channel to inspect and edit.'),
      P.curves(
        'curvePoints',
        'Interactive Spline Curve',
        JSON.stringify({
          rgb: [[0, 0], [0.25, 0.21], [0.75, 0.81], [1, 1]],
          red: [[0, 0], [0.5, 0.5], [1, 1]],
          green: [[0, 0], [0.5, 0.5], [1, 1]],
          blue: [[0, 0], [0.5, 0.5], [1, 1]],
        }),
        'Click on the graph to add control points, drag points to shape contrast, or right-click to remove.'
      ),
      P.num('shadows', 'Shadows Fine Tune', 0, -50, 50, 1, 'Quick low-end curve offset.', '%'),
      P.num('midtones', 'Midtones Fine Tune', 0, -50, 50, 1, 'Quick center curve lift.', '%'),
      P.num('highlights', 'Highlights Fine Tune', 0, -50, 50, 1, 'Quick high-end curve boost.', '%'),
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
    'Fine-tunes Cyan, Magenta, Yellow, and Black ink balance inside a targeted color range (or isolates a hue).',
    [
      P.select('targetColor', 'Target Color', 'reds', [
        { label: 'Reds', value: 'reds' },
        { label: 'Yellows', value: 'yellows' },
        { label: 'Greens', value: 'greens' },
        { label: 'Cyans', value: 'cyans' },
        { label: 'Blues', value: 'blues' },
        { label: 'Magentas', value: 'magentas' },
        { label: 'Isolate Keep Color', value: 'isolate' },
      ], 'Color family affected by selective CMYK adjustments or isolation.'),
      P.num('cyan', 'Cyan', 0, -100, 100, 1, 'Adjusts Cyan ink level within target hues.', '%'),
      P.num('magenta', 'Magenta', 0, -100, 100, 1, 'Adjusts Magenta ink level within target hues.', '%'),
      P.num('yellow', 'Yellow', 18, -100, 100, 1, 'Adjusts Yellow ink level within target hues.', '%'),
      P.num('black', 'Black', 0, -100, 100, 1, 'Adjusts darkness/black level within target hues.', '%'),
      P.num('tolerance', 'Hue Range', 42, 5, 120, 1, 'Hue matching width around target color.', '°'),
      P.color('keepColor', 'Isolate Hue Color', '#ef4444', 'Used when Target Color is set to Isolate Keep Color.'),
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
    'High-saturation electric neon edge and highlight bloom with optional flicker.',
    [
      P.color('color', 'Color', '#c026d3', 'Electric neon hue.'),
      P.num('radius', 'Glow Size', 24, 2, 70, 1, 'Spread distance.', 'px'),
      P.num('intensity', 'Brightness', 120, 0, 250, 1, 'Neon glow brightness.', '%'),
      P.num('flicker', 'Flicker', 0, 0, 100, 1, 'Simulates subtle animated neon tube flicker.', '%'),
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
      P.num('intensity', 'Intensity', 75, 0, 180, 1, 'Bloom mix.', '%'),
      P.num('threshold', 'Threshold', 180, 60, 255, 1, 'Minimum brightness for bloom.'),
      P.num('radius', 'Spread', 26, 2, 80, 1, 'Halation spread size.', 'px'),
    ],
    ['Cinematic', 'After Effects Style']
  ),
  def(
    'light-rays',
    'Light Rays',
    'Lighting',
    'Volumetric shafts of light radiating outward from bright highlights.',
    [
      P.num('centerX', 'Source Position X', 50, 0, 100, 1, 'Horizontal light origin.', '%'),
      P.num('centerY', 'Source Position Y', 25, 0, 100, 1, 'Vertical light origin.', '%'),
      P.num('length', 'Ray Length', 55, 5, 100, 1, 'How far light beams extend.', '%'),
      P.num('intensity', 'Intensity', 70, 0, 150, 1, 'Ray brightness.', '%'),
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
      P.num('centerX', 'Origin X', 35, 0, 100, 1, 'Light source X.', '%'),
      P.num('centerY', 'Origin Y', 15, 0, 100, 1, 'Light source Y.', '%'),
      P.num('density', 'Density', 65, 10, 100, 1, 'Ray thickness and beam concentration.', '%'),
      P.num('exposure', 'Exposure', 80, 10, 150, 1, 'Brightness exposure of atmospheric rays.', '%'),
      P.num('decay', 'Decay', 65, 10, 100, 1, 'How rapidly beams fade with distance from origin.', '%'),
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
      P.num('posX', 'Position X', 28, 0, 100, 1, 'Horizontal flare position.', '%'),
      P.num('posY', 'Position Y', 25, 0, 100, 1, 'Vertical flare position.', '%'),
      P.num('intensity', 'Brightness', 80, 0, 150, 1, 'Flare brightness.', '%'),
      P.select('flareType', 'Flare Type', 'anamorphic', [
        { label: 'Anamorphic Cinema', value: 'anamorphic' },
        { label: 'Warm Sunburst', value: 'sunburst' },
        { label: 'Optical Rings', value: 'rings' },
      ], 'Optical lens flare style.'),
      P.num('anamorphicStreak', 'Anamorphic Streak', 60, 0, 100, 1, 'Horizontal cinema streak length.', '%'),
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
      P.select('style', 'Style', 'warm-film', [
        { label: 'Warm Film Burn', value: 'warm-film' },
        { label: 'Sunset Sweep', value: 'sunset' },
        { label: 'Prism Split', value: 'prism' },
        { label: 'Corner Glow', value: 'corner' },
      ], 'Visual layout of the analog light leak.'),
      P.num('intensity', 'Opacity', 65, 0, 100, 1, 'Light leak brightness and opacity.', '%'),
      P.num('warmth', 'Warmth', 60, 0, 100, 1, 'Amber/orange warmth saturation.', '%'),
      P.num('animationSpeed', 'Animation Speed', 1.2, 0, 5, 0.1, 'Organic drift velocity over time.', 'x'),
      P.num('position', 'Sweep Position', 30, 0, 100, 1, 'Horizontal placement of burn.', '%'),
      P.color('color', 'Leak Color', '#f97316', 'Warm leak hue.'),
    ],
    ['CapCut Style', 'Retro'],
    true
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
    '3D Effects',
    'Projects a soft directional shadow behind transparent text, shapes, or keyed clips.',
    [
      P.num('opacity', 'Opacity', 75, 0, 100, 1, 'Shadow transparency.', '%'),
      P.num('angle', 'Angle', 135, -180, 180, 1, 'Direction of light cast.', '°'),
      P.num('distance', 'Distance', 18, 0, 100, 1, 'Offset distance from object.', 'px'),
      P.num('blur', 'Softness', 16, 0, 60, 1, 'Shadow edge feather.', 'px'),
      P.color('color', 'Shadow Color', '#000000', 'Color of projected shadow.'),
    ],
    ['After Effects Style', '3D Effects']
  ),
  def(
    'inner-shadow',
    'Inner Shadow',
    '3D Effects',
    'Creates a recessed internal shadow inside layer borders for inset depth.',
    [
      P.num('opacity', 'Opacity', 70, 0, 100, 1, 'Inner shadow visibility.', '%'),
      P.num('angle', 'Angle', 135, -180, 180, 1, 'Direction of inner light source.', '°'),
      P.num('distance', 'Distance', 16, 0, 80, 1, 'Inward offset depth.', 'px'),
      P.num('size', 'Size', 22, 2, 90, 1, 'Feather spread inside edges.', 'px'),
      P.num('choke', 'Choke', 20, 0, 90, 1, 'Hardens inner shadow edge falloff.', '%'),
      P.color('color', 'Shadow Color', '#000000', 'Inner shadow tint color.'),
    ],
    ['After Effects Style', '3D Effects']
  ),

  // ================= H. RETRO & VHS =================
  def(
    'vhs',
    'VHS',
    'VHS',
    'Authentic 1990s VHS tape playback with tracking noise, color bleed, jitter, and tape wear.',
    [
      P.num('trackingNoise', 'Tracking Noise', 45, 0, 100, 1, 'Scrolling analog static bar intensity.', '%'),
      P.num('chromaShift', 'Color Bleed', 8, 0, 30, 1, 'Horizontal analog color lag.', 'px'),
      P.num('jitter', 'Jitter', 35, 0, 100, 1, 'Horizontal line sync wobble.', '%'),
      P.num('intensity', 'Tape Wear', 60, 0, 100, 1, 'Overall VHS magnetic tape degradation.', '%'),
      P.num('scanlines', 'Scanline Strength', 35, 0, 90, 1, 'CRT horizontal line contrast.', '%'),
      P.bool('dateStamp', 'Show Date Stamp', true, 'Overlays classic camcorder OSD timestamp.'),
    ],
    ['CapCut Style', 'Retro'],
    true
  ),
  def(
    'film-burn',
    'Film Burn',
    'Retro',
    'Fiery orange-amber celluloid light burn and dark frame edge vignette.',
    [
      P.num('intensity', 'Intensity', 70, 0, 100, 1, 'Overall burn brightness and flare mix.', '%'),
      P.num('speed', 'Speed', 1.4, 0, 6, 0.1, 'Animated sweep speed of film burn.', 'x'),
      P.color('burnColor', 'Burn Color', '#f97316', 'Dominant amber/red burn hue.'),
      P.num('vignette', 'Vignette', 45, 0, 100, 1, 'Darkened outer border framing the burn.', '%'),
    ],
    ['Retro', 'Film', 'CapCut Style'],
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
      P.num('grainSize', 'Grain Size', 1.5, 1, 5, 0.5, 'Pixel clump size.', 'px'),
      P.num('amount', 'Intensity', 28, 0, 100, 1, 'Grain visibility.', '%'),
      P.num('softness', 'Softness', 35, 0, 100, 1, 'Softens harsh grain edges.', '%'),
      P.bool('monochrome', 'Monochrome', true, 'Grayscale luminance grain vs colored chroma noise.'),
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
    'Crisp horizontal television raster lines with adjustable thickness and screen curvature.',
    [
      P.num('lineThickness', 'Line Thickness', 2, 1, 8, 1, 'Thickness of each dark raster line.', 'px'),
      P.num('spacing', 'Spacing', 4, 2, 16, 1, 'Pixel spacing between scanlines.', 'px'),
      P.num('opacity', 'Opacity', 45, 0, 95, 1, 'Darkness of raster gaps.', '%'),
      P.num('curvature', 'Curvature', 0, 0, 60, 1, 'Simulates curved CRT monitor glass distortion.', '%'),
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
    'noise',
    'Noise',
    'Noise',
    'Adds textured grain or colored sensor noise across the image.',
    [
      P.num('noiseAmount', 'Noise Amount', 26, 0, 100, 1, 'Intensity of noise overlay.', '%'),
      P.num('colorNoise', 'Color Noise', 35, 0, 100, 1, '0% = monochrome luminance grain; 100% = RGB chroma noise.', '%'),
      P.bool('animateNoise', 'Animate Noise', true, 'Regenerates random noise seed every frame.'),
    ],
    ['After Effects Style', 'CapCut Style'],
    true
  ),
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
    'Turns the image into clean rectangular color tiles with adjustable sharpness.',
    [
      P.num('blockWidth', 'Tile Width', 16, 2, 120, 2, 'Tile width in pixels.', 'px'),
      P.num('blockHeight', 'Tile Height', 16, 2, 120, 2, 'Tile height in pixels.', 'px'),
      P.num('sharpness', 'Sharpness', 100, 0, 100, 1, 'Controls crisp tile edges vs soft tile blending.', '%'),
    ],
    ['After Effects Style', 'CapCut Style']
  ),
  def(
    'pixelate',
    'Pixelate',
    'Stylize',
    'Turns areas into square, circle, or diamond retro pixel blocks.',
    [
      P.num('pixelSize', 'Pixel Size', 12, 2, 80, 1, 'Size of pixel blocks.', 'px'),
      P.select('shape', 'Pixel Shape', 'square', [
        { label: 'Square Blocks', value: 'square' },
        { label: 'Circle Dots', value: 'circle' },
        { label: 'Diamond Tiles', value: 'diamond' },
      ], 'Geometric shape used for each quantized pixel cell.'),
    ],
    ['CapCut Style', 'Alight Motion Style']
  ),
  def(
    'halftone',
    'Halftone',
    'Texture',
    'Classic print newspaper dot-matrix screening with screen angle and contrast.',
    [
      P.num('dotSize', 'Dot Size', 8, 4, 28, 1, 'Spacing of halftone dot grid.', 'px'),
      P.num('angle', 'Screen Angle', 45, 0, 90, 1, 'Rotation angle of the halftone dot matrix.', '°'),
      P.num('contrast', 'Contrast', 100, 20, 200, 2, 'Dot density contrast.', '%'),
      P.select('colorMode', 'Color Mode', 'monochrome', [
        { label: 'Monochrome Ink', value: 'monochrome' },
        { label: 'Color Print Dots', value: 'color' },
      ], 'Renders black ink dots on paper or colored halftone dots.'),
      P.bool('color', 'Color CMYK Dots', false, 'Legacy toggle for color halftone dots.'),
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
      P.num('smoothness', 'Smoothness', 0, 0, 100, 1, 'Softens hard posterization boundaries.', '%'),
    ],
    ['After Effects Style', 'Stylize']
  ),
  def(
    'emboss',
    'Emboss',
    'Texture',
    'Creates a 3D raised/stamped surface relief along an adjustable light direction.',
    [
      P.num('direction', 'Direction', 135, -180, 180, 5, 'Angle of directional relief light.', '°'),
      P.num('height', 'Height', 2, 1, 6, 1, 'Kernel bevel distance in pixels.', 'px'),
      P.num('depth', 'Amount', 100, 10, 250, 5, 'Relief depth contrast.', '%'),
      P.num('mix', 'Blend Mix', 85, 0, 100, 1, 'Mix with original color.', '%'),
    ],
    ['After Effects Style']
  ),
  def(
    'edge-detection',
    'Edge Detection',
    'Stylize',
    'Highlights image outlines using Sobel edge gradients.',
    [
      P.num('threshold', 'Threshold', 20, 0, 180, 2, 'Suppresses faint edges below this threshold.'),
      P.num('sensitivity', 'Edge Brightness', 120, 20, 300, 5, 'Multiplier on gradient magnitude.', '%'),
      P.select('colorMode', 'Color Mode', 'grayscale', [
        { label: 'Grayscale Edges', value: 'grayscale' },
        { label: 'Colored Edges', value: 'color' },
        { label: 'Neon Cyan Edges', value: 'neon' },
      ], 'Controls edge line coloring.'),
      P.bool('invert', 'Invert (Sketch)', false, 'Dark lines on white background.'),
    ],
    ['After Effects Style']
  ),
  def(
    'sharpen',
    'Sharpen',
    'Texture',
    'Enhances edge clarity with adjustable amount, radius, and detail threshold.',
    [
      P.num('amount', 'Amount', 45, 0, 150, 1, 'Strength of edge enhancement.', '%'),
      P.num('radius', 'Radius', 1.5, 1, 4, 0.5, 'Neighborhood sampling radius.', 'px'),
      P.num('threshold', 'Threshold', 0, 0, 60, 1, 'Ignores subtle noise below this threshold.'),
    ],
    ['After Effects Style', 'CapCut Style']
  ),
  def(
    'sharpen-details',
    'Sharpen Details',
    'Stylize',
    'Increases micro-contrast, fine surface texture, and edge clarity without harsh halos.',
    [
      P.num('detailStrength', 'Detail Strength', 65, 0, 150, 1, 'Micro-texture enhancement power.', '%'),
      P.num('clarity', 'Clarity', 35, 0, 100, 1, 'Boosts midtone local contrast.', '%'),
      P.num('radius', 'Radius', 2, 1, 6, 0.5, 'Spatial radius of detail extraction.', 'px'),
    ],
    ['After Effects Style', 'Cinematic']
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
    'Applies posterized cel-shading and bold cartoon outlines.',
    [
      P.num('edgeThickness', 'Edge Thickness', 1.5, 1, 4, 0.5, 'Stroke width of ink contours.', 'px'),
      P.num('colorLevels', 'Color Levels', 6, 3, 16, 1, 'Flat cel-shaded color bands.'),
      P.num('edgeStrength', 'Shading & Ink', 75, 0, 100, 1, 'Contrast of cartoon outlines and shading.', '%'),
    ],
    ['CapCut Style', 'Stylize']
  ),
  def(
    'sketch',
    'Sketch',
    'Artistic',
    'Turns the image into a graphite pencil sketch on adjustable paper.',
    [
      P.num('detail', 'Line Detail', 110, 20, 250, 5, 'Line crispness and detail density.', '%'),
      P.num('sensitivity', 'Sensitivity', 100, 20, 250, 5, 'Edge detection threshold gain.', '%'),
      P.num('backgroundBrightness', 'Background Brightness', 96, 40, 100, 1, 'Paper brightness behind pencil strokes.', '%'),
      P.bool('invert', 'Invert (White on Black)', false, 'Draws bright chalk strokes on dark paper.'),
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
    'Creates painted brushstrokes across simplified color regions.',
    [
      P.num('brushSize', 'Brush Size', 4, 2, 10, 1, 'Radius of oil paint brushstrokes.', 'px'),
      P.num('levels', 'Detail Level', 12, 4, 32, 1, 'Quantized pigment steps.'),
      P.num('strokeContrast', 'Stroke Contrast', 60, 0, 100, 1, 'Accentuates impasto brush edge contrast.', '%'),
    ],
    ['Artistic']
  ),
  def(
    'watercolor',
    'Watercolor',
    'Artistic',
    'Softens edges and washes colors with wet pigment spread and dark edge pooling.',
    [
      P.num('bleed', 'Wetness', 55, 0, 100, 1, 'Soft wet watercolor wash blend.', '%'),
      P.num('pigmentSpread', 'Pigment Spread', 4, 1, 8, 1, 'Brush pigment bleed radius.', 'px'),
      P.num('edgeDarkness', 'Edge Darkness', 35, 0, 100, 1, 'Darkens pigment edges along contours.', '%'),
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
    'Converts the image to high-contrast black and white with optional edge smoothness.',
    [
      P.num('cutoff', 'Threshold Level', 128, 1, 254, 1, 'Luminance cutoff point.'),
      P.num('smoothness', 'Smoothness', 0, 0, 80, 1, 'Softens transition around threshold cutoff.', '%'),
    ],
    ['After Effects Style']
  ),
  def(
    'invert',
    'Invert',
    'Stylize',
    'Inverts all or selected color channels.',
    [
      P.select('channels', 'Channels', 'all', [
        { label: 'All RGB Channels', value: 'all' },
        { label: 'Red Only', value: 'red' },
        { label: 'Green Only', value: 'green' },
        { label: 'Blue Only', value: 'blue' },
        { label: 'Luminance Only', value: 'luminance' },
      ], 'Selects which color channels are inverted.'),
      P.num('mix', 'Blend', 100, 0, 100, 1, 'Blend amount of inverted colors.', '%'),
    ],
    ['After Effects Style', 'CapCut Style']
  ),
  def(
    'solarize',
    'Solarize',
    'Stylize',
    'Blends normal and inverted tones above a threshold for Sabattier darkroom contrast.',
    [
      P.num('threshold', 'Threshold', 128, 10, 245, 1, 'Point where tonal curve reverses.'),
      P.num('blend', 'Blend', 100, 0, 100, 1, 'Opacity mix of solarized tone reversal.', '%'),
    ],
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
    'Rotates and positions the clip in 3D perspective space with full X/Y/Z control.',
    [
      P.num('positionX', 'Position X', 0, -400, 400, 4, 'Horizontal 3D position offset.', 'px'),
      P.num('positionY', 'Position Y', 0, -400, 400, 4, 'Vertical 3D position offset.', 'px'),
      P.num('positionZ', 'Position Z', 0, -400, 400, 5, 'Moves layer closer or farther from 3D camera.'),
      P.num('rotateX', 'Rotation X', 0, -180, 180, 1, '3D X-axis pitch angle.', '°'),
      P.num('rotateY', 'Rotation Y', 18, -180, 180, 1, '3D Y-axis yaw angle.', '°'),
      P.num('rotateZ', 'Rotation Z', 0, -180, 180, 1, 'In-plane 3D roll angle.', '°'),
      P.num('scale', 'Scale', 100, 20, 250, 1, '3D layer scale percentage.', '%'),
      P.num('perspective', 'Perspective FOV', 45, 15, 110, 1, 'Camera field of view angle.', '°'),
    ],
    ['After Effects Style', 'Alight Motion Style']
  ),
  def(
    'depth-of-field',
    'Depth of Field',
    '3D Effects',
    'Simulates shallow 3D lens focal plane blur with aperture bokeh highlights.',
    [
      P.num('focusPlane', 'Focus Distance', 50, 0, 100, 1, 'In-focus focal plane position.', '%'),
      P.num('aperture', 'Aperture', 30, 5, 100, 1, 'Width of sharp focal zone; wider = shallower DOF.', '%'),
      P.num('blurAmount', 'Blur Strength', 16, 0, 50, 1, 'Out-of-focus background blur strength.', 'px'),
      P.num('highlightBokeh', 'Highlight Bokeh', 35, 0, 100, 1, 'Specular bokeh glow in blurred areas.', '%'),
    ],
    ['Cinematic', '3D Effects']
  ),
  def(
    'reflection',
    'Reflection',
    '3D Effects',
    'Creates a vertical mirror reflection beneath the clip with gradient fade and blur.',
    [
      P.num('opacity', 'Opacity', 48, 0, 100, 1, 'Brightness opacity of reflected image.', '%'),
      P.num('fadeDistance', 'Fade Distance', 42, 10, 90, 1, 'Vertical height over which reflection fades out.', '%'),
      P.num('reflectionOffset', 'Reflection Offset', 0, -60, 80, 1, 'Vertical gap between bottom edge and reflection.', 'px'),
      P.num('blur', 'Blur', 4, 0, 30, 0.5, 'Softens reflected floor image.', 'px'),
    ],
    ['3D Effects', 'After Effects Style']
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
    'Flashes frame brightness or color rhythmically at a selectable frequency.',
    [
      P.num('rate', 'Frequency', 8, 1, 30, 1, 'Flashes per second.', 'Hz'),
      P.num('intensity', 'Intensity', 65, 0, 100, 1, 'Opacity and brightness of each strobe flash.', '%'),
      P.color('flashColor', 'Flash Color', '#ffffff', 'Color flashed during active strobe pulse.'),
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
    'time-displacement',
    'Time Displacement',
    'Time Effects',
    'Offsets horizontal or radial image bands across progressive time phases for surreal temporal slicing.',
    [
      P.num('maxOffset', 'Time Offset', 35, 0, 100, 1, 'Maximum temporal slice displacement strength across bands.', '%'),
      P.num('bands', 'Slice Frequency', 10, 2, 40, 1, 'Number of horizontal or radial temporal displacement bands.'),
      P.select('pattern', 'Displacement Map', 'horizontal-wave', [
        { label: 'Horizontal Wave', value: 'horizontal-wave' },
        { label: 'Vertical Scan', value: 'vertical-scan' },
        { label: 'Radial Ripple', value: 'radial-ripple' },
      ], 'Pattern controlling how time phase offsets vary across the frame.'),
      P.num('speed', 'Phase Speed', 2.0, 0, 8, 0.1, 'Speed at which temporal bands sweep through time.', 'x'),
    ],
    ['After Effects Style', 'Time Effects'],
    true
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
    '3D Effects',
    'Adds sculpted 3D highlight and shadow edges for tactile embossed depth.',
    [
      P.select('style', 'Style', 'inner-bevel', [
        { label: 'Inner Bevel', value: 'inner-bevel' },
        { label: 'Outer Bevel', value: 'outer-bevel' },
        { label: 'Emboss', value: 'emboss' },
      ], 'Bevel edge placement style.'),
      P.num('depth', 'Depth', 100, 10, 250, 5, 'Bevel relief contrast.', '%'),
      P.num('direction', 'Direction', 135, -180, 180, 5, 'Light angle illuminating the bevel.', '°'),
      P.num('size', 'Size', 12, 2, 45, 1, 'Thickness of edge bevel.', 'px'),
      P.num('softness', 'Softness', 35, 0, 100, 1, 'Feathers bevel highlight and shadow transition.', '%'),
      P.color('highlightColor', 'Highlight Color', '#ffffff', 'Lit edge highlight tint.'),
      P.color('shadowColor', 'Shadow Color', '#000000', 'Shaded edge shadow tint.'),
      P.num('intensity', 'Intensity', 75, 0, 100, 1, 'Overall bevel visibility.', '%'),
    ],
    ['After Effects Style', '3D Effects']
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

  // =========================================================================
  // MASSIVE FREE STUDIO EFFECTS UPDATE (100% FREE - isPremium: false)
  // =========================================================================

  // --- PART A: ADVANCED LIGHT & ENVIRONMENT (FREE) ---
  def(
    'aurora-lights',
    'Aurora Lights',
    'Environment',
    'Creates animated northern-lights color ribbons undulating gently across the upper frame.',
    [
      P.num('intensity', 'Intensity', 68, 0, 150, 1, 'Controls aurora ribbon brightness and opacity.', '%'),
      P.num('speed', 'Flow Speed', 1.1, 0.1, 5, 0.1, 'How quickly the aurora curtains shimmer and drift.', 'x'),
      P.num('curtains', 'Curtain Waves', 4, 2, 8, 1, 'Number of overlapping northern light bands.'),
      P.num('heightPos', 'Vertical Band', 32, 10, 80, 1, 'Vertical placement of aurora sky curtains.', '%'),
      P.color('primaryColor', 'Primary Aurora', '#22d3ee', 'Main emerald/cyan aurora hue.'),
      P.color('secondaryColor', 'Accent Aurora', '#a855f7', 'Secondary violet/magenta aurora shimmer.'),
    ],
    ['Free Studio FX', 'Environment', 'CapCut Style'],
    true,
    false
  ),
  def(
    'underwater-light',
    'Underwater Light',
    'Environment',
    'Simulates refracted ocean caustic light patterns and deep aquatic color cast.',
    [
      P.num('caustics', 'Caustic Intensity', 65, 0, 150, 1, 'Brightness of shimmering underwater light webs.', '%'),
      P.num('scale', 'Wave Scale', 45, 15, 120, 1, 'Size of the caustic interference cells.', 'px'),
      P.num('speed', 'Current Speed', 1.2, 0.1, 5, 0.1, 'Speed of undulating water caustics.', 'x'),
      P.num('depthTint', 'Aquatic Tint', 38, 0, 100, 1, 'Blends cool cyan-blue underwater depth absorption.', '%'),
      P.color('lightColor', 'Caustic Hue', '#38bdf8', 'Color of refracted water sunbeams.'),
    ],
    ['Free Studio FX', 'Environment', 'Lighting'],
    true,
    false
  ),
  def(
    'fireflies',
    'Fireflies',
    'Environment',
    'Scatters warm glowing firefly orbs that drift organically and softly pulse.',
    [
      P.num('count', 'Firefly Count', 28, 4, 90, 1, 'Number of glowing insects drifting across the scene.'),
      P.num('size', 'Glow Size', 10, 3, 28, 1, 'Soft halo radius of each firefly.', 'px'),
      P.num('speed', 'Drift Speed', 1.0, 0.1, 4, 0.1, 'Organic wandering velocity.', 'x'),
      P.num('pulseRate', 'Pulse Rate', 1.8, 0.2, 6, 0.1, 'Frequency of warm bioluminescent blinking.', 'Hz'),
      P.color('color', 'Firefly Glow', '#fde047', 'Warm amber/lime bioluminescence hue.'),
      P.num('opacity', 'Intensity', 85, 10, 100, 1, 'Overall visibility of fireflies.', '%'),
    ],
    ['Free Studio FX', 'Environment', 'Particles'],
    true,
    false
  ),
  def(
    'falling-leaves',
    'Falling Leaves',
    'Environment',
    'Animates tumbling autumn leaves swaying smoothly through wind currents across the clip.',
    [
      P.num('density', 'Leaf Count', 26, 4, 80, 1, 'Total falling leaves in the scene.'),
      P.num('size', 'Leaf Size', 16, 6, 42, 1, 'Average scale of leaves.', 'px'),
      P.num('fallSpeed', 'Fall Speed', 1.0, 0.2, 4, 0.1, 'Downward descent speed.', 'x'),
      P.num('windSway', 'Wind Sway', 42, 0, 120, 1, 'Horizontal flutter & breeze amplitude.', 'px'),
      P.color('leafColorA', 'Leaf Color 1', '#ea580c', 'Primary autumn amber/orange leaf tone.'),
      P.color('leafColorB', 'Leaf Color 2', '#eab308', 'Secondary golden/crimson leaf tone.'),
    ],
    ['Free Studio FX', 'Environment', 'CapCut Style'],
    true,
    false
  ),
  def(
    'snowfall',
    'Snowfall',
    'Environment',
    'Generates layered depth-of-field snowflakes drifting diagonally in winter air.',
    [
      P.num('density', 'Snow Density', 65, 10, 180, 1, 'Amount of foreground and background snowflakes.'),
      P.num('flakeSize', 'Flake Size', 4.5, 1, 14, 0.5, 'Maximum radius of foreground snowflakes.', 'px'),
      P.num('speed', 'Fall Speed', 1.0, 0.2, 4, 0.1, 'Speed at which snow falls.', 'x'),
      P.num('wind', 'Wind Angle', 22, -60, 60, 1, 'Crosswind drift direction and push.', '°'),
      P.num('opacity', 'Opacity', 80, 10, 100, 1, 'Transparency of snowfall layer.', '%'),
    ],
    ['Free Studio FX', 'Environment', 'CapCut Style'],
    true,
    false
  ),
  def(
    'rain-overlay',
    'Rain Overlay',
    'Environment',
    'Renders high-speed diagonal rain streaks with subtle atmospheric mist and highlights.',
    [
      P.num('density', 'Rain Density', 85, 10, 220, 1, 'Number of simultaneous raindrop streaks.'),
      P.num('streakLength', 'Streak Length', 28, 8, 80, 1, 'Motion-streak length of falling droplets.', 'px'),
      P.num('angle', 'Rain Angle', 14, -45, 45, 1, 'Slant angle driven by wind.', '°'),
      P.num('speed', 'Drop Speed', 1.8, 0.4, 5, 0.1, 'Velocity of falling rain.', 'x'),
      P.num('opacity', 'Visibility', 65, 10, 100, 1, 'Brightness of rain streaks.', '%'),
    ],
    ['Free Studio FX', 'Environment', 'Cinematic'],
    true,
    false
  ),
  def(
    'cloud-shadows',
    'Cloud Shadows',
    'Environment',
    'Drifts soft, natural passing cloud shadows over footage for dynamic outdoor lighting.',
    [
      P.num('darkness', 'Shadow Depth', 45, 0, 85, 1, 'How strongly passing clouds darken the frame.', '%'),
      P.num('scale', 'Cloud Scale', 75, 25, 160, 1, 'Size of soft drifting cloud shapes.', '%'),
      P.num('speed', 'Drift Speed', 0.8, 0.1, 4, 0.1, 'How fast cloud shadows glide across the frame.', 'x'),
      P.num('angle', 'Direction', 20, -180, 180, 5, 'Travel direction of overhead clouds.', '°'),
      P.num('softness', 'Edge Contrast', 55, 10, 100, 1, 'Contrast between sunlit openings and cloud shadows.', '%'),
    ],
    ['Free Studio FX', 'Environment', 'Lighting'],
    true,
    false
  ),

  // --- PART B: CREATIVE IMAGE EFFECTS (FREE) ---
  def(
    'double-exposure',
    'Double Exposure',
    'Artistic',
    'Blends the layer with another timeline clip or underlying layers using cinematic film exposure mixing.',
    [
      P.layerSelect('sourceClipId', 'Second Exposure Layer', 'Choose another video, image, or text layer to blend into highlights (leave blank to blend underlying layers).'),
      P.num('mix', 'Exposure Mix', 58, 0, 100, 1, 'Balance between base layer and second exposure.', '%'),
      P.select('blendStyle', 'Exposure Mode', 'screen', [
        { label: 'Screen Film', value: 'screen' },
        { label: 'Lighten Silhouette', value: 'lighten' },
        { label: 'Overlay Contrast', value: 'overlay' },
        { label: 'Soft Dream Blend', value: 'soft-light' },
      ], 'How the two exposures combine optically.'),
      P.num('contrast', 'Contrast Boost', 18, -30, 80, 1, 'Deepens shadows so double-exposure silhouettes pop.', '%'),
      P.num('tintShift', 'Film Fade', 15, 0, 60, 1, 'Adds subtle atmospheric midtone lift.', '%'),
    ],
    ['Free Studio FX', 'Artistic', 'Cinematic'],
    false,
    false
  ),
  def(
    'negative-film',
    'Negative Film',
    'Film',
    'Transforms footage into an authentic color film negative with orange base mask and inverted tonal curve.',
    [
      P.num('intensity', 'Negative Mix', 100, 0, 100, 1, 'Blends between original footage and true negative film.', '%'),
      P.num('orangeBase', 'Orange Film Mask', 65, 0, 100, 1, 'Strength of the classic C-41 amber emulsion base.', '%'),
      P.num('contrast', 'Emulsion Contrast', 15, -40, 60, 1, 'Adjusts density slope of negative tones.', '%'),
      P.bool('cyanHighlights', 'Cool Reversal Tint', true, 'Adds authentic cyan-emerald cast to inverted highlights.'),
    ],
    ['Free Studio FX', 'Film', 'Retro'],
    false,
    false
  ),
  def(
    'color-halation',
    'Color Halation',
    'Film',
    'Adds authentic analog crimson-orange highlight halation glow caused by light scattering off film backing.',
    [
      P.num('threshold', 'Highlight Threshold', 175, 80, 248, 1, 'Luminance threshold above which bright areas emit halation.'),
      P.num('spread', 'Halo Spread', 16, 2, 48, 1, 'Blur diffusion radius of the red-orange halo.', 'px'),
      P.num('intensity', 'Intensity', 75, 0, 180, 1, 'Brightness of the optical halation bleed.', '%'),
      P.color('color', 'Halation Tint', '#ef4444', 'Classic analog red-amber backing scatter hue.'),
    ],
    ['Free Studio FX', 'Film', 'Lighting'],
    false,
    false
  ),
  def(
    'infrared-look',
    'Infrared Look',
    'Stylize',
    'Simulates Aerochrome & infrared false-color photography with luminous foliage and deep dramatic skies.',
    [
      P.select('palette', 'IR Film Palette', 'aerochrome', [
        { label: 'Kodak Aerochrome (Crimson)', value: 'aerochrome' },
        { label: 'B&W 720nm Infrared', value: 'bw-720' },
        { label: 'Ice Cyan IR', value: 'cyan-ir' },
      ], 'False-color infrared channel mapping.'),
      P.num('foliageGlow', 'IR Foliage Boost', 75, 0, 150, 1, 'Brightens green/warm tones via simulated Wood effect.', '%'),
      P.num('skyDarken', 'Sky Polarize', 55, 0, 100, 1, 'Darkens blue sky channels for surreal contrast.', '%'),
      P.num('intensity', 'Mix', 100, 0, 100, 1, 'Overall infrared grade mix.', '%'),
    ],
    ['Free Studio FX', 'Stylize', 'Artistic'],
    false,
    false
  ),
  def(
    'thermal-vision',
    'Thermal Vision',
    'Stylize',
    'Applies scientific FLIR heat-camera false color palettes mapping brightness to thermal heat signatures.',
    [
      P.select('palette', 'Thermal Palette', 'ironbow', [
        { label: 'FLIR Ironbow', value: 'ironbow' },
        { label: 'Rainbow Heat', value: 'rainbow' },
        { label: 'White Hot', value: 'white-hot' },
      ], 'Heat-map color ramp applied to luminance.'),
      P.num('sensitivity', 'Thermal Gain', 120, 50, 220, 1, 'Boosts contrast across subtle temperature differences.', '%'),
      P.num('bias', 'Temp Offset', 0, -50, 50, 1, 'Shifts baseline heat threshold hotter or cooler.'),
      P.bool('hudOverlay', 'Thermal HUD Reticle', false, 'Draws subtle thermal targeting reticle and calibration ticks.'),
    ],
    ['Free Studio FX', 'Stylize', 'CapCut Style'],
    false,
    false
  ),
  def(
    'blueprint',
    'Blueprint',
    'Artistic',
    'Converts imagery into an architectural cyanotype blueprint with crisp glowing technical lines and grid.',
    [
      P.num('edgeStrength', 'Line Sensitivity', 65, 10, 150, 1, 'Controls Sobel drafting line thickness and brightness.', '%'),
      P.num('gridOpacity', 'Drafting Grid', 35, 0, 100, 1, 'Visibility of technical blueprint grid overlay.', '%'),
      P.num('gridSize', 'Grid Spacing', 32, 12, 80, 2, 'Spacing of cyanotype grid squares.', 'px'),
      P.color('paperColor', 'Cyanotype Blue', '#0c4a6e', 'Deep Prussian blueprint background hue.'),
      P.color('inkColor', 'Drafting Line', '#e0f2fe', 'Technical white/cyan ink line color.'),
    ],
    ['Free Studio FX', 'Artistic', 'Stylize'],
    false,
    false
  ),
  def(
    'stained-glass',
    'Stained Glass',
    'Artistic',
    'Fractures the image into Voronoi stained-glass mosaic cells framed by dark lead came borders.',
    [
      P.num('cellSize', 'Cell Size', 26, 10, 72, 2, 'Average diameter of stained-glass facets.', 'px'),
      P.num('borderWidth', 'Lead Border', 2.2, 0.5, 6, 0.2, 'Thickness of dark grout lines between glass shards.', 'px'),
      P.num('refraction', 'Glass Sheen', 35, 0, 100, 1, 'Specular jewel bevel highlight inside each shard.', '%'),
      P.color('borderColor', 'Lead Color', '#09090b', 'Grout/lead frame color.'),
      P.num('seed', 'Shard Seed', 14, 1, 99, 1, 'Randomizes glass mosaic geometry.'),
    ],
    ['Free Studio FX', 'Artistic', 'After Effects Style'],
    false,
    false
  ),

  // --- PART C: PARTICLES (FREE) ---
  def(
    'particle-explosion',
    'Particle Explosion',
    'Particles',
    'Detonates an energetic radial particle shockwave burst with gravity drag and glowing embers.',
    [
      P.num('count', 'Burst Count', 70, 15, 180, 1, 'Number of particles ejected from center.'),
      P.num('spread', 'Expansion Radius', 85, 20, 160, 1, 'Maximum radial blast distance.', '%'),
      P.num('gravity', 'Gravity Pull', 35, -40, 120, 1, 'Downward pull bending particle trajectories.', '%'),
      P.num('speed', 'Cycle Speed', 1.2, 0.2, 4, 0.1, 'Speed of burst loop.', 'x'),
      P.color('colorA', 'Core Ember', '#fef08a', 'Hot explosion center color.'),
      P.color('colorB', 'Outer Spark', '#f97316', 'Cooling outer spark hue.'),
    ],
    ['Free Studio FX', 'Particles', 'Alight Motion Style'],
    true,
    false
  ),
  def(
    'particle-trails',
    'Particle Trails',
    'Particles',
    'Sweeps luminous multi-segment particle ribbons smoothly through curving vector paths.',
    [
      P.num('ribbons', 'Trail Streams', 18, 4, 45, 1, 'Number of active glowing particle streams.'),
      P.num('trailLength', 'Tail Length', 14, 4, 30, 1, 'Number of decaying tail segments per particle.'),
      P.num('speed', 'Stream Speed', 1.4, 0.2, 4, 0.1, 'Travel velocity along sine paths.', 'x'),
      P.num('size', 'Head Size', 4.5, 1.5, 14, 0.5, 'Radius of leading luminous orb.', 'px'),
      P.color('color', 'Trail Color', '#38bdf8', 'Primary neon stream color.'),
    ],
    ['Free Studio FX', 'Particles', 'After Effects Style'],
    true,
    false
  ),
  def(
    'energy-orbs',
    'Energy Orbs',
    'Particles',
    'Orbits glowing plasma energy spheres with pulsing coronas and dynamic audio/beat reaction.',
    [
      P.num('orbs', 'Orb Count', 8, 2, 24, 1, 'Number of plasma energy spheres.'),
      P.num('radius', 'Orbital Radius', 36, 10, 75, 1, 'Average distance from center.', '%'),
      P.num('orbSize', 'Orb Glow Size', 18, 6, 48, 1, 'Diameter of each glowing sphere.', 'px'),
      P.num('speed', 'Orbit Speed', 1.2, 0.1, 5, 0.1, 'Angular orbit speed.', 'x'),
      P.color('colorA', 'Inner Plasma', '#a855f7', 'Primary orb aura hue.'),
      P.color('colorB', 'Secondary Aura', '#22d3ee', 'Alternating plasma hue.'),
    ],
    ['Free Studio FX', 'Particles', 'Alight Motion Style'],
    true,
    false
  ),
  def(
    'electric-arcs',
    'Electric Arcs',
    'Particles',
    'Discharges jagged branching lightning bolts with high-voltage core glow and realistic flicker.',
    [
      P.num('bolts', 'Arc Bolts', 4, 1, 12, 1, 'Number of simultaneous lightning arcs.'),
      P.num('jaggedness', 'Branch Chaos', 45, 10, 100, 1, 'Amplitude of zigzag electrical forks.', '%'),
      P.num('thickness', 'Bolt Width', 2.4, 0.8, 8, 0.2, 'Core plasma arc stroke width.', 'px'),
      P.num('flickerRate', 'Strike Rate', 18, 4, 45, 1, 'Lightning re-strike frequency.', 'Hz'),
      P.color('color', 'Arc Color', '#60a5fa', 'Electrical glow tint.'),
    ],
    ['Free Studio FX', 'Particles', 'Glitch'],
    true,
    false
  ),
  def(
    'magic-dust',
    'Magic Dust',
    'Particles',
    'Sprinkles twinkling 4-point star sparkles and shimmering fairy dust drifting softly across the clip.',
    [
      P.num('count', 'Sparkle Count', 45, 10, 140, 1, 'Number of twinkling dust & star motes.'),
      P.num('size', 'Sparkle Size', 8, 3, 22, 1, 'Maximum size of 4-point star glints.', 'px'),
      P.num('twinkleSpeed', 'Twinkle Rate', 2.4, 0.4, 6, 0.1, 'Speed of star shimmer pulsing.', 'x'),
      P.num('drift', 'Upward Float', 1.0, 0.1, 4, 0.1, 'Gentle upward fairy-dust drift velocity.', 'x'),
      P.color('color', 'Dust Hue', '#f5d0fe', 'Primary enchanted sparkle tint.'),
    ],
    ['Free Studio FX', 'Particles', 'CapCut Style'],
    true,
    false
  ),
  def(
    'bubble-field',
    'Bubble Field',
    'Particles',
    'Rises translucent soap and water bubbles with specular rim highlights and subtle wobble.',
    [
      P.num('count', 'Bubble Count', 24, 5, 75, 1, 'Number of rising bubbles.'),
      P.num('maxSize', 'Max Diameter', 34, 10, 80, 1, 'Largest bubble radius.', 'px'),
      P.num('speed', 'Rise Speed', 1.1, 0.2, 4, 0.1, 'Buoyancy rise speed.', 'x'),
      P.num('opacity', 'Opacity', 72, 15, 100, 1, 'Visibility of soap bubble rims & highlights.', '%'),
      P.color('tint', 'Iridescent Tint', '#7dd3fc', 'Bubble sheen highlight hue.'),
    ],
    ['Free Studio FX', 'Particles', 'Environment'],
    true,
    false
  ),
  def(
    'smoke-trails',
    'Smoke Trails',
    'Particles',
    'Billows layered curling smoke plumes drifting softly upward with noise turbulence.',
    [
      P.num('density', 'Plume Density', 32, 8, 80, 1, 'Number of soft billowing smoke puffs.'),
      P.num('spread', 'Turbulence Curl', 45, 5, 100, 1, 'Lateral swirl & curl spread.', '%'),
      P.num('speed', 'Rise Speed', 0.9, 0.2, 3.5, 0.1, 'Plume rise velocity.', 'x'),
      P.num('opacity', 'Smoke Opacity', 48, 10, 90, 1, 'Atmospheric thickness of smoke.', '%'),
      P.color('color', 'Smoke Color', '#cbd5e1', 'Tint of curling smoke clouds.'),
    ],
    ['Free Studio FX', 'Particles', 'Cinematic'],
    true,
    false
  ),
  def(
    'star-field',
    'Star Field',
    'Particles',
    'Flies through a 3D parallax deep-space starfield with adjustable warp speed streaks.',
    [
      P.num('stars', 'Star Count', 120, 25, 320, 5, 'Number of stars in 3D space.'),
      P.num('warpSpeed', 'Warp Speed', 1.4, 0.1, 6, 0.1, 'Forward Z-axis travel speed.', 'x'),
      P.num('streakLength', 'Warp Streaks', 35, 0, 100, 1, 'Stretches fast stars into hyperspace streaks.', '%'),
      P.num('centerX', 'Vanishing X', 50, 0, 100, 1, 'Horizontal flight focal point.', '%'),
      P.num('centerY', 'Vanishing Y', 50, 0, 100, 1, 'Vertical flight focal point.', '%'),
      P.color('starColor', 'Star Tint', '#e0f2fe', 'Primary starfield hue.'),
    ],
    ['Free Studio FX', 'Particles', '3D Effects'],
    true,
    false
  ),

  // --- PART D: CREATIVE MOTION EFFECTS (FREE) ---
  def(
    'orbit-motion',
    'Orbit Motion',
    'Motion',
    'Moves the layer smoothly along a customizable circular or elliptical orbital path.',
    [
      P.num('radiusX', 'Horizontal Radius', 90, 0, 420, 2, 'Horizontal orbit width in pixels.', 'px'),
      P.num('radiusY', 'Vertical Radius', 55, 0, 360, 2, 'Vertical orbit height in pixels.', 'px'),
      P.num('speed', 'Orbit Speed', 0.8, -4, 4, 0.05, 'Cycles per second around the center.', 'Hz'),
      P.num('phase', 'Start Angle', 0, 0, 360, 5, 'Initial orbital phase angle.', '°'),
      P.bool('autoBank', 'Auto Rotate Tangent', false, 'Tilts layer gently along its orbital tangent.'),
    ],
    ['Free Studio FX', 'Motion', 'Alight Motion Style'],
    true,
    false
  ),
  def(
    'spiral-motion',
    'Spiral Motion',
    'Motion',
    'Animates an expanding or inward-contracting spiral trajectory with optional spin.',
    [
      P.num('maxRadius', 'Max Spiral Radius', 160, 10, 500, 4, 'Outer spiral radius.', 'px'),
      P.num('turns', 'Spiral Turns', 2.5, 0.5, 8, 0.25, 'Full revolutions across clip duration.'),
      P.select('direction', 'Direction', 'inward', [
        { label: 'Spiral Inward to Center', value: 'inward' },
        { label: 'Spiral Outward', value: 'outward' },
      ], 'Whether the layer spirals in or out over time.'),
      P.num('spinMatch', 'Follow Rotation', 35, -180, 180, 5, 'Additional rotation along spiral progress.', '°'),
    ],
    ['Free Studio FX', 'Motion', 'Alight Motion Style'],
    true,
    false
  ),
  def(
    'follow-path',
    'Follow Path',
    'Motion',
    'Guides the layer along smooth geometric curves (Figure-8, Bezier Arc, Loop, or Diamond).',
    [
      P.select('pathShape', 'Path Curve', 'figure8', [
        { label: 'Infinity Figure-8', value: 'figure8' },
        { label: 'Smooth Arc Sweep', value: 'arc' },
        { label: 'Infinity Loop', value: 'loop' },
        { label: 'Diamond Circuit', value: 'diamond' },
      ], 'Parametric motion curve shape.'),
      P.num('widthAmt', 'Path Width', 140, 10, 500, 5, 'Horizontal travel span.', 'px'),
      P.num('heightAmt', 'Path Height', 80, 10, 360, 5, 'Vertical travel span.', 'px'),
      P.num('speed', 'Cycle Speed', 0.6, 0.1, 4, 0.05, 'Rate along the path curve.', 'Hz'),
      P.bool('orientToPath', 'Orient to Path', false, 'Automatically rotates layer to face direction of travel.'),
    ],
    ['Free Studio FX', 'Motion', 'After Effects Style'],
    true,
    false
  ),
  def(
    'morph-shape',
    'Morph Shape',
    'Motion',
    'Morphs the layer contour smoothly between organic rounded blobs, diamonds, and squashed aspect curves.',
    [
      P.num('morphAmount', 'Morph Intensity', 48, 0, 100, 1, 'Controls organic edge & squash-stretch deformation.', '%'),
      P.num('speed', 'Morph Speed', 1.4, 0.1, 5, 0.1, 'Speed of continuous contour morphing.', 'x'),
      P.select('targetShape', 'Contour Bias', 'pill-circle', [
        { label: 'Organic Blob', value: 'blob' },
        { label: 'Circle / Pill Morph', value: 'pill-circle' },
        { label: 'Squircle / Diamond', value: 'squircle' },
      ], 'Target morphological silhouette shape.'),
    ],
    ['Free Studio FX', 'Motion', 'Distortion'],
    true,
    false
  ),
  def(
    'perspective-zoom',
    'Perspective Zoom',
    'Motion',
    'Applies exponential optical dolly zoom scaling that accelerates smoothly into focal depth.',
    [
      P.num('startZoom', 'Start Scale', 85, 30, 220, 1, 'Starting zoom percentage.', '%'),
      P.num('endZoom', 'End Scale', 155, 30, 300, 1, 'Ending zoom percentage.', '%'),
      P.num('curve', 'Exponential Curve', 2.2, 1, 4.5, 0.1, 'Non-linear perspective acceleration exponent.'),
      P.num('subtleTilt', 'Horizon Tilt', 3, -25, 25, 0.5, 'Optional dramatic dutch tilt across the push-in.', '°'),
    ],
    ['Free Studio FX', 'Motion', 'CapCut Style'],
    true,
    false
  ),
  def(
    'wave-motion',
    'Wave Motion',
    'Motion',
    'Floats the layer effortlessly on smooth compound harmonic sine waves along X, Y, and tilt.',
    [
      P.num('ampX', 'Horizontal Wave', 32, 0, 180, 1, 'Left-right sine drift amplitude.', 'px'),
      P.num('ampY', 'Vertical Float', 24, 0, 180, 1, 'Up-down bobbing amplitude.', 'px'),
      P.num('tilt', 'Rocking Tilt', 4.5, 0, 35, 0.5, 'Gentle rotational rocking angle.', '°'),
      P.num('frequency', 'Wave Speed', 0.9, 0.1, 5, 0.05, 'Harmonic oscillation frequency.', 'Hz'),
    ],
    ['Free Studio FX', 'Motion', 'Alight Motion Style'],
    true,
    false
  ),
  def(
    'spring-motion',
    'Spring Motion',
    'Motion',
    'Animates with damped harmonic spring overshoot physics for snappy, tactile motion graphics.',
    [
      P.num('stiffness', 'Spring Stiffness', 14, 3, 35, 0.5, 'Higher stiffness snaps faster and oscillates quicker.'),
      P.num('damping', 'Damping', 3.8, 0.8, 12, 0.2, 'Higher damping settles the bounce sooner.'),
      P.num('entryScale', 'Scale Pop', 38, -80, 120, 2, 'Initial scale spring excursion.', '%'),
      P.num('entryY', 'Drop Offset', 110, -320, 320, 5, 'Vertical spring drop displacement.', 'px'),
      P.num('repeatSec', 'Loop Interval', 0, 0, 4, 0.25, 'Re-triggers spring every N seconds (0 = once on entry).', 's'),
    ],
    ['Free Studio FX', 'Motion', 'After Effects Style'],
    true,
    false
  ),
  def(
    'follow-object',
    'Follow Object',
    'Motion',
    'Links this layer’s position smoothly to follow another timeline clip or tracked motion point.',
    [
      P.layerSelect('targetClipId', 'Target Clip to Follow', 'Select the timeline video/image/shape layer whose movement or tracking path this clip follows.'),
      P.num('followStrength', 'Follow Strength', 100, 0, 150, 1, 'Multiplier applied to target offset movement.', '%'),
      P.num('offsetX', 'Offset X', 0, -400, 400, 2, 'Persistent horizontal offset relative to target.', 'px'),
      P.num('offsetY', 'Offset Y', -60, -400, 400, 2, 'Persistent vertical offset relative to target.', 'px'),
      P.bool('matchScale', 'Follow Scale', false, 'Also inherits the target clip animated scale changes.'),
    ],
    ['Free Studio FX', 'Motion', 'After Effects Style'],
    true,
    false
  ),

  // --- PART E: TEXT & GRAPHICS (FREE) ---
  def(
    'text-outline-animation',
    'Text Outline Animation',
    'Text & Graphics',
    'Animates a glowing neon contour trace and dash sweep around text glyphs or transparent shape edges.',
    [
      P.num('thickness', 'Outline Width', 3, 1, 14, 0.5, 'Thickness of animated contour line.', 'px'),
      P.num('speed', 'Trace Speed', 1.5, 0.2, 5, 0.1, 'Speed of contour light sweep.', 'x'),
      P.num('glow', 'Neon Glow', 65, 0, 100, 1, 'Outer neon bloom strength around outline.', '%'),
      P.color('colorA', 'Trace Color 1', '#a855f7', 'Primary animated outline hue.'),
      P.color('colorB', 'Trace Color 2', '#38bdf8', 'Accent gradient trace hue.'),
    ],
    ['Free Studio FX', 'Text & Graphics', 'Outline'],
    true,
    false
  ),
  def(
    'animated-gradient-text',
    'Animated Gradient Overlay',
    'Text & Graphics',
    'Flows a multi-stop iridescent color gradient continuously across opaque text letters or graphics.',
    [
      P.color('color1', 'Gradient Stop 1', '#f43f5e', 'First flowing gradient stop.'),
      P.color('color2', 'Gradient Stop 2', '#a855f7', 'Middle gradient stop.'),
      P.color('color3', 'Gradient Stop 3', '#38bdf8', 'Final gradient stop.'),
      P.num('angle', 'Flow Angle', 35, -180, 180, 5, 'Direction of the animated gradient sweep.', '°'),
      P.num('speed', 'Flow Speed', 1.4, 0.1, 5, 0.1, 'Speed of color shift.', 'x'),
      P.num('opacity', 'Mix', 88, 0, 100, 1, 'Blend opacity of gradient over layer.', '%'),
    ],
    ['Free Studio FX', 'Text & Graphics', 'CapCut Style'],
    true,
    false
  ),
  def(
    '3d-extruded-text',
    '3D Extruded Depth',
    'Text & Graphics',
    'Extrudes solid 3D layered depth walls behind text, logos, or transparent PNG graphics.',
    [
      P.num('depth', 'Extrusion Depth', 18, 2, 48, 1, 'Number of 3D extruded depth slices.', 'px'),
      P.num('angle', 'Extrude Angle', 135, -180, 180, 5, '3D projection direction angle.', '°'),
      P.color('extrudeColor', 'Side Wall Color', '#4c1d95', 'Shaded color of the 3D extruded bevel walls.'),
      P.color('highlightTint', 'Rim Tint', '#a855f7', 'Front edge accent along extrusion.'),
      P.num('shadowShade', 'Depth Shading', 70, 0, 100, 1, 'Darkens deeper extrusion layers for realistic 3D relief.', '%'),
    ],
    ['Free Studio FX', 'Text & Graphics', '3D Effects'],
    false,
    false
  ),
  def(
    'shape-morph-typography',
    'Shape & Type Elastic Morph',
    'Text & Graphics',
    'Applies liquid rubbery squash, stretch, and rhythmic harmonic ripple to typography and graphic shapes.',
    [
      P.num('stretch', 'Elastic Stretch', 22, 0, 65, 1, 'Amplitude of rubbery squash-and-stretch oscillation.', '%'),
      P.num('ripple', 'Liquid Wave', 14, 0, 45, 1, 'Organic wave displacement along edges.', 'px'),
      P.num('speed', 'Morph Rate', 2.0, 0.2, 6, 0.1, 'Speed of elastic typography morphing.', 'x'),
    ],
    ['Free Studio FX', 'Text & Graphics', 'Alight Motion Style'],
    true,
    false
  ),
  def(
    'animated-border',
    'Animated Border',
    'Text & Graphics',
    'Draws a chasing neon/gradient frame border or animated HUD corner brackets around the layer.',
    [
      P.select('style', 'Border Style', 'neon-chase', [
        { label: 'Chasing Gradient Frame', value: 'neon-chase' },
        { label: 'HUD Corner Brackets', value: 'brackets' },
        { label: 'Dashed Pulse Frame', value: 'dashed' },
      ], 'Visual frame border geometry.'),
      P.num('thickness', 'Stroke Width', 6, 1, 24, 1, 'Frame border width.', 'px'),
      P.num('inset', 'Padding Inset', 12, 0, 80, 2, 'Distance inward from canvas edges.', 'px'),
      P.num('radius', 'Corner Radius', 16, 0, 120, 2, 'Border corner rounding.', 'px'),
      P.num('speed', 'Chase Speed', 1.6, 0.2, 5, 0.1, 'Animation speed along perimeter.', 'x'),
      P.color('colorA', 'Color 1', '#8b5cf6', 'Primary border hue.'),
      P.color('colorB', 'Color 2', '#38bdf8', 'Secondary chasing gradient hue.'),
    ],
    ['Free Studio FX', 'Text & Graphics', 'Outline'],
    true,
    false
  ),

  // --- PART F: COMPOSITING EFFECTS (FREE) ---
  def(
    'luma-matte',
    'Luma Matte',
    'Compositing',
    'Uses luminance from a chosen source clip (or procedural gradient) to drive this layer’s transparency matte.',
    [
      P.layerSelect('matteClipId', 'Matte Source Layer', 'Pick a layer whose brightness acts as transparency mask (blank uses procedural gradient matte).'),
      P.num('threshold', 'Matte Black Point', 15, 0, 90, 1, 'Brightness cutoff becoming fully transparent.', '%'),
      P.num('contrast', 'Matte Contrast', 135, 50, 260, 5, 'Sharpness between opaque and transparent regions.', '%'),
      P.bool('invert', 'Invert Luma Matte', false, 'Swaps bright opaque areas with dark transparent areas.'),
    ],
    ['Free Studio FX', 'Compositing', 'Masking'],
    false,
    false
  ),
  def(
    'alpha-matte',
    'Alpha Matte',
    'Compositing',
    'Clips this layer strictly inside another clip’s alpha silhouette (or centered procedural spotlight).',
    [
      P.layerSelect('matteClipId', 'Matte Alpha Layer', 'Pick a text, shape, sticker, or keyed clip whose alpha defines visibility.'),
      P.num('feather', 'Matte Feather', 4, 0, 40, 1, 'Softens matte alpha boundaries.', 'px'),
      P.bool('invert', 'Invert Alpha Matte', false, 'Turns matte into an alpha cutout hole.'),
    ],
    ['Free Studio FX', 'Compositing', 'Masking'],
    false,
    false
  ),
  def(
    'edge-wrap',
    'Edge Wrap (Light Wrap)',
    'Compositing',
    'Samples bright colors from layers underneath and wraps them gently around foreground alpha edges for seamless compositing.',
    [
      P.num('wrapWidth', 'Wrap Distance', 14, 2, 48, 1, 'How far background light bleeds inward over foreground edges.', 'px'),
      P.num('intensity', 'Wrap Intensity', 70, 0, 150, 1, 'Strength of composited background edge illumination.', '%'),
      P.num('threshold', 'Bg Light Threshold', 25, 0, 85, 1, 'Minimum background brightness wrapped around edges.', '%'),
    ],
    ['Free Studio FX', 'Compositing', 'After Effects Style'],
    false,
    false
  ),
  def(
    'layer-echo',
    'Layer Echo',
    'Compositing',
    'Creates temporal motion-history echo copies trailing behind the layer over time with stepped decay and tint.',
    [
      P.num('echoCount', 'Echo Steps', 5, 1, 10, 1, 'Number of temporal ghost echo frames.'),
      P.num('delaySec', 'Time Step', 0.08, 0.02, 0.35, 0.01, 'Time delay between consecutive echo copies.', 's'),
      P.num('decay', 'Fade Decay', 68, 20, 95, 1, 'Opacity retention per older echo frame.', '%'),
      P.num('scaleStep', 'Zoom Trail', -3, -15, 15, 0.5, 'Scale offset per older echo frame.', '%'),
      P.color('tint', 'Echo Tint', '#a855f7', 'Color tint blended onto trailing echoes.'),
    ],
    ['Free Studio FX', 'Compositing', 'Time Effects'],
    true,
    false
  ),
  def(
    'alpha-glow',
    'Alpha Glow',
    'Compositing',
    'Extracts the exact alpha silhouette of text, overlays, or keyed subjects to emit crisp outer or inner neon glow.',
    [
      P.num('radius', 'Glow Radius', 18, 2, 60, 1, 'Spread distance of alpha silhouette glow.', 'px'),
      P.num('intensity', 'Intensity', 85, 0, 200, 1, 'Brightness of alpha-driven glow.', '%'),
      P.color('color', 'Glow Color', '#c084fc', 'Alpha halo color.'),
      P.bool('innerGlow', 'Inner Edge Mode', false, 'Focuses glow inward from transparent boundaries.'),
    ],
    ['Free Studio FX', 'Compositing', 'Glow'],
    false,
    false
  ),
  def(
    'layer-projection',
    'Layer Projection',
    'Compositing',
    'Projects the layer onto an angled spotlight plane with realistic horizon foreshortening and ground cast.',
    [
      P.num('tiltAngle', 'Plane Tilt', 34, -65, 65, 1, 'Forward/backward projective plane slant angle.', '°'),
      P.num('skew', 'Perspective Pan', 14, -50, 50, 1, 'Horizontal vanishing perspective slant.', '°'),
      P.num('spotlight', 'Spotlight Vignette', 45, 0, 100, 1, 'Adds dramatic projector beam falloff.', '%'),
      P.num('distanceGlow', 'Floor Reflection', 30, 0, 100, 1, 'Subtle bottom plane cast bounce.', '%'),
    ],
    ['Free Studio FX', 'Compositing', '3D Effects'],
    false,
    false
  ),

  // ================= COMPLETE FREE EFFECTS LIBRARY (3B-3K) =================
  // 3B. BLUR
  def('smart-blur', 'Smart Blur', 'BLUR', 'Smooths flat surfaces while preserving sharp edges using threshold-gated convolution.', [
    P.num('radius', 'Blur Radius', 5, 1, 14, 1, 'Spatial radius of smart edge-preserving smoothing.', 'px'),
    P.num('threshold', 'Edge Threshold', 28, 5, 90, 1, 'Maximum tonal difference averaged together.'),
  ], ['After Effects Style']),
  def('channel-blur', 'Channel Blur', 'BLUR', 'Independently blurs red, green, blue, or alpha channels for chromatic softening.', [
    P.select('channel', 'Channel', 'red', [
      { label: 'Red Channel', value: 'red' },
      { label: 'Green Channel', value: 'green' },
      { label: 'Blue Channel', value: 'blue' },
      { label: 'Alpha Channel', value: 'alpha' },
      { label: 'All Channels', value: 'all' },
    ], 'Select which RGBA channel receives blur.'),
    P.num('radius', 'Blur Radius', 12, 0, 60, 1, 'Channel blur spread radius.', 'px'),
  ], ['After Effects Style']),
  def('depth-blur', 'Depth Blur', 'BLUR', 'Applies vertical camera depth falloff away from an adjustable focal plane.', [
    P.num('radius', 'Blur Radius', 18, 0, 60, 1, 'Out-of-focus blur intensity.', 'px'),
    P.num('focalPlane', 'Focal Plane Y', 50, 0, 100, 1, 'Vertical height kept in crisp focus.', '%'),
    P.num('intensity', 'Mix', 85, 0, 100, 1, 'Strength of depth blur blending.', '%'),
  ], ['CapCut Style']),
  def('compound-blur', 'Compound Blur', 'BLUR', 'Modulates blur strength pixel-by-pixel using frame luminance weights.', [
    P.num('radius', 'Max Blur', 16, 0, 60, 1, 'Peak blur radius applied to bright or dark areas.', 'px'),
    P.num('intensity', 'Intensity', 80, 0, 100, 1, 'Blur weight multiplier.', '%'),
    P.bool('invertMap', 'Invert Luminance Map', false, 'Blur bright areas instead of shadows.'),
  ], ['After Effects Style']),
  def('vector-blur', 'Vector Blur', 'BLUR', 'Generates directional motion streaks aligned to an arbitrary vector angle.', [
    P.num('length', 'Vector Length', 20, 0, 80, 1, 'Directional blur trail length.', 'px'),
    P.num('angle', 'Vector Angle', 35, -180, 180, 1, 'Orientation of directional streaks.', '°'),
  ], ['Alight Motion Style']),
  def('micro-blur', 'Micro Blur', 'BLUR', 'Ultra-subtle anti-aliasing blur that softens harsh digital sharpness.', [
    P.num('radius', 'Micro Radius', 2.2, 0.3, 6, 0.1, 'Subtle optical softness.', 'px'),
  ], ['Free Studio FX']),
  def('glow-blur', 'Glow Blur', 'BLUR', 'Combines optical softening with luminous additive screen glow.', [
    P.num('radius', 'Glow Blur Radius', 18, 2, 60, 1, 'Halo diffusion radius.', 'px'),
    P.num('intensity', 'Luminance Mix', 70, 0, 100, 1, 'Screen blend strength.', '%'),
  ], ['CapCut Style']),
  def('cross-blur', 'Cross Blur', 'BLUR', 'Applies simultaneous horizontal and vertical streak trails for anamorphic bloom.', [
    P.num('length', 'Streak Length', 16, 0, 60, 1, 'Horizontal + vertical streak reach.', 'px'),
  ], ['After Effects Style']),
  def('trail-blur', 'Trail Blur', 'BLUR', 'Smears directional trailing copies behind the current motion vector.', [
    P.num('length', 'Trail Distance', 24, 0, 80, 1, 'Trailing smear distance.', 'px'),
    P.num('angle', 'Direction', 180, -180, 180, 1, 'Direction of trailing decay.', '°'),
  ], ['Alight Motion Style']),
  def('iris-blur', 'Iris Blur', 'BLUR', 'Keeps a circular subject sharp while smoothly defocusing outer surroundings.', [
    P.num('centerX', 'Focus X', 50, 0, 100, 1, 'Horizontal center of iris.', '%'),
    P.num('centerY', 'Focus Y', 50, 0, 100, 1, 'Vertical center of iris.', '%'),
    P.num('focusRadius', 'Clear Radius', 32, 5, 80, 1, 'Sharp circular focal region size.', '%'),
    P.num('radius', 'Outer Blur', 20, 1, 60, 1, 'Defocus radius outside the iris.', 'px'),
  ], ['CapCut Style']),
  def('hexagonal-blur', 'Hexagonal Blur', 'BLUR', 'Mimics 6-blade vintage cinema lens aperture bokeh facets.', [
    P.num('radius', 'Aperture Radius', 8, 1, 30, 0.5, 'Hexagonal sampling ring radius.', 'px'),
  ], ['After Effects Style']),
  def('soft-focus-blur', 'Soft Focus Blur', 'BLUR', 'Overlays dreamy diffused optics over crisp detail like Pro-Mist glass.', [
    P.num('radius', 'Diffusion', 16, 1, 50, 1, 'Soft optical bloom radius.', 'px'),
    P.num('intensity', 'Mix', 65, 0, 100, 1, 'Diffusion blend amount.', '%'),
  ], ['Cinematic']),

  // 3C. DISTORTION
  def('polar-coordinates', 'Polar Coordinates', 'DISTORTION', 'Converts rectangular pixel coordinates into radial polar rings or vice versa.', [
    P.select('mode', 'Conversion', 'rect-to-polar', [
      { label: 'Rect to Polar', value: 'rect-to-polar' },
      { label: 'Polar to Rect', value: 'polar-to-rect' },
    ], 'Coordinate projection direction.'),
    P.num('amount', 'Interpolation', 85, 0, 100, 1, 'Blend between cartesian and polar coordinates.', '%'),
  ], ['After Effects Style']),
  def('bezier-warp', 'Bezier Warp', 'DISTORTION', 'Bends frame boundaries smoothly along curved Bezier arcs.', [
    P.num('bend', 'Curve Bend', 35, -100, 100, 1, 'Curvature amount applied across image edges.', '%'),
  ], ['After Effects Style']),
  def('optics-compensation', 'Optics Compensation', 'DISTORTION', 'Adds or corrects wide-angle lens barrel distortion across FOV.', [
    P.num('fov', 'Field of View', 65, 0, 150, 1, 'Optical barrel or pincushion strength.', '%'),
    P.bool('reverse', 'Reverse Lens Distortion', false, 'Switches between pincushion and barrel optics.'),
  ], ['After Effects Style']),

  // 3D. LIGHTING
  def('glare', 'Glare', 'LIGHTING', 'Extracts high-luminance highlights and scatters crisp optical glare.', [
    P.num('intensity', 'Glare Intensity', 75, 0, 100, 1, 'Optical highlight scatter mix.', '%'),
  ], ['Cinematic']),
  def('anamorphic-flare', 'Anamorphic Flare', 'LIGHTING', 'Projects classic horizontal sci-fi cinema lens streak flares.', [
    P.num('centerX', 'Source X', 50, 0, 100, 1, 'Horizontal flare position.', '%'),
    P.num('centerY', 'Source Y', 38, 0, 100, 1, 'Vertical flare position.', '%'),
    P.num('width', 'Streak Span', 90, 20, 150, 1, 'Horizontal streak reach.', '%'),
    P.num('intensity', 'Brightness', 80, 0, 100, 1, 'Flare opacity.', '%'),
    P.color('color', 'Streak Tint', '#60a5fa', 'Anamorphic lens coating color.'),
  ], ['Cinematic']),
  def('fog-glow', 'Fog Glow', 'LIGHTING', 'Envelops bright surfaces in dense atmospheric haze diffusion.', [
    P.num('intensity', 'Haze Glow', 70, 0, 100, 1, 'Fog diffusion opacity.', '%'),
  ], ['Lighting']),
  def('atmosphere-light', 'Atmosphere Light', 'LIGHTING', 'Casts warm overhead atmospheric ambient wash across the frame.', [
    P.num('intensity', 'Wash Intensity', 65, 0, 100, 1, 'Ambient light mix.', '%'),
    P.color('color', 'Ambient Tint', '#fde68a', 'Atmospheric glow color.'),
  ], ['Lighting']),
  def('sunbeams', 'Sunbeams', 'LIGHTING', 'Radiates diagonal golden-hour shafts of sunlight across the scene.', [
    P.num('centerX', 'Sun X', 30, 0, 100, 1, 'Horizontal sun origin.', '%'),
    P.num('centerY', 'Sun Y', 12, 0, 100, 1, 'Vertical sun origin.', '%'),
    P.num('intensity', 'Beam Intensity', 75, 0, 100, 1, 'Sunbeam visibility.', '%'),
    P.color('color', 'Sun Color', '#fde68a', 'Tint of directional sunbeams.'),
  ], ['Lighting']),
  def('sparkle-light', 'Sparkle Light', 'LIGHTING', 'Detects peak highlights and stamps crisp four-point star glints.', [
    P.num('threshold', 'Threshold', 200, 120, 250, 1, 'Minimum brightness needed for sparkles.'),
    P.num('intensity', 'Sparkle Opacity', 80, 0, 100, 1, 'Star glint intensity.', '%'),
  ], ['CapCut Style']),
  def('specular-highlights', 'Specular Highlights', 'LIGHTING', 'Enhances glossy metallic and skin reflections cleanly.', [
    P.num('intensity', 'Highlight Boost', 65, 0, 100, 1, 'Specular shine level.', '%'),
  ], ['Lighting']),
  def('drop-shadow-light', 'Drop Shadow Vignette', 'LIGHTING', 'Creates soft moody lighting falloff around perimeter edges.', [
    P.num('intensity', 'Edge Falloff', 65, 0, 100, 1, 'Darkness of edge light falloff.', '%'),
  ], ['Lighting']),

  // 3E. COLOR
  def('color-wheels-lift-gamma-gain', 'Color Wheels (LGG)', 'COLOR', 'Three-way Lift, Gamma, and Gain color wheels control for cinema grading.', [
    P.num('liftR', 'Lift Red', 0, -50, 50, 1, 'Shadow red offset.'),
    P.num('liftG', 'Lift Green', 0, -50, 50, 1, 'Shadow green offset.'),
    P.num('liftB', 'Lift Blue', 0, -50, 50, 1, 'Shadow blue offset.'),
    P.num('gamma', 'Midtone Gamma', 0, -50, 50, 1, 'Midtone exposure curve.'),
    P.num('gain', 'Highlight Gain', 0, -50, 50, 1, 'Highlight luminance multiplier.'),
  ], ['After Effects Style']),
  def('gradient-map', 'Gradient Map', 'COLOR', 'Maps frame luminance directly between custom shadow and highlight colors.', [
    P.color('color', 'Shadow Color', '#7c3aed', 'Color mapped to dark tones.'),
    P.color('highlightColor', 'Highlight Color', '#fbbf24', 'Color mapped to bright tones.'),
    P.num('intensity', 'Blend', 85, 0, 100, 1, 'Gradient map opacity.', '%'),
  ], ['After Effects Style']),
  def('colorize', 'Colorize', 'COLOR', 'Tints monochrome luminance cleanly using a single hue color.', [
    P.color('color', 'Colorize Hue', '#8b5cf6', 'Target monochrome color tint.'),
    P.num('intensity', 'Strength', 80, 0, 100, 1, 'Colorize blend factor.', '%'),
  ], ['CapCut Style']),
  def('tint-effect', 'Tint Wash', 'COLOR', 'Applies stylistic color wash across shadows and midtones.', [
    P.color('color', 'Tint Color', '#38bdf8', 'Target tint color.'),
    P.num('intensity', 'Amount', 60, 0, 100, 1, 'Tint mix percentage.', '%'),
  ], ['Free Studio FX']),
  def('noir-look', 'Noir Look', 'COLOR', 'High-contrast silver-gelatin film noir monochrome look.', [
    P.num('intensity', 'Drama Contrast', 75, 0, 100, 1, 'Shadow punch and midtone contrast.', '%'),
  ], ['Cinematic']),
  def('warm-look', 'Warm Look', 'COLOR', 'Infuses golden warmth and lifted red-amber midtones.', [
    P.num('intensity', 'Warmth', 70, 0, 100, 1, 'Warm grading mix.', '%'),
  ], ['CapCut Style']),
  def('cool-look', 'Cool Look', 'COLOR', 'Shifts scene mood toward crisp arctic cyan and steel blues.', [
    P.num('intensity', 'Coolness', 70, 0, 100, 1, 'Cool grading mix.', '%'),
  ], ['CapCut Style']),
  def('matte-look', 'Matte Look', 'COLOR', 'Lifts deep blacks and softens highlights for pastel editorial film tone.', [
    P.num('intensity', 'Matte Lift', 75, 0, 100, 1, 'Black point lift intensity.', '%'),
  ], ['Cinematic']),
  def('high-contrast', 'High Contrast', 'COLOR', 'Punches tonal separation between highlights and deep shadows.', [
    P.num('intensity', 'Contrast Boost', 65, 0, 100, 1, 'S-curve contrast punch.', '%'),
  ], ['Free Studio FX']),
  def('soft-contrast', 'Soft Contrast', 'COLOR', 'Gently compresses harsh contrast for balanced skin tones.', [
    P.num('intensity', 'Soften', 60, 0, 100, 1, 'Contrast compression strength.', '%'),
  ], ['Free Studio FX']),
  def('gamma-adjust', 'Gamma Adjust', 'COLOR', 'Precision power-law midtone gamma curve adjustment.', [
    P.num('gamma', 'Gamma', 1.2, 0.3, 3.0, 0.05, 'Midtone brightness curve exponent.'),
  ], ['After Effects Style']),
  def('gain-adjust', 'Gain Adjust', 'COLOR', 'Linear highlight multiplier control.', [
    P.num('gain', 'Gain Multiplier', 1.2, 0.2, 2.5, 0.05, 'Scales linear RGB highlights.'),
  ], ['After Effects Style']),
  def('offset-adjust', 'Offset Adjust', 'COLOR', 'Uniformly shifts all black, mid, and white luminance values.', [
    P.num('offset', 'RGB Offset', 18, -100, 100, 1, 'Uniform tonal offset across all channels.'),
  ], ['After Effects Style']),
  def('despill', 'Despill', 'COLOR', 'Neutralizes green or blue spill light from studio backdrops.', [
    P.select('spillColor', 'Spill Target', 'green', [
      { label: 'Green Screen Spill', value: 'green' },
      { label: 'Blue Screen Spill', value: 'blue' },
    ], 'Dominant screen spill color to suppress.'),
    P.num('intensity', 'Suppression', 75, 0, 100, 1, 'Despill clamp intensity.', '%'),
  ], ['After Effects Style']),
  def('spill-suppressor', 'Spill Suppressor', 'COLOR', 'Balanced chroma spill clamp keeping neutral highlights intact.', [
    P.select('spillColor', 'Screen Hue', 'green', [
      { label: 'Green', value: 'green' },
      { label: 'Blue', value: 'blue' },
    ], 'Spill hue channel.'),
    P.num('intensity', 'Amount', 80, 0, 100, 1, 'Spill removal strength.', '%'),
  ], ['After Effects Style']),
  def('auto-color', 'Auto Color', 'COLOR', 'Automatically balances white point and dynamic tonal span.', [
    P.num('intensity', 'Auto Mix', 80, 0, 100, 1, 'Blend amount of automatic normalization.', '%'),
  ], ['CapCut Style']),
  def('auto-contrast', 'Auto Contrast', 'COLOR', 'Stretches luminance histogram automatically across full 0–255 range.', [
    P.num('intensity', 'Contrast Mix', 80, 0, 100, 1, 'Blend amount of auto contrast.', '%'),
  ], ['CapCut Style']),

  // 3F. STYLIZATION
  def('charcoal', 'Charcoal', 'STYLIZATION', 'Rough charcoal drawing look with stark edges and dense shadows.', [
    P.num('intensity', 'Stroke Strength', 80, 0, 100, 1, 'Charcoal edge darkness.', '%'),
  ], ['Artistic']),
  def('ascii-art', 'ASCII Art', 'STYLIZATION', 'Reconstructs luminance detail out of live monospace ASCII glyphs.', [
    P.num('cellSize', 'Character Size', 8, 5, 18, 1, 'Font grid size per character.', 'px'),
  ], ['Free Studio FX']),
  def('dotted-screen', 'Dotted Screen', 'STYLIZATION', 'Renders image intensity as crisp spaced halftone matrix circles.', [
    P.num('dotSize', 'Dot Spacing', 7, 5, 18, 1, 'Circle grid resolution.', 'px'),
  ], ['Artistic']),
  def('engraving', 'Engraving', 'STYLIZATION', 'Classic bank-note diagonal cross-hatched intaglio print style.', [
    P.num('intensity', 'Hatch Depth', 80, 0, 100, 1, 'Line contrast weight.', '%'),
  ], ['Artistic']),
  def('find-edges', 'Find Edges', 'STYLIZATION', 'Isolates crisp high-frequency luminance contours on dark canvas.', [
    P.num('intensity', 'Edge Gain', 85, 0, 100, 1, 'Edge amplification.', '%'),
  ], ['After Effects Style']),
  def('contour', 'Contour', 'STYLIZATION', 'Draws topographic elevation lines over posterized tonal bands.', [
    P.num('intensity', 'Line Contrast', 80, 0, 100, 1, 'Contour crispness.', '%'),
  ], ['Artistic']),
  def('night-vision', 'Night Vision', 'STYLIZATION', 'Tactical phosphor green amplified optics with sensor noise.', [
    P.num('intensity', 'Gain', 85, 0, 100, 1, 'Amplification level.', '%'),
  ], ['CapCut Style'], true),
  def('xray', 'X-Ray', 'STYLIZATION', 'Inverted cyan-blue clinical radiograph transparency filter.', [
    P.num('intensity', 'Exposure', 90, 0, 100, 1, 'Radiograph inversion strength.', '%'),
  ], ['Free Studio FX']),
  def('game-boy', 'Game Boy', 'STYLIZATION', 'Quantizes imagery strictly into 4 iconic 8-bit olive LCD shades.', [
    P.num('intensity', 'Palette Mix', 100, 0, 100, 1, '8-bit olive palette strength.', '%'),
  ], ['Retro']),
  def('retro-monitor', 'Retro Monitor', 'STYLIZATION', 'Amber/phosphor horizontal CRT aperture mask.', [
    P.num('intensity', 'Scanline Depth', 75, 0, 100, 1, 'CRT phosphor line depth.', '%'),
  ], ['Retro']),
  def('hologram', 'Hologram', 'STYLIZATION', 'Futuristic cyan wireframe scanline projection pulse.', [
    P.num('intensity', 'Hologram Mix', 85, 0, 100, 1, 'Cyan holographic mix.', '%'),
  ], ['After Effects Style'], true),

  // 3G. MOTION
  def('position-wiggle', 'Position Wiggle', 'MOTION', 'Smooth continuous Perlin drift on X and Y transform coordinates.', [
    P.num('frequency', 'Wiggle Freq', 2.4, 0.2, 12, 0.1, 'Cycles per second.', 'Hz'),
    P.num('amplitude', 'Distance', 24, 2, 120, 1, 'Maximum pixel drift.', 'px'),
    P.num('seed', 'Random Seed', 11, 1, 999, 1, 'Noise seed.'),
  ], ['Alight Motion Style'], true),
  def('rotation-wiggle', 'Rotation Wiggle', 'MOTION', 'Organic Perlin rotational sway around layer anchor point.', [
    P.num('frequency', 'Frequency', 1.8, 0.2, 10, 0.1, 'Oscillation speed.', 'Hz'),
    P.num('angle', 'Max Angle', 8, 1, 45, 0.5, 'Peak rotation swing.', '°'),
    P.num('seed', 'Seed', 23, 1, 999, 1, 'Noise variation seed.'),
  ], ['Alight Motion Style'], true),
  def('scale-pulse', 'Scale Pulse', 'MOTION', 'Rhythmic sine-wave scale breathing animation.', [
    P.num('speed', 'Pulse Speed', 2.0, 0.2, 10, 0.1, 'Cycles per second.', 'Hz'),
    P.num('amount', 'Scale Delta', 12, 0, 50, 1, 'Scale oscillation range.', '%'),
    P.num('baseScale', 'Base Scale', 100, 50, 150, 1, 'Center scale multiplier.', '%'),
  ], ['CapCut Style'], true),
  def('optical-flow-sim', 'Optical Flow Sim', 'MOTION', 'Blends stepped motion trails to mimic silky optical frame interpolation.', [
    P.num('intensity', 'Trail Blend', 75, 0, 100, 1, 'Optical blend mix.', '%'),
  ], ['After Effects Style'], true),
  def('echo', 'Echo', 'MOTION', 'Stacks progressive ghosted frame echoes trailing behind motion.', [
    P.num('echoes', 'Echo Count', 4, 1, 8, 1, 'Number of trailing echo layers.'),
    P.num('intensity', 'Trail Opacity', 75, 0, 100, 1, 'Echo visibility.', '%'),
  ], ['After Effects Style'], true),
  def('frame-blending', 'Frame Blending', 'MOTION', 'Cross-averages temporal sub-frames for dreamy slow-motion smoothness.', [
    P.num('intensity', 'Blend Weight', 70, 0, 100, 1, 'Frame averaging amount.', '%'),
  ], ['Free Studio FX'], true),
  def('velocity-warp', 'Velocity Warp', 'MOTION', 'Rhythmic speed-ramp zoom surges synchronized to repeating beat arcs.', [
    P.num('boost', 'Speed Surge', 45, 0, 150, 1, 'Peak zoom surge strength.', '%'),
    P.num('frequency', 'Cycle Rate', 1.5, 0.2, 6, 0.1, 'Surges per second.', 'Hz'),
  ], ['CapCut Style'], true),
  def('shutter-drag', 'Shutter Drag', 'MOTION', 'Slow-shutter ghosting drag trail mimicking 1/15s camera exposure.', [
    P.num('intensity', 'Drag Intensity', 80, 0, 100, 1, 'Exposure trail strength.', '%'),
  ], ['Cinematic'], true),
  def('loop-motion', 'Loop Motion', 'MOTION', 'Continuous seamless figure-eight looping displacement.', [
    P.num('period', 'Loop Period', 2.0, 0.3, 8, 0.1, 'Seconds per full motion cycle.', 's'),
    P.num('amplitude', 'Travel Range', 26, 2, 120, 1, 'Displacement amplitude.', 'px'),
  ], ['Alight Motion Style'], true),
  def('orbit', 'Orbit Motion Path', 'MOTION', 'Smooth circular or elliptical orbital path animation.', [
    P.num('radius', 'Orbit Radius', 34, 2, 140, 1, 'Orbit travel radius.', 'px'),
    P.num('speed', 'Revolutions/s', 1.2, 0.1, 6, 0.1, 'Orbital angular speed.', 'Hz'),
    P.num('elliptical', 'Vertical Ratio', 65, 10, 100, 1, 'Ellipse flatness.', '%'),
  ], ['Alight Motion Style'], true),
  def('drift', 'Drift', 'MOTION', 'Slow linear directional camera drift from start to end of clip.', [
    P.num('angle', 'Drift Angle', 25, -180, 180, 1, 'Linear travel angle.', '°'),
    P.num('speed', 'Drift Speed', 18, 0, 80, 1, 'Pixels drifted per second.', 'px/s'),
  ], ['Cinematic'], true),
  def('floating', 'Floating', 'MOTION', 'Weightless gentle bobbing motion with subtle organic tilt.', [
    P.num('height', 'Float Amplitude', 16, 2, 80, 1, 'Vertical bob distance.', 'px'),
    P.num('speed', 'Float Rate', 0.9, 0.2, 4, 0.1, 'Cycles per second.', 'Hz'),
    P.num('tilt', 'Tilt', 2.5, 0, 15, 0.5, 'Gentle rotational sway.', '°'),
  ], ['CapCut Style'], true),
  def('elastic-motion', 'Elastic Motion', 'MOTION', 'Springy overshoot bounce motion that repeats periodically.', [
    P.num('amplitude', 'Bounce Distance', 28, 4, 120, 1, 'Initial spring deflection.', 'px'),
    P.num('damping', 'Damping', 3.2, 0.5, 10, 0.1, 'Decay speed of bounce.'),
    P.num('frequency', 'Spring Freq', 9, 2, 24, 0.5, 'Oscillation stiffness.'),
    P.num('loopEvery', 'Repeat Interval', 2.5, 0.5, 10, 0.1, 'Loop period in seconds.', 's'),
  ], ['Alight Motion Style'], true),

  // 3H. GLITCH
  def('crt-glitch', 'CRT Glitch', 'GLITCH', 'Broken CRT raster tear lines combined with RGB channel separation.', [
    P.num('intensity', 'Glitch Intensity', 65, 0, 100, 1, 'CRT tear & scanline severity.', '%'),
  ], ['CapCut Style'], true),
  def('rgb-shift', 'RGB Shift', 'GLITCH', 'Clean horizontal prismatic red/blue channel offset.', [
    P.num('shift', 'Shift Width', 10, 1, 40, 1, 'Channel offset distance.', 'px'),
    P.num('intensity', 'Strength', 85, 0, 100, 1, 'Offset mix.', '%'),
  ], ['After Effects Style']),
  def('signal-interference', 'Signal Interference', 'GLITCH', 'RF broadcast noise bars sweeping unpredictably across frames.', [
    P.num('intensity', 'Interference', 70, 0, 100, 1, 'Signal disruption strength.', '%'),
  ], ['Glitch'], true),
  def('tape-warble', 'Tape Warble', 'GLITCH', 'Analog magnetic tape speed wobble distorting horizontal rows.', [
    P.num('intensity', 'Warble Depth', 65, 0, 100, 1, 'Horizontal wave wobble strength.', '%'),
  ], ['VHS'], true),
  def('frame-tear', 'Frame Tear', 'GLITCH', 'Rolling horizontal V-sync frame tear band moving down screen.', [
    P.num('intensity', 'Tear Offset', 65, 0, 100, 1, 'Horizontal tear displacement.', '%'),
  ], ['Glitch'], true),
  def('block-glitch', 'Block Glitch', 'GLITCH', 'Digital macroblock packet corruption displacing random blocks.', [
    P.num('intensity', 'Corruption', 65, 0, 100, 1, 'Macroblock drop rate.', '%'),
  ], ['Glitch'], true),
  def('color-bleed', 'Color Bleed', 'GLITCH', 'Analog composite chroma bleed smearing red and blue colors.', [
    P.num('shift', 'Bleed Distance', 12, 1, 35, 1, 'Chroma bleed radius.', 'px'),
    P.num('intensity', 'Strength', 75, 0, 100, 1, 'Color bleed amount.', '%'),
  ], ['VHS']),
  def('chroma-delay', 'Chroma Delay', 'GLITCH', 'Offsets color carrier timing relative to crisp luminance detail.', [
    P.num('shift', 'Delay Offset', 10, 1, 35, 1, 'Chroma delay pixels.', 'px'),
    P.num('intensity', 'Mix', 80, 0, 100, 1, 'Delay mix.', '%'),
  ], ['VHS']),
  def('static-burst', 'Static Burst', 'GLITCH', 'Localized snowy RF static interference strip moving vertically.', [
    P.num('intensity', 'Static Burst', 75, 0, 100, 1, 'Noise intensity.', '%'),
  ], ['Glitch'], true),
  def('signal-drop', 'Signal Drop', 'GLITCH', 'Intermittent broadcast dropout dips.', [
    P.num('intensity', 'Dropout Rate', 70, 0, 100, 1, 'Signal dip frequency.', '%'),
  ], ['Glitch'], true),
  def('sync-error', 'Sync Error', 'GLITCH', 'Periodic horizontal genlock sync slip tearing picture alignment.', [
    P.num('intensity', 'Slip Distance', 70, 0, 100, 1, 'Sync slip magnitude.', '%'),
  ], ['Glitch'], true),
  def('pixel-corrupt', 'Pixel Corrupt', 'GLITCH', 'Bit-error pixel scrambling scattered lightly across highlights.', [
    P.num('intensity', 'Bit Error Rate', 65, 0, 100, 1, 'Corrupted sample density.', '%'),
  ], ['Glitch'], true),
  def('tracking-lines', 'Tracking Lines', 'GLITCH', 'Worn VCR tracking noise lines and jitter across upper/lower bands.', [
    P.num('intensity', 'Tracking Error', 70, 0, 100, 1, 'Tracking noise severity.', '%'),
  ], ['VHS'], true),
  def('broadcast-damage', 'Broadcast Damage', 'GLITCH', 'Combined RF tear, scanlines, and chroma drift simulation.', [
    P.num('intensity', 'Damage Level', 75, 0, 100, 1, 'Overall signal degradation.', '%'),
  ], ['Glitch'], true),

  // 3I. SHADOWS AND GLOW
  def('long-shadow', 'Long Shadow', 'SHADOWS AND GLOW', 'Casts dramatic diagonal extruded shadow behind graphics and text.', [
    P.num('distance', 'Length', 20, 2, 60, 1, 'Shadow extrusion distance.', 'px'),
    P.num('intensity', 'Opacity', 75, 0, 100, 1, 'Shadow opacity.', '%'),
    P.color('color', 'Shadow Color', '#000000', 'Shadow fill color.'),
  ], ['Alight Motion Style']),
  def('soft-shadow', 'Soft Shadow', 'SHADOWS AND GLOW', 'Diffused ambient drop shadow lifting foreground subjects gently.', [
    P.num('distance', 'Softness', 18, 2, 60, 1, 'Shadow spread radius.', 'px'),
    P.num('intensity', 'Opacity', 70, 0, 100, 1, 'Shadow opacity.', '%'),
    P.color('color', 'Color', '#000000', 'Shadow color.'),
  ], ['CapCut Style']),
  def('cast-shadow', 'Cast Shadow', 'SHADOWS AND GLOW', 'Crisp directional shadow offset away from key light.', [
    P.num('distance', 'Offset', 16, 2, 60, 1, 'Cast distance.', 'px'),
    P.num('intensity', 'Opacity', 75, 0, 100, 1, 'Shadow strength.', '%'),
    P.color('color', 'Color', '#000000', 'Shadow tint.'),
  ], ['After Effects Style']),
  def('perspective-shadow', 'Perspective Shadow', 'SHADOWS AND GLOW', 'Angled directional cast shadow adding 3D spatial depth.', [
    P.num('distance', 'Depth Offset', 22, 2, 60, 1, 'Horizontal/vertical depth throw.', 'px'),
    P.num('intensity', 'Opacity', 70, 0, 100, 1, 'Shadow strength.', '%'),
    P.color('color', 'Color', '#000000', 'Shadow color.'),
  ], ['After Effects Style']),
  def('contact-shadow', 'Contact Shadow', 'SHADOWS AND GLOW', 'Tight grounded shadow beneath the bottom edge of a layer.', [
    P.num('intensity', 'Darkness', 75, 0, 100, 1, 'Contact shadow density.', '%'),
    P.color('color', 'Color', '#000000', 'Shadow color.'),
  ], ['3D Effects']),
  def('floor-shadow', 'Floor Shadow', 'SHADOWS AND GLOW', 'Soft elliptical studio floor shadow centered beneath subjects.', [
    P.num('intensity', 'Shadow Alpha', 70, 0, 100, 1, 'Floor shadow darkness.', '%'),
    P.color('color', 'Color', '#000000', 'Shadow tint.'),
  ], ['3D Effects']),
  def('ambient-occlusion', 'Ambient Occlusion', 'SHADOWS AND GLOW', 'Darkens tight contrast crevices for realistic surface contact depth.', [
    P.num('intensity', 'Occlusion', 70, 0, 100, 1, 'Crevice darkening factor.', '%'),
  ], ['3D Effects']),
  def('pulse-glow', 'Pulse Glow', 'SHADOWS AND GLOW', 'Animated breathing neon bloom synchronized over time.', [
    P.num('radius', 'Radius', 24, 4, 60, 1, 'Glow bloom radius.', 'px'),
    P.num('speed', 'Pulse Rate', 3, 0.5, 10, 0.5, 'Glow breathing speed.', 'Hz'),
    P.num('intensity', 'Intensity', 85, 0, 100, 1, 'Peak glow strength.', '%'),
  ], ['CapCut Style'], true),
  def('soft-aura', 'Soft Aura', 'SHADOWS AND GLOW', 'Smooth pastel halo diffusion wrapping bright highlights.', [
    P.num('radius', 'Aura Radius', 26, 4, 70, 1, 'Halo spread.', 'px'),
    P.num('intensity', 'Intensity', 75, 0, 100, 1, 'Aura visibility.', '%'),
  ], ['Glow']),
  def('radiance', 'Radiance', 'SHADOWS AND GLOW', 'Luminous highlight bloom giving footage ethereal radiance.', [
    P.num('radius', 'Bloom Size', 22, 4, 60, 1, 'Radiance spread radius.', 'px'),
    P.num('intensity', 'Mix', 80, 0, 100, 1, 'Radiance strength.', '%'),
  ], ['Cinematic']),
  def('shadow-blur', 'Shadow Blur', 'SHADOWS AND GLOW', 'Wide feathered perimeter drop shadow blur.', [
    P.num('distance', 'Blur Spread', 22, 4, 60, 1, 'Feathered blur width.', 'px'),
    P.num('intensity', 'Opacity', 75, 0, 100, 1, 'Shadow opacity.', '%'),
    P.color('color', 'Color', '#000000', 'Shadow color.'),
  ], ['Free Studio FX']),
  def('silhouette-shadow', 'Silhouette Shadow', 'SHADOWS AND GLOW', 'Tints shadow silhouettes cleanly into dramatic stylized tones.', [
    P.num('intensity', 'Silhouette Mix', 75, 0, 100, 1, 'Silhouette blend strength.', '%'),
    P.color('color', 'Tint Color', '#09090b', 'Target shadow tone.'),
  ], ['Artistic']),

  // 3J. NOISE AND TEXTURE
  def('fine-grain', 'Fine Grain', 'NOISE AND TEXTURE', 'Subtle 35mm fine photochemical film grain.', [
    P.num('amount', 'Grain Amount', 32, 0, 100, 1, 'Fine grain amplitude.'),
  ], ['Film']),
  def('heavy-grain', 'Heavy Grain', 'NOISE AND TEXTURE', 'Coarse high-ISO pushed celluloid film grain.', [
    P.num('amount', 'Grain Amount', 58, 0, 100, 1, 'Coarse grain amplitude.'),
  ], ['Film']),
  def('color-noise', 'Color Noise', 'NOISE AND TEXTURE', 'Chromatic RGB digital sensor noise.', [
    P.num('amount', 'Chroma Noise', 42, 0, 100, 1, 'Color speckle intensity.'),
  ], ['Noise']),
  def('luma-noise', 'Luma Noise', 'NOISE AND TEXTURE', 'Clean monochromatic luminance-only noise.', [
    P.num('amount', 'Luma Noise', 40, 0, 100, 1, 'Monochrome noise intensity.'),
  ], ['Noise']),
  def('turbulent-noise', 'Turbulent Noise', 'NOISE AND TEXTURE', 'Organic multi-octave FBM noise texture overlay.', [
    P.num('scale', 'Noise Scale', 28, 8, 120, 1, 'Feature scale in pixels.', 'px'),
    P.num('amount', 'Strength', 45, 0, 100, 1, 'Texture blend weight.'),
  ], ['After Effects Style']),
  def('perlin-texture', 'Perlin Texture', 'NOISE AND TEXTURE', 'Smooth organic cloud-like Perlin surface variation.', [
    P.num('scale', 'Texture Scale', 36, 8, 140, 1, 'Perlin feature size.', 'px'),
    P.num('amount', 'Contrast', 40, 0, 100, 1, 'Surface modulation intensity.'),
  ], ['Texture']),
  def('canvas-texture', 'Canvas Texture', 'NOISE AND TEXTURE', 'Woven cross-thread artist canvas grain.', [
    P.num('amount', 'Weave Depth', 55, 0, 100, 1, 'Canvas thread visibility.'),
  ], ['Artistic']),
  def('grunge-overlay', 'Grunge Overlay', 'NOISE AND TEXTURE', 'Distressed blotchy dark grunge weathering layer.', [
    P.num('scale', 'Patch Scale', 34, 10, 120, 1, 'Grunge patch scale.', 'px'),
    P.num('amount', 'Dirtiness', 48, 0, 100, 1, 'Grunge blend level.'),
  ], ['Texture']),
  def('dusty-gate', 'Dusty Gate', 'NOISE AND TEXTURE', 'Floating white film-gate hairs and dust specks.', [
    P.num('amount', 'Dust Count', 45, 5, 100, 1, 'Number of dust particles.'),
  ], ['Film'], true),
  def('scratch-overlay', 'Scratch Overlay', 'NOISE AND TEXTURE', 'Vertical celluloid film scratch streaks.', [
    P.num('amount', 'Scratch Density', 42, 5, 100, 1, 'Number and visibility of scratches.'),
  ], ['Film'], true),
  def('vhs-dirt', 'VHS Dirt', 'NOISE AND TEXTURE', 'Analog tape specks and dropout scratch flecks.', [
    P.num('amount', 'Dirt Amount', 45, 5, 100, 1, 'Tape dirt density.'),
  ], ['VHS'], true),
  def('concrete-texture', 'Concrete Texture', 'NOISE AND TEXTURE', 'Matte speckled mineral concrete surface grain.', [
    P.num('scale', 'Grain Scale', 22, 8, 90, 1, 'Concrete texture scale.', 'px'),
    P.num('amount', 'Roughness', 42, 0, 100, 1, 'Surface contrast.'),
  ], ['Texture']),
  def('scratch-lines', 'Scratch Lines', 'NOISE AND TEXTURE', 'Crisp distressed micro-scratches across frame.', [
    P.num('amount', 'Line Count', 38, 5, 100, 1, 'Scratch frequency.'),
  ], ['Texture'], true),
  def('dust-motes', 'Dust Motes', 'NOISE AND TEXTURE', 'Soft airborne cinematic dust motes drifting across light.', [
    P.num('amount', 'Mote Count', 45, 5, 100, 1, 'Particle density.'),
  ], ['Environment'], true),
  def('vignette-grain', 'Vignette Grain', 'NOISE AND TEXTURE', 'Combines optical edge vignette darkening with organic grain.', [
    P.num('amount', 'Strength', 48, 0, 100, 1, 'Vignette + grain intensity.'),
  ], ['Film']),

  // 3K. MASKING, COMPOSITING & TRACKING
  def('simple-choker', 'Simple Choker', 'MASKING', 'Tightens or expands alpha matte edges to remove fringe halos.', [
    P.num('amount', 'Choke', 45, 0, 100, 1, 'Alpha matte shrink/expand factor.', '%'),
  ], ['After Effects Style']),
  def('alpha-feather', 'Alpha Feather', 'MASKING', 'Softens semi-transparent alpha edge falloff cleanly.', [
    P.num('amount', 'Feather', 45, 0, 100, 1, 'Edge alpha softness.', '%'),
  ], ['Masking']),
  def('alpha-blur', 'Alpha Blur', 'MASKING', 'Softens matte boundaries smoothly without blurring interior color.', [
    P.num('amount', 'Edge Softness', 40, 0, 100, 1, 'Alpha falloff softness.', '%'),
  ], ['Masking']),
  def('alpha-edge-refine', 'Alpha Edge Refine', 'MASKING', 'Cleans jagged keyed cutouts with balanced alpha tightening.', [
    P.num('amount', 'Refinement', 50, 0, 100, 1, 'Alpha cleanup threshold.', '%'),
  ], ['Keying']),
  def('edge-blending', 'Edge Blending', 'COMPOSITING', 'Blends layer perimeter transparency into underlying video tracks.', [
    P.num('amount', 'Blend Falloff', 40, 0, 100, 1, 'Perimeter transparency mix.', '%'),
  ], ['Compositing']),
  def('channel-arithmetic', 'Channel Arithmetic', 'COMPOSITING', 'Uses luminance channel math to drive dynamic layer transparency.', [
    P.num('amount', 'Mix', 65, 0, 100, 1, 'Luminance-to-alpha blend factor.', '%'),
  ], ['After Effects Style']),
  def('subtract-overlay', 'Subtract Overlay', 'COMPOSITING', 'Subtracts underlying track RGB values cleanly for stylized cutouts.', [
    P.num('amount', 'Subtract Mix', 65, 0, 100, 1, 'Background subtraction factor.', '%'),
  ], ['Compositing']),
  def('multiply-texture', 'Multiply Texture', 'COMPOSITING', 'Multiplies layer textures cleanly against background video layers.', [
    P.num('amount', 'Multiply Mix', 70, 0, 100, 1, 'Texture multiplication strength.', '%'),
  ], ['Compositing']),
  def('alpha-projection', 'Alpha Projection', 'COMPOSITING', 'Projects brightness values directly onto transparency channel.', [
    P.num('amount', 'Projection Mix', 75, 0, 100, 1, 'Projection blend weight.', '%'),
  ], ['Compositing']),
  def('3d-camera-projection', '3D Camera Projection', 'CAMERA EFFECTS', 'Tilts layer plane into simulated 3D camera perspective.', [
    P.num('tilt', 'Camera Tilt', 18, -55, 55, 1, 'Perspective tilt angle.', '°'),
  ], ['After Effects Style']),
  def('planar-track-overlay', 'Planar Track Overlay', 'COMPOSITING', 'Matches perspective slant for tracked signage and screens.', [
    P.num('tilt', 'Plane Angle', 14, -55, 55, 1, 'Planar perspective angle.', '°'),
  ], ['After Effects Style']),
  def('object-track-overlay', 'Object Track Overlay', 'COMPOSITING', 'Renders crisp motion-tracker reticle target HUD overlay.', [
    P.num('centerX', 'Target X', 50, 5, 95, 1, 'Horizontal target position.', '%'),
    P.num('centerY', 'Target Y', 50, 5, 95, 1, 'Vertical target position.', '%'),
    P.color('color', 'Reticle Color', '#38bdf8', 'HUD reticle color.'),
  ], ['Free Studio FX']),
  def('feather-edge-mask', 'Feather Edge Mask', 'MASKING', 'Applies smooth circular or rectangular vignette alpha cutout.', [
    P.select('shape', 'Mask Shape', 'circle', [
      { label: 'Circle', value: 'circle' },
      { label: 'Rectangle', value: 'rect' },
    ], 'Cutout boundary geometry.'),
    P.num('size', 'Mask Size', 72, 20, 100, 1, 'Inner visible mask diameter.', '%'),
    P.num('feather', 'Feather', 24, 2, 100, 1, 'Edge fade width.', 'px'),
  ], ['Masking']),
  def('shape-cutout', 'Shape Cutout', 'MASKING', 'Crisp geometric shape mask stencil cutout.', [
    P.select('shape', 'Shape', 'circle', [
      { label: 'Circle', value: 'circle' },
      { label: 'Rectangle', value: 'rect' },
    ], 'Stencil geometry.'),
    P.num('size', 'Cutout Size', 68, 20, 100, 1, 'Cutout radius.', '%'),
    P.num('feather', 'Edge Feather', 6, 1, 60, 1, 'Boundary softness.', 'px'),
  ], ['Masking']),

  // 3L. AI-ASSISTED SELECTIVE GLOW EFFECTS (100% FREE, OFFLINE-CAPABLE)
  def(
    'eye-glow',
    'Eye Glow',
    'FREE EFFECTS',
    'Automatically detects the person\'s eyes in the video and adds a realistic glowing effect ONLY to the detected eye areas.',
    [
      P.num('glowIntensity', 'Glow Intensity', 115, 0, 200, 1, 'Master intensity of the selective eye glow.', '%', true),
      P.num('glowRadius', 'Glow Radius', 48, 0, 100, 1, 'Spread radius of the outer eye aura halo.', 'px', true),
      P.num('glowBrightness', 'Glow Brightness', 125, 20, 200, 1, 'Luminance multiplier inside iris and eye highlights.', '%', true),
      P.num('glowOpacity', 'Glow Opacity', 88, 0, 100, 1, 'Overall opacity of the eye glow composite.', '%', true),
      P.bool('autoColor', 'Auto Eye Color', true, 'Automatically detects natural Blue, Green, Brown, Hazel, or Grey iris color and matches glow tint.'),
      P.color('glowColor', 'Glow Color', '#38bdf8', 'Custom override glow color when Auto Eye Color is turned off.'),
      P.num('outerGlow', 'Outer Glow', 55, 0, 150, 1, 'Soft ambient halo radiating just outside the eye opening.', '%', true),
      P.num('innerGlow', 'Inner Glow', 85, 0, 150, 1, 'Soft inner luminance confined strictly inside the eyelid opening.', '%', true),
      P.num('irisGlow', 'Iris Glow', 105, 0, 150, 1, 'Focused ring glow highlighting the textured iris.', '%', true),
      P.num('pupilProtection', 'Pupil Protection', 92, 0, 100, 1, 'Keeps the dark center pupil crisp and protected from glowing wash-out.', '%', true),
      P.num('edgeFeather', 'Edge Feather', 65, 5, 100, 1, 'Softness of the eye mask boundary so glow blends naturally without harsh lines.', '%', true),
      P.num('colorSaturation', 'Color Saturation', 125, 0, 200, 1, 'Color richness of the eye glow tint.', '%', true),
      P.bool('trackingEnabled', 'Enable Tracking', true, 'Tracks left and right eye positions, head movement, and blinking across video frames.'),
      P.num('trackingAccuracy', 'Tracking Accuracy', 85, 10, 100, 1, 'Optical motion search precision across frames.', '%', false),
      P.select(
        'glowAnimation',
        'Glow Animation',
        'pulse',
        [
          { label: 'None (Static)', value: 'none' },
          { label: 'Pulse', value: 'pulse' },
          { label: 'Shimmer', value: 'shimmer' },
          { label: 'Breathe', value: 'breathe' },
          { label: 'Electric Flicker', value: 'electric' },
        ],
        'Animated luminance modulation applied to both tracked eyes.'
      ),
      P.num('pulseSpeed', 'Pulse Speed', 2.0, 0.2, 8.0, 0.1, 'Speed of eye glow animation cycles.', 'Hz', true),
      P.num('pulseIntensity', 'Pulse Intensity', 30, 0, 100, 1, 'Depth of animated glow pulsing.', '%', true),
      P.bool('manualCorrection', 'Manual Correction', false, 'Override automatic eye detection with manual left & right eye anchors on preview.'),
      P.num('leftEyeX', 'Left Eye X', 43, 5, 95, 0.2, 'Manual horizontal position of left eye (%).', '%', true),
      P.num('leftEyeY', 'Left Eye Y', 41, 5, 95, 0.2, 'Manual vertical position of left eye (%).', '%', true),
      P.num('rightEyeX', 'Right Eye X', 57, 5, 95, 0.2, 'Manual horizontal position of right eye (%).', '%', true),
      P.num('rightEyeY', 'Right Eye Y', 41, 5, 95, 0.2, 'Manual vertical position of right eye (%).', '%', true),
      P.num('eyeSizeScale', 'Eye Size Scale', 100, 40, 220, 1, 'Adjusts detected or manual iris size scale.', '%', true),
    ],
    ['Free Studio FX', 'SHADOWS AND GLOW'],
    true,
    false
  ),
  def(
    'hair-glow',
    'Hair Glow',
    'FREE EFFECTS',
    'Automatically detects the person\'s hair and applies a realistic glowing effect ONLY to the hair.',
    [
      P.num('glowIntensity', 'Glow Intensity', 110, 0, 200, 1, 'Master intensity of the selective hair glow.', '%', true),
      P.num('glowRadius', 'Glow Radius', 44, 0, 100, 1, 'Outer aura spread distance around the segmented hair outline.', 'px', true),
      P.num('glowBrightness', 'Glow Brightness', 120, 20, 200, 1, 'Luminance boost across hair strands and crown sheen.', '%', true),
      P.num('glowOpacity', 'Glow Opacity', 85, 0, 100, 1, 'Overall blend opacity of the hair glow pass.', '%', true),
      P.bool('autoColor', 'Auto Hair Color', true, 'Automatically detects Black, Blonde, Brown, Red, White, or Colored hair to choose matching glow.'),
      P.color('glowColor', 'Glow Color', '#f59e0b', 'Custom override glow color when Auto Hair Color is turned off.'),
      P.num('innerGlow', 'Inner Glow', 75, 0, 150, 1, 'Luminous glow woven inside hair locks and strands.', '%', true),
      P.num('outerGlow', 'Outer Glow', 80, 0, 150, 1, 'Soft halo around the outer hair silhouette while protecting facial skin.', '%', true),
      P.num('hairEdgeFeather', 'Hair Edge Feather', 58, 5, 100, 1, 'Edge softness separating glowing hair from skin, clothes, and background.', '%', true),
      P.num('strandDetail', 'Strand Detail', 78, 0, 100, 1, 'Preserves individual fine hair strands and directional highlights inside the glow.', '%', true),
      P.num('highlightIntensity', 'Highlight Intensity', 88, 0, 150, 1, 'Boosts specular shine along illuminated hair curves.', '%', true),
      P.num('shadowProtection', 'Shadow Protection', 65, 0, 100, 1, 'Protects deep hair shadows from becoming washed out.', '%', true),
      P.bool('trackingEnabled', 'Enable Tracking', true, 'Tracks head and hair movement continuously throughout the video.'),
      P.num('trackingAccuracy', 'Tracking Accuracy', 85, 10, 100, 1, 'Temporal smoothing and motion tracking sensitivity.', '%', false),
      P.select(
        'glowAnimation',
        'Glow Animation',
        'shimmer',
        [
          { label: 'None (Static)', value: 'none' },
          { label: 'Pulse', value: 'pulse' },
          { label: 'Shimmer', value: 'shimmer' },
          { label: 'Aura Wave', value: 'aura-wave' },
          { label: 'Aurora Shift', value: 'aurora' },
        ],
        'Animated lighting wave across segmented hair.'
      ),
      P.num('pulseSpeed', 'Pulse Speed', 1.6, 0.2, 8.0, 0.1, 'Frequency of hair shimmer or wave animation.', 'Hz', true),
      P.num('pulseIntensity', 'Pulse Intensity', 28, 0, 100, 1, 'Amplitude of animated hair glow modulation.', '%', true),
      P.bool('manualCorrection', 'Manual Mask Correction', false, 'Enable manual hair region anchor and spread adjustment if auto-segmentation needs guidance.'),
      P.num('hairCenterX', 'Hair Anchor X', 50, 5, 95, 0.2, 'Manual horizontal hair center (%).', '%', true),
      P.num('hairCenterY', 'Hair Anchor Y', 24, 5, 95, 0.2, 'Manual vertical hair center (%).', '%', true),
      P.num('hairSpread', 'Hair Spread', 52, 10, 95, 1, 'Mask envelope radius when Manual Mask Correction is enabled.', '%', true),
      P.num('maskSensitivity', 'Mask Sensitivity', 60, 10, 100, 1, 'Color tolerance for separating hair strands from background.', '%', false),
    ],
    ['Free Studio FX', 'SHADOWS AND GLOW'],
    true,
    false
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
