// Gamepad (specification 8.4): standard layout, remappable, menus navigable.
import { G } from '../core/shared.js';
import { $, store } from '../core/storage.js';
import { act, input, release } from './controls.js';
import { openMenu } from '../match/match.js';
import { resume } from './menu.js';

export const ACTION_NAMES = {
    side: 'ضربة جانبية',
    overhead: 'ضربة فوق',
    thrust: 'طعن',
    parry: 'صد',
    dash: 'تفادي',
    crouch: 'انحناء',
    swap: 'تبديل التركيز',
    bandage: 'ضمادة'
};
export const DEFAULT_PAD = { side: 5, overhead: 7, thrust: 3, parry: 4, dash: 0, crouch: 1, swap: 11, bandage: 12 };
export const BUTTON_NAMES = ['A', 'B', 'X', 'Y', 'L1', 'R1', 'L2', 'R2', 'Select', 'Options', 'L3', 'R3', '▲', '▼', '◀', '▶'];
const HINTS = {
    side: 'btn-side-slash',
    overhead: 'btn-overhead',
    thrust: 'btn-thrust',
    parry: 'btn-parry',
    dash: 'btn-dash',
    crouch: 'btn-crouch',
    swap: 'btn-swap-lock',
    bandage: 'btn-bandage'
};

let map = { ...DEFAULT_PAD },
    held = [],
    waiting = null,
    keyHints = null;

function showHints(pad) {
    if (!keyHints) keyHints = Object.fromEntries(Object.entries(HINTS).map(([a, id]) => [a, $(id).querySelector('.key-hint').textContent]));
    for (const [a, id] of Object.entries(HINTS)) $(id).querySelector('.key-hint').textContent = pad ? BUTTON_NAMES[map[a]] : keyHints[a];
    document.body.classList.toggle('pad', pad);
}
function drawMap() {
    $('pad-map').replaceChildren(
        ...Object.entries(ACTION_NAMES).map(([a, name]) => {
            const b = document.createElement('button');
            b.dataset.action = a;
            b.textContent = `${name}: ${waiting === a ? 'اضغط زراً...' : BUTTON_NAMES[map[a]]}`;
            b.addEventListener('click', () => {
                waiting = a;
                drawMap();
            });
            return b;
        })
    );
}
// أعلى نافذة ظاهرة هي التي يتنقل فيها اليد
const topLayer = () =>
    ['train-offer', 'train-done', 'quit-confirm', 'settings', 'online', 'result-overlay', 'start-overlay'].map($).find(el => !el.classList.contains('hidden'));
function menuButton(i, layer) {
    const list = [...layer.querySelectorAll('button, input')].filter(el => el.offsetParent !== null && !el.disabled);
    if (!list.length) return;
    let at = list.indexOf(document.activeElement);
    if (i === 12 || i === 14) at = at <= 0 ? list.length - 1 : at - 1;
    else if (i === 13 || i === 15) at = (at + 1) % list.length;
    else if (i === 0 && at >= 0) return list[at].click();
    else if (i === 1)
        return ['quit-no', 'settings-close', 'net-back', 'btn-back-menu', 'btn-resume']
            .map($)
            .find(el => layer.contains(el) && el.offsetParent !== null)
            ?.click();
    else at = Math.max(0, at);
    list[at].focus();
}
function press(i) {
    if (waiting) {
        for (const k of Object.keys(map)) if (map[k] === i) map[k] = map[waiting];
        map[waiting] = i;
        waiting = null;
        store.set('pad', JSON.stringify(map));
        drawMap();
        return showHints(true);
    }
    const layer = topLayer();
    if (i === 9) {
        if (!G.demo && G.paused) return resume();
        if (!G.demo && !layer) return openMenu();
    }
    if (layer) return menuButton(i, layer);
    const action = Object.keys(map).find(a => map[a] === i);
    if (action) act(action);
}
export function pollGamepad() {
    const pad = [...(navigator.getGamepads?.() || [])].find(p => p && p.connected);
    if (!pad) {
        if (input.gx || input.gy) input.gx = input.gy = 0;
        return;
    }
    const [x = 0, y = 0] = pad.axes;
    const dead = v => (Math.abs(v) < 0.2 ? 0 : v);
    input.gx = dead(x);
    input.gy = -dead(y);
    let used = !!(input.gx || input.gy);
    pad.buttons.forEach((b, i) => {
        if (b.pressed === !!held[i]) return;
        held[i] = b.pressed;
        used = true;
        if (b.pressed) press(i);
        else {
            const action = Object.keys(map).find(a => map[a] === i);
            if (action && !G.demo) release(action);
        }
    });
    if (used && !document.body.classList.contains('pad')) showHints(true);
}
export function setup1() {
    try {
        const saved = JSON.parse(store.get('pad', '{}'));
        map = { ...DEFAULT_PAD };
        for (const key of Object.keys(DEFAULT_PAD)) if (Number.isFinite(saved[key])) map[key] = saved[key];
    } catch {
        map = { ...DEFAULT_PAD };
    }
    drawMap();
    for (const type of ['keydown', 'pointerdown'])
        addEventListener(type, () => {
            if (document.body.classList.contains('pad')) showHints(false);
        });
}
