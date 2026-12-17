import {
  DEFAULT_COLOR_ADJUSTMENTS,
  applyColorAdjustments,
  isNeutralAdjustments,
} from './color-engine.js';
import {
  PHONE_PROFILES,
  assembleCleanJpeg,
  inspectImageMetadata,
} from './metadata.js';
import {
  drawFrameOverlays,
  getFooterHeightPx,
  renderBaseFrame,
  renderExportJpegBytes,
} from './renderer.js';
import {
  buildSeoFilename,
  formatHashtags,
  generateOfflineSeoBundle,
  parseKeywords,
} from './seo.js';
import {
  ASPECT_PRESETS,
  deleteUserTemplate,
  loadTemplates,
  saveUserTemplate,
} from './templates.js';

const COLOR_SLIDERS = [
  { key: 'vibrance', label: 'Vibrance', min: -100, max: 100 },
  { key: 'saturation', label: 'Saturation', min: -100, max: 100 },
  { key: 'brightness', label: 'Brightness', min: -100, max: 100 },
  { key: 'highlights', label: 'Highlights', min: -100, max: 100 },
  { key: 'shadows', label: 'Shadows', min: -100, max: 100 },
  { key: 'contrast', label: 'Contrast', min: -100, max: 100 },
  { key: 'warmth', label: 'Warmth', min: -100, max: 100 },
  { key: 'sharpness', label: 'Sharpness', min: 0, max: 100 },
  { key: 'grain', label: 'Sensor Micro-Grain', min: 0, max: 25 },
];

const state = {
  photos: [], // { id, name, url, img, inspection, zoom, panX, panY }
  activePhotoIdx: 0,
  templates: [],
  activeTemplateId: 'tpl-live-school-bd',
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
  overlayBadgeWidthPct: 8.2,
  overlayBadgeRightPct: 5.85,
  overlayBadgeTopPct: 5.0,
  quality: 1.0,
  color: { ...DEFAULT_COLOR_ADJUSTMENTS },
  phoneProfileId: 'iphone16pro',
  customPhone: {
    make: 'Apple',
    model: 'iPhone 16',
    software: '18.2',
    lensMake: 'Apple',
    lensModel: 'iPhone 16 main camera 26mm f/1.6',
    focalLength: [596, 100],
    focalLength35mm: 26,
    fNumber: [16, 10],
    exposureTime: [1, 120],
    iso: 64,
  },
  seo: {
    title: '',
    altText: '',
    keywords: 'portrait, lifestyle, natural light, photography',
    creator: '',
    platform: 'both',
  },
  compareOriginal: false,
  basePreviewImageData: null,
  deferredInstallPrompt: null,
  exports: [], // { filename, blob, url, width, height, verification }
};

const el = {};
let previewBufferCanvas = null;
let toastTimer = null;
const footerImageCache = new Map();

function loadFooterImage(src) {
  if (!src) return Promise.resolve(null);
  if (footerImageCache.has(src)) return Promise.resolve(footerImageCache.get(src));
  return new Promise((resolve) => {
    const im = new Image();
    im.onload = () => {
      footerImageCache.set(src, im);
      resolve(im);
    };
    im.onerror = () => resolve(null);
    im.src = src;
  });
}

function $(id) {
  return document.getElementById(id);
}

function showToast(msg) {
  el.toast.textContent = msg;
  el.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.toast.classList.add('hidden');
  }, 2400);
}

function activePhoto() {
  return state.photos[state.activePhotoIdx] || null;
}

function getActivePhoneSpec() {
  if (state.phoneProfileId === 'custom') {
    return {
      ...state.customPhone,
      make: el.customMake.value.trim() || 'Apple',
      model: el.customModel.value.trim() || 'iPhone 16',
      software: el.customSoftware.value.trim() || '18.2',
      iso: Number(el.customIso.value) || 64,
    };
  }
  const base = PHONE_PROFILES[state.phoneProfileId] || PHONE_PROFILES.iphone16pro;
  return {
    ...base,
    exposureTime: state.customPhone._overrideExposure || base.exposureTime,
    iso: state.customPhone._overrideIso || base.iso,
  };
}

function buildLayoutObject(photo) {
  return {
    width: state.width,
    height: state.height,
    fitMode: state.fitMode,
    frameColor: state.frameColor,
    framePadding: state.framePadding,
    frameRadius: state.frameRadius,
    blurAmount: state.blurAmount,
    footerImage: state.footerSrc ? footerImageCache.get(state.footerSrc) || null : null,
    footerBg: state.footerBg,
    footerHeightPct: state.footerHeightPct,
    overlayBadgeImage: state.overlayBadgeSrc ? footerImageCache.get(state.overlayBadgeSrc) || null : null,
    overlayBadgeWidthPct: state.overlayBadgeWidthPct,
    overlayBadgeRightPct: state.overlayBadgeRightPct,
    overlayBadgeTopPct: state.overlayBadgeTopPct,
    zoom: photo ? photo.zoom : 1,
    panX: photo ? photo.panX : 0,
    panY: photo ? photo.panY : 0,
  };
}

/* ============================================================================
 * UI Synchronization
 * ========================================================================== */

