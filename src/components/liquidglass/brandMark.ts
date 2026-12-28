// HushScreen brand mark: two open doors and the lit screen between them, which together make an H.
// This file is the single source of truth for the artwork; scripts/brand/render_brand.mjs imports it to write
// src/assets/img/brand/ and the splash markup. Every shape is flat with hard edges so it stays sharp at 16 px.
// Doors and letters take `currentColor`. Animation and layout CSS live in src/themes/liquidglass/_brand.scss
// (and a splash copy in styles/site.scss).

/** Accessible product name. The lockup draws it as letters. */
export const BRAND_NAME = 'HushScreen';

/** The light between the doors on dark backgrounds, and the deeper blue for light ones. */
export const BRAND_LIT = '#2A8FDB';
export const BRAND_LIT_ON_LIGHT = '#0067B1';

const VIEW_BOX = 64;
const LEFT_DOOR = 'M5 2 22 9V55L5 62Z';
const RIGHT_DOOR = 'M59 2 42 9V55L59 62Z';
// The lit inner edge of each door, joined by a screen in large-format film proportions (1.43:1).
const LIGHT = 'M22 9H24.8V26.97H39.2V9H42V55H39.2V37.03H24.8V55H22Z';
// Without the edges the crossbar can be taller, so it survives at 16 and 32 px.
const LIGHT_SIMPLE = 'M22 26H42V38H22Z';

// Lettering: drawn strokes on a 100-high, 100-wide cell.
const STROKE = 11;
const LETTER = 100;
const PITCH = 136;
const CARD_PAD = 34;
const LIT_EDGE = 8;
const FIRST_WORD = 'HUSH';
const SECOND_WORD = 'SCREEN';

export const WORDMARK_HEIGHT = LETTER + CARD_PAD * 2;
export const WORDMARK_CARD_X = FIRST_WORD.length * PITCH + CARD_PAD;
const CARD_WIDTH = (SECOND_WORD.length - 1) * PITCH + LETTER + CARD_PAD * 2;
export const WORDMARK_WIDTH = WORDMARK_CARD_X + CARD_WIDTH;

const NEAR = STROKE / 2;
const FAR = LETTER - NEAR;
const MID = LETTER / 2;
const BIG = MID - NEAR;
const SMALL = BIG / 2;

const arc = (radius: number, sweep: 0 | 1, x: number, y: number) => `A${radius} ${radius} 0 0 ${sweep} ${x} ${y}`;

const GLYPHS: Record<string, string> = {
    H: `M${NEAR} 0V${LETTER}M${FAR} 0V${LETTER}M${NEAR} ${MID}H${FAR}`,
    U: `M${NEAR} 0V${MID}${arc(BIG, 0, MID, FAR)}${arc(BIG, 0, FAR, MID)}V0`,
    S: `M${LETTER} ${NEAR}H${NEAR + SMALL}${arc(SMALL, 0, NEAR + SMALL, MID)}H${FAR - SMALL}${arc(SMALL, 1, FAR - SMALL, FAR)}H0`,
    C: `M${LETTER} ${NEAR}H${MID}${arc(BIG, 0, MID, FAR)}H${LETTER}`,
    R: `M${NEAR} ${LETTER}V${NEAR}H${FAR - SMALL}${arc(SMALL, 1, FAR - SMALL, MID)}H${NEAR}M${MID} ${MID}${arc(BIG, 1, FAR, MID + BIG)}V${LETTER}`,
    E: `M${LETTER} ${NEAR}H${MID}${arc(BIG, 0, MID, FAR)}H${LETTER}M${NEAR} ${MID}H${LETTER}`,
    N: `M${NEAR} ${LETTER}V${MID}${arc(BIG, 1, MID, NEAR)}${arc(BIG, 1, FAR, MID)}V${LETTER}`
};

export interface BrandMarkOptions {
    size: number;
    animated?: boolean;
    /** Small-size variant for 16 and 32 px favicons: a taller crossbar and no lit door edges. */
    simple?: boolean;
    lit?: string;
}

export interface BrandLockupOptions {
    markSize: number;
    animated?: boolean;
    /** Keeps the cut-out mask id unique when a page holds more than one lockup. */
    idPrefix?: string;
    lit?: string;
}

function letters(word: string, x: number): string {
    return Array.from(word, (letter, i) =>
        `<path transform="translate(${x + i * PITCH} ${CARD_PAD})" d="${GLYPHS[letter]}"/>`
    ).join('');
}

/** Mark artwork on a 64 x 64 canvas, without the outer svg element. */
export function renderBrandMarkBody(simple = false, lit = BRAND_LIT): string {
    return `<path class="hs-slab hs-slab-l" fill="currentColor" d="${LEFT_DOOR}"/>`
        + `<path class="hs-slab hs-slab-r" fill="currentColor" d="${RIGHT_DOOR}"/>`
        + `<path class="hs-light" fill="${lit}" d="${simple ? LIGHT_SIMPLE : LIGHT}"/>`;
}

export function renderBrandMark(opts: BrandMarkOptions): string {
    const { size, animated = false, simple = false, lit } = opts;
    const cls = animated ? 'hs-mark hs-animate' : 'hs-mark';
    return `<svg class="${cls}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEW_BOX} ${VIEW_BOX}" `
        + `width="${size}" height="${size}" aria-hidden="true" focusable="false">`
        + renderBrandMarkBody(simple, lit)
        + '</svg>';
}

/** The strokes of both words, for artwork that sets the name in a scene instead of on a card. */
export function renderBrandLetters(): { first: string; second: string; strokeWidth: number } {
    return { first: letters(FIRST_WORD, 0), second: letters(SECOND_WORD, WORDMARK_CARD_X + CARD_PAD), strokeWidth: STROKE };
}

/** HUSH as plain strokes, SCREEN cut out of a lit-edged card so whatever lies behind shows through. */
export function renderBrandWordmark(idPrefix = 'hs', lit = BRAND_LIT): string {
    const mask = `${idPrefix}-cut`;
    const card = `x="${WORDMARK_CARD_X}" y="0" width="${CARD_WIDTH}" height="${WORDMARK_HEIGHT}"`;
    const { first, second } = renderBrandLetters();
    return `<svg class="hs-wordmark" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WORDMARK_WIDTH} ${WORDMARK_HEIGHT}" aria-hidden="true" focusable="false">`
        + `<mask id="${mask}" maskUnits="userSpaceOnUse" ${card}><rect ${card} fill="#fff"/>`
        + `<g fill="none" stroke="#000" stroke-width="${STROKE}">${second}</g></mask>`
        + `<g fill="none" stroke="currentColor" stroke-width="${STROKE}">${first}</g>`
        + `<rect ${card} fill="currentColor" mask="url(#${mask})"/>`
        + `<rect x="${WORDMARK_CARD_X}" y="0" width="${LIT_EDGE}" height="${WORDMARK_HEIGHT}" fill="${lit}"/>`
        + '</svg>';
}

export function renderBrandLockup(opts: BrandLockupOptions): string {
    const { markSize, animated = false, idPrefix = 'hs', lit } = opts;
    const cls = animated ? 'hs-lockup hs-animate' : 'hs-lockup';
    return `<span class="${cls}" style="--hs-mark:${markSize}px">`
        + renderBrandMark({ size: markSize, animated, lit })
        + renderBrandWordmark(idPrefix, lit)
        + '</span>';
}
