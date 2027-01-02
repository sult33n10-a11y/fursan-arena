import { Vector3 } from '../core/vec.js';
import { fighters } from '../combat/knight.js';
import { sceneVerdict, sceneWinner } from '../match/verdict.js';
import { tmpV, tmpV2 } from '../combat/outcome.js';
import { pillarBetween } from '../combat/physics.js';
import { angDiff } from '../core/math.js';
import { G } from '../core/shared.js';
import { $ } from '../core/storage.js';
import { ARENA_RADIUS } from './arena.js';
import { camera } from './renderer.js';
import { put } from '../ui/hud.js';

export let camPos, camLook, fallTime;

// أقرب مسافة خلف نقطة لا تخترق السور ولا الأعمدة
function clearBack(from, yaw, back, side) {
    const s = Math.sin(yaw),
        c = Math.cos(yaw);
    for (let i = 0; i < 20 && back > 0.5; i++) {
        const x = from.x - s * back - c * side,
            z = from.z - c * back + s * side;
        if (Math.hypot(x, z) < ARENA_RADIUS - 0.5 && !pillarBetween(from, { x, z })) break;
        back -= 0.25;
    }
    return back;
}
function moveCamera(dt, rate) {
    const k = G.camReady ? 1 - Math.exp(-rate * dt) : 1;
    G.camReady = true;
    camPos.lerp(tmpV, k);
    camLook.lerp(tmpV2, k);
    camera.position.copy(camPos);
    if (G.shakeAmt > 0.002) {
        const punch = G.hitVis > 0 ? 1.35 : 1;
        camera.position.x += (Math.random() - 0.5) * G.shakeAmt * 0.55 * punch;
        camera.position.y += (Math.random() - 0.5) * G.shakeAmt * 0.42 * punch;
        camera.position.z += (Math.random() - 0.5) * G.shakeAmt * 0.28 * punch;
    }
    camera.lookAt(camLook);
}
function markFinale() {
    document.documentElement.classList.toggle('finale', !G.demo && (G.phase === 'end' || G.phase === 'over'));
}
export function updateCamera(dt) {
    markFinale();
    if (G.killcam) {
        const frame = G.killcam.frames[Math.min(G.killcam.frames.length - 1, Math.floor(G.killcam.i))];
        const who = frame?.knights.find(k => k.id === G.killcam.victim) || frame?.knights[0];
        if (who) {
            const fx = Math.sin(who.yaw),
                fz = Math.cos(who.yaw);
            tmpV.set(who.x - fx * 3.4 + fz * 2.2, who.y + 1.7, who.z - fz * 3.4 - fx * 2.2);
            tmpV2.set(who.x, who.y + 1.15, who.z);
            return moveCamera(dt, 6);
        }
    }
    if (G.demo) {
        const a = G.clock * 0.13;
        camera.position.set(Math.sin(a) * 7.6, 2.9, Math.cos(a) * 7.6);
        camera.lookAt(0, 1.1, 0);
        return;
    }
    const me = G.player;
    fallTime = me.alive ? 0 : fallTime + dt;
    // انتهت الجولة: ننتقل بهدوء إلى الفائز
    if (G.phase === 'end' || G.phase === 'over') {
        let winner = me.alive ? me : fighters.filter(f => f.alive).sort((a, b) => b.hp - a.hp)[0] || me;
        const decided = sceneWinner(sceneVerdict());
        if (decided) winner = decided;
        const face = winner.yaw;
        const fx = Math.sin(face),
            fz = Math.cos(face);
        G.camYaw = face;
        // Mesh forward is (sin yaw, cos yaw). Stand in front, a little high, so the body behind is on the ground in frame.
        tmpV.set(winner.pos.x + fx * 5.2, winner.pos.y + 2.15, winner.pos.z + fz * 5.2);
        tmpV2.set(winner.pos.x - fx * 0.2, winner.pos.y + 0.55, winner.pos.z - fz * 0.2);
        return moveCamera(dt, 3.2);
    }
    let who = me;
    // عند السقوط تبقى على الفارس وترتفع وتبتعد، ثم تنتقل لمن بقي
    if (!me.alive && fallTime > 1.4) {
        const live = G.ally && G.ally.alive ? G.ally : fighters.find(f => f.alive);
        if (live) who = live;
    }
    const rising = !me.alive && who === me ? Math.min(1, fallTime / 1.2) : 0;
    const T = who.target;
    if (T) G.camYaw += angDiff(Math.atan2(T.pos.x - who.pos.x, T.pos.z - who.pos.z), G.camYaw) * (1 - Math.exp(-5.5 * dt));
    const tall = innerWidth < innerHeight,
        s = Math.sin(G.camYaw),
        c = Math.cos(G.camYaw),
        d = T ? Math.min(6, who.pos.distanceTo(T.pos)) : 3;
    // الوضع العمودي ضيق أفقياً: كاميرا أبعد وأعلى وأقرب للمنتصف حتى يظهر الفارسان معاً
    const wide = who.loadout?.shield === 'large' ? 0.45 : 0;
    const want = (tall ? 5.4 + d * 0.25 : 4.3) + rising * 2 + wide,
        side = tall ? 1.35 : 2.3,
        up = (tall ? 3.5 : 2.6) + rising * 1.3 + (wide ? 0.15 : 0);
    const back = clearBack(who.pos, G.camYaw, want, side);
    tmpV.set(who.pos.x - s * back - c * side, who.pos.y + up + Math.max(0, 4.1 - back) * 0.45, who.pos.z - c * back + s * side);
    const ahead = d * (tall ? 0.55 : 0.6);
    tmpV2.set(who.pos.x + s * ahead, who.pos.y + (tall ? 0.8 : 1.05), who.pos.z + c * ahead);
    moveCamera(dt, me.alive ? 14 : 3.4);
}
export function updateMarkers() {
    markFinale();
    const ret = $('lock-reticle'),
        th = $('threat-indicator'),
        T = G.player.target,
        fight = G.phase === 'fight' && G.player.alive && !G.paused;
    const on = fight && T && T.alive;
    ret.classList.toggle('hidden', !on);
    const mark = $('surge-mark');
    const surging = fight && fighters.some(f => f.surge && f.team !== G.player.team && (f.st === 'windup' || f.st === 'active'));
    if (mark) {
        mark.classList.toggle('hidden', !surging);
        const who = fighters.find(f => f.surge && f.team !== G.player.team);
        if (surging && who) {
            tmpV.copy(who.pos)
                .setY(who.pos.y + 1.8)
                .project(camera);
            mark.style.left = (tmpV.x * 0.5 + 0.5) * innerWidth + 'px';
            mark.style.top = (-tmpV.y * 0.5 + 0.5) * innerHeight + 'px';
        }
    }
    if (on) {
        tmpV.copy(T.pos)
            .setY(T.pos.y + 1.3)
            .project(camera);
        ret.style.left = (tmpV.x * 0.5 + 0.5) * innerWidth + 'px';
        ret.style.top = (-tmpV.y * 0.5 + 0.5) * innerHeight + 'px';
        put('lock-enemy-label', T.name);
        ret.classList.toggle('danger', T.st === 'windup');
    }
    const foe =
        fight &&
        fighters.find(
            f =>
                f.team !== G.player.team && f !== T && f.target === G.player && (f.st === 'windup' || f.st === 'active') && f.pos.distanceTo(G.player.pos) < 3.8
        );
    th.classList.toggle('hidden', !foe);
    if (foe) {
        const rel = angDiff(G.camYaw, Math.atan2(foe.pos.x - G.player.pos.x, foe.pos.z - G.player.pos.z));
        const a = $('threat-arrow');
        a.style.left = 50 + Math.sin(rel) * 30 + '%';
        a.style.top = 50 - Math.cos(rel) * 20 + '%';
        a.querySelector('svg').style.transform = `rotate(${rel}rad)`;
    }
}

export function setup1() {
    // ============================================================
    // 10. الكاميرا والمؤشرات
    // ============================================================
    G.camYaw = 0;
    G.camReady = false;
    camPos = new Vector3();
    camLook = new Vector3();
    fallTime = 0;
}
