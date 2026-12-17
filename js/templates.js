import { DEFAULT_COLOR_ADJUSTMENTS } from './color-engine.js';

const STORAGE_KEY = 'cleanframe_templates_v1';

export const ASPECT_PRESETS = {
  '4:5': {
    key: '4:5',
    label: '4:5 Portrait',
    platformHint: 'IG & FB Feed',
    sizes: [
      { label: 'Standard (1080×1350)', width: 1080, height: 1350 },
      { label: 'Real HD (1440×1800)', width: 1440, height: 1800 },
    ],
  },
  '9:16': {
    key: '9:16',
    label: '9:16 Story / Reel',
    platformHint: 'Reels & Stories',
    sizes: [
      { label: 'Full HD (1080×1920)', width: 1080, height: 1920 },
      { label: 'High-Res (1440×2560)', width: 1440, height: 2560 },
    ],
  },
  '1:1': {
    key: '1:1',
    label: '1:1 Square',
    platformHint: 'IG & FB Grid',
    sizes: [
      { label: 'Standard (1080×1080)', width: 1080, height: 1080 },
      { label: 'Real HD (1440×1440)', width: 1440, height: 1440 },
    ],
  },
  '16:9': {
    key: '16:9',
    label: '16:9 Landscape',
    platformHint: 'FB Post & Cover',
    sizes: [
      { label: 'Full HD (1920×1080)', width: 1920, height: 1080 },
      { label: '2K Crisp (2048×1152)', width: 2048, height: 1152 },
    ],
  },
  custom: {
    key: 'custom',
    label: 'Custom Size',
    platformHint: 'Any Width × Height',
    sizes: [],
  },
};

