/**
 * Render the HushScreen brand assets (mark, app icons, banners, README artwork) from one source.
 *
 * The artwork lives in src/components/liquidglass/brandMark.ts (single source of truth, imported here through
 * Node's built-in TypeScript type stripping, so Node 22.18+ is required). This script:
 *   1. writes mark.svg and icon.svg,
 *   2. screenshots inline-SVG pages with a locally installed Chromium browser (headless, transparent background,
 *      exact pixel sizes) to produce every PNG, plus favicon-16/32/48 sources in a temp directory,
 *   3. rewrites the splash markup in src/index.html so it matches the artwork.
 *
 * Usage (from the repository root, after `npm ci`):
 *   node scripts/brand/render_brand.mjs                      render everything except the scene
 *   node scripts/brand/render_brand.mjs --preview <dir>      also write splash animation frames (PNG) into <dir>
 *   node scripts/brand/render_brand.mjs --only icon,banner   limit to groups: icon, touch, favicon, banner (each
 *                                                            browser launch takes ~10 s on some machines)
 *   node scripts/brand/render_brand.mjs --scene <in.png> <out.png> <left> <top> <right> <bottom>
 *                                                            only draw the name over a render_scene.py picture; the
 *                                                            four numbers are the "screen" line that script prints
 * Add --disable-warning=MODULE_TYPELESS_PACKAGE_JSON after `node` to silence the .ts import notice.
 *   python scripts/brand/pack_favicon.py                     then pack favicon.ico from the temp favicon PNGs
 *
 * Browser lookup: env CHROME_PATH, then Chrome/Chromium, then Edge, at their usual install paths. (Edge's
 * headless --screenshot can silently write nothing on some Windows setups; Chrome is preferred for that reason.)
 * No npm or pip dependencies are added; `sass` is already a project dependency (it compiles the lockup CSS).
 */

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import * as sass from 'sass';

import {
    BRAND_LIT, BRAND_LIT_ON_LIGHT, BRAND_NAME, renderBrandLetters, renderBrandLockup, renderBrandMarkBody, WORDMARK_CARD_X, WORDMARK_HEIGHT, WORDMARK_WIDTH
} from '../../src/components/liquidglass/brandMark.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = join(ROOT, 'src', 'assets', 'img', 'brand');
const FAVICON_DIR = join(tmpdir(), 'hushscreen-brand-favicon');

const TILE_TOP = '#1F2C32';
const TILE_BOTTOM = '#0A0E10';
const TILE_RADIUS = 0.22;
const MARK_SHARE = 0.6; // the mark's canvas as a share of the tile
const FAVICON_MARK_SHARE = { 16: 0.86, 32: 0.76, 48: 0.68 };
const INK_LIGHT = '#F1F3F3';
const INK_DARK = '#11171A';
const NAME_IN_SCENE = '#FFFFFF';
const BANNER = { width: 1302, height: 216, markSize: 190 };
const SPLASH_MARK = 120;

const BROWSERS = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'
].filter(Boolean);

function findBrowser() {
    const found = BROWSERS.find((p) => existsSync(p));
    if (!found) {
        throw new Error(`No Chromium browser found. Set CHROME_PATH to chrome/msedge/chromium. Looked in:\n  ${BROWSERS.join('\n  ')}`);
    }
    return found;
}

const browser = findBrowser();
const workDir = mkdtempSync(join(tmpdir(), 'hushscreen-brand-'));
let pageCount = 0;

function compile(scssPath) {
    return sass.compile(join(ROOT, scssPath), { style: 'compressed', loadPaths: [join(ROOT, 'src')] }).css;
}

function page(body, { css = '', script = '' } = {}) {
    return `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:transparent;overflow:hidden}${css}</style></head><body>${body}${script}</body></html>`;
}

/** Screenshot an HTML string at exactly width x height (CSS px, device scale 1) with a transparent background. */
function shoot(html, width, height, outFile) {
    const file = join(workDir, `page-${pageCount++}.html`);
    writeFileSync(file, html);
    mkdirSync(dirname(outFile), { recursive: true });
    if (existsSync(outFile)) rmSync(outFile);
    const result = spawnSync(browser, [
        '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
        '--default-background-color=00000000', `--window-size=${width},${height}`,
        '--virtual-time-budget=1500', `--user-data-dir=${join(workDir, 'profile')}`,
        `--screenshot=${outFile}`, pathToFileURL(file).href
    ], { encoding: 'utf8', timeout: 60000 });
    if (!existsSync(outFile) || statSync(outFile).size === 0) {
        throw new Error(`Browser produced no screenshot for ${outFile} (exit ${result.status}): ${result.stderr}`);
    }
}

