import { clamp } from '../core/math.js';
import { G } from '../core/shared.js';
import { $, store } from '../core/storage.js';
import { zone } from './controls.js';
import { CONTROL_DANGER } from './layout-spot.js';
import { openSettings } from './settings.js';

export let CONTROLS, editing, picked, layout, isLandscape, layoutKey, DEFAULT_SPOTS, cloneSpot, DANGER, circleOf;

export function loadLayout() {
    layout = {};
    if (isLandscape())
        CONTROLS.forEach(el => {
            if (DEFAULT_SPOTS[el.id]) layout[el.id] = cloneSpot(DEFAULT_SPOTS[el.id]);
        });
    let saved = null;
    try {
        saved = JSON.parse(store.get(layoutKey(), '{}'));
        for (const el of CONTROLS) {
            const q = saved && saved[el.id];
            if (q && [q.x, q.y, q.s].every(Number.isFinite)) layout[el.id] = cloneSpot(q);
        }
    } catch (e) {
        /* تخطيط تالف: نستخدم الافتراضي */
    }
}
export function applyLayout() {
    if ($('hud').classList.contains('hidden')) return;
    CONTROLS.forEach(el => {
        el.style.translate = 'none';
        el.style.scale = 'none';
    });
    const base = CONTROLS.map(el => {
        const r = el.getBoundingClientRect();
        return [r.left + r.width / 2, r.top + r.height / 2, r.width / 2];
    });
    // أسفل عمود الخصوم بأكبر حالاته (خصمان) حتى لا تغطي الضمادة أشرطتهم في 2 ضد 2
    const second = $('enemy2-hud'),
        was = second.classList.contains('hidden');
    second.classList.remove('hidden');
    const belowTop = Math.max(0, second.parentElement.getBoundingClientRect().bottom);
    second.classList.toggle('hidden', was);
    const heightScale = clamp(innerHeight / 440, 0.7, 1);
    CONTROLS.forEach((el, i) => {
        const q = layout[el.id];
        if (!q) return;
        const [bx, by, half] = base[i],
            s = clamp(q.s, 0.6, 1.7) * heightScale,
            h = half * s;
        let x = q.x,
            y = q.y;
        if (el.id === 'btn-bandage') {
            const minY = (belowTop + 8 + h) / innerHeight;
            if (y < minY) y = minY;
        }
        el.style.translate = `${clamp(x * innerWidth, h, innerWidth - h) - bx}px ${clamp(y * innerHeight, h, innerHeight - h) - by}px`;
        el.style.scale = s;
    });
    if (editing) checkLayout();
}
export function forbiddenRects() {
    const hidden = ['ally-hud', 'enemy2-hud', 'mic'].map($).filter(el => el.classList.contains('hidden'));
    hidden.forEach(el => el.classList.remove('hidden'));
    const rects = [...document.querySelectorAll('#hud-top .bar-bg'), $('mic')]
        .map(el => [el.id === 'mic' ? 'mic' : 'bars', el.closest('.medieval-panel.flex') || el])
        .map(([n, el]) => [n, el.getBoundingClientRect()]);
    hidden.forEach(el => el.classList.add('hidden'));
    rects.push(['danger', { left: DANGER.x0 * innerWidth, right: DANGER.x1 * innerWidth, top: DANGER.y0 * innerHeight, bottom: DANGER.y1 * innerHeight }]);
    return rects;
}
export function layoutProblems() {
    const list = CONTROLS.map(el => [el.id, circleOf(el)]),
        rects = forbiddenRects(),
        out = [];
    list.forEach(([id, c], i) => {
        for (const [other, d] of list.slice(i + 1)) if (Math.hypot(c.x - d.x, c.y - d.y) < c.r + d.r - 1) out.push([id, other]);
        const hit = rects.find(([, q]) => Math.hypot(c.x - clamp(c.x, q.left, q.right), c.y - clamp(c.y, q.top, q.bottom)) < c.r - 1);
        if (hit) out.push([id, hit[0]]);
    });
    return out;
}
export function checkLayout() {
    const bad = editing ? layoutProblems() : [],
        ids = new Set(bad.flat());
    CONTROLS.forEach(el => el.classList.toggle('clash', ids.has(el.id)));
    $('edit-save').disabled = bad.length > 0;
    $('edit-warn').classList.toggle('hidden', !bad.length);
}
export function currentSpot(el) {
    const r = el.getBoundingClientRect(),
        q = layout[el.id];
    return { x: (r.left + r.width / 2) / innerWidth, y: (r.top + r.height / 2) / innerHeight, s: q ? q.s : 1 };
}
export function pick(el) {
    if (picked) picked.classList.remove('picked');
    picked = el;
    if (el) el.classList.add('picked');
    $('edit-size').disabled = !el;
    $('edit-size').value = el ? (layout[el.id] ? layout[el.id].s : 1) * 100 : 100;
}
export function startEdit() {
    editing = true;
    $('settings').classList.add('hidden');
    $('start-overlay').classList.add('hidden');
    $('hud').classList.remove('hidden');
    document.body.classList.add('editing');
    $('edit-bar').classList.remove('hidden');
    $('lock-reticle').classList.add('hidden');
    $('threat-indicator').classList.add('hidden');
    loadLayout();
    applyLayout();
    G.backup = JSON.stringify(layout);
    pick(null);
}
export function endEdit(save) {
    if (save && layoutProblems().length) return;
    if (!save) layout = JSON.parse(G.backup);
    else store.set(layoutKey(), JSON.stringify(layout));
    applyLayout();
    pick(null);
    G.drag = null;
    editing = false;
    checkLayout();
    document.body.classList.remove('editing', 'dragging');
    $('edit-bar').classList.add('hidden');
    if (G.demo) $('hud').classList.add('hidden');
    openSettings(G.reopen);
}

