import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { BRAND_LIT, BRAND_LIT_ON_LIGHT, BRAND_NAME, renderBrandLockup, renderBrandMark, renderBrandMarkBody, renderBrandWordmark } from './brandMark';

const BRAND_DIR = resolve(__dirname, '../../assets/img/brand');
const INDEX_HTML = resolve(__dirname, '../../index.html');

function ids(markup: string): string[] {
    return Array.from(markup.matchAll(/\sid="([^"]+)"/g), (match) => match[1]);
}

describe('renderBrandMark', () => {
    it('returns a single svg at the requested size', () => {
        const markup = renderBrandMark({ size: 96 });

        expect(markup.match(/<svg\b/g)).toHaveLength(1);
        expect(markup).toContain('width="96"');
        expect(markup).toContain('height="96"');
        expect(markup).toContain('viewBox="0 0 64 64"');
    });

    it('stays flat: two doors and one light, with no filters, gradients or ids to collide', () => {
        const markup = renderBrandMark({ size: 40 });

        expect(markup.match(/<path\b/g)).toHaveLength(3);
        expect(markup).not.toMatch(/<(filter|linearGradient|radialGradient)\b/);
        expect(ids(markup)).toEqual([]);
    });

    it('adds hs-animate only when animated', () => {
        expect(renderBrandMark({ size: 40 })).not.toContain('hs-animate');
        expect(renderBrandMark({ size: 40, animated: false })).not.toContain('hs-animate');
        expect(renderBrandMark({ size: 40, animated: true })).toContain('hs-animate');
    });

    it('keeps the doors and changes only the light in the simple variant', () => {
        const doors = (markup: string) => markup.match(/<path class="hs-slab[^>]+>/g);
        const full = renderBrandMark({ size: 16 });
        const simple = renderBrandMark({ size: 16, simple: true });

        expect(doors(simple)).toEqual(doors(full));
        expect(simple).not.toBe(full);
    });

    it('takes the doors from currentColor and the light from the lit option', () => {
        expect(renderBrandMark({ size: 40 })).toContain(`fill="${BRAND_LIT}"`);
        expect(renderBrandMark({ size: 40, lit: BRAND_LIT_ON_LIGHT })).toContain(`fill="${BRAND_LIT_ON_LIGHT}"`);
        expect(renderBrandMark({ size: 40 }).match(/fill="currentColor"/g)).toHaveLength(2);
    });
});

describe('generated files', () => {
    it.each(['mark.svg', 'icon.svg'])('%s holds the current artwork', (file) => {
        expect(readFileSync(resolve(BRAND_DIR, file), 'utf8')).toContain(renderBrandMarkBody());
    });

    it('index.html holds the current splash lockup', () => {
        expect(readFileSync(INDEX_HTML, 'utf8')).toContain(renderBrandLockup({ markSize: 120, animated: true, idPrefix: 'hss' }));
    });
});

describe('renderBrandWordmark', () => {
    it('draws every letter of the name', () => {
        expect(renderBrandWordmark().match(/<path\b/g)).toHaveLength(BRAND_NAME.length);
        expect(renderBrandWordmark()).not.toContain('undefined');
    });

    it('references only ids it defines, and prefixes keep two wordmarks apart', () => {
        const markup = renderBrandWordmark('x');
        const used = Array.from(markup.matchAll(/url\(#([^)]+)\)/g), (match) => match[1]);

        expect(used).toEqual(ids(markup));
        expect(ids(markup)).not.toEqual(ids(renderBrandWordmark('y')));
    });
});

describe('renderBrandLockup', () => {
    it('wraps the mark and the wordmark in hs-lockup', () => {
        const markup = renderBrandLockup({ markSize: 64 });

        expect(markup.startsWith('<span class="hs-lockup"')).toBe(true);
        expect(markup.match(/<svg\b/g)).toHaveLength(2);
        expect(markup).toContain('class="hs-wordmark"');
        expect(markup).toContain('width="64"');
        expect(BRAND_NAME).toBe('HushScreen');
    });

    it('animates both lockup and mark only when asked', () => {
        expect(renderBrandLockup({ markSize: 64 })).not.toContain('hs-animate');
        expect(renderBrandLockup({ markSize: 64, animated: true }).match(/hs-animate/g)).toHaveLength(2);
    });

    it('forwards idPrefix to the cut-out mask', () => {
        expect(ids(renderBrandLockup({ markSize: 64, idPrefix: 'splash' }))).toEqual(['splash-cut']);
    });
});