/** Rounded square with continuous-looking corners: each corner is a quarter superellipse, walked clockwise. */
function squirclePath(size, inset, radiusRatio) {
    const lo = inset;
    const hi = size - inset;
    const e = size * radiusRatio * 1.25 - inset;
    const exponent = 2 / 3.2;
    const steps = 28;
    const signedPow = (v) => Math.sign(v) * Math.abs(v) ** exponent;
    const corners = [
        [hi - e, lo + e, -Math.PI / 2],
        [hi - e, hi - e, 0],
        [lo + e, hi - e, Math.PI / 2],
        [lo + e, lo + e, Math.PI]
    ];
    const pts = corners.flatMap(([cx, cy, start]) => Array.from({ length: steps + 1 }, (_, i) => {
        const t = start + (i / steps) * (Math.PI / 2);
        return [cx + e * signedPow(Math.cos(t)), cy + e * signedPow(Math.sin(t))];
    }));
    const coords = pts.map(([x, y]) => x.toFixed(2) + ',' + y.toFixed(2));
    return 'M' + coords.join(' L') + ' Z';
}

/** Icon artwork on a 512 viewBox. `rounded` = squircle tile on transparent; otherwise full-bleed opaque. */
function iconSvg({ rounded, markShare = MARK_SHARE, simple = false }) {
    const size = 512 * markShare;
    const offset = (512 - size) / 2;
    const tile = rounded ? `<path d="${squirclePath(512, 0, TILE_RADIUS)}" fill="url(#hi-tile)"/>` : '<rect width="512" height="512" fill="url(#hi-tile)"/>';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512" color="${INK_LIGHT}">`
        + `<defs><linearGradient id="hi-tile" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${TILE_TOP}"/><stop offset="1" stop-color="${TILE_BOTTOM}"/></linearGradient></defs>`
        + `${tile}<g transform="translate(${offset} ${offset}) scale(${size / 64})">${renderBrandMarkBody(simple)}</g></svg>`;
}

