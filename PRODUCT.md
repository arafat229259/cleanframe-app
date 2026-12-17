# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack
delegated: Vanilla HTML, CSS, and modular ES2020 JavaScript PWA (zero external runtime dependencies, < 300 KB total footprint, offline-first Service Worker + IndexedDB/localStorage) so it runs smoothly on low-storage, budget Android and iOS phones.

## Users
Social media creators, page managers, and everyday mobile users who generate or receive AI images (ChatGPT, Gemini, Midjourney, etc.) and need to clean metadata, reformat to Facebook/Instagram aspect ratios using reusable templates, adjust color/tone, add offline SEO metadata, and save natural-looking `.jpg` photos directly on their phone.

## Product Purpose
CleanFrame (mobile photo studio & metadata sanitizer) takes any input image (PNG, WebP, JPG, HEIC/AVIF where browser-supported), completely strips all existing AI/software/camera metadata and container chunks, re-encodes pixels with optional color grading and aspect-ratio framing, injects realistic smartphone camera EXIF + universal Facebook/Instagram offline SEO tags (EXIF, XMP, IPTC, SEO filename), and outputs a crisp, full-quality `.jpg` ready to save or share from a phone.

## Positioning
100% client-side, offline-capable, ultra-lightweight mobile web app (< 300 KB) with zero server uploads, zero AI-marker retention in file metadata, real-time skin-aware Vibrance/Highlights/Brightness/Saturation grading, reusable Template presets, and authentic Phone EXIF + Offline SEO injection.

## Operating Context
- Primary usage: Mobile phones (Android & iOS Safari/Chrome) in portrait one-handed operation, plus desktop browser testing.
- Offline & low-storage environment: No cloud APIs, no heavy npm bundles, fast canvas downscaled preview + full-resolution JPEG export.
- Input sources: AI-generated images (often PNG/WebP with C2PA/XMP/tEXt prompts) or regular photos.
- Output targets: Facebook Feed/Stories/Reels and Instagram Feed/Portrait/Reels (`4:5`, `9:16`, `1:1`, `16:9`, or Custom px).

## Capabilities and Constraints
- **Metadata Wipe & Inspection**: Detect and display incoming AI/software metadata (C2PA/JUMBF, PNG tEXt/iTXt/zTXt, XMP, EXIF Software/Creator) before processing; strip 100% of original container chunks via clean Canvas pixel re-encoding and verify output contains zero AI signatures.
- **Phone Camera EXIF Injection**: Inject realistic smartphone camera EXIF (iPhone 16 Pro, iPhone 15, Samsung Galaxy S24 Ultra, Google Pixel 9 Pro, Xiaomi 14, or Custom) with lens, focal length, aperture, shutter, ISO, sRGB, and fresh capture timestamp.
- **Offline Universal SEO (FB & IG)**: Generate clean hyphenated SEO filenames; embed standard EXIF (`ImageDescription`, `XPTitle`, `XPSubject`, `XPKeywords`, `Artist`, `Copyright`), XMP (`dc:title`, `dc:description`, `dc:subject`, `Iptc4xmpCore:AltTextAccessibility`), and IPTC-IIM (`ObjectName`, `Keywords`, `Caption-Abstract`, `By-line`); provide 1-tap copyable Alt-Text & SEO tag formatter.
- **Aspect Ratios & Fit Modes**: `4:5` (1080×1350 / 1440×1800), `9:16` (1080×1920), `1:1` (1080×1080 / 1440×1440), `16:9` (1920×1080), and `Custom` (width × height px). Supports Cover (pan & zoom crop), Blur Frame (frosted photo backdrop + optional border/radius), and Color Frame (custom background color + inner frame margin/radius).
- **Template Builder System**: Create, save, edit, duplicate, and delete reusable templates storing aspect ratio, pixel size, fit frame style, phone EXIF profile, color adjustments, JPEG quality, and SEO preset defaults.
- **100% Real Quality & Color Grading**: Adjustable Vibrance, Saturation, Brightness, Highlights, plus Contrast, Shadows, Warmth, Sharpness, and subtle Sensor Micro-Grain, with JPEG quality up to 100% (`0.98` default) and optional high-res native scaling.
- **Easy Phone Save**: Direct `.jpg` download plus mobile Web Share API (`Save / Share`) integration.

## Product Principles
- **Zero-Bloat Speed**: Stay under 300 KB total app size; instant startup and responsive slider previews on budget phones.
- **Honest Sanitization**: Guarantee 100% removal of file metadata, C2PA, EXIF, XMP, and PNG text chunks while giving users a real before/after metadata inspector.
- **Template-First Workflow**: Pick a template -> drop/select image -> tweak if needed -> export clean `.jpg` in 3 taps.
- **Mobile Ergonomics**: Thumb-friendly bottom action bar, safe-area padding, crisp contrast, zero horizontal overflow.

## Accessibility & Inclusion
- Clean English UI with clear labels, ≥4.5:1 contrast, visible focus states, touch targets ≥44px, and keyboard navigation support.
