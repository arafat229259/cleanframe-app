import { applyColorAdjustments, isNeutralAdjustments } from './color-engine.js';

/**
 * Draws a rounded rectangle path cleanly across all browsers.
 */
function traceRoundedRect(ctx, x, y, w, h, r) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

/**
 * Computes pixel height reserved for the bottom footer strip (0 when no footer is active).
 */
export function getFooterHeightPx(totalH, layout) {
  if (!layout || !layout.footerImage) return 0;
  const pct = Math.max(2, Math.min(18, Number(layout.footerHeightPct) || 3.3));
  return Math.max(12, Math.round((totalH * pct) / 100));
}

/**
 * Draws the bottom footer bar flush at the bottom edge of the canvas.
 */
export function drawFooterStrip(ctx, w, h, layout) {
  const footerH = getFooterHeightPx(h, layout);
  if (footerH <= 0 || !layout.footerImage) return;

  const yStart = h - footerH;
  ctx.save();
  ctx.fillStyle = layout.footerBg || '#000407';
  ctx.fillRect(0, yStart, w, footerH);

  const fImg = layout.footerImage;
  const fw = fImg.naturalWidth || fImg.width;
  const fh = fImg.naturalHeight || fImg.height;
  if (fw > 0 && fh > 0) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const scale = Math.min(w / fw, footerH / fh);
    const dw = fw * scale;
    const dh = fh * scale;
    const dx = (w - dw) / 2;
    const dy = yStart + (footerH - dh) / 2;
    ctx.drawImage(fImg, dx, dy, dw, dh);
  }
  ctx.restore();
}

/**
 * Draws the optional top-right corner badge overlay (e.g. Bugmohol "B" mark).
 */
export function drawCornerBadge(ctx, w, h, layout) {
  if (!layout || !layout.overlayBadgeImage) return;
  const bImg = layout.overlayBadgeImage;
  const bw = bImg.naturalWidth || bImg.width;
  const bh = bImg.naturalHeight || bImg.height;
  if (!bw || !bh) return;

  const ref = Math.min(w, h);
  const widthPct = Math.max(2, Math.min(30, Number(layout.overlayBadgeWidthPct) || 8.2));
  const rightPct = Math.max(0, Math.min(25, Number(layout.overlayBadgeRightPct) || 5.85));
  const topPct = Math.max(0, Math.min(25, Number(layout.overlayBadgeTopPct) || 5.0));

  const targetW = Math.max(12, Math.round((ref * widthPct) / 100));
  const targetH = Math.max(12, Math.round((targetW * bh) / bw));
  const x = Math.round(w - targetW - (ref * rightPct) / 100);
  const y = Math.round((ref * topPct) / 100);

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bImg, x, y, targetW, targetH);
  ctx.restore();
}

/**
 * Draws all non-color-graded frame branding overlays (footer strip and corner badge).
 */
export function drawFrameOverlays(ctx, w, h, layout) {
  drawFooterStrip(ctx, w, h, layout);
  drawCornerBadge(ctx, w, h, layout);
}

/**
 * Generates a fast, cross-browser blurred background by multi-step downscale/upscale
 * (works even on older iOS Safari where ctx.filter is unavailable).
 */
function drawUniversalBlurredCover(ctx, img, targetW, targetH, blurPx) {
  const factor = Math.max(8, Math.round(blurPx * 1.4));
  const tinyW = Math.max(16, Math.round(targetW / factor));
  const tinyH = Math.max(16, Math.round(targetH / factor));

  const off = document.createElement('canvas');
  off.width = tinyW;
  off.height = tinyH;
  const octx = off.getContext('2d');
  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = 'high';

  const imgRatio = img.naturalWidth / img.naturalHeight;
  const dstRatio = tinyW / tinyH;
  let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
  if (imgRatio > dstRatio) {
    sw = img.naturalHeight * dstRatio;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / dstRatio;
    sy = (img.naturalHeight - sh) / 2;
  }
  octx.drawImage(img, sx, sy, sw, sh, 0, 0, tinyW, tinyH);

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(off, -12, -12, targetW + 24, targetH + 24);
  ctx.fillStyle = 'rgba(10, 12, 16, 0.22)';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.restore();
}

/**
 * Renders the composed photo region (0 .. photoAreaH) onto a target canvas.
 * When a footer strip is configured, photoAreaH sits flush at the top (y = 0)
 * above the reserved bottom footer area.
 */
