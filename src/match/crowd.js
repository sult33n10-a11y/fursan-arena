// Reactive crowd: sound and a small visual pulse only. Never changes damage or rewards.
import { sfx } from '../audio/sfx.js';
import { G } from '../core/shared.js';
import { current, world } from '../scene/arena.js';

const COOLDOWN = 2.4;
let last = 0;
let heat = 0.05;

export function crowdOn() {
    return current === 'arena' || !!G.tourney;
}

export function crowdReact(kind) {
    if (!crowdOn() || G.demo) return;
    const now = performance.now();
    if (kind !== 'title' && kind !== 'end' && now - last < COOLDOWN * 1000) return;
    last = now;
    const big = kind === 'title' || kind === 'end';
    sfx.cheer(big);
    if (kind === 'title') sfx.cheer(true);
    pulse(big ? 1.12 : 1.05);
}

export function crowdHeat(hp) {
    if (!crowdOn() || !sfx.ctx || !sfx.live) return;
    const want = hp < 30 ? 0.12 : hp < 55 ? 0.08 : 0.05;
    heat += (want - heat) * 0.04;
    if (sfx.crowd && !sfx.muted) sfx.crowd.gain.setTargetAtTime(heat, sfx.ctx.currentTime, 0.4);
}

function pulse(scale) {
    const mesh = world?.metadata?.crowd;
    if (!mesh) return;
    mesh.scaling.setAll(scale);
    clearTimeout(pulse.t);
    pulse.t = setTimeout(() => mesh.scaling.setAll(1), 280);
}
