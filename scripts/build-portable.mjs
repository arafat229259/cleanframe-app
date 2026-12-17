import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function stripModuleSyntax(src) {
  return src
    .replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];\s*$/gm, '')
    .replace(/^export\s+(?=(async\s+)?function|const|let|var|class)/gm, '');
}

const css = read('styles.css').replace(/\r\n/g, '\n');
const svgRaw = read('icons/icon.svg').replace(/\r\n/g, '\n');
const svgDataUri = `data:image/svg+xml;utf8,${encodeURIComponent(svgRaw)}`;
const footerPngBase64 = fs.readFileSync(path.join(ROOT, 'assets/liveschoolbd-footer.png')).toString('base64');
const footerPngDataUri = `data:image/png;base64,${footerPngBase64}`;
const bugmoholFooterBase64 = fs.readFileSync(path.join(ROOT, 'assets/bugmohol-footer.png')).toString('base64');
const bugmoholFooterDataUri = `data:image/png;base64,${bugmoholFooterBase64}`;
const bugmoholBadgeBase64 = fs.readFileSync(path.join(ROOT, 'assets/bugmohol-badge.png')).toString('base64');
const bugmoholBadgeDataUri = `data:image/png;base64,${bugmoholBadgeBase64}`;

const moduleOrder = [
  'js/seo.js',
  'js/color-engine.js',
  'js/metadata.js',
  'js/templates.js',
  'js/renderer.js',
  'js/app.js',
];

let bundledJs = `(function () {\n'use strict';\n`;
for (const mod of moduleOrder) {
  bundledJs += `\n/* === ${mod} === */\n`;
  bundledJs += stripModuleSyntax(read(mod).replace(/\r\n/g, '\n')) + '\n';
}
bundledJs += `})();\n`;

// Replace asset references and skip SW registration in standalone portable build
bundledJs = bundledJs
  .replace(/['"]icons\/icon\.svg['"]/g, JSON.stringify(svgDataUri))
  .replace(/['"]assets\/liveschoolbd-footer\.png['"]/g, JSON.stringify(footerPngDataUri))
  .replace(/['"]assets\/bugmohol-footer\.png['"]/g, JSON.stringify(bugmoholFooterDataUri))
  .replace(/['"]assets\/bugmohol-badge\.png['"]/g, JSON.stringify(bugmoholBadgeDataUri))
  .replace(/\bregisterOfflineWorker\(\);/g, '/* offline single-file mode */');

const styleHash = crypto.createHash('sha256').update(css, 'utf8').digest('base64');
const scriptHash = crypto.createHash('sha256').update(bundledJs, 'utf8').digest('base64');

let html = read('index.html').replace(/\r\n/g, '\n');
html = html
  .replace(/<link rel="manifest"[^>]*>\s*/g, '')
  .replace(/<link rel="apple-touch-icon"[^>]*>\s*/g, '')
  .replace(/href="icons\/icon\.svg"/g, () => `href="${svgDataUri}"`)
  .replace(/src="icons\/icon\.svg"/g, () => `src="${svgDataUri}"`)
  .replace(
    /<meta http-equiv="Content-Security-Policy"[^>]*>/,
    () => `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${scriptHash}'; style-src 'sha256-${styleHash}'; img-src blob: data:; object-src 'none'; base-uri 'none'; form-action 'none';">`
  )
  .replace('<link rel="stylesheet" href="styles.css">', () => `<style>${css}</style>`)
  .replace('<script type="module" src="js/app.js"></script>', () => `<script>${bundledJs}</script>`);

const outPath = path.join(ROOT, 'CleanFrame-Portable.html');
fs.writeFileSync(outPath, html, 'utf8');
const sizeKb = (fs.statSync(outPath).size / 1024).toFixed(2);
console.log(`Built CleanFrame-Portable.html (${sizeKb} KB)`);
