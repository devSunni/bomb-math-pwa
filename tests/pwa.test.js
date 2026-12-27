'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

function readPngDimensions(filePath) {
  const buf = fs.readFileSync(filePath);
  const sig = buf.subarray(0, 8);
  assert.deepEqual(
    Array.from(sig),
    [137, 80, 78, 71, 13, 10, 26, 10],
    `${filePath} must be a valid PNG`
  );
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20)
  };
}

test('manifest.json conforms to Numberbomb PWA standards', () => {
  const manifestPath = path.join(ROOT, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  assert.equal(manifest.name, 'Numberbomb');
  assert.equal(manifest.short_name, 'Numberbomb');
  assert.equal(manifest.id, './');
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.orientation, 'any');
  assert.equal(manifest.lang, 'ko');

  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 3);
  for (const icon of manifest.icons) {
    assert.notEqual(icon.purpose, 'any maskable', 'Never combine any maskable in one entry');
    const diskPath = path.join(ROOT, icon.src.replace(/^\.\//, ''));
    assert.ok(fs.existsSync(diskPath), `Missing icon file on disk: ${icon.src}`);
    const [expW, expH] = icon.sizes.split('x').map(Number);
    const dims = readPngDimensions(diskPath);
    assert.equal(dims.width, expW, `Icon width mismatch for ${icon.src}`);
    assert.equal(dims.height, expH, `Icon height mismatch for ${icon.src}`);
  }

  assert.ok(manifest.icons.some((i) => i.sizes === '192x192' && i.purpose === 'any'));
  assert.ok(manifest.icons.some((i) => i.sizes === '512x512' && i.purpose === 'any'));
  assert.ok(manifest.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable'));
});

test('index.html has exact Numberbomb branding, single manifest link, PNG apple-touch-icon', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

  assert.match(html, /<title>Numberbomb<\/title>/);
  assert.match(html, /name="apple-mobile-web-app-title"\s+content="Numberbomb"/);
  assert.match(html, /class="brand-name">Numberbomb<\/span>/);

  const manifestLinks = html.match(/rel="manifest"/g) || [];
  assert.equal(manifestLinks.length, 1, 'Must have exactly one manifest link');
  assert.ok(!html.includes('data:application/manifest+json'), 'Must not use data URI manifest');
  assert.match(html, /rel="apple-touch-icon"\s+href="\.\/icons\/icon-192\.png"/);
});

test('sw.js defines versioned cache and all CORE_ASSETS exist on disk', () => {
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  assert.match(sw, /const CACHE_NAME = 'numberbomb-pwa-v\d+'/);
  assert.match(sw, /self\.skipWaiting\(\)/);
  assert.match(sw, /self\.clients\.claim\(\)/);

  const match = sw.match(/const CORE_ASSETS = \[([\s\S]*?)\];/);
  assert.ok(match, 'CORE_ASSETS array not found in sw.js');
  const entries = Array.from(match[1].matchAll(/'([^']+)'/g)).map((m) => m[1]);
  assert.ok(entries.length >= 8);

  for (const rel of entries) {
    if (rel === './') continue;
    const diskPath = path.join(ROOT, rel.replace(/^\.\//, ''));
    assert.ok(fs.existsSync(diskPath), `SW CORE_ASSET missing on disk: ${rel}`);
  }
});

test('Touch long-press guards, Korean IME composition safety, and fresh start screen behavior', () => {
  const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');

  assert.match(css, /-webkit-touch-callout:\s*none/);
  assert.match(css, /user-select:\s*none/);
  assert.match(css, /input,\s*textarea,\s*select[\s\S]*?user-select:\s*text/);

  assert.match(appJs, /addEventListener\('contextmenu'/);
  assert.match(appJs, /addEventListener\('dragstart'/);
  assert.match(appJs, /closest\('input, textarea'\)/);

  // Korean IME handling
  assert.match(appJs, /compositionstart/);
  assert.match(appJs, /compositionend/);
  assert.match(appJs, /isComposing/);

  // Always boots cleanly into ready state (never restores last game/result screen)
  assert.match(appJs, /enterReadyState\(\);/);
});

test('QA fixes: ranking modal horizontal filters, inline backspace beside answer box, 2-col 0 key, concise placeholder', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');

  // 1. Ranking modal horizontal segmented grids
  assert.match(css, /#rankFilterMode\s*\{[\s\S]*?grid-template-columns:\s*repeat\(5/);
  assert.match(css, /#rankFilterDiff\s*\{[\s\S]*?grid-template-columns:\s*repeat\(3/);

  // 2. Inline backspace next to answerBox (not inside keypad-grid) & 2-col 0 key
  assert.match(html, /class="answer-controls"[\s\S]*?id="answerBox"[\s\S]*?id="btnBackspace"/);
  const keypadSection = html.match(/<div class="keypad-grid">([\s\S]*?)<\/div>/);
  assert.ok(keypadSection, 'keypad-grid missing');
  assert.ok(!keypadSection[1].includes('data-action="backspace"'), 'Backspace must be separated from keypad-grid');
  assert.match(keypadSection[1], /class="key-btn key-zero"[^>]*data-key="0"/);
  assert.match(css, /\.key-btn\.key-zero\s*\{\s*grid-column:\s*span 2;/);
  assert.match(css, /\.inline-backspace-btn[\s\S]*?min-width:\s*4[4-9]px/);

  // 3. Concise placeholder & maxlength=8
  assert.match(appJs, /input\.placeholder\s*=\s*'이름 입력'/);
  assert.match(appJs, /input\.maxLength\s*=\s*Engine\.MAX_NAME_LENGTH/);
});

test('Relay stage displays uploaded Chiikawa trio photo with 3-character bomb pass overlay and offline cache', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const imgPath = path.join(ROOT, 'assets', 'chiikawa-trio.jpg');

  assert.ok(fs.existsSync(imgPath), 'assets/chiikawa-trio.jpg must exist on disk');
  const buf = fs.readFileSync(imgPath);
  assert.equal(buf[0], 0xff, 'chiikawa-trio.jpg must be a valid JPEG');
  assert.equal(buf[1], 0xd8, 'chiikawa-trio.jpg must be a valid JPEG');
  assert.ok(sw.includes("'./assets/chiikawa-trio.jpg'"), 'sw.js must precache ./assets/chiikawa-trio.jpg');

  assert.match(html, /<img[\s\S]*?id="relayHeroImg"[\s\S]*?src="\.\/assets\/chiikawa-trio\.jpg"/);
  const svgMatch = html.match(/<svg id="relaySvg"[\s\S]*?<\/svg>/);
  assert.ok(svgMatch, 'relaySvg overlay not found');
  const svg = svgMatch[0];

  for (const name of ['우사기', '치이카와', '하치와레']) {
    assert.ok(svg.includes(`data-name="${name}"`), `Missing character data-name=${name}`);
    assert.ok(svg.includes(`>${name}</text>`), `Missing character pill ${name}`);
  }
  const charMatches = svg.match(/class="relay-char"/g) || [];
  assert.equal(charMatches.length, 3, 'Relay overlay should have exactly 3 character anchors');
});
