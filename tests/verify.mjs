import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { applyColorAdjustments, DEFAULT_COLOR_ADJUSTMENTS } from '../js/color-engine.js';
import {
  PHONE_PROFILES,
  assembleCleanJpeg,
  inspectImageMetadata,
} from '../js/metadata.js';
import {
  buildSeoFilename,
  detectAiTermsInText,
  generateOfflineSeoBundle,
  stripAiTerms,
} from '../js/seo.js';
import { BUILTIN_TEMPLATES } from '../js/templates.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function makeSegment(markerByte, payload) {
  const len = payload.length + 2;
  const out = new Uint8Array(2 + len);
  out[0] = 0xff;
  out[1] = markerByte;
  out[2] = (len >> 8) & 0xff;
  out[3] = len & 0xff;
  out.set(payload, 4);
  return out;
}

function concatBytes(...arrays) {
  const total = arrays.reduce((s, a) => s + a.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const a of arrays) {
    out.set(a, off);
    off += a.length;
  }
  return out;
}

test('Shipping PWA footprint is lightweight (< 300 KB)', () => {
  const shippingFiles = [
    'index.html',
    'styles.css',
    'manifest.json',
    'sw.js',
    'assets/liveschoolbd-footer.png',
    'assets/bugmohol-footer.png',
    'assets/bugmohol-badge.png',
    'icons/icon.svg',
    'icons/icon-192.png',
    'icons/icon-512.png',
    'js/app.js',
    'js/color-engine.js',
    'js/metadata.js',
    'js/renderer.js',
    'js/seo.js',
    'js/templates.js',
  ];
  let totalBytes = 0;
  for (const rel of shippingFiles) {
    totalBytes += fs.statSync(path.join(ROOT, rel)).size;
  }
  console.log(`Total shipping PWA size: ${(totalBytes / 1024).toFixed(2)} KB`);
  assert.ok(totalBytes < 300 * 1024, `Expected < 300 KB, got ${totalBytes}`);
});

test('SEO engine strips AI signatures and builds clean FB/IG metadata', () => {
  const dirty = 'ChatGPT DALL-E Gemini AI generated sunset coffee cup';
  const cleaned = stripAiTerms(dirty);
  assert.equal(detectAiTermsInText(cleaned).length, 0);
  assert.ok(cleaned.toLowerCase().includes('sunset coffee cup'));

  const fname = buildSeoFilename('Gemini Midjourney Portrait & Café!', { includeDate: false });
  assert.equal(fname, 'portrait-cafe.jpg');
  assert.equal(detectAiTermsInText(fname).length, 0);

  const bundle = generateOfflineSeoBundle({
    originalName: 'chatgpt_street_food_photo.png',
    creator: 'Dhaka Frames',
    platform: 'instagram',
  });
  assert.equal(detectAiTermsInText(bundle.title).length, 0);
  assert.equal(detectAiTermsInText(bundle.altText).length, 0);
  assert.ok(bundle.filename.endsWith('.jpg'));
  assert.ok(bundle.hashtags.includes('#'));
});

test('Color engine adjusts Vibrance, Highlights, Brightness, and clamps 0..255', () => {
  // 2x2 image: pixel 0 = skin-like warm tone, pixel 1 = muted blue, pixel 2 = bright highlight, pixel 3 = dark shadow
  const data = new Uint8ClampedArray([
    210, 150, 115, 255,
    90, 110, 130, 255,
    245, 245, 245, 255,
    20, 20, 20, 255,
  ]);
  const imgData = { width: 2, height: 2, data };
  applyColorAdjustments(imgData, {
    ...DEFAULT_COLOR_ADJUSTMENTS,
    vibrance: 60,
    highlights: -50,
    shadows: 40,
    brightness: 10,
  });

  // Highlight pixel (245) should be recovered lower than 245 when highlights = -50
  assert.ok(data[8] < 245, `Expected highlight recovery < 245, got ${data[8]}`);
  // Shadow pixel (20) should be lifted above 20
  assert.ok(data[12] > 20, `Expected shadow lift > 20, got ${data[12]}`);
  // Muted blue pixel chroma should increase
  assert.ok(data[6] - data[4] > 40, 'Expected vibrance to boost muted blue chroma');
});