function syncSizeControls() {
  const buttons = el.ratioPills.querySelectorAll('.choice-pill');
  buttons.forEach((b) => b.classList.toggle('active', b.dataset.ratio === state.ratioKey));

  const isCustom = state.ratioKey === 'custom';
  el.presetSizeGroup.classList.toggle('hidden', isCustom);
  el.customSizeGroup.classList.toggle('hidden', !isCustom);

  if (!isCustom) {
    const preset = ASPECT_PRESETS[state.ratioKey];
    el.sizeSelect.textContent = '';
    preset.sizes.forEach((s) => {
      const opt = document.createElement('option');
      opt.value = `${s.width}x${s.height}`;
      opt.textContent = s.label;
      if (s.width === state.width && s.height === state.height) opt.selected = true;
      el.sizeSelect.appendChild(opt);
    });
  } else {
    el.customW.value = state.width;
    el.customH.value = state.height;
  }

  el.fitModePills
    .querySelectorAll('.seg-btn')
    .forEach((b) => b.classList.toggle('active', b.dataset.fit === state.fitMode));

  const showFrameControls = state.fitMode !== 'cover';
  el.frameControls.classList.toggle('hidden', !showFrameControls);
  el.blurControlRow.classList.toggle('hidden', state.fitMode !== 'blur-frame');
  el.colorControlRow.classList.toggle('hidden', state.fitMode !== 'color-frame');

  el.padSlider.value = state.framePadding;
  el.padVal.textContent = `${state.framePadding}%`;
  el.radiusSlider.value = state.frameRadius;
  el.radiusVal.textContent = `${state.frameRadius}px`;
  el.blurSlider.value = state.blurAmount;
  el.blurVal.textContent = `${state.blurAmount}px`;
  el.frameColorPicker.value = state.frameColor;

  el.colorControlRow.querySelectorAll('.swatch-btn').forEach((s) => {
    s.classList.toggle('active', s.dataset.color.toLowerCase() === state.frameColor.toLowerCase());
  });

  const p = activePhoto();
  const z = p ? p.zoom : 1;
  el.zoomSlider.value = Math.round(z * 100);
  el.zoomVal.textContent = `${z.toFixed(2)}×`;

  el.footerModeSelect.value = state.footerMode || 'none';
  const hasFooter = state.footerMode && state.footerMode !== 'none' && Boolean(state.footerSrc);
  el.footerHeightRow.classList.toggle('hidden', !hasFooter);
  el.footerHeightSlider.value = Math.round((state.footerHeightPct || 3.3) * 10);
  el.footerHeightVal.textContent = `${(state.footerHeightPct || 3.3).toFixed(1)}%`;

  updateSummaryHud();
}

function syncColorControls() {
  for (const cfg of COLOR_SLIDERS) {
    const input = $(`slider-${cfg.key}`);
    const out = $(`val-${cfg.key}`);
    const val = state.color[cfg.key] ?? 0;
    if (input) input.value = val;
    if (out) out.textContent = val > 0 ? `+${val}` : `${val}`;
  }
  const qPct = 100;
  el.qualitySlider.value = qPct;
  el.qualityVal.textContent = `${qPct}% (Locked)`;
  updateSummaryHud();
}

function syncSeoAndExifControls() {
  el.phoneProfileSelect.value = state.phoneProfileId;
  el.customPhoneBox.classList.toggle('hidden', state.phoneProfileId !== 'custom');

  const phone = getActivePhoneSpec();
  const expDen = phone.exposureTime ? phone.exposureTime[1] : 120;
  const fStr = phone.fNumber ? (phone.fNumber[0] / phone.fNumber[1]).toFixed(2).replace(/\.00$/, '') : '1.78';
  el.exifPreviewLine.textContent = `${phone.make} ${phone.model} · ${phone.focalLength35mm}mm · f/${fStr} · 1/${expDen}s · ISO ${phone.iso} · GPS Stripped`;

  el.seoTitle.value = state.seo.title;
  el.seoAlt.value = state.seo.altText;
  el.seoKeywords.value = state.seo.keywords;
  el.seoCreator.value = state.seo.creator;
  el.seoPlatform.value = state.seo.platform || 'both';

  const fname = buildSeoFilename(state.seo.title || (activePhoto()?.name?.replace(/\.[^.]+$/, '') || ''), {
    includeDate: true,
  });
  el.seoFilenamePreview.textContent = fname;
}

function updateSummaryHud() {
  const ratioLabel = state.ratioKey === 'custom' ? 'Custom' : state.ratioKey;
  const qPct = Math.round(state.quality * 100);
  el.hudDimBadge.textContent = `${state.width}×${state.height} · ${ratioLabel}`;
  el.exportSummary.textContent = `${ratioLabel} · ${state.width}×${state.height} · JPG ${qPct}%`;

  const count = state.photos.length;
  el.btnExport.disabled = count === 0;
  el.btnExport.textContent = count > 1 ? `Export ${count} Clean JPGs` : 'Export Clean JPG';
}

/* ============================================================================
 * Template Rendering & Actions
 * ========================================================================== */

function renderTemplateList() {
  el.templateGrid.textContent = '';

  for (const tpl of state.templates) {
    const item = document.createElement('div');
    item.className = `template-item${tpl.id === state.activeTemplateId ? ' active' : ''}`;
    item.setAttribute('role', 'button');
    item.tabIndex = 0;

    const main = document.createElement('div');
    main.className = 'tpl-main';

    const ratioBox = document.createElement('div');
    ratioBox.className = 'tpl-ratio-box mono';
    ratioBox.textContent = tpl.ratioKey === 'custom' ? 'CSTM' : tpl.ratioKey;

    const info = document.createElement('div');
    info.className = 'tpl-info';

    const nameEl = document.createElement('div');
    nameEl.className = 'tpl-name';
    nameEl.textContent = tpl.name;

    const phoneName = PHONE_PROFILES[tpl.phoneProfileId]?.label || 'Custom Phone';
    const metaEl = document.createElement('div');
    metaEl.className = 'tpl-meta mono';
    const footerTag =
      tpl.footerMode && tpl.footerMode !== 'none'
        ? tpl.overlayBadgeSrc
          ? ' · footer+badge'
          : ' · footer'
        : '';
    metaEl.textContent = `${tpl.width}×${tpl.height} · ${tpl.fitMode}${footerTag} · ${phoneName}`;

    info.append(nameEl, metaEl);
    main.append(ratioBox, info);

    const actions = document.createElement('div');
    actions.className = 'tpl-actions';

    if (!tpl.builtin) {
      const delBtn = document.createElement('button');
      delBtn.className = 'tpl-del-btn';
      delBtn.type = 'button';
      delBtn.title = `Delete ${tpl.name}`;
      delBtn.setAttribute('aria-label', `Delete template ${tpl.name}`);
      delBtn.textContent = '×';
      delBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        state.templates = deleteUserTemplate(tpl.id);
        if (state.activeTemplateId === tpl.id && state.templates[0]) {
          applyTemplate(state.templates[0].id);
        } else {
          renderTemplateList();
        }
        showToast('Template removed');
      });
      actions.appendChild(delBtn);
    }

    item.append(main, actions);
    const selectHandler = () => applyTemplate(tpl.id);
    item.addEventListener('click', selectHandler);
    item.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        selectHandler();
      }
    });

    el.templateGrid.appendChild(item);
  }
}

