import { FilterCategory, FilterDefinition, FilterInstance } from '../types/vexora';
import { clamp } from '../utils/math';

export const FILTER_CATEGORIES: ('All Filters' | 'Favorites' | FilterCategory)[] = [
  'All Filters',
  'Favorites',
  'Portrait',
  'Life',
  'Food',
  'Landscape',
  'Movie',
  'Retro',
  'Vintage',
  'Black and White',
  'Nature',
  'Warm',
  'Cool',
  'Aesthetic',
  'Cinematic',
  'Night',
  'Wedding',
  'Travel',
  'Fashion',
  'Anime',
  'Moody',
  'Film',
  'Colorful',
  'Social Media',
  'Custom',
];

export const FILTER_CATALOG: FilterDefinition[] = [
  // Portrait
  {
    id: 'portrait-natural-glow',
    name: 'Natural Glow',
    category: 'Portrait',
    description: 'Brightens complexion gently while smoothing shadow contrast for flattering portraits.',
    brightness: 8,
    contrast: 6,
    saturation: 6,
    warmth: 12,
    tint: 4,
    fade: 8,
    vignette: 8,
  },
  {
    id: 'portrait-peach-skin',
    name: 'Peach Soft Skin',
    category: 'Portrait',
    description: 'Adds delicate peach warmth and clean highlights tailored for close-up faces.',
    brightness: 10,
    contrast: 4,
    saturation: 8,
    warmth: 18,
    tint: 10,
    fade: 10,
    vignette: 6,
    highlightTint: [14, 6, -4],
  },
  {
    id: 'portrait-studio-clear',
    name: 'Studio Beauty',
    category: 'Portrait',
    description: 'Clean studio neutral white balance with subtle lifted shadows and skin clarity.',
    brightness: 10,
    contrast: 12,
    saturation: 4,
    warmth: 6,
    tint: 2,
    fade: 6,
    vignette: 10,
  },

  // Life
  {
    id: 'life-morning-coffee',
    name: 'Morning Coffee',
    category: 'Life',
    description: 'Cozy café warmth with soft beige highlights for everyday lifestyle clips.',
    brightness: 6,
    contrast: 8,
    saturation: -6,
    warmth: 20,
    tint: 4,
    fade: 14,
    vignette: 12,
  },
  {
    id: 'life-daily-vlog',
    name: 'Daily Clean Vlog',
    category: 'Life',
    description: 'Natural crisp contrast and true-to-life saturation built for daily video blogs.',
    brightness: 6,
    contrast: 14,
    saturation: 12,
    warmth: 4,
    tint: 0,
    fade: 2,
    vignette: 6,
  },
  {
    id: 'life-sunday-breeze',
    name: 'Sunday Breeze',
    category: 'Life',
    description: 'Airy daylight lift with gentle pastel fade for relaxed weekend footage.',
    brightness: 12,
    contrast: -4,
    saturation: -8,
    warmth: 10,
    tint: 2,
    fade: 18,
    vignette: 6,
  },

  // Food
  {
    id: 'food-fresh-table',
    name: 'Fresh Gourmet',
    category: 'Food',
    description: 'Boosts natural vibrancy and crisp warmth so dishes look appetizing and rich.',
    brightness: 8,
    contrast: 16,
    saturation: 24,
    warmth: 16,
    tint: -2,
    fade: 0,
    vignette: 10,
  },
  {
    id: 'food-warm-bistro',
    name: 'Warm Bistro',
    category: 'Food',
    description: 'Golden bakery lighting with deep espresso shadows and cozy amber highlights.',
    brightness: 4,
    contrast: 18,
    saturation: 18,
    warmth: 30,
    tint: 4,
    fade: 4,
    vignette: 18,
  },
  {
    id: 'food-matcha-tone',
    name: 'Matcha Dessert',
    category: 'Food',
    description: 'Fresh mint-green clarity with creamy bright highlights for cafés and drinks.',
    brightness: 10,
    contrast: 8,
    saturation: 12,
    warmth: -6,
    tint: -12,
    fade: 8,
    vignette: 6,
  },

  // Landscape
  {
    id: 'landscape-horizon-clear',
    name: 'Horizon Clear',
    category: 'Landscape',
    description: 'Expands scenic depth with vivid blue skies and crisp foreground greenery.',
    brightness: 4,
    contrast: 22,
    saturation: 20,
    warmth: -4,
    tint: -4,
    fade: 0,
    vignette: 12,
  },
  {
    id: 'landscape-mountain-mist',
    name: 'Mountain Mist',
    category: 'Landscape',
    description: 'Soft atmospheric depth with cool pine midtones and diffused highlights.',
    brightness: 4,
    contrast: 8,
    saturation: -14,
    warmth: -14,
    tint: -6,
    fade: 16,
    vignette: 16,
  },
  {
    id: 'landscape-golden-valley',
    name: 'Golden Valley',
    category: 'Landscape',
    description: 'Sun-drenched hillside amber with rich shadow depth for panoramic shots.',
    brightness: 6,
    contrast: 16,
    saturation: 16,
    warmth: 28,
    tint: 2,
    fade: 4,
    vignette: 16,
  },

  // Movie
  {
    id: 'movie-blockbuster-teal',
    name: 'Blockbuster Look',
    category: 'Movie',
    description: 'Feature-film split toning with cool steel shadows and warm copper highlights.',
    brightness: 0,
    contrast: 26,
    saturation: 10,
    warmth: 8,
    tint: -4,
    fade: 6,
    vignette: 30,
    shadowTint: [-16, 4, 18],
    highlightTint: [20, 8, -10],
  },
  {
    id: 'movie-dune-sands',
    name: 'Desert Epic',
    category: 'Movie',
    description: 'Warm ochre theater grading with lifted dusty blacks and golden contrast.',
    brightness: 2,
    contrast: 20,
    saturation: -12,
    warmth: 32,
    tint: 4,
    fade: 12,
    vignette: 24,
    highlightTint: [22, 12, -12],
  },
  {
    id: 'movie-nocturne-thriller',
    name: 'Thriller Nocturne',
    category: 'Movie',
    description: 'Tight suspense contrast with chilly cyan shadows and deep edge vignette.',
    brightness: -8,
    contrast: 28,
    saturation: -18,
    warmth: -24,
    tint: -6,
    fade: 4,
    vignette: 38,
    shadowTint: [-12, 8, 20],
  },

  // Retro
  {
    id: 'retro-arcade',
    name: 'Retro Synth 84',
    category: 'Retro',
    description: 'Vibrant magenta-cyan retro VHS neon palette.',
    brightness: 2,
    contrast: 20,
    saturation: 32,
    warmth: -12,
    tint: 26,
    fade: 12,
    vignette: 28,
  },
  {
    id: 'retro-90s-camcorder',
    name: '90s Camcorder',
    category: 'Retro',
    description: 'Cool green-tinted consumer tape color response.',
    brightness: 4,
    contrast: -6,
    saturation: -14,
    warmth: -10,
    tint: -16,
    fade: 20,
    vignette: 22,
  },
  {
    id: 'retro-analog-mtv',
    name: 'Analog MTV Fade',
    category: 'Retro',
    description: '90s broadcast color cast with lifted matte shadows and punchy reds.',
    brightness: 4,
    contrast: 10,
    saturation: 8,
    warmth: 12,
    tint: 10,
    fade: 22,
    vignette: 24,
  },

  // Vintage
  {
    id: 'vintage-polaroid',
    name: 'Vintage Polaroid',
    category: 'Vintage',
    description: 'Creates an aged photographic appearance with creamy faded blacks.',
    brightness: 6,
    contrast: -8,
    saturation: -18,
    warmth: 22,
    tint: 6,
    fade: 28,
    vignette: 24,
    sepia: 0.25,
  },
  {
    id: 'vintage-70s',
    name: '70s Sunfade',
    category: 'Vintage',
    description: 'Dusty amber highlights and soft olive shadow cast from vintage prints.',
    brightness: 4,
    contrast: -4,
    saturation: -12,
    warmth: 30,
    tint: -6,
    fade: 24,
    vignette: 18,
    sepia: 0.3,
  },
  {
    id: 'vintage-sepia-heirloom',
    name: 'Sepia Heirloom',
    category: 'Vintage',
    description: 'Classic sepia silver-halide tone for nostalgic flashback sequences.',
    brightness: 2,
    contrast: 10,
    saturation: -55,
    warmth: 36,
    tint: 4,
    fade: 16,
    vignette: 28,
    sepia: 0.65,
  },

  // Black and White
  {
    id: 'noir-high-contrast',
    name: 'Film Noir B&W',
    category: 'Black and White',
    description: 'Removes color with dramatic shadows and crisp silver highlights.',
    brightness: -2,
    contrast: 38,
    saturation: -100,
    warmth: 0,
    tint: 0,
    fade: 4,
    vignette: 35,
  },
  {
    id: 'silver-matte',
    name: 'Silver Matte Mono',
    category: 'Black and White',
    description: 'Soft documentary black and white with lifted charcoal shadows.',
    brightness: 4,
    contrast: 12,
    saturation: -100,
    warmth: 6,
    tint: 0,
    fade: 22,
    vignette: 16,
  },
  {
    id: 'bw-clean-mono',
    name: 'Clean Monochrome',
    category: 'Black and White',
    description: 'Removes color cleanly with balanced midtone contrast.',
    brightness: 4,
    contrast: 20,
    saturation: -100,
    warmth: 0,
    tint: 0,
    fade: 0,
    vignette: 10,
  },

  // Nature
  {
    id: 'nature-forest-emerald',
    name: 'Forest Emerald',
    category: 'Nature',
    description: 'Deepens botanical greens and wet-earth contrast for outdoor scenes.',
    brightness: 0,
    contrast: 16,
    saturation: 18,
    warmth: -8,
    tint: -16,
    fade: 4,
    vignette: 18,
  },
  {
    id: 'nature-sunlit-meadow',
    name: 'Sunlit Meadow',
    category: 'Nature',
    description: 'Brightens leaves and grass with breezy spring warmth.',
    brightness: 8,
    contrast: 10,
    saturation: 24,
    warmth: 16,
    tint: -8,
    fade: 4,
    vignette: 8,
  },
  {
    id: 'nature-autumn-foliage',
    name: 'Autumn Gold',
    category: 'Nature',
    description: 'Pushes warm russet reds and golden yellows across outdoor landscapes.',
    brightness: 4,
    contrast: 18,
    saturation: 22,
    warmth: 36,
    tint: 8,
    fade: 6,
    vignette: 16,
  },

  // Warm
  {
    id: 'golden-hour',
    name: 'Golden Hour',
    category: 'Warm',
    description: 'Adds warmer orange and yellow tones with radiant sunset glow.',
    brightness: 8,
    contrast: 10,
    saturation: 18,
    warmth: 42,
    tint: 6,
    fade: 4,
    vignette: 12,
    isPremium: true,
  },
  {
    id: 'amber-honey',
    name: 'Amber Honey',
    category: 'Warm',
    description: 'Adds warm honey orange tones with soft golden contrast.',
    brightness: 5,
    contrast: 14,
    saturation: 14,
    warmth: 34,
    tint: 4,
    fade: 8,
    vignette: 16,
  },
  {
    id: 'warm-terracotta',
    name: 'Terracotta Sun',
    category: 'Warm',
    description: 'Rich burnt orange sunset balance with smooth shadow fade.',
    brightness: 4,
    contrast: 12,
    saturation: 10,
    warmth: 48,
    tint: 10,
    fade: 12,
    vignette: 14,
  },

  // Cool
  {
    id: 'arctic-frost',
    name: 'Arctic Frost',
    category: 'Cool',
    description: 'Adds cooler blue tones with crisp bright glacier highlights.',
    brightness: 6,
    contrast: 16,
    saturation: -10,
    warmth: -38,
    tint: -4,
    fade: 6,
    vignette: 14,
  },
  {
    id: 'midnight-cobalt',
    name: 'Midnight Cobalt',
    category: 'Cool',
    description: 'Deep cool cobalt blue shadows ideal for dusk and citylights.',
    brightness: -8,
    contrast: 22,
    saturation: 10,
    warmth: -30,
    tint: 8,
    fade: 4,
    vignette: 30,
  },
  {
    id: 'cool-nordic-ice',
    name: 'Nordic Ice',
    category: 'Cool',
    description: 'Clean icy cyan balance with minimal desaturated Scandinavian calm.',
    brightness: 8,
    contrast: 10,
    saturation: -22,
    warmth: -32,
    tint: -6,
    fade: 12,
    vignette: 10,
  },

  // Aesthetic
  {
    id: 'aesthetic-soft-cream',
    name: 'Soft Cream',
    category: 'Aesthetic',
    description: 'Lifts shadows for a gentle pastel beige aesthetic feed look.',
    brightness: 10,
    contrast: -6,
    saturation: -12,
    warmth: 16,
    tint: 6,
    fade: 22,
    vignette: 8,
  },
  {
    id: 'aesthetic-dreamy-lavender',
    name: 'Dreamy Lavender',
    category: 'Aesthetic',
    description: 'Subtle violet haze with gentle highlights for dreamy montage edits.',
    brightness: 8,
    contrast: 4,
    saturation: 6,
    warmth: -14,
    tint: 26,
    fade: 16,
    vignette: 12,
  },
  {
    id: 'aesthetic-fade',
    name: 'Fade',
    category: 'Aesthetic',
    description: 'Reduces contrast and lifts black levels for a softer filmic appearance.',
    brightness: 6,
    contrast: -16,
    saturation: -14,
    warmth: 8,
    tint: 2,
    fade: 34,
    vignette: 10,
  },

  // Cinematic
  {
    id: 'cinema-teal-orange',
    name: 'Cinematic Teal and Orange',
    category: 'Cinematic',
    description: 'Creates a movie-inspired color look pairing teal shadows with warm skin highlights.',
    brightness: 2,
    contrast: 22,
    saturation: 12,
    warmth: 10,
    tint: -4,
    fade: 6,
    vignette: 28,
    shadowTint: [-14, 6, 16],
    highlightTint: [18, 8, -12],
    isPremium: true,
  },
  {
    id: 'anamorphic-gold',
    name: 'Anamorphic Gold',
    category: 'Cinematic',
    description: 'Movie-inspired golden highlights with deep theatrical contrast.',
    brightness: 4,
    contrast: 18,
    saturation: 8,
    warmth: 24,
    tint: 2,
    fade: 4,
    vignette: 22,
    shadowTint: [-8, -2, 10],
    highlightTint: [22, 14, -10],
  },
  {
    id: 'blade-cyber',
    name: 'Neon Cyberpunk',
    category: 'Cinematic',
    description: 'Electric cyan midtones and crisp magenta highlights for sci-fi scenes.',
    brightness: -4,
    contrast: 26,
    saturation: 28,
    warmth: -26,
    tint: 18,
    fade: 2,
    vignette: 34,
    shadowTint: [-12, 10, 22],
    highlightTint: [20, -6, 22],
  },

  // Night
  {
    id: 'night-tokyo-rain',
    name: 'Tokyo Afterdark',
    category: 'Night',
    description: 'Makes neon signage pop out of dark rainy asphalt shadows.',
    brightness: -10,
    contrast: 28,
    saturation: 22,
    warmth: -22,
    tint: 14,
    fade: 2,
    vignette: 36,
    shadowTint: [-10, 4, 20],
  },
  {
    id: 'night-streetlight-amber',
    name: 'Streetlight Glow',
    category: 'Night',
    description: 'Rich amber tungsten night look with deep atmospheric blacks.',
    brightness: -6,
    contrast: 24,
    saturation: 8,
    warmth: 24,
    tint: 4,
    fade: 6,
    vignette: 34,
  },
  {
    id: 'night-starlit-deep',
    name: 'Starlit Blue',
    category: 'Night',
    description: 'Cool deep navy grading tailored for evening skylines and night vlogs.',
    brightness: -12,
    contrast: 20,
    saturation: -10,
    warmth: -34,
    tint: 6,
    fade: 8,
    vignette: 32,
  },

  // Wedding
  {
    id: 'wedding-bridal-veil',
    name: 'Bridal Ivory',
    category: 'Wedding',
    description: 'Luminous clean whites with soft romantic highlight glow.',
    brightness: 12,
    contrast: 6,
    saturation: -10,
    warmth: 10,
    tint: 4,
    fade: 14,
    vignette: 6,
  },
  {
    id: 'wedding-champagne-rose',
    name: 'Champagne Rose',
    category: 'Wedding',
    description: 'Delicate champagne warmth and blush highlights for timeless celebrations.',
    brightness: 10,
    contrast: 8,
    saturation: 4,
    warmth: 18,
    tint: 12,
    fade: 10,
    vignette: 8,
  },
  {
    id: 'wedding-timeless-film',
    name: 'Timeless Romance',
    category: 'Wedding',
    description: 'Balanced pastel film contrast preserving dress detail and natural skin.',
    brightness: 8,
    contrast: 10,
    saturation: 2,
    warmth: 12,
    tint: 2,
    fade: 12,
    vignette: 10,
  },

  // Travel
  {
    id: 'travel-mediterranean',
    name: 'Mediterranean Sun',
    category: 'Travel',
    description: 'Crisp azure waters and sun-baked coastal stone tones.',
    brightness: 8,
    contrast: 18,
    saturation: 22,
    warmth: 12,
    tint: -4,
    fade: 2,
    vignette: 10,
  },
  {
    id: 'travel-island-turquoise',
    name: 'Island Turquoise',
    category: 'Travel',
    description: 'Boosts tropical aqua blues and sunlit sand warmth.',
    brightness: 6,
    contrast: 16,
    saturation: 28,
    warmth: -8,
    tint: -12,
    fade: 2,
    vignette: 8,
  },
  {
    id: 'travel-roadtrip',
    name: 'Highway Dusk',
    category: 'Travel',
    description: 'Warm nostalgic adventure grade for scenic travel montages.',
    brightness: 2,
    contrast: 18,
    saturation: 14,
    warmth: 24,
    tint: 6,
    fade: 10,
    vignette: 20,
  },

  // Fashion
  {
    id: 'fashion-runway-crisp',
    name: 'Runway Crisp',
    category: 'Fashion',
    description: 'Sharp editorial contrast with cool neutral whites and punchy blacks.',
    brightness: 4,
    contrast: 28,
    saturation: -8,
    warmth: -10,
    tint: 2,
    fade: 4,
    vignette: 18,
  },
  {
    id: 'fashion-editorial-matte',
    name: 'Editorial Matte',
    category: 'Fashion',
    description: 'High-fashion muted tones with smooth matte shadow roll-off.',
    brightness: 2,
    contrast: 12,
    saturation: -24,
    warmth: 6,
    tint: 4,
    fade: 22,
    vignette: 20,
  },
  {
    id: 'fashion-parisian-chic',
    name: 'Parisian Chic',
    category: 'Fashion',
    description: 'Refined warm contrast highlighting wardrobe textures and skin.',
    brightness: 6,
    contrast: 18,
    saturation: -6,
    warmth: 14,
    tint: 6,
    fade: 10,
    vignette: 14,
  },

  // Anime
  {
    id: 'anime-sky',
    name: 'Anime Vibrant Sky',
    category: 'Anime',
    description: 'Clean luminous highlights and crisp cel-shaded blues and pinks.',
    brightness: 10,
    contrast: 18,
    saturation: 38,
    warmth: -6,
    tint: 10,
    fade: 0,
    vignette: 6,
  },
  {
    id: 'anime-shinkai',
    name: 'Dreamy Cel Bloom',
    category: 'Anime',
    description: 'High-clarity sunset pastel palette inspired by theatrical animation.',
    brightness: 8,
    contrast: 14,
    saturation: 34,
    warmth: 18,
    tint: 14,
    fade: 4,
    vignette: 10,
  },
  {
    id: 'anime-shibuya',
    name: 'Shibuya Neon Edit',
    category: 'Anime',
    description: 'High-punch AMV violet and cyan pop for velocity edits.',
    brightness: 4,
    contrast: 26,
    saturation: 42,
    warmth: -16,
    tint: 24,
    fade: 0,
    vignette: 22,
  },

  // Moody
  {
    id: 'moody-slate',
    name: 'Moody Dark Slate',
    category: 'Moody',
    description: 'Creates darker, atmospheric colors with muted slate shadows.',
    brightness: -10,
    contrast: 24,
    saturation: -32,
    warmth: -14,
    tint: -8,
    fade: 14,
    vignette: 36,
  },
  {
    id: 'moody-forest',
    name: 'Emerald Shadow',
    category: 'Moody',
    description: 'Deep pine atmosphere with subdued highlights and darker edges.',
    brightness: -6,
    contrast: 20,
    saturation: -18,
    warmth: -8,
    tint: -18,
    fade: 10,
    vignette: 30,
  },
  {
    id: 'moody-overcast',
    name: 'Rainy Overcast',
    category: 'Moody',
    description: 'Melancholic cool gray cast ideal for sad and slow-motion edits.',
    brightness: -8,
    contrast: 14,
    saturation: -36,
    warmth: -22,
    tint: -4,
    fade: 18,
    vignette: 28,
  },

  // Film
  {
    id: 'kodak-2383',
    name: 'Kodak 2383 Print',
    category: 'Film',
    description: 'Creates a film-inspired color and contrast appearance with dense shadows.',
    brightness: 0,
    contrast: 26,
    saturation: 12,
    warmth: 8,
    tint: -2,
    fade: 8,
    vignette: 20,
  },
  {
    id: 'portra-400',
    name: 'Portra Pastel Film',
    category: 'Film',
    description: 'Soft analog film emulsion with flattering warm midtones.',
    brightness: 8,
    contrast: 6,
    saturation: 4,
    warmth: 16,
    tint: 4,
    fade: 14,
    vignette: 10,
  },
  {
    id: 'fuji-superia',
    name: 'Fuji Green Matte',
    category: 'Film',
    description: 'Signature emerald shadow tint with crisp natural daylight highlights.',
    brightness: 4,
    contrast: 14,
    saturation: 8,
    warmth: -4,
    tint: -16,
    fade: 16,
    vignette: 14,
    shadowTint: [-8, 12, 6],
  },

  // Colorful
  {
    id: 'hyper-pop',
    name: 'Hyper Vivid Pop',
    category: 'Colorful',
    description: 'Increases color intensity dramatically for energetic music edits.',
    brightness: 6,
    contrast: 20,
    saturation: 52,
    warmth: 6,
    tint: 2,
    fade: 0,
    vignette: 8,
  },
  {
    id: 'vibrant-boost',
    name: 'Vibrant',
    category: 'Colorful',
    description: 'Increases overall color intensity cleanly while preserving highlight balance.',
    brightness: 4,
    contrast: 14,
    saturation: 40,
    warmth: 4,
    tint: 0,
    fade: 0,
    vignette: 4,
  },
  {
    id: 'candy-pastel',
    name: 'Candy Pastel',
    category: 'Colorful',
    description: 'Airy lifted brights with playful pink-warm color pop.',
    brightness: 12,
    contrast: -4,
    saturation: 26,
    warmth: 12,
    tint: 18,
    fade: 10,
    vignette: 0,
  },

  // Social Media
  {
    id: 'tiktok-clean',
    name: 'Creator Crisp HD',
    category: 'Social Media',
    description: 'Balanced contrast and crisp clarity tuned for short-form social feeds.',
    brightness: 6,
    contrast: 16,
    saturation: 20,
    warmth: 8,
    tint: 2,
    fade: 2,
    vignette: 8,
  },
  {
    id: 'reels-aesthetic',
    name: 'Aesthetic Soft',
    category: 'Social Media',
    description: 'Popular warm neutral fade keeping natural skin tones smooth.',
    brightness: 6,
    contrast: 8,
    saturation: -8,
    warmth: 14,
    tint: 4,
    fade: 16,
    vignette: 12,
  },
  {
    id: 'social-clear-bright',
    name: 'Clear Feed Bright',
    category: 'Social Media',
    description: 'Clean airy brightness boost making products and talking-head clips stand out.',
    brightness: 12,
    contrast: 12,
    saturation: 10,
    warmth: 4,
    tint: 0,
    fade: 4,
    vignette: 4,
  },

  // Custom
  {
    id: 'custom-neutral',
    name: 'Custom Grade Base',
    category: 'Custom',
    description: 'Neutral starting point for manually dialing brightness, contrast, warmth, and tint.',
    brightness: 0,
    contrast: 0,
    saturation: 0,
    warmth: 0,
    tint: 0,
    fade: 0,
    vignette: 0,
  },

  // ================= PREMIUM COLLECTION (VEXORA PREMIUM PASS) =================
  {
    id: 'premium-vintage-film',
    name: 'Vintage Film',
    category: 'Vintage',
    description: 'Warm archival print curve with mellow highlights, sepia undertones, and lifted blacks.',
    brightness: 4,
    contrast: 10,
    saturation: -16,
    warmth: 24,
    tint: 2,
    fade: 22,
    vignette: 24,
    sepia: 0.28,
    isPremium: true,
  },
  {
    id: 'premium-warm-sunset',
    name: 'Warm Sunset',
    category: 'Warm',
    description: 'Deep golden-amber horizon warmth with rich coral highlights.',
    brightness: 6,
    contrast: 14,
    saturation: 22,
    warmth: 44,
    tint: 10,
    fade: 4,
    vignette: 14,
    highlightTint: [24, 10, -14],
    isPremium: true,
  },
  {
    id: 'premium-cold-blue',
    name: 'Cold Blue',
    category: 'Cool',
    description: 'Crisp steel-blue temperature grading with cool arctic shadows.',
    brightness: 2,
    contrast: 18,
    saturation: -8,
    warmth: -42,
    tint: -6,
    fade: 6,
    vignette: 18,
    shadowTint: [-14, 4, 22],
    isPremium: true,
  },
  {
    id: 'premium-moody-dark',
    name: 'Moody Dark',
    category: 'Moody',
    description: 'Low-key theatrical grade with deep shadows, desaturated tones, and strong edge focus.',
    brightness: -12,
    contrast: 28,
    saturation: -28,
    warmth: -12,
    tint: -6,
    fade: 8,
    vignette: 38,
    shadowTint: [-10, 4, 12],
    isPremium: true,
  },
  {
    id: 'premium-dreamy-soft',
    name: 'Dreamy Soft',
    category: 'Aesthetic',
    description: 'Airy lifted shadows and delicate pastel bloom for soft editorial montages.',
    brightness: 12,
    contrast: -10,
    saturation: -6,
    warmth: 10,
    tint: 14,
    fade: 24,
    vignette: 8,
    highlightTint: [14, 10, 16],
    isPremium: true,
  },
  {
    id: 'premium-neon-night',
    name: 'Neon Night',
    category: 'Night',
    description: 'High-contrast midnight look accentuating electric blues, pinks, and street signage.',
    brightness: -8,
    contrast: 30,
    saturation: 32,
    warmth: -24,
    tint: 20,
    fade: 2,
    vignette: 34,
    shadowTint: [-14, 6, 24],
    highlightTint: [18, -6, 20],
    isPremium: true,
  },
  {
    id: 'premium-bw-classic',
    name: 'Black and White Classic',
    category: 'Black and White',
    description: 'Timeless silver-halide monochrome with balanced midtones and crisp blacks.',
    brightness: 2,
    contrast: 28,
    saturation: -100,
    warmth: 0,
    tint: 0,
    fade: 6,
    vignette: 20,
    isPremium: true,
  },
  {
    id: 'premium-faded-film',
    name: 'Faded Film',
    category: 'Film',
    description: 'Sun-aged matte black point with gentle contrast and authentic analog softness.',
    brightness: 6,
    contrast: -12,
    saturation: -18,
    warmth: 12,
    tint: 4,
    fade: 34,
    vignette: 14,
    isPremium: true,
  },
  {
    id: 'premium-retro-90s',
    name: 'Retro 90s',
    category: 'Retro',
    description: 'Nostalgic 1990s film stock cast with cool shadows and warm skin midtones.',
    brightness: 4,
    contrast: 12,
    saturation: -8,
    warmth: -6,
    tint: -12,
    fade: 20,
    vignette: 22,
    shadowTint: [-6, 10, 12],
    isPremium: true,
  },
  {
    id: 'premium-vhs-retro',
    name: 'VHS Retro',
    category: 'Retro',
    description: '90s home camcorder color matrix with lifted analog blacks and magenta-cyan shift.',
    brightness: 2,
    contrast: 10,
    saturation: 14,
    warmth: -10,
    tint: 16,
    fade: 24,
    vignette: 26,
    isPremium: true,
  },
  {
    id: 'premium-portrait-soft',
    name: 'Portrait Soft',
    category: 'Portrait',
    description: 'Gentle flattering skin warmth with softened shadow contrast for close-up portraits.',
    brightness: 10,
    contrast: 2,
    saturation: 6,
    warmth: 16,
    tint: 8,
    fade: 14,
    vignette: 8,
    highlightTint: [14, 8, -2],
    isPremium: true,
  },
  {
    id: 'premium-landscape-pop',
    name: 'Landscape Pop',
    category: 'Landscape',
    description: 'Scenic clarity boost enriching sky blues, foliage greens, and horizon depth.',
    brightness: 4,
    contrast: 24,
    saturation: 28,
    warmth: 4,
    tint: -6,
    fade: 0,
    vignette: 12,
    isPremium: true,
  },
  {
    id: 'premium-high-contrast',
    name: 'High Contrast',
    category: 'Movie',
    description: 'Punchy dramatic S-curve contrast with deep blacks and crisp specular highlights.',
    brightness: -2,
    contrast: 44,
    saturation: 8,
    warmth: 0,
    tint: 0,
    fade: 0,
    vignette: 22,
    isPremium: true,
  },
  {
    id: 'premium-matte-look',
    name: 'Matte Look',
    category: 'Fashion',
    description: 'Editorial low-contrast matte finish with flat charcoal shadows and muted color.',
    brightness: 4,
    contrast: -8,
    saturation: -22,
    warmth: 6,
    tint: 2,
    fade: 30,
    vignette: 16,
    isPremium: true,
  },
  {
    id: 'premium-pastel',
    name: 'Pastel',
    category: 'Aesthetic',
    description: 'Bright creamy pastel color wash with airy whites and gentle rose warmth.',
    brightness: 14,
    contrast: -12,
    saturation: 10,
    warmth: 10,
    tint: 16,
    fade: 22,
    vignette: 4,
    isPremium: true,
  },
  {
    id: 'premium-cyberpunk',
    name: 'Cyberpunk',
    category: 'Night',
    description: 'Futuristic cyan shadows colliding with electric neon magenta highlights.',
    brightness: -6,
    contrast: 32,
    saturation: 38,
    warmth: -30,
    tint: 24,
    fade: 2,
    vignette: 34,
    shadowTint: [-18, 14, 28],
    highlightTint: [26, -10, 24],
    isPremium: true,
  },
];

