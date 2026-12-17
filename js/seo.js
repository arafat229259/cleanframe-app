/**
 * Offline SEO Engine for Facebook & Instagram images.
 * Generates clean filenames, alt-text, keyword sets, and removes AI signatures.
 */

const AI_FORBIDDEN_WORDS = [
  'chatgpt', 'openai', 'dall-e', 'dalle', 'gemini', 'imagen',
  'midjourney', 'stable-diffusion', 'stablediffusion', 'comfyui',
  'automatic1111', 'firefly', 'synthid', 'c2pa', 'ai-generated',
  'aigenerated', 'trainedalgorithmicmedia', 'digitalsourcetype',
  'leonardo', 'flux', 'bing-image', 'bingimage', 'artificial',
  'prompt', 'mid-journey', 'generative', 'synthetic'
];

const AI_WORD_REGEX = new RegExp(
  `\\b(${AI_FORBIDDEN_WORDS.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`,
  'gi'
);

/**
 * Removes known AI-tool names and generator tokens from user/source strings.
 * @param {string} input
 * @returns {string}
 */
export function stripAiTerms(input) {
  if (!input || typeof input !== 'string') return '';
  return input
    .replace(AI_WORD_REGEX, '')
    .replace(/\bAI\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Converts text into a clean, lowercase, SEO-friendly filename stem.
 * @param {string} title
 * @param {{ includeDate?: boolean, fallbackStem?: string }} [opts]
 * @returns {string}
 */
export function buildSeoFilename(title, opts = {}) {
  const { includeDate = true, fallbackStem = 'photo-capture' } = opts;
  const cleaned = stripAiTerms(title)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]+/g, ' ')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 64)
    .replace(/^-|-$/g, '');

  const stem = cleaned || fallbackStem;
  if (!includeDate) return `${stem}.jpg`;

  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${stem}-${y}${m}${d}.jpg`;
}

/**
 * Normalizes comma/hashtag-separated keywords into a deduplicated clean list.
 * @param {string} rawKeywords
 * @returns {string[]}
 */
export function parseKeywords(rawKeywords) {
  if (!rawKeywords || typeof rawKeywords !== 'string') return [];
  const seen = new Set();
  const out = [];
  const parts = rawKeywords.split(/[,\n;|]+/);
  for (const part of parts) {
    const clean = stripAiTerms(part.replace(/^#+/, '').trim()).replace(/\s+/g, ' ');
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
    if (out.length >= 20) break;
  }
  return out;
}

/**
 * Builds clean Instagram/Facebook hashtags from keywords.
 * @param {string[]} keywords
 * @param {number} [limit=10]
 * @returns {string}
 */
export function formatHashtags(keywords, limit = 10) {
  return keywords
    .slice(0, limit)
    .map((k) => {
      const tag = k.replace(/[^a-zA-Z0-9\u0980-\u09FF]+/g, '');
      return tag ? `#${tag}` : '';
    })
    .filter(Boolean)
    .join(' ');
}

/**
 * Generates clean natural-language Alt Text and keyword suggestions offline.
 * @param {{ title?: string, keywords?: string, creator?: string, platform?: string, originalName?: string }} input
 * @returns {{ title: string, altText: string, keywords: string, hashtags: string, filename: string }}
 */
export function generateOfflineSeoBundle(input = {}) {
  let baseTitle = stripAiTerms(input.title || '');
  if (!baseTitle && input.originalName) {
    const noExt = input.originalName.replace(/\.[^.]+$/, '');
    const cleanedName = stripAiTerms(noExt)
      .replace(/[_-]+/g, ' ')
      .replace(/\b(img|image|photo|dsc|pxl|chatgpt|gemini|unnamed|download)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleanedName && cleanedName.length > 2 && !/^\d+$/.test(cleanedName)) {
      baseTitle = cleanedName.replace(/\b\w/g, (c) => c.toUpperCase());
    }
  }
  if (!baseTitle) {
    baseTitle = 'Natural Everyday Moment';
  }

  const parsedKw = parseKeywords(input.keywords || '');
  const defaultKw = parsedKw.length
    ? parsedKw
    : ['photography', 'daily life', 'lifestyle', 'story', 'portrait', 'natural light'];

  const kwText = defaultKw.join(', ');
  const creator = stripAiTerms(input.creator || '');
  const platformLabel =
    input.platform === 'instagram'
      ? 'Instagram feed'
      : input.platform === 'facebook'
      ? 'Facebook post'
      : 'social media';

  const altParts = [baseTitle];
  if (defaultKw.length) {
    altParts.push(`featuring ${defaultKw.slice(0, 4).join(', ')}`);
  }
  if (creator) {
    altParts.push(`captured by ${creator}`);
  }
  const altText = `${altParts.join(' — ')}.`;

  return {
    title: baseTitle,
    altText,
    keywords: kwText,
    hashtags: formatHashtags(defaultKw, 8),
    filename: buildSeoFilename(baseTitle, { includeDate: true }),
    platformLabel,
  };
}

/**
 * Validates that a metadata text string contains zero known AI signatures.
 * @param {string} text
 * @returns {string[]} Matched forbidden tokens (empty when clean)
 */
export function detectAiTermsInText(text) {
  if (!text) return [];
  const matches = text.match(AI_WORD_REGEX);
  if (!matches) return [];
  return [...new Set(matches.map((m) => m.toLowerCase()))];
}