export function renderBaseFrame(canvas, img, layout, opts = {}) {
  const w = Math.max(16, Math.round(layout.width));
  const h = Math.max(16, Math.round(layout.height));
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.clearRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  if (!iw || !ih) return ctx;

  const footerH = getFooterHeightPx(h, layout);
  const areaH = Math.max(16, h - footerH);

  const padPct = Math.max(0, Math.min(20, Number(layout.framePadding) || 0)) / 100;
  const padX = Math.round(Math.min(w, areaH) * padPct);
  const padY = padX;
  const innerW = Math.max(16, w - padX * 2);
  const innerH = Math.max(16, areaH - padY * 2);

  const fitMode = layout.fitMode || 'cover';
  const zoom = Math.max(1, Math.min(4, Number(layout.zoom) || 1));
  const panX = Math.max(-1, Math.min(1, Number(layout.panX) || 0));
  const panY = Math.max(-1, Math.min(1, Number(layout.panY) || 0));

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, areaH);
  ctx.clip();

  if (fitMode === 'blur-frame') {
    drawUniversalBlurredCover(ctx, img, w, areaH, Number(layout.blurAmount) || 18);
  } else if (fitMode === 'color-frame') {
    ctx.fillStyle = layout.frameColor || '#111318';
    ctx.fillRect(0, 0, w, areaH);
  } else {
    ctx.fillStyle = '#0F1115';
    ctx.fillRect(0, 0, w, areaH);
  }

  const scaleCover = Math.max(innerW / iw, innerH / ih);
  const scaleContain = Math.min(innerW / iw, innerH / ih);

  const baseScale = fitMode === 'cover' ? scaleCover : scaleContain;
  const finalScale = baseScale * zoom;

  const drawW = iw * finalScale;
  const drawH = ih * finalScale;

  const maxShiftX = Math.max(0, (drawW - innerW) / 2);
  const maxShiftY = Math.max(0, (drawH - innerH) / 2);

  const drawX = padX + (innerW - drawW) / 2 + panX * maxShiftX;
  const drawY = padY + (innerH - drawH) / 2 + panY * maxShiftY;

  const radius =
    fitMode === 'cover' && padPct === 0
      ? 0
      : Math.round(((Number(layout.frameRadius) || 0) / 1080) * Math.min(w, areaH));

  if (radius > 0) {
    const clipX = fitMode === 'cover' ? padX : Math.max(padX, drawX);
    const clipY = fitMode === 'cover' ? padY : Math.max(padY, drawY);
    const clipW = fitMode === 'cover' ? innerW : Math.min(innerW, drawW);
    const clipH = fitMode === 'cover' ? innerH : Math.min(innerH, drawH);
    traceRoundedRect(ctx, clipX, clipY, clipW, clipH, radius);
    ctx.clip();
  } else if (padPct > 0) {
    ctx.beginPath();
    ctx.rect(padX, padY, innerW, innerH);
    ctx.clip();
  }

  ctx.drawImage(img, drawX, drawY, drawW, drawH);
  ctx.restore();

  if (opts.drawFooter !== false) {
    drawFrameOverlays(ctx, w, h, layout);
  }

  return ctx;
}

/**
 * Renders full-resolution graded canvas and returns a clean 100%-quality JPEG Uint8Array.
 */
export async function renderExportJpegBytes(img, layout, colorAdjustments, quality = 1.0) {
  const exportCanvas = document.createElement('canvas');
  const ctx = renderBaseFrame(exportCanvas, img, layout, { drawFooter: false });
  const w = exportCanvas.width;
  const h = exportCanvas.height;
  const footerH = getFooterHeightPx(h, layout);
  const photoAreaH = Math.max(16, h - footerH);

  if (!isNeutralAdjustments(colorAdjustments)) {
    const imgData = ctx.getImageData(0, 0, w, photoAreaH);
    applyColorAdjustments(imgData, colorAdjustments);
    ctx.putImageData(imgData, 0, 0);
  }

  drawFrameOverlays(ctx, w, h, layout);

  const q = Math.max(0.5, Math.min(1.0, Number(quality) || 1.0));
  const blob = await new Promise((resolve, reject) => {
    exportCanvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Canvas JPEG encoding failed'))),
      'image/jpeg',
      q
    );
  });

  const buf = await blob.arrayBuffer();
  return {
    jpegBytes: new Uint8Array(buf),
    width: w,
    height: h,
  };
}
