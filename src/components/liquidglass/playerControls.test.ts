import { describe, expect, it } from 'vitest';

import { applySkipIcons, doubleTapSeekDirection, skipIconName } from './playerControls';

function buildControls(): HTMLDivElement {
    const root = document.createElement('div');
    root.innerHTML = '<button class="btnRewind"><span class="material-icons fast_rewind" aria-hidden="true"></span></button>'
        + '<button class="btnFastForward"><span class="material-icons fast_forward" aria-hidden="true"></span></button>';
    return root;
}

function iconClasses(root: ParentNode, selector: string): string[] {
    const icon = root.querySelector(selector);
    if (!icon) throw new Error(`icon missing for ${selector}`);
    return Array.from(icon.classList);
}

describe('skipIconName', () => {
    it('returns the numbered back icon for the exact numbered lengths', () => {
        expect(skipIconName('back', 10000)).toBe('replay_10');
        expect(skipIconName('back', 5000)).toBe('replay_5');
        expect(skipIconName('back', 30000)).toBe('replay_30');
    });

    it('returns the numbered forward icon for the exact numbered lengths', () => {
        expect(skipIconName('forward', 30000)).toBe('forward_30');
        expect(skipIconName('forward', 10000)).toBe('forward_10');
        expect(skipIconName('forward', 5000)).toBe('forward_5');
    });

    it('returns the generic icon for lengths without a numbered icon', () => {
        expect(skipIconName('back', 15000)).toBe('fast_rewind');
        expect(skipIconName('forward', 60000)).toBe('fast_forward');
    });

    it('returns the generic icon for NaN, zero and negative lengths', () => {
        expect(skipIconName('back', Number.NaN)).toBe('fast_rewind');
        expect(skipIconName('forward', 0)).toBe('fast_forward');
        expect(skipIconName('back', -10000)).toBe('fast_rewind');
    });
});

describe('doubleTapSeekDirection', () => {
    it('seeks back at the left edge', () => {
        expect(doubleTapSeekDirection(0, 1000)).toBe('back');
        expect(doubleTapSeekDirection(200, 1000)).toBe('back');
    });

    it('seeks back at exactly 35% of the width', () => {
        expect(doubleTapSeekDirection(350, 1000)).toBe('back');
    });

    it('does nothing just past the 35% boundary', () => {
        expect(doubleTapSeekDirection(351, 1000)).toBeNull();
    });

    it('does nothing in the middle of the screen', () => {
        expect(doubleTapSeekDirection(500, 1000)).toBeNull();
    });

    it('does nothing just before the 65% boundary', () => {
        expect(doubleTapSeekDirection(649, 1000)).toBeNull();
    });

    it('seeks forward at exactly 65% of the width', () => {
        expect(doubleTapSeekDirection(650, 1000)).toBe('forward');
    });

    it('seeks forward at the right edge', () => {
        expect(doubleTapSeekDirection(1000, 1000)).toBe('forward');
    });

    it('returns null for a zero width', () => {
        expect(doubleTapSeekDirection(0, 0)).toBeNull();
    });

    it('returns null for non-finite input', () => {
        expect(doubleTapSeekDirection(Number.NaN, 1000)).toBeNull();
        expect(doubleTapSeekDirection(100, Number.NaN)).toBeNull();
        expect(doubleTapSeekDirection(Number.POSITIVE_INFINITY, 1000)).toBeNull();
    });
});

describe('applySkipIcons', () => {
    it('replaces the generic icon classes with the numbered ones', () => {
        const root = buildControls();

        applySkipIcons(root, 10000, 30000);

        expect(iconClasses(root, '.btnRewind .material-icons')).toEqual([ 'material-icons', 'replay_10' ]);
        expect(iconClasses(root, '.btnFastForward .material-icons')).toEqual([ 'material-icons', 'forward_30' ]);
    });

    it('uses the generic icons for lengths without a numbered icon', () => {
        const root = buildControls();

        applySkipIcons(root, 15000, 60000);

        expect(iconClasses(root, '.btnRewind .material-icons')).toEqual([ 'material-icons', 'fast_rewind' ]);
        expect(iconClasses(root, '.btnFastForward .material-icons')).toEqual([ 'material-icons', 'fast_forward' ]);
    });

    it('leaves exactly one skip icon class when called twice', () => {
        const root = buildControls();

        applySkipIcons(root, 5000, 5000);
        applySkipIcons(root, 5000, 5000);

        expect(iconClasses(root, '.btnRewind .material-icons')).toEqual([ 'material-icons', 'replay_5' ]);
        expect(iconClasses(root, '.btnFastForward .material-icons')).toEqual([ 'material-icons', 'forward_5' ]);
    });

    it('swaps an already-swapped icon to the new length', () => {
        const root = buildControls();
        applySkipIcons(root, 30000, 30000);

        applySkipIcons(root, 10000, 5000);

        expect(iconClasses(root, '.btnRewind .material-icons')).toEqual([ 'material-icons', 'replay_10' ]);
        expect(iconClasses(root, '.btnFastForward .material-icons')).toEqual([ 'material-icons', 'forward_5' ]);
    });

    it('does not throw when the skip buttons are missing', () => {
        const root = document.createElement('div');

        expect(() => applySkipIcons(root, 10000, 30000)).not.toThrow();
        expect(root.children).toHaveLength(0);
    });
});
