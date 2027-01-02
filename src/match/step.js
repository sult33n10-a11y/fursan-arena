import { trainerThink } from './training.js';
import { mapStep } from './map-effects.js';
import { pickTarget, think } from '../ai/ai.js';
import { fighters } from '../combat/knight.js';
import { G } from '../core/shared.js';
import { checkRound, countdown } from './match.js';
import { net } from '../net/common.js';
import { latency } from '../net/rtc.js';
import { sendKnights } from '../net/sync.js';
import { updateCamera, updateMarkers } from '../scene/camera.js';
import { updateEffects } from '../scene/frame-effects.js';
import { moveVector } from '../ui/controls.js';
import { updateHud } from '../ui/hud.js';
import { crowdHeat } from './crowd.js';
import { recordReplay, tickKillCam } from './replay.js';

export function step(dt) {
    if (tickKillCam(dt)) {
        updateCamera(dt);
        return;
    }
    if (G.hitVis > 0) G.hitVis = Math.max(0, G.hitVis - dt);
    if (net.live) G.hitStop = G.slowMo = 0; // لا إبطاء للزمن أونلاين: التجمّد بصري فقط
    G.visHold = !!(net.live && G.hitVis > 0);
    if (G.hitStop > 0) {
        G.hitStop -= dt;
        dt *= 0.06;
    } else if (G.slowMo > 0) {
        G.slowMo -= dt;
        dt *= 0.35;
    }
    if (net.live && G.hold) {
        if (!G.visHold) fighters.forEach(f => f.animate(dt));
        if (!G.visHold) updateCamera(dt);
        if (!G.demo) {
            updateHud();
            updateMarkers();
        }
        return;
    }
    G.clock += dt;
    const free = G.phase === 'fight';
    for (const f of fighters) {
        if (!f.local) continue;
        f.moveX = f.moveZ = 0;
        if (!f.alive || !free) {
            f.target = f.target && f.target.alive ? f.target : pickTarget(f);
            if (!free && f.st === 'parry') f.endParry();
            continue;
        }
        if (f === G.player && !G.demo) {
            if (!f.target || !f.target.alive) f.target = pickTarget(f);
            [f.moveX, f.moveZ] = moveVector();
            if (f.wantParry && f.st === 'recover') f.parry();
        } else if (G.training) trainerThink(f, dt);
        else think(f, dt);
    }
    fighters.forEach(f => f.update(dt));
    recordReplay();
    checkRound(dt);
    mapStep(dt);
    countdown();
    if (net.live) {
        sendKnights(dt);
        latency.flush();
    }
    updateEffects(dt);
    if (G.player) crowdHeat(G.player.hp);
    if (!G.visHold) updateCamera(dt);
    if (!G.demo) {
        updateHud();
        updateMarkers();
    }
}
