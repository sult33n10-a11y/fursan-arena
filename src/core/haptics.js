// Phone vibration. iOS Safari has no vibrate API, so a missing API is ignored.
// Chrome also rejects vibrate until the player has tapped or pressed a key.
import { G } from './shared.js';
import { TUNE } from '../data/tune.js';

let armed = false;
const arm = () => {
    armed = true;
};
if (typeof addEventListener === 'function') {
    addEventListener('pointerdown', arm, true);
    addEventListener('keydown', arm, true);
}

export function buzz(kind) {
    if (!armed || G.hapticsOn === false) return;
    const nav = globalThis.navigator;
    if (!nav || typeof nav.vibrate !== 'function') return;
    const pattern = TUNE.haptics[kind];
    if (!pattern) return;
    try {
        nav.vibrate(pattern);
    } catch {
        /* unsupported browsers must not throw */
    }
}