function applyTemplate(templateId) {
  const tpl = state.templates.find((t) => t.id === templateId);
  if (!tpl) return;

  state.activeTemplateId = tpl.id;
  state.ratioKey = tpl.ratioKey;
  state.width = tpl.width;
  state.height = tpl.height;
  state.fitMode = tpl.fitMode || 'cover';
  state.frameColor = tpl.frameColor || '#111318';
  state.framePadding = tpl.framePadding ?? 0;
  state.frameRadius = tpl.frameRadius ?? 0;
  state.blurAmount = tpl.blurAmount ?? 18;
  state.footerMode = tpl.footerMode || 'none';
  state.footerSrc = tpl.footerSrc || '';
  state.footerBg = tpl.footerBg || '#000407';
  state.footerHeightPct = tpl.footerHeightPct ?? 3.3;
  state.overlayBadgeSrc = tpl.overlayBadgeSrc || '';
  state.overlayBadgeWidthPct = tpl.overlayBadgeWidthPct ?? 8.2;
  state.overlayBadgeRightPct = tpl.overlayBadgeRightPct ?? 5.85;
  state.overlayBadgeTopPct = tpl.overlayBadgeTopPct ?? 5.0;
  state.quality = 1.0;
  state.phoneProfileId = tpl.phoneProfileId || 'iphone16pro';
  state.color = { ...DEFAULT_COLOR_ADJUSTMENTS, ...(tpl.color || {}) };
  if (tpl.seoDefaults) {
    if (tpl.seoDefaults.keywords) state.seo.keywords = tpl.seoDefaults.keywords;
    if (tpl.seoDefaults.creator !== undefined) state.seo.creator = tpl.seoDefaults.creator;
    if (tpl.seoDefaults.platform) state.seo.platform = tpl.seoDefaults.platform;
  }

  renderTemplateList();
  syncSizeControls();
  syncColorControls();
  syncSeoAndExifControls();
  const pendingAssets = [];
  if (state.footerSrc && !footerImageCache.has(state.footerSrc)) {
    pendingAssets.push(loadFooterImage(state.footerSrc));
  }
  if (state.overlayBadgeSrc && !footerImageCache.has(state.overlayBadgeSrc)) {
    pendingAssets.push(loadFooterImage(state.overlayBadgeSrc));
  }
  if (pendingAssets.length > 0) {
    Promise.all(pendingAssets).then(() => rebuildPreviewBaseAndDraw());
  } else {
    rebuildPreviewBaseAndDraw();
  }
}

/* ============================================================================
 * Live Preview Pipeline (Fast 720px Cached Buffer -> 60fps Sliders)
 * ========================================================================== */

function computePreviewDimensions() {
  const maxEdge = 720;
  const scale = Math.min(1, maxEdge / Math.max(state.width, state.height));
  return {
    pw: Math.max(64, Math.round(state.width * scale)),
    ph: Math.max(64, Math.round(state.height * scale)),
  };
}

function rebuildPreviewBaseAndDraw() {
  const photo = activePhoto();
  if (!photo) return;

  const { pw, ph } = computePreviewDimensions();
  if (!previewBufferCanvas) {
    previewBufferCanvas = document.createElement('canvas');
  }
  const layout = {
    ...buildLayoutObject(photo),
    width: pw,
    height: ph,
  };
  const bctx = renderBaseFrame(previewBufferCanvas, photo.img, layout, { drawFooter: false });
  const footerH = getFooterHeightPx(ph, layout);
  const photoAreaH = Math.max(16, ph - footerH);
  state.basePreviewImageData = {
    totalW: pw,
    totalH: ph,
    photoImageData: bctx.getImageData(0, 0, pw, photoAreaH),
  };
  drawGradedPreview();
}

function drawGradedPreview() {
  if (!state.basePreviewImageData) return;
  const { totalW, totalH, photoImageData } = state.basePreviewImageData;
  const canvas = el.previewCanvas;
  if (canvas.width !== totalW) canvas.width = totalW;
  if (canvas.height !== totalH) canvas.height = totalH;

  const ctx = canvas.getContext('2d');
  if (state.compareOriginal || isNeutralAdjustments(state.color)) {
    ctx.putImageData(photoImageData, 0, 0);
  } else {
    const copy = new ImageData(
      new Uint8ClampedArray(photoImageData.data),
      photoImageData.width,
      photoImageData.height
    );
    applyColorAdjustments(copy, state.color);
    ctx.putImageData(copy, 0, 0);
  }

  const layout = {
    ...buildLayoutObject(activePhoto()),
    width: totalW,
    height: totalH,
  };
  drawFrameOverlays(ctx, totalW, totalH, layout);
}

/* ============================================================================
 * Image Loading & Metadata Inspection
 * ========================================================================== */

function updateInspectorUI(photo) {
  if (!photo) {
    el.btnMetaStatus.className = 'status-pill neutral';
    el.metaStatusLabel.textContent = 'No Image';
    el.inspectorBadge.className = 'badge-chip neutral';
    el.inspectorBadge.textContent = 'Waiting for photo';
    el.inspectorDetails.textContent =
      'Load an AI or camera photo to inspect hidden C2PA, PNG prompt chunks, XMP, and EXIF tags.';
    return;
  }

  const ins = photo.inspection;
  const aiCount = ins.aiSignals.length;
  const hasMeta = ins.hasExif || ins.hasXmp || ins.hasIptc || ins.hasC2pa || aiCount > 0;

  if (aiCount > 0 || ins.hasC2pa) {
    el.btnMetaStatus.className = 'status-pill warn';
    el.metaStatusLabel.textContent = `${aiCount || 1} AI · Wipe`;
    el.inspectorBadge.className = 'badge-chip warn';
    el.inspectorBadge.textContent = 'AI Found · Will Wipe 100%';
  } else if (hasMeta) {
    el.btnMetaStatus.className = 'status-pill clean';
    el.metaStatusLabel.textContent = 'Replace EXIF';
    el.inspectorBadge.className = 'badge-chip clean';
    el.inspectorBadge.textContent = 'Metadata Will Be Stripped';
  } else {
    el.btnMetaStatus.className = 'status-pill clean';
    el.metaStatusLabel.textContent = 'Clean EXIF';
    el.inspectorBadge.className = 'badge-chip clean';
    el.inspectorBadge.textContent = 'No AI Tags Detected';
  }

  el.inspectorDetails.textContent = '';

  const line1 = document.createElement('div');
  line1.textContent = `Source: ${ins.format} · ${photo.img.naturalWidth}×${photo.img.naturalHeight} px · ${(ins.byteLength / 1024).toFixed(0)} KB`;
  el.inspectorDetails.appendChild(line1);

  if (aiCount > 0) {
    const lineAi = document.createElement('div');
    lineAi.className = 'warn-line';
    lineAi.textContent = `Detected AI markers: ${ins.aiSignals.map((s) => `${s.signature} (${s.source})`).join(', ')}`;
    el.inspectorDetails.appendChild(lineAi);
  }

  const exifKeys = Object.keys(ins.exif || {});
  if (exifKeys.length > 0) {
    const lineExif = document.createElement('div');
    lineExif.textContent = `Original EXIF: ${exifKeys
      .slice(0, 5)
      .map((k) => `${k}=${ins.exif[k]}`)
      .join(' · ')}`;
    el.inspectorDetails.appendChild(lineExif);
  }

  if (ins.segments.length > 0) {
    const lineSeg = document.createElement('div');
    lineSeg.textContent = `Container chunks: ${ins.segments.slice(0, 6).join(', ')}${ins.segments.length > 6 ? '…' : ''}`;
    el.inspectorDetails.appendChild(lineSeg);
  }
}

