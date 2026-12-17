/**
 * Lightweight, cross-browser pixel color grading engine.
 * Works identically on Android Chrome, iOS Safari, and Desktop without WebGL incompatibilities.
 */

export const DEFAULT_COLOR_ADJUSTMENTS = Object.freeze({
  vibrance: 0,
  saturation: 0,
  brightness: 0,
  highlights: 0,
  shadows: 0,
  contrast: 0,
  warmth: 0,
  sharpness: 0,
  grain: 0,
});

function clampByte(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Checks whether all adjustments are at default neutral values.
 * @param {typeof DEFAULT_COLOR_ADJUSTMENTS} adj
 */
export function isNeutralAdjustments(adj) {
  return (
    !adj ||
    (adj.vibrance === 0 &&
      adj.saturation === 0 &&
      adj.brightness === 0 &&
      adj.highlights === 0 &&
      adj.shadows === 0 &&
      adj.contrast === 0 &&
      adj.warmth === 0 &&
      adj.sharpness === 0 &&
      adj.grain === 0)
  );
}

/**
 * Applies color, tone, sharpness, and micro-grain to an ImageData buffer in-place.
 * Uses a fast precomputed tonal LUT + single-pass per-pixel chroma pass.
 * @param {ImageData} imageData
 * @param {Partial<typeof DEFAULT_COLOR_ADJUSTMENTS>} adjustments
 */
export function applyColorAdjustments(imageData, adjustments) {
  const adj = { ...DEFAULT_COLOR_ADJUSTMENTS, ...adjustments };
  if (isNeutralAdjustments(adj)) return imageData;

  const data = imageData.data;
  const len = data.length;
  const width = imageData.width;
  const height = imageData.height;

  // Build 256-entry tonal LUT for Brightness + Contrast + Highlights + Shadows
  const hasTone =
    adj.brightness !== 0 ||
    adj.contrast !== 0 ||
    adj.highlights !== 0 ||
    adj.shadows !== 0;

  const toneLut = new Uint8ClampedArray(256);
  const brightOffset = (adj.brightness / 100) * 64;
  const contrastFactor = Math.pow((adj.contrast + 100) / 100, 1.65);
  const highAmt = (adj.highlights / 100) * 58;
  const shadAmt = (adj.shadows / 100) * 58;

  for (let i = 0; i < 256; i++) {
    let v = i;
    if (hasTone) {
      const norm = v / 255;
      // Shadows & Highlights recovery/boost
      if (shadAmt !== 0) {
        const sw = 1 - smoothstep(0.0, 0.52, norm);
        v += shadAmt * sw;
      }
      if (highAmt !== 0) {
        const hw = smoothstep(0.45, 1.0, norm);
        v += highAmt * hw;
      }
      // Brightness
      v += brightOffset;
      // Contrast around perceptual midpoint
      v = (v - 127.5) * contrastFactor + 127.5;
    }
    toneLut[i] = clampByte(Math.round(v));
  }

  const satMult = 1 + adj.saturation / 100;
  const vibAmt = (adj.vibrance / 100) * 1.15;
  const warmR = (adj.warmth / 100) * 24;
  const warmB = -(adj.warmth / 100) * 24;
  const hasColor =
    adj.saturation !== 0 || adj.vibrance !== 0 || adj.warmth !== 0;

  // Grain PRNG state (xorshift32)
  const grainStrength = adj.grain > 0 ? adj.grain * 1.1 : 0;
  let rng = 0x12345678;

  for (let i = 0; i < len; i += 4) {
    let r = hasTone ? toneLut[data[i]] : data[i];
    let g = hasTone ? toneLut[data[i + 1]] : data[i + 1];
    let b = hasTone ? toneLut[data[i + 2]] : data[i + 2];

    if (hasColor) {
      // Warmth shift
      if (warmR !== 0) {
        r += warmR;
        b += warmB;
      }

      // Perceptual luminance
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      // Global saturation
      if (adj.saturation !== 0) {
        r = lum + (r - lum) * satMult;
        g = lum + (g - lum) * satMult;
        b = lum + (b - lum) * satMult;
      }

      // Skin-aware Vibrance
      if (vibAmt !== 0) {
        const maxC = r > g ? (r > b ? r : b) : g > b ? g : b;
        const minC = r < g ? (r < b ? r : b) : g < b ? g : b;
        const chroma = (maxC - minC) / 255;
        // Boost muted colors strongly; protect already saturated & skin-tone hues
        let skinProtect = 1.0;
        if (r > g && g >= b && r - b > 18) {
          skinProtect = 0.45;
        }
        const boost = 1 + vibAmt * (1 - chroma) * skinProtect;
        r = lum + (r - lum) * boost;
        g = lum + (g - lum) * boost;
        b = lum + (b - lum) * boost;
      }
    }

    if (grainStrength > 0) {
      rng ^= rng << 13;
      rng ^= rng >>> 17;
      rng ^= rng << 5;
      const noise = (((rng & 0xff) / 255) - 0.5) * grainStrength;
      r += noise;
      g += noise;
      b += noise;
    }

    data[i] = clampByte(Math.round(r));
    data[i + 1] = clampByte(Math.round(g));
    data[i + 2] = clampByte(Math.round(b));
  }

  // Optional 3x3 Unsharp Mask pass
  if (adj.sharpness > 0 && width >= 3 && height >= 3) {
    applyUnsharpMask(data, width, height, (adj.sharpness / 100) * 0.75);
  }

  return imageData;
}

function applyUnsharpMask(data, w, h, amount) {
  const src = new Uint8ClampedArray(data);
  const stride = w * 4;
  for (let y = 1; y < h - 1; y++) {
    const row = y * stride;
    for (let x = 1; x < w - 1; x++) {
      const idx = row + x * 4;
      for (let c = 0; c < 3; c++) {
        const p = idx + c;
        const center = src[p];
        const blur =
          (src[p - 4] + src[p + 4] + src[p - stride] + src[p + stride]) * 0.25;
        data[p] = clampByte(Math.round(center + (center - blur) * amount));
      }
    }
  }
}
