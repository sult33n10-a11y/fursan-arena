// Local kill-cam buffer. Records the last few seconds on this device only.
import { fighters } from '../combat/knight.js';
import { G } from '../core/shared.js';
import { $ } from '../core/storage.js';

const KEEP = 1.8;
let frames = [];

export function recordReplay() {
    if (G.demo || G.phase !== 'fight' || G.killcam) return;
    frames.push({
        t: G.clock,
        knights: fighters.map(f => ({
            id: f.id,
            x: f.pos.x,
            y: f.pos.y,
            z: f.pos.z,
            yaw: f.yaw,
            st: f.st,
            attack: f.attack,
            hp: f.hp,
            alive: f.alive,
            surge: !!f.surge
        }))
    });
    while (frames.length && G.clock - frames[0].t > KEEP) frames.shift();
}

export function startKillCam(victim, surge) {
    if (G.quality === 0 && frames.length < 8) return;
    if (frames.length < 4) return;
    G.killcam = {
        frames: frames.slice(),
        i: 0,
        surge: !!surge,
        victim: victim?.id ?? -1,
        skip: false,
        live: fighters.map(f => ({ x: f.pos.x, y: f.pos.y, z: f.pos.z, yaw: f.yaw, st: f.st, attack: f.attack, alive: f.alive, hp: f.hp }))
    };
    G.slowMo = 0;
    const note = $('killcam-note');
    if (note) note.classList.remove('hidden');
}

export function skipKillCam() {
    if (G.killcam) G.killcam.skip = true;
}

export function tickKillCam(dt) {
    const cam = G.killcam;
    if (!cam) return false;
    const restore = () => {
        (cam.live || []).forEach((snap, i) => {
            const f = fighters[i];
            if (!f) return;
            f.pos.x = snap.x;
            f.pos.y = snap.y;
            f.pos.z = snap.z;
            f.yaw = snap.yaw;
            f.st = snap.st;
            f.attack = snap.attack;
            f.alive = snap.alive;
            f.hp = snap.hp;
        });
        G.killcam = null;
        const note = $('killcam-note');
        if (note) note.classList.add('hidden');
    };
    if (cam.skip) {
        restore();
        return false;
    }
    // About 1.8 seconds of the fight, played back over 2.8 seconds.
    cam.i += dt * (cam.frames.length / 2.8);
    if (cam.i >= cam.frames.length - 1) {
        restore();
        return false;
    }
    const frame = cam.frames[Math.floor(cam.i)];
    for (const snap of frame.knights) {
        const f = fighters[snap.id];
        if (!f) continue;
        f.pos.x = snap.x;
        f.pos.y = snap.y;
        f.pos.z = snap.z;
        f.yaw = snap.yaw;
        f.st = snap.st;
        f.attack = snap.attack;
    }
    fighters.forEach(f => f.animate?.(dt));
    return true;
}

export function clearReplay() {
    frames = [];
    G.killcam = null;
}