function renderBatchStrip() {
  if (state.photos.length <= 1) {
    el.batchStrip.classList.add('hidden');
    el.batchStrip.textContent = '';
    return;
  }

  el.batchStrip.classList.remove('hidden');
  el.batchStrip.textContent = '';
  state.photos.forEach((p, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `batch-thumb-btn${idx === state.activePhotoIdx ? ' active' : ''}`;
    btn.setAttribute('aria-label', `Select photo ${idx + 1}: ${p.name}`);
    const thumb = document.createElement('img');
    thumb.src = p.url;
    thumb.alt = p.name;
    btn.appendChild(thumb);
    btn.addEventListener('click', () => selectPhoto(idx));
    el.batchStrip.appendChild(btn);
  });
}

function selectPhoto(idx) {
  if (idx < 0 || idx >= state.photos.length) return;
  state.activePhotoIdx = idx;
  const photo = activePhoto();

  el.emptyDropzone.classList.add('hidden');
  el.canvasStage.classList.remove('hidden');

  updateInspectorUI(photo);
  renderBatchStrip();
  syncSizeControls();
  syncSeoAndExifControls();
  rebuildPreviewBaseAndDraw();
}

async function handleIncomingFiles(fileList) {
  const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|avif|heic)$/i.test(f.name));
  if (files.length === 0) {
    showToast('Please select a valid image file');
    return;
  }

  // Revoke old URLs to keep memory tiny on low-RAM phones
  for (const old of state.photos) {
    URL.revokeObjectURL(old.url);
  }
  state.photos = [];

  for (const file of files) {
    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      const inspection = inspectImageMetadata(bytes);
      const blobUrl = URL.createObjectURL(file);
      const img = await new Promise((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = () => reject(new Error(`Could not decode ${file.name}`));
        im.src = blobUrl;
      });
      state.photos.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: file.name,
        url: blobUrl,
        img,
        inspection,
        zoom: 1,
        panX: 0,
        panY: 0,
      });
    } catch {
      showToast(`Skipped unsupported file: ${file.name}`);
    }
  }

  if (state.photos.length > 0) {
    if (!state.seo.title) {
      const bundle = generateOfflineSeoBundle({
        originalName: state.photos[0].name,
        keywords: state.seo.keywords,
        creator: state.seo.creator,
        platform: state.seo.platform,
      });
      state.seo.title = bundle.title;
      state.seo.altText = bundle.altText;
    }
    selectPhoto(0);
    const aiFound = state.photos.reduce((acc, p) => acc + p.inspection.aiSignals.length, 0);
    if (aiFound > 0) {
      showToast(`Detected ${aiFound} AI tag(s) — ready to wipe clean`);
    } else {
      showToast(`Loaded ${state.photos.length} photo${state.photos.length > 1 ? 's' : ''}`);
    }
  }
}

/**
 * Generates an in-memory sample PNG containing synthetic AI tEXt metadata
 * so users can test AI detection, wiping, framing, and export in 1 tap.
 */
async function loadDemoSample() {
  const c = document.createElement('canvas');
  c.width = 1200;
  c.height = 1500;
  const ctx = c.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 1200, 1500);
  grad.addColorStop(0, '#1e3a5f');
  grad.addColorStop(0.5, '#d97757');
  grad.addColorStop(1, '#f4d3a1');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1200, 1500);

  // Subtle architectural sun & horizon geometry
  ctx.fillStyle = 'rgba(255, 245, 224, 0.85)';
  ctx.beginPath();
  ctx.arc(600, 560, 175, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(18, 25, 38, 0.72)';
  ctx.beginPath();
  ctx.moveTo(0, 1120);
  ctx.lineTo(420, 880);
  ctx.lineTo(820, 1040);
  ctx.lineTo(1200, 840);
  ctx.lineTo(1200, 1500);
  ctx.lineTo(0, 1500);
  ctx.closePath();
  ctx.fill();

  const pngBlob = await new Promise((res) => c.toBlob(res, 'image/png'));
  const raw = new Uint8Array(await pngBlob.arrayBuffer());

  // Inject a synthetic PNG tEXt chunk before IEND to test AI signature scanner
  const key = new TextEncoder().encode('Software\0Made with Google AI · ChatGPT DALL-E test');
  const chunk = new Uint8Array(12 + key.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, key.length, false);
  chunk.set([0x74, 0x45, 0x58, 0x74], 4); // tEXt
  chunk.set(key, 8);
  // IEND is last 12 bytes
  const combined = new Uint8Array(raw.length + chunk.length);
  combined.set(raw.subarray(0, raw.length - 12), 0);
  combined.set(chunk, raw.length - 12);
  combined.set(raw.subarray(raw.length - 12), raw.length - 12 + chunk.length);

  const demoFile = new File([combined], 'chatgpt_gemini_sample_photo.png', { type: 'image/png' });
  await handleIncomingFiles([demoFile]);
}

/* ============================================================================
 * Export & Verification Pipeline
 * ========================================================================== */

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const str = String(reader.result || '');
      const comma = str.indexOf(',');
      resolve(comma >= 0 ? str.slice(comma + 1) : str);
    };
    reader.onerror = () => reject(new Error('Failed to encode JPG'));
    reader.readAsDataURL(blob);
  });
}

