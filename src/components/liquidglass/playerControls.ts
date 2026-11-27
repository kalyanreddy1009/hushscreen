export type SeekDirection = 'back' | 'forward';

/** Skip lengths that have a numbered Material icon (replay_N / forward_N). */
const NUMBERED_SKIPS_MS = [ 5000, 10000, 30000 ];
const MS_PER_SECOND = 1000;
const BACK_ICON_GENERIC = 'fast_rewind';
const FORWARD_ICON_GENERIC = 'fast_forward';
const BACK_ICON_PREFIX = 'replay';
const FORWARD_ICON_PREFIX = 'forward';
const REWIND_BUTTON_ICON_SELECTOR = '.btnRewind .material-icons';
const FAST_FORWARD_BUTTON_ICON_SELECTOR = '.btnFastForward .material-icons';
/** Share of the width at each edge that counts as a double-tap seek zone. */
const EDGE_FRACTION = 0.35;

const SKIP_ICON_CLASSES: string[] = [
    BACK_ICON_GENERIC,
    FORWARD_ICON_GENERIC,
    ...NUMBERED_SKIPS_MS.flatMap(ms => {
        const seconds = ms / MS_PER_SECOND;
        return [ `${BACK_ICON_PREFIX}_${seconds}`, `${FORWARD_ICON_PREFIX}_${seconds}` ];
    })
];

/** Material icon name for a skip button. Exact 5000/10000/30000 ms get the numbered icon, anything else the generic one. */
export function skipIconName(direction: SeekDirection, lengthMs: number): string {
    if (NUMBERED_SKIPS_MS.includes(lengthMs)) {
        const prefix = direction === 'back' ? BACK_ICON_PREFIX : FORWARD_ICON_PREFIX;
        return `${prefix}_${lengthMs / MS_PER_SECOND}`;
    }
    return direction === 'back' ? BACK_ICON_GENERIC : FORWARD_ICON_GENERIC;
}

/** Which way a double tap at clientX should seek: left 35% of width -> 'back', right 35% (x >= 65% of width) -> 'forward', middle -> null. width <= 0 or non-finite input -> null. */
export function doubleTapSeekDirection(clientX: number, width: number): SeekDirection | null {
    if (!Number.isFinite(clientX) || !Number.isFinite(width) || width <= 0) return null;
    if (clientX <= width * EDGE_FRACTION) return 'back';
    if (clientX >= width * (1 - EDGE_FRACTION)) return 'forward';
    return null;
}

function swapIcon(icon: Element | null, name: string): void {
    if (!icon) return;
    icon.classList.remove(...SKIP_ICON_CLASSES);
    icon.classList.add(name);
}

/** Swap the icon class on `.btnRewind .material-icons` and `.btnFastForward .material-icons` inside root. Removes any existing fast_rewind, fast_forward, replay_N, forward_N class first, then adds skipIconName(...). Missing elements are skipped silently (no throw). */
export function applySkipIcons(root: ParentNode, backMs: number, forwardMs: number): void {
    swapIcon(root.querySelector(REWIND_BUTTON_ICON_SELECTOR), skipIconName('back', backMs));
    swapIcon(root.querySelector(FAST_FORWARD_BUTTON_ICON_SELECTOR), skipIconName('forward', forwardMs));
}
