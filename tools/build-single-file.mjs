#!/usr/bin/env node
/**
 * Bundles dist/ into one self-contained HTML page — no external requests, so it
 * runs from a file:// path, an offline device, or any static host.
 *
 *   npm run build && node tools/build-single-file.mjs [outPath]
 *
 * Pass --fragment to emit body content only (no <!doctype>/<html>/<head>/<body>),
 * for hosts that supply their own document skeleton.
 */
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const dist = path.join(root, 'dist');
const fragment = process.argv.includes('--fragment');
const out = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? path.join(dist, 'paradise-journey.html');

if (!fs.existsSync(path.join(dist, 'index.html'))) {
  console.error('dist/index.html not found — run `npm run build` first.');
  process.exit(1);
}

const assets = fs.readdirSync(path.join(dist, 'assets'));
const cssFile = assets.find((f) => f.endsWith('.css'));
const jsFile = assets.find((f) => f.endsWith('.js'));
const css = fs.readFileSync(path.join(dist, 'assets', cssFile), 'utf8');
const js = fs.readFileSync(path.join(dist, 'assets', jsFile), 'utf8');

if (js.includes('</script')) {
  console.error('Bundle contains a literal </script — inlining would break the page.');
  process.exit(1);
}

const shell = `<div id="app">
  <canvas id="world-canvas" aria-hidden="true"></canvas>
  <div id="ui-root"></div>
</div>`;

const body = `<title>Paradise Journey</title>
<style>
${css}
</style>
${shell}
<script type="module">
${js}
</script>`;

const html = fragment
  ? body
  : `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<meta name="theme-color" content="#0d1b2a">
${body.replace(/^<title>/m, '<title>').split('\n').join('\n')}
</head>
</html>`;

fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
console.log(`${out} — ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB, ${fragment ? 'fragment' : 'standalone document'}`);