async function triggerBrowserDownload(blob, filename) {
  if (window.CleanFrameAndroid && typeof window.CleanFrameAndroid.saveJpg === 'function') {
    try {
      const b64 = await blobToBase64(blob);
      const ok = window.CleanFrameAndroid.saveJpg(filename, b64);
      showToast(ok ? 'Saved to Pictures/CleanFrame' : 'Could not save JPG');
      return;
    } catch {
      showToast('Failed to save JPG on device');
      return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function runExport() {
  if (state.photos.length === 0) return;

  el.btnExport.disabled = true;
  el.btnExport.textContent = 'Processing...';

  // Clean up previous export URLs
  for (const old of state.exports) {
    URL.revokeObjectURL(old.url);
  }
  state.exports = [];

  try {
    const phone = getActivePhoneSpec();
    const total = state.photos.length;

    for (let i = 0; i < total; i++) {
      const photo = state.photos[i];
      if (state.footerSrc && !footerImageCache.has(state.footerSrc)) {
        await loadFooterImage(state.footerSrc);
      }
      if (state.overlayBadgeSrc && !footerImageCache.has(state.overlayBadgeSrc)) {
        await loadFooterImage(state.overlayBadgeSrc);
      }
      const layout = buildLayoutObject(photo);
      const { jpegBytes, width, height } = await renderExportJpegBytes(
        photo.img,
        layout,
        state.color,
        1.0
      );

      const seoCopy = { ...state.seo };
      if (!seoCopy.title) {
        seoCopy.title = generateOfflineSeoBundle({
          originalName: photo.name,
          keywords: seoCopy.keywords,
          creator: seoCopy.creator,
        }).title;
      }
      if (!seoCopy.altText) {
        seoCopy.altText = generateOfflineSeoBundle({
          title: seoCopy.title,
          keywords: seoCopy.keywords,
          creator: seoCopy.creator,
        }).altText;
      }

      const captureDate = new Date(Date.now() - i * 47000);
      const cleanBytes = assembleCleanJpeg(jpegBytes, {
        width,
        height,
        phone,
        seo: seoCopy,
        captureDate,
      });

      // Round-trip self-verification on output JPEG
      const verification = inspectImageMetadata(cleanBytes);
      let filename = buildSeoFilename(seoCopy.title, { includeDate: true });
      if (total > 1) {
        filename = filename.replace(/\.jpg$/, `-${i + 1}.jpg`);
      }

      const blob = new Blob([cleanBytes], { type: 'image/jpeg' });
      const url = URL.createObjectURL(blob);
      state.exports.push({
        filename,
        blob,
        url,
        width,
        height,
        verification,
      });
    }

    presentExportDialog();
  } catch (err) {
    showToast(err?.message || 'Export failed');
  } finally {
    updateSummaryHud();
  }
}

function presentExportDialog() {
  const first = state.exports[0];
  if (!first) return;

  const v = first.verification;
  const aiRemaining = v.aiSignals.length;
  el.exportVerifyBox.textContent = '';

  if (aiRemaining === 0 && v.hasExif && v.hasXmp && v.hasIptc) {
    const line1 = document.createElement('strong');
    line1.textContent = 'Verified Clean: 0 AI markers · Phone EXIF + FB/IG SEO embedded';
    const line2 = document.createElement('div');
    line2.textContent = `Camera: ${v.exif.Make || ''} ${v.exif.Model || ''} · EXIF ${v.exif.PixelXDimension}×${v.exif.PixelYDimension}`;
    el.exportVerifyBox.append(line1, line2);
  } else {
    el.exportVerifyBox.textContent = `Exported clean JPG (${aiRemaining} AI markers).`;
  }

  el.exportThumb.src = first.url;
  el.exportOutName.textContent =
    state.exports.length > 1
      ? `${state.exports.length} JPG files ready (first: ${first.filename})`
      : first.filename;
  el.exportOutStats.textContent = `${first.width}×${first.height} px · ${(first.blob.size / 1024).toFixed(0)} KB · JPEG`;

  const hasNativeShare = Boolean(
    window.CleanFrameAndroid && typeof window.CleanFrameAndroid.shareJpg === 'function'
  );
  const canShareFiles =
    hasNativeShare ||
    (typeof navigator.canShare === 'function' &&
      typeof File === 'function' &&
      navigator.canShare({
        files: [new File([first.blob], first.filename, { type: 'image/jpeg' })],
      }));
  el.btnShareOut.classList.toggle('hidden', !canShareFiles);
  el.btnDownloadOut.textContent =
    state.exports.length > 1 ? `Save All (${state.exports.length} JPGs)` : 'Save JPG to Phone';

  if (state.exports.length > 1) {
    el.batchDownloadList.classList.remove('hidden');
    el.batchDownloadList.textContent = '';
    state.exports.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'batch-dl-row';
      const name = document.createElement('span');
      name.className = 'mono';
      name.textContent = `${item.filename} (${(item.blob.size / 1024).toFixed(0)} KB)`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'small-btn';
      btn.textContent = 'Save';
      btn.addEventListener('click', () => triggerBrowserDownload(item.blob, item.filename));
      row.append(name, btn);
      el.batchDownloadList.appendChild(row);
    });
  } else {
    el.batchDownloadList.classList.add('hidden');
  }

  el.exportDialog.showModal();
}

/* ============================================================================
 * Event Binding & Initialization
 * ========================================================================== */

function buildColorSlidersUI() {
  el.colorSliders.textContent = '';
  for (const cfg of COLOR_SLIDERS) {
    const row = document.createElement('div');
    row.className = 'slider-row';

    const head = document.createElement('div');
    head.className = 'slider-head';

    const label = document.createElement('label');
    label.setAttribute('for', `slider-${cfg.key}`);
    label.textContent = cfg.label;
    label.title = 'Double-tap to reset';
    label.addEventListener('dblclick', () => {
      state.color[cfg.key] = 0;
      syncColorControls();
      drawGradedPreview();
    });

    const out = document.createElement('span');
    out.id = `val-${cfg.key}`;
    out.className = 'mono val-readout';
    out.textContent = '0';

    head.append(label, out);

    const input = document.createElement('input');
    input.id = `slider-${cfg.key}`;
    input.className = 'range-input';
    input.type = 'range';
    input.min = String(cfg.min);
    input.max = String(cfg.max);
    input.value = '0';
    input.addEventListener('input', () => {
      state.color[cfg.key] = Number(input.value);
      out.textContent = state.color[cfg.key] > 0 ? `+${state.color[cfg.key]}` : `${state.color[cfg.key]}`;
      drawGradedPreview();
    });

    row.append(head, input);
    el.colorSliders.appendChild(row);
  }
}

function setupStageInteractions() {
  let dragging = false;
  let startX = 0;
  let startY = 0;
  let startPanX = 0;
  let startPanY = 0;

  el.previewCanvas.addEventListener('pointerdown', (e) => {
    const photo = activePhoto();
    if (!photo) return;
    dragging = true;
    startX = e.clientX;
    startY = e.clientY;
    startPanX = photo.panX;
    startPanY = photo.panY;
    el.previewCanvas.setPointerCapture(e.pointerId);
  });

  el.previewCanvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const photo = activePhoto();
    if (!photo) return;
    const rect = el.previewCanvas.getBoundingClientRect();
    const dx = (e.clientX - startX) / Math.max(80, rect.width * 0.5);
    const dy = (e.clientY - startY) / Math.max(80, rect.height * 0.5);
    photo.panX = Math.max(-1, Math.min(1, startPanX + dx));
    photo.panY = Math.max(-1, Math.min(1, startPanY + dy));
    rebuildPreviewBaseAndDraw();
  });

  const endDrag = () => {
    dragging = false;
  };
  el.previewCanvas.addEventListener('pointerup', endDrag);
  el.previewCanvas.addEventListener('pointercancel', endDrag);

  // Hold to compare original
  const setCompare = (active) => {
    state.compareOriginal = active;
    el.compareBadge.classList.toggle('hidden', !active);
    el.btnCompare.classList.toggle('active', active);
    drawGradedPreview();
  };
  el.btnCompare.addEventListener('pointerdown', () => setCompare(true));
  el.btnCompare.addEventListener('pointerup', () => setCompare(false));
  el.btnCompare.addEventListener('pointerleave', () => setCompare(false));
  el.btnCompare.addEventListener('pointercancel', () => setCompare(false));

  el.btnResetView.addEventListener('click', () => {
    const p = activePhoto();
    if (!p) return;
    p.zoom = 1;
    p.panX = 0;
    p.panY = 0;
    syncSizeControls();
    rebuildPreviewBaseAndDraw();
  });

  // Drag-and-drop file onto stage
  const stagePane = document.querySelector('.stage-pane');
  stagePane.addEventListener('dragover', (e) => {
    e.preventDefault();
    stagePane.classList.add('drag-over');
  });
  stagePane.addEventListener('dragleave', () => stagePane.classList.remove('drag-over'));
  stagePane.addEventListener('drop', (e) => {
    e.preventDefault();
    stagePane.classList.remove('drag-over');
    if (e.dataTransfer?.files?.length) {
      handleIncomingFiles(e.dataTransfer.files);
    }
  });
}

