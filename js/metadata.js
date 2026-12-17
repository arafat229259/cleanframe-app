import { parseKeywords, stripAiTerms } from './seo.js';

export const PHONE_PROFILES = {
  iphone16pro: {
    id: 'iphone16pro',
    label: 'iPhone 16 Pro',
    make: 'Apple',
    model: 'iPhone 16 Pro',
    software: '18.2',
    lensMake: 'Apple',
    lensModel: 'iPhone 16 Pro back triple camera 6.765mm f/1.78',
    focalLength: [6765, 1000],
    focalLength35mm: 24,
    fNumber: [178, 100],
    exposureTime: [1, 120],
    iso: 64,
  },
  iphone15: {
    id: 'iphone15',
    label: 'iPhone 15',
    make: 'Apple',
    model: 'iPhone 15',
    software: '18.1.1',
    lensMake: 'Apple',
    lensModel: 'iPhone 15 back dual wide camera 5.96mm f/1.6',
    focalLength: [596, 100],
    focalLength35mm: 26,
    fNumber: [16, 10],
    exposureTime: [1, 160],
    iso: 80,
  },
  s24ultra: {
    id: 's24ultra',
    label: 'Samsung S24 Ultra',
    make: 'samsung',
    model: 'SM-S928B',
    software: 'S928BXXU4AXK4',
    lensMake: 'samsung',
    lensModel: 'Samsung S24 Ultra Wide Camera',
    focalLength: [630, 100],
    focalLength35mm: 23,
    fNumber: [17, 10],
    exposureTime: [1, 100],
    iso: 50,
  },
  pixel9pro: {
    id: 'pixel9pro',
    label: 'Google Pixel 9 Pro',
    make: 'Google',
    model: 'Pixel 9 Pro',
    software: 'HDR+ 1.0.682047313zdr',
    lensMake: 'Google',
    lensModel: 'Pixel 9 Pro back camera 6.9mm f/1.68',
    focalLength: [690, 100],
    focalLength35mm: 25,
    fNumber: [168, 100],
    exposureTime: [1, 125],
    iso: 55,
  },
  xiaomi14: {
    id: 'xiaomi14',
    label: 'Xiaomi 14',
    make: 'Xiaomi',
    model: '23127PN0CG',
    software: 'Xiaomi HyperOS 1.0',
    lensMake: 'Xiaomi',
    lensModel: 'Leica Summilux 23mm f/1.6',
    focalLength: [635, 100],
    focalLength35mm: 23,
    fNumber: [16, 10],
    exposureTime: [1, 150],
    iso: 64,
  },
};

const AI_SIGNATURE_PATTERNS = [
  { name: 'OpenAI / ChatGPT', re: /\b(openai|chatgpt|dall-e|dalle)\b/i },
  { name: 'Google AI / Gemini / Imagen', re: /\b(made with google ai|google ai|gemini|imagen|synthid)\b/i },
  { name: 'C2PA / Content Credentials', re: /\b(c2pa|jumbf|jumb|contentcredentials|cai)\b/i },
  { name: 'IPTC AI DigitalSourceType', re: /(trainedalgorithmicmedia|compositewithtrainedalgorithmicmedia|algorithmicmedia)/i },
  { name: 'Midjourney', re: /\bmidjourney\b/i },
  { name: 'Stable Diffusion / ComfyUI', re: /\b(stable\s*diffusion|comfyui|automatic1111|sdxl|flux)\b/i },
  { name: 'Adobe Firefly', re: /\b(adobe\s*firefly|firefly)\b/i },
  { name: 'AI Prompt / Generation Marker', re: /\b(ai[- ]generated|negative prompt|steps:\s*\d+|cfg scale|sampler:)\b/i },
];

const textDecoder = new TextDecoder('utf-8', { fatal: false });
const textEncoder = new TextEncoder();

function readU16BE(bytes, off) {
  return (bytes[off] << 8) | bytes[off + 1];
}

function readU32BE(bytes, off) {
  return (
    ((bytes[off] << 24) |
      (bytes[off + 1] << 16) |
      (bytes[off + 2] << 8) |
      bytes[off + 3]) >>>
    0
  );
}

function asciiFromBytes(bytes, start, end) {
  return textDecoder.decode(bytes.subarray(start, end));
}