export const BUILTIN_TEMPLATES = [
  {
    id: 'tpl-live-school-bd',
    name: 'Live School BD',
    builtin: true,
    ratioKey: '4:5',
    width: 1440,
    height: 1800,
    fitMode: 'cover',
    frameColor: '#111318',
    framePadding: 0,
    frameRadius: 0,
    blurAmount: 18,
    footerMode: 'liveschoolbd',
    footerSrc: 'assets/liveschoolbd-footer.png',
    footerBg: '#000407',
    footerHeightPct: 3.3,
    overlayBadgeSrc: '',
    phoneProfileId: 'iphone16pro',
    quality: 1.0,
    color: { ...DEFAULT_COLOR_ADJUSTMENTS },
    seoDefaults: {
      platform: 'both',
      keywords: 'live school bd, education, bangladesh, study, learning',
      creator: 'Live School BD',
    },
  },
  {
    id: 'tpl-bugmohol',
    name: 'bugmohol',
    builtin: true,
    ratioKey: '4:5',
    width: 1440,
    height: 1800,
    fitMode: 'cover',
    frameColor: '#111318',
    framePadding: 0,
    frameRadius: 0,
    blurAmount: 18,
    footerMode: 'bugmohol',
    footerSrc: 'assets/bugmohol-footer.png',
    footerBg: '#1C1C1C',
    footerHeightPct: 3.5,
    overlayBadgeSrc: 'assets/bugmohol-badge.png',
    overlayBadgeWidthPct: 8.2,
    overlayBadgeRightPct: 5.85,
    overlayBadgeTopPct: 5.0,
    phoneProfileId: 'iphone16pro',
    quality: 1.0,
    color: { ...DEFAULT_COLOR_ADJUSTMENTS },
    seoDefaults: {
      platform: 'both',
      keywords: 'bugmohol, cybersecurity, tech news, bangladesh, technology',
      creator: 'Bug Mohol',
    },
  },
  {
    id: 'tpl-ig-portrait-clean',
    name: 'IG Portrait 4:5 · Natural',
    builtin: true,
    ratioKey: '4:5',
    width: 1440,
    height: 1800,
    fitMode: 'cover',
    frameColor: '#111318',
    framePadding: 0,
    frameRadius: 0,
    blurAmount: 18,
    footerMode: 'none',
    footerSrc: '',
    footerBg: '#000407',
    footerHeightPct: 3.3,
    overlayBadgeSrc: '',
    phoneProfileId: 'iphone16pro',
    quality: 1.0,
    color: { ...DEFAULT_COLOR_ADJUSTMENTS, vibrance: 10, sharpness: 12 },
    seoDefaults: {
      platform: 'instagram',
      keywords: 'portrait, lifestyle, natural light, photography',
      creator: '',
    },
  },
  {
    id: 'tpl-reels-blur-frame',
    name: 'Story / Reel 9:16 · Blur Frame',
    builtin: true,
    ratioKey: '9:16',
    width: 1080,
    height: 1920,
    fitMode: 'blur-frame',
    frameColor: '#0F1115',
    framePadding: 4,
    frameRadius: 18,
    blurAmount: 22,
    footerMode: 'none',
    footerSrc: '',
    footerBg: '#000407',
    footerHeightPct: 3.3,
    overlayBadgeSrc: '',
    phoneProfileId: 's24ultra',
    quality: 1.0,
    color: { ...DEFAULT_COLOR_ADJUSTMENTS, vibrance: 12, highlights: -8 },
    seoDefaults: {
      platform: 'both',
      keywords: 'story, reel, daily, mobile photo',
      creator: '',
    },
  },
  {
    id: 'tpl-square-studio-frame',
    name: 'Square 1:1 · Matte Border',
    builtin: true,
    ratioKey: '1:1',
    width: 1440,
    height: 1440,
    fitMode: 'color-frame',
    frameColor: '#F6F4EF',
    framePadding: 6,
    frameRadius: 8,
    blurAmount: 18,
    footerMode: 'none',
    footerSrc: '',
    footerBg: '#000407',
    footerHeightPct: 3.3,
    overlayBadgeSrc: '',
    phoneProfileId: 'pixel9pro',
    quality: 1.0,
    color: { ...DEFAULT_COLOR_ADJUSTMENTS, contrast: 6, vibrance: 8 },
    seoDefaults: {
      platform: 'both',
      keywords: 'minimal, gallery, photography, aesthetic',
      creator: '',
    },
  },
  {
    id: 'tpl-fb-wide-crisp',
    name: 'FB Landscape 16:9 · Crisp',
    builtin: true,
    ratioKey: '16:9',
    width: 1920,
    height: 1080,
    fitMode: 'cover',
    frameColor: '#111318',
    framePadding: 0,
    frameRadius: 0,
    blurAmount: 16,
    footerMode: 'none',
    footerSrc: '',
    footerBg: '#000407',
    footerHeightPct: 3.3,
    overlayBadgeSrc: '',
    phoneProfileId: 'iphone15',
    quality: 1.0,
    color: { ...DEFAULT_COLOR_ADJUSTMENTS, brightness: 4, highlights: -6, sharpness: 14 },
    seoDefaults: {
      platform: 'facebook',
      keywords: 'landscape, travel, moment, capture',
      creator: '',
    },
  },
];

function cloneTemplate(tpl) {
  return {
    ...tpl,
    quality: 1.0,
    color: { ...DEFAULT_COLOR_ADJUSTMENTS, ...(tpl.color || {}) },
    seoDefaults: { ...(tpl.seoDefaults || {}) },
  };
}

/**
 * Loads all templates (built-ins merged with user-saved custom templates).
 */
export function loadTemplates() {
  let saved = [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) saved = parsed;
    }
  } catch {
    saved = [];
  }

  const byId = new Map();
  for (const t of BUILTIN_TEMPLATES) {
    byId.set(t.id, cloneTemplate(t));
  }
  for (const t of saved) {
    if (t && t.id && t.name) {
      byId.set(t.id, cloneTemplate(t));
    }
  }
  return Array.from(byId.values());
}

function persistTemplates(list) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function saveUserTemplate(template) {
  const list = loadTemplates();
  const id = template.id || `tpl-user-${Date.now().toString(36)}`;
  const entry = cloneTemplate({
    ...template,
    id,
    builtin: Boolean(template.builtin),
  });
  const idx = list.findIndex((t) => t.id === id);
  if (idx >= 0) {
    list[idx] = entry;
  } else {
    list.unshift(entry);
  }
  persistTemplates(list);
  return { list, saved: entry };
}

export function deleteUserTemplate(id) {
  const isBuiltin = BUILTIN_TEMPLATES.some((b) => b.id === id);
  if (isBuiltin) return loadTemplates();
  const list = loadTemplates().filter((t) => t.id !== id);
  persistTemplates(list);
  return list;
}