function setupTabs() {
  const tabBtns = document.querySelectorAll('.tab-btn');
  const panels = document.querySelectorAll('.tab-panel');
  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      tabBtns.forEach((b) => {
        const isTarget = b === btn;
        b.classList.toggle('active', isTarget);
        b.setAttribute('aria-selected', isTarget ? 'true' : 'false');
      });
      panels.forEach((p) => {
        p.classList.toggle('active', p.id === `panel-${target}`);
      });
    });
  });
}

function switchToTab(tabName) {
  const btn = document.querySelector(`.tab-btn[data-tab="${tabName}"]`);
  if (btn) btn.click();
}

function initDomRefs() {
  const ids = [
    'btnInstall', 'btnAddPhoto', 'btnMetaStatus', 'metaStatusLabel', 'fileInput',
    'emptyDropzone', 'btnPickEmpty', 'btnLoadDemo', 'canvasStage', 'hudDimBadge',
    'btnCompare', 'btnResetView', 'previewCanvas', 'compareBadge', 'batchStrip',
    'btnToggleNewTpl', 'newTemplateBox', 'tplNameInput', 'btnSaveTemplate', 'templateGrid',
    'ratioPills', 'presetSizeGroup', 'sizeSelect', 'customSizeGroup', 'customW', 'customH',
    'btnSwapDims', 'fitModePills', 'zoomSlider', 'zoomVal', 'frameControls', 'padSlider',
    'padVal', 'radiusSlider', 'radiusVal', 'blurControlRow', 'blurSlider', 'blurVal',
    'colorControlRow', 'frameColorPicker', 'footerModeSelect', 'btnUploadFooter',
    'footerFileInput', 'footerHeightRow', 'footerHeightSlider', 'footerHeightVal',
    'colorSliders', 'btnAutoTone', 'btnResetColor',
    'qualitySlider', 'qualityVal', 'inspectorBadge', 'inspectorDetails',
    'phoneProfileSelect', 'btnRandomExposure', 'customPhoneBox', 'customMake',
    'customModel', 'customSoftware', 'customIso', 'exifPreviewLine', 'btnAutoSeo',
    'seoTitle', 'seoAlt', 'seoKeywords', 'seoCreator', 'seoPlatform', 'seoFilenamePreview',
    'btnCopyAlt', 'btnCopyTags', 'exportSummary', 'btnExport', 'exportDialog',
    'btnCloseDialog', 'exportVerifyBox', 'exportThumb', 'exportOutName', 'exportOutStats',
    'btnDownloadOut', 'btnShareOut', 'batchDownloadList', 'toast',
  ];
  for (const id of ids) el[id] = $(id);
}