export function getFilterDefinition(filterId: string): FilterDefinition | undefined {
  return FILTER_CATALOG.find((f) => f.id === filterId);
}

export function createFilterInstanceFromDef(def: FilterDefinition, intensityOverride?: number): FilterInstance {
  return {
    id: `flt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    filterId: def.id,
    name: def.name,
    enabled: true,
    intensity: intensityOverride ?? 100,
    opacity: 1,
    brightness: def.brightness,
    contrast: def.contrast,
    saturation: def.saturation,
    warmth: def.warmth,
    tint: def.tint,
    blendMode: 'source-over',
  };
}

/**
 * Deterministic per-pixel grading filter execution onto a Canvas2D context.
 */
export function applyFilterInstanceToCanvas(
  canvas: HTMLCanvasElement,
  filter: FilterInstance
): void {
  if (!filter.enabled) return;
  const strength = clamp((filter.intensity ?? 100) / 100, 0, 1.5) * clamp(filter.opacity ?? 1, 0, 1);
  if (strength <= 0.005) return;

  const def = getFilterDefinition(filter.filterId);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  const brightOff = (filter.brightness || 0) * 2.1 * strength;
  const contrastNorm = (filter.contrast || 0) * strength;
  const cFactor = (259 * (contrastNorm * 1.4 + 255)) / (255 * (259 - clamp(contrastNorm * 1.4, -200, 245)));
  const satFactor = clamp(1 + ((filter.saturation || 0) / 100) * strength, 0, 2.5);
  const warm = (filter.warmth || 0) * 1.2 * strength;
  const tint = (filter.tint || 0) * 1.0 * strength;
  const fadeLift = (def?.fade || 0) * 1.1 * strength;
  const sepiaAmt = clamp((def?.sepia || 0) * strength, 0, 1);
  const shadowTint = def?.shadowTint;
  const highlightTint = def?.highlightTint;

  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    let r = d[i];
    let g = d[i + 1];
    let b = d[i + 2];

    // White balance & tint
    r += warm + tint * 0.45;
    g -= tint * 0.6;
    b -= warm - tint * 0.45;

    // Brightness
    r += brightOff;
    g += brightOff;
    b += brightOff;

    // Contrast
    r = cFactor * (r - 128) + 128;
    g = cFactor * (g - 128) + 128;
    b = cFactor * (b - 128) + 128;

    // Split tone shadows/highlights
    const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    if (shadowTint && luma < 0.5) {
      const wShadow = (1 - luma * 2) * strength;
      r += shadowTint[0] * wShadow;
      g += shadowTint[1] * wShadow;
      b += shadowTint[2] * wShadow;
    }
    if (highlightTint && luma > 0.5) {
      const wHigh = ((luma - 0.5) * 2) * strength;
      r += highlightTint[0] * wHigh;
      g += highlightTint[1] * wHigh;
      b += highlightTint[2] * wHigh;
    }

    // Sepia mix if preset specifies it
    if (sepiaAmt > 0.01) {
      const sr = r * 0.393 + g * 0.769 + b * 0.189;
      const sg = r * 0.349 + g * 0.686 + b * 0.168;
      const sb = r * 0.272 + g * 0.534 + b * 0.131;
      r = r * (1 - sepiaAmt) + sr * sepiaAmt;
      g = g * (1 - sepiaAmt) + sg * sepiaAmt;
      b = b * (1 - sepiaAmt) + sb * sepiaAmt;
    }

    // Saturation
    const lum2 = 0.299 * r + 0.587 * g + 0.114 * b;
    r = lum2 + (r - lum2) * satFactor;
    g = lum2 + (g - lum2) * satFactor;
    b = lum2 + (b - lum2) * satFactor;

    // Fade lifted black floor
    if (fadeLift > 0.1) {
      r = Math.max(fadeLift, r);
      g = Math.max(fadeLift, g);
      b = Math.max(fadeLift, b);
    }

    d[i] = clamp(Math.round(r), 0, 255);
    d[i + 1] = clamp(Math.round(g), 0, 255);
    d[i + 2] = clamp(Math.round(b), 0, 255);
  }

  ctx.putImageData(imgData, 0, 0);

  // Optical vignette
  const vig = clamp(((def?.vignette || 0) * strength) / 100, 0, 0.85);
  if (vig > 0.02) {
    ctx.save();
    const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.28, w / 2, h / 2, Math.max(w, h) * 0.72);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(0,0,0,${vig.toFixed(2)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}

export function drawFilterSampleBase(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#1e3a8a');
  sky.addColorStop(0.55, '#db2777');
  sky.addColorStop(1, '#0f172a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  const sun = ctx.createRadialGradient(w * 0.68, h * 0.36, 4, w * 0.68, h * 0.36, w * 0.28);
  sun.addColorStop(0, '#fef08a');
  sun.addColorStop(1, 'rgba(250,204,21,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#090910';
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, h * 0.72);
  ctx.quadraticCurveTo(w * 0.3, h * 0.56, w * 0.55, h * 0.74);
  ctx.quadraticCurveTo(w * 0.8, h * 0.64, w, h * 0.78);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // Warm portrait-like tone swatch & foliage tone so Warm/Cool/Nature/Portrait filters show clearly
  ctx.fillStyle = '#f5bfa0';
  ctx.beginPath();
  ctx.arc(w * 0.3, h * 0.44, Math.max(8, h * 0.14), 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#15803d';
  ctx.beginPath();
  ctx.arc(w * 0.82, h * 0.72, Math.max(8, h * 0.16), 0, Math.PI * 2);
  ctx.fill();
}

export function renderFilterBeforeAfterCanvas(
  canvas: HTMLCanvasElement,
  def: FilterDefinition,
  intensity = 100,
  splitRatio = 0.5
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const splitX = clamp(Math.round(w * splitRatio), 1, w - 1);

  const graded = document.createElement('canvas');
  graded.width = w;
  graded.height = h;
  const gctx = graded.getContext('2d')!;
  drawFilterSampleBase(gctx, w, h);
  applyFilterInstanceToCanvas(graded, createFilterInstanceFromDef(def, intensity));

  ctx.clearRect(0, 0, w, h);
  // Left = Before (Raw)
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, splitX, h);
  ctx.clip();
  drawFilterSampleBase(ctx, w, h);
  ctx.restore();

  // Right = After (Filtered)
  ctx.save();
  ctx.beginPath();
  ctx.rect(splitX, 0, w - splitX, h);
  ctx.clip();
  ctx.drawImage(graded, 0, 0);
  ctx.restore();

  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillRect(splitX - 1, 0, 2, h);
}

const filterThumbCache = new Map<string, string>();

export function getFilterThumbnailUrl(def: FilterDefinition): string {
  const cached = filterThumbCache.get(def.id);
  if (cached) return cached;
  try {
    const w = 140;
    const h = 84;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    drawFilterSampleBase(ctx, w, h);
    applyFilterInstanceToCanvas(c, createFilterInstanceFromDef(def));
    const url = c.toDataURL('image/jpeg', 0.82);
    filterThumbCache.set(def.id, url);
    return url;
  } catch {
    return '';
  }
}