/** The bare mark as a file of its own: it follows the viewer's light or dark scheme. */
function markSvg() {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="512" height="512" role="img" aria-label="${BRAND_NAME}">`
        + `<style>svg{color:${INK_DARK}}.hs-light{fill:${BRAND_LIT_ON_LIGHT}}@media (prefers-color-scheme:dark){svg{color:${INK_LIGHT}}.hs-light{fill:${BRAND_LIT}}}</style>`
        + `${renderBrandMarkBody()}</svg>`;
}

function iconPage(svg, size) {
    return page(svg.replace('width="512" height="512"', `width="${size}" height="${size}"`));
}

function bannerPage(ink, lit, css) {
    const lockup = renderBrandLockup({ markSize: BANNER.markSize, idPrefix: 'hb', lit });
    return page(
        `<div class="stage">${lockup}</div>`,
        { css: `${css}.stage{width:${BANNER.width}px;height:${BANNER.height}px;display:flex;align-items:center;justify-content:center}.hs-lockup{color:${ink}}` }
    );
}

/** The name over a rendered scene: SCREEN fills the foot of the lit screen, HUSH stands in the mist to its left. */
function shootScene(source, target, [left, , right, bottom]) {
    const data = readFileSync(source);
    const width = data.readUInt32BE(16); // PNG header
    const height = data.readUInt32BE(20);
    const { first, second, strokeWidth } = renderBrandLetters();
    const scale = (right - left) * width / (WORDMARK_WIDTH - WORDMARK_CARD_X);
    const x = left * width - WORDMARK_CARD_X * scale;
    const y = bottom * height - WORDMARK_HEIGHT * scale;
    const css = `svg{display:block}.name{fill:none;stroke:${NAME_IN_SCENE};stroke-width:${strokeWidth};filter:drop-shadow(0 0 9px rgba(225,240,248,.55))}`;
    shoot(page(`<svg width="${width}" height="${height}"><image href="data:image/png;base64,${data.toString('base64')}" width="${width}" height="${height}"/>`
        + `<g class="name" transform="translate(${x} ${y}) scale(${scale})">${first}${second}</g></svg>`, { css }), width, height, target);
}

function runScene(args) {
    const [source, target, ...screen] = args;
    const shares = screen.map(Number);
    if (!source || !target || shares.length !== 4 || shares.some(Number.isNaN)) {
        throw new Error('--scene needs <in.png> <out.png> <left> <top> <right> <bottom>');
    }
    shootScene(resolve(source), resolve(target), shares);
    rmSync(workDir, { recursive: true, force: true });
}

function splashBlock() {
    const lockup = renderBrandLockup({ markSize: SPLASH_MARK, animated: true, idPrefix: 'hss' });
    return `<div class="splashLogo" role="img" aria-label="${BRAND_NAME}">${lockup}</div>`;
}

function syncSplash() {
    const file = join(ROOT, 'src', 'index.html');
    const html = readFileSync(file, 'utf8');
    const pattern = /<div class="splashLogo"[^>]*>[\s\S]*?<\/div>/;
    if (!pattern.test(html)) throw new Error('splash markup not found in src/index.html');
    const next = html.replace(pattern, () => splashBlock());
    if (next !== html) writeFileSync(file, next);
}

function previewFrames(dir) {
    const css = compile('src/styles/site.scss');
    const frames = [0, 200, 450, 800, 1100, 1700];
    const viewports = [['desktop', 1280, 720], ['phone', 500, 844]];
    for (const [name, w, h] of viewports) {
        for (const t of frames) {
            const script = `<script>document.addEventListener('DOMContentLoaded',()=>{document.getAnimations().forEach(a=>{a.pause();a.currentTime=${t}})})</script>`;
            shoot(page(splashBlock(), { css, script }), w, h, join(dir, `splash-${name}-${String(t).padStart(4, '0')}.png`));
        }
    }
}

function main() {
    const sceneIdx = process.argv.indexOf('--scene');
    if (sceneIdx > -1) {
        runScene(process.argv.slice(sceneIdx + 1));
        return;
    }

    const previewIdx = process.argv.indexOf('--preview');
    const previewDir = previewIdx > -1 ? resolve(process.argv[previewIdx + 1] ?? '') : null;
    if (previewIdx > -1 && !process.argv[previewIdx + 1]) throw new Error('--preview needs a directory');
    const onlyIdx = process.argv.indexOf('--only');
    const only = onlyIdx > -1 ? (process.argv[onlyIdx + 1] ?? '').split(',') : null;
    const want = (group) => !only || only.includes(group);

    mkdirSync(OUT, { recursive: true });
    writeFileSync(join(OUT, 'mark.svg'), `${markSvg()}
`);
    const rounded = iconSvg({ rounded: true });
    writeFileSync(join(OUT, 'icon.svg'), `${rounded}
`);

    if (want('icon')) shoot(iconPage(rounded, 512), 512, 512, join(OUT, 'icon-transparent.png'));
    if (want('touch')) {
        const bleed = iconSvg({ rounded: false });
        for (const [file, size] of [['touchicon.png', 180], ['touchicon72.png', 72], ['touchicon114.png', 114], ['touchicon144.png', 144], ['touchicon512.png', 512]]) {
            shoot(iconPage(bleed, size), size, size, join(OUT, file));
        }
    }
    if (want('favicon')) {
        mkdirSync(FAVICON_DIR, { recursive: true });
        for (const size of [16, 32, 48]) {
            const svg = iconSvg({ rounded: true, markShare: FAVICON_MARK_SHARE[size], simple: size < 48 });
            shoot(iconPage(svg, size), size, size, join(FAVICON_DIR, `favicon-${size}.png`));
        }
    }
    if (want('banner')) {
        const css = compile('src/themes/liquidglass/_brand.scss');
        shoot(bannerPage(INK_LIGHT, BRAND_LIT, css), BANNER.width, BANNER.height, join(OUT, 'banner-light.png'));
        shoot(bannerPage(INK_DARK, BRAND_LIT_ON_LIGHT, css), BANNER.width, BANNER.height, join(OUT, 'banner-dark.png'));
    }

    syncSplash();
    if (previewDir) previewFrames(previewDir);
    rmSync(workDir, { recursive: true, force: true });
    console.log(`Brand assets rendered with ${browser}`);
}

try {
    main();
} catch (error) {
    rmSync(workDir, { recursive: true, force: true });
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
}