function bindEvents() {
  const openPicker = () => el.fileInput.click();
  el.btnAddPhoto.addEventListener('click', openPicker);
  el.btnPickEmpty.addEventListener('click', (e) => {
    e.stopPropagation();
    openPicker();
  });
  el.emptyDropzone.addEventListener('click', openPicker);
  el.emptyDropzone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openPicker();
    }
  });
  el.btnLoadDemo.addEventListener('click', (e) => {
    e.stopPropagation();
    loadDemoSample();
  });
  el.fileInput.addEventListener('change', (e) => {
    if (e.target.files?.length) handleIncomingFiles(e.target.files);
    e.target.value = '';
  });

  el.btnMetaStatus.addEventListener('click', () => {
    switchToTab('seo');
  });

  // Templates
  el.btnToggleNewTpl.addEventListener('click', () => {
    el.newTemplateBox.classList.toggle('hidden');
    if (!el.newTemplateBox.classList.contains('hidden')) {
      el.tplNameInput.focus();
    }
  });

  el.btnSaveTemplate.addEventListener('click', () => {
    const name = el.tplNameInput.value.trim();
    if (!name) {
      showToast('Enter a template name first');
      el.tplNameInput.focus();
      return;
    }
    const { list, saved } = saveUserTemplate({
      name,
      builtin: false,
      ratioKey: state.ratioKey,
      width: state.width,
      height: state.height,
      fitMode: state.fitMode,
      frameColor: state.frameColor,
      framePadding: state.framePadding,
      frameRadius: state.frameRadius,
      blurAmount: state.blurAmount,
      footerMode: state.footerMode,
      footerSrc: state.footerSrc,
      footerBg: state.footerBg,
      footerHeightPct: state.footerHeightPct,
      overlayBadgeSrc: state.overlayBadgeSrc,
      overlayBadgeWidthPct: state.overlayBadgeWidthPct,
      overlayBadgeRightPct: state.overlayBadgeRightPct,
      overlayBadgeTopPct: state.overlayBadgeTopPct,
      phoneProfileId: state.phoneProfileId,
      quality: 1.0,
      color: { ...state.color },
      seoDefaults: {
        keywords: state.seo.keywords,
        creator: state.seo.creator,
        platform: state.seo.platform,
      },
    });
    state.templates = list;
    state.activeTemplateId = saved.id;
    el.tplNameInput.value = '';
    el.newTemplateBox.classList.add('hidden');
    renderTemplateList();
    showToast(`Saved template "${saved.name}"`);
  });

  // Ratio & Size
  el.ratioPills.addEventListener('click', (e) => {
    const btn = e.target.closest('.choice-pill');
    if (!btn) return;
    const key = btn.dataset.ratio;
    state.ratioKey = key;
    if (key !== 'custom') {
      const def = ASPECT_PRESETS[key].sizes[0];
      state.width = def.width;
      state.height = def.height;
    }
    syncSizeControls();
    rebuildPreviewBaseAndDraw();
  });

  el.sizeSelect.addEventListener('change', () => {
    const [w, h] = el.sizeSelect.value.split('x').map(Number);
    if (w && h) {
      state.width = w;
      state.height = h;
      updateSummaryHud();
      rebuildPreviewBaseAndDraw();
    }
  });

  const applyCustomDims = () => {
    const w = Math.max(120, Math.min(4096, Number(el.customW.value) || 1080));
    const h = Math.max(120, Math.min(4096, Number(el.customH.value) || 1350));
    state.width = w;
    state.height = h;
    updateSummaryHud();
    rebuildPreviewBaseAndDraw();
  };
  el.customW.addEventListener('change', applyCustomDims);
  el.customH.addEventListener('change', applyCustomDims);
  el.btnSwapDims.addEventListener('click', () => {
    const tmp = state.width;
    state.width = state.height;
    state.height = tmp;
    syncSizeControls();
    rebuildPreviewBaseAndDraw();
  });

  el.fitModePills.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    state.fitMode = btn.dataset.fit;
    if (state.fitMode !== 'cover' && state.framePadding === 0) {
      state.framePadding = 4;
      state.frameRadius = 16;
    }
    syncSizeControls();
    rebuildPreviewBaseAndDraw();
  });

  el.zoomSlider.addEventListener('input', () => {
    const p = activePhoto();
    const z = Number(el.zoomSlider.value) / 100;
    el.zoomVal.textContent = `${z.toFixed(2)}×`;
    if (p) {
      p.zoom = z;
      rebuildPreviewBaseAndDraw();
    }
  });

  el.padSlider.addEventListener('input', () => {
    state.framePadding = Number(el.padSlider.value);
    el.padVal.textContent = `${state.framePadding}%`;
    rebuildPreviewBaseAndDraw();
  });

  el.radiusSlider.addEventListener('input', () => {
    state.frameRadius = Number(el.radiusSlider.value);
    el.radiusVal.textContent = `${state.frameRadius}px`;
    rebuildPreviewBaseAndDraw();
  });

  el.blurSlider.addEventListener('input', () => {
    state.blurAmount = Number(el.blurSlider.value);
    el.blurVal.textContent = `${state.blurAmount}px`;
    rebuildPreviewBaseAndDraw();
  });

  el.colorControlRow.addEventListener('click', (e) => {
    const sw = e.target.closest('.swatch-btn');
    if (!sw) return;
    state.frameColor = sw.dataset.color;
    syncSizeControls();
    rebuildPreviewBaseAndDraw();
  });

  el.frameColorPicker.addEventListener('input', () => {
    state.frameColor = el.frameColorPicker.value;
    syncSizeControls();
    rebuildPreviewBaseAndDraw();
  });

  // Footer strip controls
  el.footerModeSelect.addEventListener('change', async () => {
    const mode = el.footerModeSelect.value;
    state.footerMode = mode;
    if (mode === 'none') {
      state.footerSrc = '';
      state.overlayBadgeSrc = '';
    } else if (mode === 'liveschoolbd') {
      state.footerSrc = 'assets/liveschoolbd-footer.png';
      state.footerBg = '#000407';
      state.footerHeightPct = 3.3;
      state.overlayBadgeSrc = '';
      await loadFooterImage(state.footerSrc);
    } else if (mode === 'bugmohol') {
      state.footerSrc = 'assets/bugmohol-footer.png';
      state.footerBg = '#1C1C1C';
      state.footerHeightPct = 3.5;
      state.overlayBadgeSrc = 'assets/bugmohol-badge.png';
      state.overlayBadgeWidthPct = 8.2;
      state.overlayBadgeRightPct = 5.85;
      state.overlayBadgeTopPct = 5.0;
      await Promise.all([
        loadFooterImage(state.footerSrc),
        loadFooterImage(state.overlayBadgeSrc),
      ]);
    } else if (
      mode === 'custom' &&
      (!state.footerSrc ||
        state.footerSrc === 'assets/liveschoolbd-footer.png' ||
        state.footerSrc === 'assets/bugmohol-footer.png')
    ) {
      state.overlayBadgeSrc = '';
      el.footerFileInput.click();
      return;
    }
    syncSizeControls();
    rebuildPreviewBaseAndDraw();
  });

  el.btnUploadFooter.addEventListener('click', () => {
    el.footerFileInput.click();
  });

  el.footerFileInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) {
      if (state.footerMode === 'custom' && !state.footerSrc) {
        state.footerMode = 'none';
        syncSizeControls();
      }
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      state.footerMode = 'custom';
      state.footerSrc = String(reader.result || '');
      state.overlayBadgeSrc = '';
      await loadFooterImage(state.footerSrc);
      syncSizeControls();
      rebuildPreviewBaseAndDraw();
      showToast('Custom footer loaded');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  });

  el.footerHeightSlider.addEventListener('input', () => {
    state.footerHeightPct = Number(el.footerHeightSlider.value) / 10;
    el.footerHeightVal.textContent = `${state.footerHeightPct.toFixed(1)}%`;
    rebuildPreviewBaseAndDraw();
  });

  // Color controls
  el.btnAutoTone.addEventListener('click', () => {
    state.color = {
      ...DEFAULT_COLOR_ADJUSTMENTS,
      vibrance: 14,
      highlights: -10,
      shadows: 12,
      contrast: 8,
      sharpness: 14,
    };
    syncColorControls();
    drawGradedPreview();
    showToast('Applied natural camera tone');
  });

  el.btnResetColor.addEventListener('click', () => {
    state.color = { ...DEFAULT_COLOR_ADJUSTMENTS };
    syncColorControls();
    drawGradedPreview();
  });

  el.qualitySlider.addEventListener('input', () => {
    state.quality = 1.0;
    el.qualitySlider.value = '100';
    el.qualityVal.textContent = '100% (Locked)';
    updateSummaryHud();
  });

  // EXIF & SEO
  el.phoneProfileSelect.addEventListener('change', () => {
    state.phoneProfileId = el.phoneProfileSelect.value;
    delete state.customPhone._overrideExposure;
    delete state.customPhone._overrideIso;
    syncSeoAndExifControls();
  });

  [el.customMake, el.customModel, el.customSoftware, el.customIso].forEach((inp) => {
    inp.addEventListener('input', () => syncSeoAndExifControls());
  });

  el.btnRandomExposure.addEventListener('click', () => {
    const shutters = [60, 80, 100, 125, 160, 250, 320, 500, 800];
    const isos = [50, 64, 80, 100, 125, 160, 200];
    state.customPhone._overrideExposure = [1, shutters[Math.floor(Math.random() * shutters.length)]];
    state.customPhone._overrideIso = isos[Math.floor(Math.random() * isos.length)];
    el.customIso.value = state.customPhone._overrideIso;
    syncSeoAndExifControls();
    showToast('Updated camera exposure settings');
  });

  const onSeoInput = () => {
    state.seo.title = el.seoTitle.value;
    state.seo.altText = el.seoAlt.value;
    state.seo.keywords = el.seoKeywords.value;
    state.seo.creator = el.seoCreator.value;
    state.seo.platform = el.seoPlatform.value;
    const fname = buildSeoFilename(state.seo.title || (activePhoto()?.name?.replace(/\.[^.]+$/, '') || ''), {
      includeDate: true,
    });
    el.seoFilenamePreview.textContent = fname;
  };
  [el.seoTitle, el.seoAlt, el.seoKeywords, el.seoCreator, el.seoPlatform].forEach((i) =>
    i.addEventListener('input', onSeoInput)
  );

  el.btnAutoSeo.addEventListener('click', () => {
    const bundle = generateOfflineSeoBundle({
      title: state.seo.title,
      keywords: state.seo.keywords,
      creator: state.seo.creator,
      platform: state.seo.platform,
      originalName: activePhoto()?.name,
    });
    state.seo.title = bundle.title;
    state.seo.altText = bundle.altText;
    state.seo.keywords = bundle.keywords;
    syncSeoAndExifControls();
    showToast('Generated offline FB/IG SEO metadata');
  });

  const copyText = async (txt, label) => {
    if (!txt) {
      showToast(`Nothing to copy for ${label}`);
      return;
    }
    try {
      await navigator.clipboard.writeText(txt);
      showToast(`Copied ${label}`);
    } catch {
      showToast('Clipboard unavailable');
    }
  };

  el.btnCopyAlt.addEventListener('click', () => copyText(el.seoAlt.value.trim(), 'Alt Text'));
  el.btnCopyTags.addEventListener('click', () => {
    const tags = formatHashtags(parseKeywords(el.seoKeywords.value), 12);
    copyText(tags, '#Hashtags');
  });

  // Export
  el.btnExport.addEventListener('click', runExport);
  el.btnCloseDialog.addEventListener('click', () => el.exportDialog.close());

  el.btnDownloadOut.addEventListener('click', () => {
    state.exports.forEach((item, idx) => {
      setTimeout(() => triggerBrowserDownload(item.blob, item.filename), idx * 250);
    });
    showToast('Saving JPG...');
  });

  el.btnShareOut.addEventListener('click', async () => {
    try {
      if (window.CleanFrameAndroid && typeof window.CleanFrameAndroid.shareJpg === 'function') {
        const first = state.exports[0];
        if (first) {
          const b64 = await blobToBase64(first.blob);
          window.CleanFrameAndroid.shareJpg(first.filename, b64);
        }
        return;
      }
      const files = state.exports.map(
        (item) => new File([item.blob], item.filename, { type: 'image/jpeg' })
      );
      await navigator.share({
        files,
        title: state.seo.title || 'Clean Photo',
      });
    } catch {
      // User cancelled share sheet
    }
  });

  // PWA Install
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredInstallPrompt = e;
    el.btnInstall.classList.remove('hidden');
  });

  el.btnInstall.addEventListener('click', async () => {
    if (!state.deferredInstallPrompt) return;
    state.deferredInstallPrompt.prompt();
    await state.deferredInstallPrompt.userChoice;
    state.deferredInstallPrompt = null;
    el.btnInstall.classList.add('hidden');
  });
}

function registerOfflineWorker() {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

function bootstrap() {
  initDomRefs();
  buildColorSlidersUI();
  setupTabs();
  setupStageInteractions();
  bindEvents();

  state.templates = loadTemplates();
  applyTemplate(state.activeTemplateId);
  updateInspectorUI(null);
  registerOfflineWorker();
}

document.addEventListener('DOMContentLoaded', bootstrap);