export function setup1() {
    // ============================================================
    // الإعدادات وتخصيص أماكن الأزرار
    // ============================================================
    // لكل اتجاه شاشة تخطيط مستقل؛ x و y مركز الزر كنسبة من الشاشة، و s حجمه
    CONTROLS = [...document.querySelectorAll('#hud .combat-btn'), zone];
    editing = false;
    picked = null;
    G.drag = null;
    layout = {};
    G.backup = {};
    G.reopen = null;
    isLandscape = () => innerWidth >= innerHeight;
    layoutKey = () => (isLandscape() ? 'layout2-landscape' : 'layout2-portrait');
    // المواضع الافتراضية كما في لقطة المستخدم (2048×930): x و y مركز الزر كنسبة من الشاشة
    DEFAULT_SPOTS = {
        'joystick-zone': { x: 0.127, y: 0.7473, s: 1 },
        'btn-swap-lock': { x: 0.2646, y: 0.8172, s: 1 },
        'btn-bandage': { x: 0.945, y: 0.1806, s: 1 },
        'btn-overhead': { x: 0.845, y: 0.3979, s: 1 },
        'btn-side-slash': { x: 0.7705, y: 0.6151, s: 1 },
        'btn-thrust': { x: 0.9326, y: 0.6258, s: 1 },
        'btn-parry': { x: 0.682, y: 0.858, s: 1 },
        'btn-dash': { x: 0.792, y: 0.86, s: 1 },
        'btn-crouch': { x: 0.9, y: 0.86, s: 1 }
    };
    cloneSpot = q => ({ x: q.x, y: q.y, s: q.s });
    // مناطق لا يُحفظ فوقها زر: أشرطة الصحة واللياقة (كل الأنماط)، المايك، ووسط الشاشة حيث يظهر سهم الخطر
    DANGER = CONTROL_DANGER;
    circleOf = el => {
        const r = el.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 };
    };
    addEventListener(
        'pointerdown',
        e => {
            if (!editing) return;
            const el = e.target.closest && e.target.closest('.combat-btn, #joystick-zone');
            if (!el) return;
            e.preventDefault();
            e.stopPropagation();
            pick(el);
            layout[el.id] = currentSpot(el);
            G.drag = { id: e.pointerId, dx: layout[el.id].x * innerWidth - e.clientX, dy: layout[el.id].y * innerHeight - e.clientY };
        },
        true
    );
    addEventListener(
        'pointermove',
        e => {
            if (!editing || !G.drag || e.pointerId !== G.drag.id) return;
            e.stopPropagation();
            document.body.classList.add('dragging');
            const q = layout[picked.id],
                h = picked.getBoundingClientRect().width / 2;
            q.x = clamp(e.clientX + G.drag.dx, h, innerWidth - h) / innerWidth;
            q.y = clamp(e.clientY + G.drag.dy, h, innerHeight - h) / innerHeight;
            applyLayout();
        },
        true
    );
    ['pointerup', 'pointercancel'].forEach(n =>
        addEventListener(
            n,
            e => {
                if (G.drag && e.pointerId === G.drag.id) {
                    G.drag = null;
                    document.body.classList.remove('dragging');
                }
            },
            true
        )
    );
    $('edit-size').addEventListener('input', e => {
        if (!picked) return;
        layout[picked.id] = layout[picked.id] || currentSpot(picked);
        layout[picked.id].s = e.target.value / 100;
        applyLayout();
    });
    $('edit-reset').addEventListener('click', () => {
        layout = {};
        if (isLandscape())
            CONTROLS.forEach(el => {
                if (DEFAULT_SPOTS[el.id]) layout[el.id] = cloneSpot(DEFAULT_SPOTS[el.id]);
            });
        applyLayout();
        pick(null);
    });
    $('edit-cancel').addEventListener('click', () => endEdit(false));
    $('edit-save').addEventListener('click', () => endEdit(true));
}