function scanTextForAi(label, text, findings) {
  if (!text) return;
  for (const pat of AI_SIGNATURE_PATTERNS) {
    if (pat.re.test(text)) {
      findings.push({ source: label, signature: pat.name });
    }
  }
}

/**
 * Inspects an image binary (PNG, JPEG, WebP, etc.) for metadata chunks, EXIF fields, and AI markers.
 * @param {Uint8Array} bytes
 */
export function inspectImageMetadata(bytes) {
  const result = {
    format: 'Unknown',
    byteLength: bytes.length,
    segments: [],
    aiSignals: [],
    exif: {},
    hasExif: false,
    hasXmp: false,
    hasIptc: false,
    hasC2pa: false,
  };

  if (bytes.length < 12) return result;

  // Detect PNG
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    result.format = 'PNG';
    let pos = 8;
    while (pos + 12 <= bytes.length) {
      const len = readU32BE(bytes, pos);
      const type = asciiFromBytes(bytes, pos + 4, pos + 8);
      const dataStart = pos + 8;
      const dataEnd = Math.min(bytes.length, dataStart + len);
      result.segments.push(`${type} (${len} B)`);

      if (type === 'tEXt' || type === 'iTXt' || type === 'zTXt') {
        const text = asciiFromBytes(bytes, dataStart, dataEnd).replace(/\0/g, ' ');
        scanTextForAi(`PNG ${type}`, text, result.aiSignals);
        if (type === 'zTXt' && /parameters|prompt|workflow/i.test(text)) {
          result.aiSignals.push({ source: 'PNG zTXt', signature: 'Compressed Generation Text' });
        }
        if (/xml:com\.adobe\.xmp|x:xmpmeta/i.test(text)) {
          result.hasXmp = true;
        }
      } else if (type === 'eXIf') {
        result.hasExif = true;
        parseTiffIfd(bytes.subarray(dataStart, dataEnd), result.exif);
        scanTextForAi('PNG eXIf', JSON.stringify(result.exif), result.aiSignals);
      } else if (type === 'caBX' || type === 'c2pa' || type === 'jumb') {
        result.hasC2pa = true;
        result.aiSignals.push({ source: `PNG ${type}`, signature: 'C2PA / Content Credentials' });
      }

      if (type === 'IEND') break;
      pos = dataStart + len + 4;
    }
  } else if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    // Detect JPEG
    result.format = 'JPEG';
    let pos = 2;
    while (pos + 4 <= bytes.length) {
      if (bytes[pos] !== 0xff) break;
      while (pos < bytes.length && bytes[pos] === 0xff) pos++;
      if (pos >= bytes.length) break;
      const marker = bytes[pos++];
      if (marker === 0xd9 || marker === 0xda) {
        if (marker === 0xda) result.segments.push('SOS (Image Data)');
        break;
      }
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      if (pos + 2 > bytes.length) break;
      const segLen = readU16BE(bytes, pos);
      const dataStart = pos + 2;
      const dataEnd = Math.min(bytes.length, pos + segLen);
      const payload = bytes.subarray(dataStart, dataEnd);

      if (marker === 0xe1) {
        const header = asciiFromBytes(payload, 0, Math.min(29, payload.length));
        if (header.startsWith('Exif\0\0')) {
          result.hasExif = true;
          result.segments.push(`APP1 EXIF (${segLen} B)`);
          parseTiffIfd(payload.subarray(6), result.exif);
          const textDump = asciiFromBytes(payload, 6, payload.length).replace(/\0/g, ' ');
          scanTextForAi('JPEG EXIF', textDump, result.aiSignals);
        } else if (header.startsWith('http://ns.adobe.com/xap/1.0/')) {
          result.hasXmp = true;
          result.segments.push(`APP1 XMP (${segLen} B)`);
          const xmpText = asciiFromBytes(payload, 29, payload.length);
          scanTextForAi('JPEG XMP', xmpText, result.aiSignals);
        } else {
          result.segments.push(`APP1 (${segLen} B)`);
        }
      } else if (marker === 0xeb) {
        result.hasC2pa = true;
        result.segments.push(`APP11 JUMBF/C2PA (${segLen} B)`);
        const jumbText = asciiFromBytes(payload, 0, payload.length).replace(/\0/g, ' ');
        scanTextForAi('JPEG APP11', jumbText, result.aiSignals);
        if (!result.aiSignals.some((s) => s.source === 'JPEG APP11')) {
          result.aiSignals.push({ source: 'JPEG APP11', signature: 'C2PA / JUMBF Manifest' });
        }
      } else if (marker === 0xed) {
        result.hasIptc = true;
        result.segments.push(`APP13 IPTC (${segLen} B)`);
        const iptcText = asciiFromBytes(payload, 0, payload.length).replace(/[^\x20-\x7e]+/g, ' ');
        scanTextForAi('JPEG IPTC', iptcText, result.aiSignals);
      } else if (marker === 0xfe) {
        result.segments.push(`COM (${segLen} B)`);
        const comText = asciiFromBytes(payload, 0, payload.length);
        scanTextForAi('JPEG Comment', comText, result.aiSignals);
      } else if (marker >= 0xe0 && marker <= 0xef) {
        result.segments.push(`APP${marker - 0xe0} (${segLen} B)`);
      }

      pos = dataEnd;
    }
  } else if (
    asciiFromBytes(bytes, 0, 4) === 'RIFF' &&
    asciiFromBytes(bytes, 8, 12) === 'WEBP'
  ) {
    result.format = 'WebP';
    let pos = 12;
    while (pos + 8 <= bytes.length) {
      const fourcc = asciiFromBytes(bytes, pos, pos + 4);
      const len =
        (bytes[pos + 4] |
          (bytes[pos + 5] << 8) |
          (bytes[pos + 6] << 16) |
          (bytes[pos + 7] << 24)) >>>
        0;
      const dataStart = pos + 8;
      const dataEnd = Math.min(bytes.length, dataStart + len);
      result.segments.push(`${fourcc.trim()} (${len} B)`);

      if (fourcc === 'EXIF') {
        result.hasExif = true;
        const payload = bytes.subarray(dataStart, dataEnd);
        const tiffStart = asciiFromBytes(payload, 0, 6) === 'Exif\0\0' ? 6 : 0;
        parseTiffIfd(payload.subarray(tiffStart), result.exif);
        scanTextForAi('WebP EXIF', asciiFromBytes(payload, 0, payload.length), result.aiSignals);
      } else if (fourcc === 'XMP ') {
        result.hasXmp = true;
        scanTextForAi('WebP XMP', asciiFromBytes(bytes, dataStart, dataEnd), result.aiSignals);
      } else if (fourcc === 'C2PA' || fourcc === 'JUMB') {
        result.hasC2pa = true;
        result.aiSignals.push({ source: `WebP ${fourcc}`, signature: 'C2PA / Content Credentials' });
      }
      pos = dataStart + len + (len % 2);
    }
  }

  // Deduplicate AI signals
  const seen = new Set();
  result.aiSignals = result.aiSignals.filter((item) => {
    const k = `${item.source}:${item.signature}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  return result;
}

/**
 * Lightweight TIFF IFD reader used for verification and previewing existing camera tags.
 */
function parseTiffIfd(tiffBytes, out) {
  if (!tiffBytes || tiffBytes.length < 10) return;
  const bo = asciiFromBytes(tiffBytes, 0, 2);
  if (bo !== 'MM' && bo !== 'II') return;
  const le = bo === 'II';

  const u16 = (o) =>
    le ? tiffBytes[o] | (tiffBytes[o + 1] << 8) : (tiffBytes[o] << 8) | tiffBytes[o + 1];
  const u32 = (o) =>
    le
      ? (tiffBytes[o] | (tiffBytes[o + 1] << 8) | (tiffBytes[o + 2] << 16) | (tiffBytes[o + 3] << 24)) >>> 0
      : ((tiffBytes[o] << 24) | (tiffBytes[o + 1] << 16) | (tiffBytes[o + 2] << 8) | tiffBytes[o + 3]) >>> 0;

  if (u16(2) !== 42) return;
  const ifd0Off = u32(4);

  const TAG_NAMES = {
    0x010e: 'ImageDescription',
    0x010f: 'Make',
    0x0110: 'Model',
    0x0131: 'Software',
    0x0132: 'DateTime',
    0x013b: 'Artist',
    0x8298: 'Copyright',
    0x8827: 'ISO',
    0x9003: 'DateTimeOriginal',
    0xa002: 'PixelXDimension',
    0xa003: 'PixelYDimension',
    0xa433: 'LensMake',
    0xa434: 'LensModel',
  };

  function readIfd(offset) {
    if (offset + 2 > tiffBytes.length) return;
    const count = u16(offset);
    let exifPtr = 0;
    for (let i = 0; i < count; i++) {
      const e = offset + 2 + i * 12;
      if (e + 12 > tiffBytes.length) break;
      const tag = u16(e);
      const type = u16(e + 2);
      const cnt = u32(e + 4);

      if (tag === 0x8769) {
        exifPtr = u32(e + 8);
        continue;
      }

      const name = TAG_NAMES[tag];
      if (!name) continue;

      if (type === 2) {
        const valOff = cnt <= 4 ? e + 8 : u32(e + 8);
        if (valOff + cnt <= tiffBytes.length) {
          out[name] = asciiFromBytes(tiffBytes, valOff, valOff + cnt).replace(/\0+$/, '');
        }
      } else if (type === 3 && cnt === 1) {
        out[name] = u16(e + 8);
      } else if (type === 4 && cnt === 1) {
        out[name] = u32(e + 8);
      }
    }
    if (exifPtr > 0 && exifPtr < tiffBytes.length) {
      readIfd(exifPtr);
    }
  }

  readIfd(ifd0Off);
}

/* ============================================================================
 * Clean JPEG Builder (EXIF + XMP + IPTC)
 * ========================================================================== */

function formatExifDate(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  const hh = String(dateObj.getHours()).padStart(2, '0');
  const mm = String(dateObj.getMinutes()).padStart(2, '0');
  const ss = String(dateObj.getSeconds()).padStart(2, '0');
  return `${y}:${m}:${d} ${hh}:${mm}:${ss}`;
}

function formatOffsetTime(dateObj) {
  const mins = -dateObj.getTimezoneOffset();
  const sign = mins >= 0 ? '+' : '-';
  const abs = Math.abs(mins);
  const hh = String(Math.floor(abs / 60)).padStart(2, '0');
  const mm = String(abs % 60).padStart(2, '0');
  return `${sign}${hh}:${mm}`;
}

function formatIsoDateTime(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  const hh = String(dateObj.getHours()).padStart(2, '0');
  const mm = String(dateObj.getMinutes()).padStart(2, '0');
  const ss = String(dateObj.getSeconds()).padStart(2, '0');
  return `${y}-${m}-${d}T${hh}:${mm}:${ss}${formatOffsetTime(dateObj)}`;
}

function encodeUtf16LeWithNull(str) {
  const out = new Uint8Array((str.length + 1) * 2);
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    out[i * 2] = code & 0xff;
    out[i * 2 + 1] = (code >> 8) & 0xff;
  }
  return out;
}

function encodeAsciiNull(str) {
  const clean = (str || '').replace(/[^\x20-\x7e]/g, ' ').trim();
  const b = textEncoder.encode(clean);
  const out = new Uint8Array(b.length + 1);
  out.set(b, 0);
  return out;
}

function pushU16BE(arr, val) {
  arr.push((val >> 8) & 0xff, val & 0xff);
}

function pushU32BE(arr, val) {
  arr.push((val >>> 24) & 0xff, (val >>> 16) & 0xff, (val >>> 8) & 0xff, val & 0xff);
}

/**
 * Serializes a TIFF Big-Endian IFD0 + ExifIFD payload ("Exif\0\0" prefixed).
 */
function buildExifSegmentPayload(meta) {
  const captureDate = meta.captureDate instanceof Date ? meta.captureDate : new Date();
  const exifDate = formatExifDate(captureDate);
  const tzOffset = formatOffsetTime(captureDate);
  const subsec = String(captureDate.getMilliseconds()).padStart(3, '0');

  const make = stripAiTerms(meta.phone.make || 'Apple') || 'Apple';
  const model = stripAiTerms(meta.phone.model || 'iPhone 16 Pro') || 'iPhone 16 Pro';
  const software = stripAiTerms(meta.phone.software || '18.2') || '18.2';
  const lensMake = stripAiTerms(meta.phone.lensMake || make) || make;
  const lensModel = stripAiTerms(meta.phone.lensModel || `${model} main camera`) || model;

  const title = stripAiTerms(meta.seo.title || '');
  const altText = stripAiTerms(meta.seo.altText || '');
  const keywordsList = parseKeywords(meta.seo.keywords || '');
  const keywordsStr = keywordsList.join('; ');
  const creator = stripAiTerms(meta.seo.creator || '');
  const copyright = creator ? `Copyright ${captureDate.getFullYear()} ${creator}` : '';

  const ifd0Entries = [
    { tag: 0x010f, type: 2, data: encodeAsciiNull(make) }, // Make
    { tag: 0x0110, type: 2, data: encodeAsciiNull(model) }, // Model
    { tag: 0x0112, type: 3, count: 1, inline: 1 }, // Orientation = Top-left
    { tag: 0x011a, type: 5, num: 72, den: 1 }, // XResolution
    { tag: 0x011b, type: 5, num: 72, den: 1 }, // YResolution
    { tag: 0x0128, type: 3, count: 1, inline: 2 }, // ResolutionUnit = inches
    { tag: 0x0131, type: 2, data: encodeAsciiNull(software) }, // Software
    { tag: 0x0132, type: 2, data: encodeAsciiNull(exifDate) }, // DateTime
    { tag: 0x8769, type: 4, count: 1, isExifPtr: true }, // ExifIFDPointer
  ];

  if (altText || title) {
    ifd0Entries.push({ tag: 0x010e, type: 2, data: encodeAsciiNull(altText || title) });
  }
  if (creator) {
    ifd0Entries.push({ tag: 0x013b, type: 2, data: encodeAsciiNull(creator) });
    ifd0Entries.push({ tag: 0x8298, type: 2, data: encodeAsciiNull(copyright) });
    ifd0Entries.push({ tag: 0x9c9d, type: 1, data: encodeUtf16LeWithNull(creator) }); // XPAuthor
  }
  if (title) {
    ifd0Entries.push({ tag: 0x9c9b, type: 1, data: encodeUtf16LeWithNull(title) }); // XPTitle
    ifd0Entries.push({ tag: 0x9c9f, type: 1, data: encodeUtf16LeWithNull(title) }); // XPSubject
  }
  if (altText) {
    ifd0Entries.push({ tag: 0x9c9c, type: 1, data: encodeUtf16LeWithNull(altText) }); // XPComment
  }
  if (keywordsStr) {
    ifd0Entries.push({ tag: 0x9c9e, type: 1, data: encodeUtf16LeWithNull(keywordsStr) }); // XPKeywords
  }

  const fNum = meta.phone.fNumber || [178, 100];
  const expT = meta.phone.exposureTime || [1, 120];
  const focL = meta.phone.focalLength || [6765, 1000];
  const iso = Number(meta.phone.iso) || 64;
  const f35 = Number(meta.phone.focalLength35mm) || 24;

  const exifEntries = [
    { tag: 0x829a, type: 5, num: expT[0], den: expT[1] }, // ExposureTime
    { tag: 0x829d, type: 5, num: fNum[0], den: fNum[1] }, // FNumber
    { tag: 0x8822, type: 3, count: 1, inline: 2 }, // ExposureProgram = Normal
    { tag: 0x8827, type: 3, count: 1, inline: iso }, // ISOSpeedRatings
    { tag: 0x9000, type: 7, data: textEncoder.encode('0232') }, // ExifVersion 2.32
    { tag: 0x9003, type: 2, data: encodeAsciiNull(exifDate) }, // DateTimeOriginal
    { tag: 0x9004, type: 2, data: encodeAsciiNull(exifDate) }, // DateTimeDigitized
    { tag: 0x9010, type: 2, data: encodeAsciiNull(tzOffset) }, // OffsetTime
    { tag: 0x9011, type: 2, data: encodeAsciiNull(tzOffset) }, // OffsetTimeOriginal
    { tag: 0x9012, type: 2, data: encodeAsciiNull(tzOffset) }, // OffsetTimeDigitized
    { tag: 0x9209, type: 3, count: 1, inline: 16 }, // Flash = Off
    { tag: 0x920a, type: 5, num: focL[0], den: focL[1] }, // FocalLength
    { tag: 0x9291, type: 2, data: encodeAsciiNull(subsec) }, // SubSecTimeOriginal
    { tag: 0x9292, type: 2, data: encodeAsciiNull(subsec) }, // SubSecTimeDigitized
    { tag: 0xa001, type: 3, count: 1, inline: 1 }, // ColorSpace = sRGB
    { tag: 0xa002, type: 4, count: 1, inline: meta.width }, // PixelXDimension
    { tag: 0xa003, type: 4, count: 1, inline: meta.height }, // PixelYDimension
    { tag: 0xa217, type: 3, count: 1, inline: 2 }, // SensingMethod = 1-chip color
    { tag: 0xa402, type: 3, count: 1, inline: 0 }, // ExposureMode = Auto
    { tag: 0xa403, type: 3, count: 1, inline: 0 }, // WhiteBalance = Auto
    { tag: 0xa405, type: 3, count: 1, inline: f35 }, // FocalLengthIn35mmFilm
    { tag: 0xa406, type: 3, count: 1, inline: 0 }, // SceneCaptureType = Standard
    { tag: 0xa433, type: 2, data: encodeAsciiNull(lensMake) }, // LensMake
    { tag: 0xa434, type: 2, data: encodeAsciiNull(lensModel) }, // LensModel
  ];

  // TIFF requires tags sorted strictly in ascending order
  ifd0Entries.sort((a, b) => a.tag - b.tag);
  exifEntries.sort((a, b) => a.tag - b.tag);

  // Compute exact layout sizes
  const tiffBytes = [0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08];
  const ifd0HeaderSize = 2 + ifd0Entries.length * 12 + 4;
  let cursor = 8 + ifd0HeaderSize;

  function measureData(entry) {
    if (entry.type === 5) return 8;
    if (entry.data) return entry.data.length <= 4 ? 0 : entry.data.length + (entry.data.length % 2);
    return 0;
  }

  for (const e of ifd0Entries) {
    e._dataOffset = cursor;
    cursor += measureData(e);
  }

  const exifIfdOffset = cursor;
  const exifHeaderSize = 2 + exifEntries.length * 12 + 4;
  cursor += exifHeaderSize;

  for (const e of exifEntries) {
    e._dataOffset = cursor;
    cursor += measureData(e);
  }

  function writeIfdBlock(entries, exifPtrValue) {
    pushU16BE(tiffBytes, entries.length);
    const dataQueue = [];

    for (const e of entries) {
      pushU16BE(tiffBytes, e.tag);
      pushU16BE(tiffBytes, e.type);

      if (e.isExifPtr) {
        pushU32BE(tiffBytes, 1);
        pushU32BE(tiffBytes, exifPtrValue);
      } else if (e.type === 5) {
        pushU32BE(tiffBytes, 1);
        pushU32BE(tiffBytes, e._dataOffset);
        dataQueue.push({ type: 'rational', num: e.num, den: e.den });
      } else if (e.data) {
        pushU32BE(tiffBytes, e.data.length);
        if (e.data.length <= 4) {
          for (let i = 0; i < 4; i++) {
            tiffBytes.push(i < e.data.length ? e.data[i] : 0);
          }
        } else {
          pushU32BE(tiffBytes, e._dataOffset);
          dataQueue.push({ type: 'bytes', bytes: e.data });
        }
      } else if (e.type === 3) {
        pushU32BE(tiffBytes, e.count || 1);
        pushU16BE(tiffBytes, e.inline);
        pushU16BE(tiffBytes, 0);
      } else if (e.type === 4) {
        pushU32BE(tiffBytes, e.count || 1);
        pushU32BE(tiffBytes, e.inline);
      }
    }

    pushU32BE(tiffBytes, 0); // next IFD = 0

    for (const item of dataQueue) {
      if (item.type === 'rational') {
        pushU32BE(tiffBytes, item.num >>> 0);
        pushU32BE(tiffBytes, item.den >>> 0);
      } else {
        for (let i = 0; i < item.bytes.length; i++) tiffBytes.push(item.bytes[i]);
        if (item.bytes.length % 2 === 1) tiffBytes.push(0);
      }
    }
  }

  writeIfdBlock(ifd0Entries, exifIfdOffset);
  writeIfdBlock(exifEntries, 0);

  const prefix = textEncoder.encode('Exif\0\0');
  const out = new Uint8Array(prefix.length + tiffBytes.length);
  out.set(prefix, 0);
  out.set(tiffBytes, prefix.length);
  return out;
}

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Builds clean universal XMP segment payload (APP1).
 */
function buildXmpSegmentPayload(meta) {
  const captureDate = meta.captureDate instanceof Date ? meta.captureDate : new Date();
  const isoDate = formatIsoDateTime(captureDate);
  const title = stripAiTerms(meta.seo.title || '');
  const altText = stripAiTerms(meta.seo.altText || title);
  const creator = stripAiTerms(meta.seo.creator || '');
  const keywords = parseKeywords(meta.seo.keywords || '');
  const software = stripAiTerms(meta.phone.software || '18.2') || '18.2';

  const subjectXml = keywords.length
    ? `<dc:subject><rdf:Bag>${keywords
        .map((k) => `<rdf:li>${escapeXml(k)}</rdf:li>`)
        .join('')}</rdf:Bag></dc:subject>`
    : '';

  const creatorXml = creator
    ? `<dc:creator><rdf:Seq><rdf:li>${escapeXml(creator)}</rdf:li></rdf:Seq></dc:creator><dc:rights><rdf:Alt><rdf:li xml:lang="x-default">Copyright ${captureDate.getFullYear()} ${escapeXml(creator)}</rdf:li></rdf:Alt></dc:rights>`
    : '';

  const titleXml = title
    ? `<dc:title><rdf:Alt><rdf:li xml:lang="x-default">${escapeXml(title)}</rdf:li></rdf:Alt></dc:title><photoshop:Headline>${escapeXml(title)}</photoshop:Headline>`
    : '';

  const descXml = altText
    ? `<dc:description><rdf:Alt><rdf:li xml:lang="x-default">${escapeXml(altText)}</rdf:li></rdf:Alt></dc:description><Iptc4xmpCore:AltTextAccessibility><rdf:Alt><rdf:li xml:lang="x-default">${escapeXml(altText)}</rdf:li></rdf:Alt></Iptc4xmpCore:AltTextAccessibility>`
    : '';

  const xml = `<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
 <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
  <rdf:Description rdf:about=""
   xmlns:xmp="http://ns.adobe.com/xap/1.0/"
   xmlns:dc="http://purl.org/dc/elements/1.1/"
   xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/"
   xmlns:Iptc4xmpCore="http://iptc.org/std/Iptc4xmpCore/1.0/xmlns/">
   <xmp:CreatorTool>${escapeXml(software)}</xmp:CreatorTool>
   <xmp:CreateDate>${escapeXml(isoDate)}</xmp:CreateDate>
   ${titleXml}
   ${descXml}
   ${subjectXml}
   ${creatorXml}
  </rdf:Description>
 </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;

  const header = textEncoder.encode('http://ns.adobe.com/xap/1.0/\0');
  const body = textEncoder.encode(xml);
  const out = new Uint8Array(header.length + body.length);
  out.set(header, 0);
  out.set(body, header.length);
  return out;
}

/**
 * Builds clean IPTC-IIM APP13 Photoshop 3.0 segment for universal SEO keywords & caption.
 */
function buildIptcSegmentPayload(meta) {
  const title = stripAiTerms(meta.seo.title || '');
  const altText = stripAiTerms(meta.seo.altText || title);
  const creator = stripAiTerms(meta.seo.creator || '');
  const keywords = parseKeywords(meta.seo.keywords || '');
  const year = (meta.captureDate instanceof Date ? meta.captureDate : new Date()).getFullYear();

  const records = [];
  const pushDataset = (record, dataset, bytes) => {
    records.push(0x1c, record, dataset);
    pushU16BE(records, bytes.length);
    for (let i = 0; i < bytes.length; i++) records.push(bytes[i]);
  };

  // 1:90 CodedCharacterSet = UTF-8 (ESC % G)
  pushDataset(1, 90, new Uint8Array([0x1b, 0x25, 0x47]));
  // 2:00 RecordVersion = 4
  pushDataset(2, 0, new Uint8Array([0x00, 0x04]));

  if (title) {
    pushDataset(2, 5, textEncoder.encode(title.slice(0, 64)));
    pushDataset(2, 105, textEncoder.encode(title.slice(0, 256)));
  }
  for (const kw of keywords) {
    pushDataset(2, 25, textEncoder.encode(kw.slice(0, 64)));
  }
  if (creator) {
    pushDataset(2, 80, textEncoder.encode(creator.slice(0, 32)));
    pushDataset(2, 116, textEncoder.encode(`Copyright ${year} ${creator}`.slice(0, 128)));
  }
  if (altText) {
    pushDataset(2, 120, textEncoder.encode(altText.slice(0, 2000)));
  }

  const hdr = textEncoder.encode('Photoshop 3.0\0');
  const bim = textEncoder.encode('8BIM');
  const out = [];
  for (const b of hdr) out.push(b);
  for (const b of bim) out.push(b);
  pushU16BE(out, 0x0404); // IPTC-NAA resource ID
  pushU16BE(out, 0x0000); // empty Pascal string name (2 zero bytes)
  pushU32BE(out, records.length);
  for (const b of records) out.push(b);
  if (records.length % 2 === 1) out.push(0);

  return new Uint8Array(out);
}

function buildApp0Jfif() {
  return new Uint8Array([
    0x4a, 0x46, 0x49, 0x46, 0x00, // "JFIF\0"
    0x01, 0x01, // v1.01
    0x01, // DPI
    0x00, 0x48, // 72 X
    0x00, 0x48, // 72 Y
    0x00, 0x00, // no thumbnail
  ]);
}

function wrapJpegSegment(markerByte, payload) {
  const segLen = payload.length + 2;
  const out = new Uint8Array(2 + segLen);
  out[0] = 0xff;
  out[1] = markerByte;
  out[2] = (segLen >> 8) & 0xff;
  out[3] = segLen & 0xff;
  out.set(payload, 4);
  return out;
}

/**
 * Strips all existing APP/COM segments from a fresh Canvas JPEG and injects
 * authentic smartphone EXIF + clean universal SEO XMP & IPTC metadata.
 * @param {Uint8Array} canvasJpegBytes
 * @param {{ width: number, height: number, phone: object, seo: object, captureDate?: Date }} meta
 * @returns {Uint8Array}
 */
export function assembleCleanJpeg(canvasJpegBytes, meta) {
  if (
    !canvasJpegBytes ||
    canvasJpegBytes.length < 4 ||
    canvasJpegBytes[0] !== 0xff ||
    canvasJpegBytes[1] !== 0xd8
  ) {
    throw new Error('Invalid JPEG stream from canvas encoder');
  }

  // Extract pure image coding segments (DQT, SOF, DHT, DRI, SOS..EOI)
  const imageSegments = [];
  let pos = 2;
  while (pos < canvasJpegBytes.length) {
    if (canvasJpegBytes[pos] !== 0xff) {
      imageSegments.push(canvasJpegBytes.subarray(pos));
      break;
    }
    const markerStart = pos;
    while (pos < canvasJpegBytes.length && canvasJpegBytes[pos] === 0xff) pos++;
    if (pos >= canvasJpegBytes.length) break;
    const marker = canvasJpegBytes[pos++];

    if (marker === 0xda) {
      // SOS: copy from markerStart through EOI verbatim
      imageSegments.push(canvasJpegBytes.subarray(markerStart));
      break;
    }
    if (marker === 0xd9) {
      imageSegments.push(canvasJpegBytes.subarray(markerStart, pos));
      break;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      imageSegments.push(canvasJpegBytes.subarray(markerStart, pos));
      continue;
    }
    if (pos + 2 > canvasJpegBytes.length) break;
    const segLen = readU16BE(canvasJpegBytes, pos);
    const segEnd = Math.min(canvasJpegBytes.length, pos + segLen);

    // Drop any existing APP0..APP15 (0xE0..0xEF) and COM (0xFE)
    const isMetaSegment = (marker >= 0xe0 && marker <= 0xef) || marker === 0xfe;
    if (!isMetaSegment) {
      imageSegments.push(canvasJpegBytes.subarray(markerStart, segEnd));
    }
    pos = segEnd;
  }

  const parts = [
    new Uint8Array([0xff, 0xd8]),
    wrapJpegSegment(0xe0, buildApp0Jfif()),
    wrapJpegSegment(0xe1, buildExifSegmentPayload(meta)),
    wrapJpegSegment(0xe1, buildXmpSegmentPayload(meta)),
    wrapJpegSegment(0xed, buildIptcSegmentPayload(meta)),
    ...imageSegments,
  ];

  const totalLen = parts.reduce((sum, p) => sum + p.length, 0);
  const finalBytes = new Uint8Array(totalLen);
  let writePos = 0;
  for (const p of parts) {
    finalBytes.set(p, writePos);
    writePos += p.length;
  }
  return finalBytes;
}