test('Metadata inspector catches AI tags in PNG & JPEG and clean builder wipes them 100%', () => {
  const enc = new TextEncoder();

  // 1. Synthetic PNG with AI tEXt chunk
  const pngSig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const textPayload = enc.encode('Software\0Made with Google AI / Gemini Imagen');
  const textChunk = new Uint8Array(12 + textPayload.length);
  new DataView(textChunk.buffer).setUint32(0, textPayload.length, false);
  textChunk.set(enc.encode('tEXt'), 4);
  textChunk.set(textPayload, 8);
  const iendChunk = new Uint8Array([0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0, 0, 0, 0]);
  const fakePng = concatBytes(pngSig, textChunk, iendChunk);

  const pngIns = inspectImageMetadata(fakePng);
  assert.equal(pngIns.format, 'PNG');
  assert.ok(pngIns.aiSignals.length > 0, 'Should detect Google AI / Gemini in PNG tEXt');

  // 2. Synthetic JPEG with C2PA APP11 + XMP DigitalSourceType
  const soi = new Uint8Array([0xff, 0xd8]);
  const app11 = makeSegment(0xeb, enc.encode('c2pa OpenAI ChatGPT contentcredentials'));
  const xmpAi = makeSegment(
    0xe1,
    enc.encode('http://ns.adobe.com/xap/1.0/\0<rdf:Description digitalSourceType="trainedAlgorithmicMedia"/>')
  );
  const fakeSos = new Uint8Array([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0xff, 0xd9]);
  const dirtyJpeg = concatBytes(soi, app11, xmpAi, fakeSos);

  const dirtyIns = inspectImageMetadata(dirtyJpeg);
  assert.equal(dirtyIns.format, 'JPEG');
  assert.equal(dirtyIns.hasC2pa, true);
  assert.ok(dirtyIns.aiSignals.length >= 2, 'Should detect C2PA + OpenAI + trainedAlgorithmicMedia');

  // 3. Pass through assembleCleanJpeg with every phone profile (including Google Pixel 9 Pro!)
  for (const profile of Object.values(PHONE_PROFILES)) {
    const cleanJpeg = assembleCleanJpeg(dirtyJpeg, {
      width: 1440,
      height: 1800,
      phone: profile,
      seo: {
        title: 'Fresh Espresso & Pastry <Morning>',
        altText: 'Warm sunlight over espresso cup & croissant',
        keywords: 'coffee, cafe, morning, lifestyle',
        creator: 'Studio Frame',
      },
      captureDate: new Date('2026-12-17T10:30:00Z'),
    });

    const cleanIns = inspectImageMetadata(cleanJpeg);
    assert.equal(cleanIns.format, 'JPEG');
    assert.equal(cleanIns.hasC2pa, false, `${profile.label} should have zero C2PA`);
    assert.equal(cleanIns.hasExif, true, `${profile.label} should have EXIF`);
    assert.equal(cleanIns.hasXmp, true, `${profile.label} should have XMP`);
    assert.equal(cleanIns.hasIptc, true, `${profile.label} should have IPTC`);
    assert.equal(
      cleanIns.aiSignals.length,
      0,
      `${profile.label} must trigger 0 AI signals, got: ${JSON.stringify(cleanIns.aiSignals)}`
    );
    assert.equal(cleanIns.exif.Make, profile.make);
    assert.equal(cleanIns.exif.Model, profile.model);
    assert.equal(cleanIns.exif.PixelXDimension, 1440);
    assert.equal(cleanIns.exif.PixelYDimension, 1800);
  }
});

test('Builtin templates include bugmohol and always export at 100% quality', () => {
  const bugmohol = BUILTIN_TEMPLATES.find((t) => t.name === 'bugmohol');
  assert.ok(bugmohol, 'Expected bugmohol template in BUILTIN_TEMPLATES');
  assert.equal(bugmohol.id, 'tpl-bugmohol');
  assert.equal(bugmohol.ratioKey, '4:5');
  assert.equal(bugmohol.width, 1440);
  assert.equal(bugmohol.height, 1800);
  assert.equal(bugmohol.footerMode, 'bugmohol');
  assert.equal(bugmohol.footerSrc, 'assets/bugmohol-footer.png');
  assert.equal(bugmohol.overlayBadgeSrc, 'assets/bugmohol-badge.png');
  assert.ok(fs.existsSync(path.join(ROOT, bugmohol.footerSrc)));
  assert.ok(fs.existsSync(path.join(ROOT, bugmohol.overlayBadgeSrc)));

  for (const tpl of BUILTIN_TEMPLATES) {
    assert.equal(tpl.quality, 1.0, `${tpl.name} quality must be 1.0 (100%)`);
  }
});
