import { sendServer } from './server/client.js';
import { sfx } from '../audio/sfx.js';
import { voice } from '../audio/voice.js';
import { fighters } from '../combat/knight.js';
import { outcome, tmpQ, tmpV } from '../combat/outcome.js';
import { applyGearState } from '../combat/gear.js';
import { UP } from '../combat/poses.js';
import { clamp, lerp } from '../core/math.js';
import { G } from '../core/shared.js';
import { $ } from '../core/storage.js';
import { HEAVY } from '../data/combat.js';
import { LIMITS, rejectAttempt, rejectSpeed } from '../combat/validate.js';
import { isBotId } from './drop.js';
import { beginIntro, endRound, finishMatch, hideResult, launch, resetRound, startDemo, startFight } from '../match/match.js';
import { isFFA } from '../match/state.js';
import { AT, KINDS, PHASES, ST, allOpen, net, netMsg, netPeers, num, otherPeers, peerName, send } from './common.js';
import { leaveRoom } from './lobby.js';
import { ownerOf, pushRoster, syncMatch } from './room.js';
import { dc, latency, ping } from './rtc.js';
import { SELF_ID } from './transport.js';
import { getTerrainHeight, voxelBlocks } from '../scene/arena.js';
import { scene } from '../scene/renderer.js';
import { showNet } from '../ui/online.js';

const lastHit = new Map();
const lastPos = new Map();
const HIT_POSE = ['hit', 'hitSide', 'hitOver', 'hitThrust'];
export let compactSlots, relTeam, r2;

// ---------- المباراة ----------
export function nameFighter(f) {
    const slot = net.roster?.slots[f.id];
    f.name = net.live ? (isBotId(slot) ? 'فارس آلي' : slot ? peerName(slot) : 'منسحب') : f.baseName;
    if (isFFA()) return;
    const reds = fighters.filter(x => x.team === 'red');
    const key = f === G.player ? 'n-p' : f === G.ally ? 'n-ally' : f === reds[0] ? 'n-e1' : 'n-e2';
    $(key).textContent = f === G.player && !net.live ? 'أنت (الأزرق)' : f.name;
}
export function startOnline() {
    const r = net.roster;
    net.slot = r.slots.indexOf(net.me);
    net.side = net.slot % 2;
    net.match = r.m;
    net.live = true;
    net.forfeit = false;
    net.win = null;
    net.rs = 0;
    net.evOut = [];
    net.haOut = [];
    net.haIn = {};
    net.haOff = {};
    net.kSig = '';
    net.dcEv = net.evId;
    net.dcHa = net.haId;
    net.sendT = 0;
    latency.queue.clear();
    netPeers().forEach(p => {
        const e = p.presence.ev;
        net.evIn[p.peer] = Array.isArray(e) && e.length ? num(e[e.length - 1][0], 0, 1e9) : 0;
        const h = p.presence.ha;
        if (Array.isArray(h) && h.length) net.haIn[p.peer] = num(h[h.length - 1][0], 0, 1e9);
    });
    G.difficulty = r.diff;
    $('online').classList.add('hidden');
    $('settings').classList.add('hidden');
    netMsg('');
    launch(r.mode);
    syncMatch();
    voice.start();
    ping.start();
    if (net.host) sendRound();
}
export function hostStart() {
    const r = net.roster;
    if (!net.host || r.live) return;
    const foe = r.mode === 3 ? r.slots.filter(Boolean).length >= 2 : r.slots.some((id, i) => id && i % 2 === 0) && r.slots.some((id, i) => id && i % 2 === 1);
    if (!foe) {
        netMsg('بانتظار لاعب خصم للبدء...');
        return;
    }
    // مع السيرفر لا تمر بيانات القتال عبره: لا نبدأ قبل اتصال كل الأجهزة
    if (net.server && !allOpen()) {
        netMsg(
            performance.now() - net.joinedAt > 15000
                ? 'تعذر الاتصال بـ ' +
                      otherPeers()
                          .filter(p => !dc.open(p.peer))
                          .map(p => peerName(p.peer))
                          .join('، ')
                : 'جارٍ الاتصال بين الأجهزة...'
        );
        return;
    }
    if (r.mode === 3) r.slots = compactSlots(r.slots);
    if (net.server) sendServer('room.start');
    r.m = Date.now();
    r.live = true;
    net.ffaCd = 0;
    sfx.init();
    pushRoster();
}
export function sendRound(win) {
    if (!net.live || !net.host) return;
    if (win !== undefined) net.win = win;
    const f = net.side;
    const g = isFFA()
        ? {
              m: net.match,
              rs: net.rs,
              fo: net.forfeit ? 1 : 0,
              p: PHASES.indexOf(G.phase),
              pt: +G.phaseT.toFixed(2),
              tm: +G.timer.toFixed(1),
              r: G.round,
              s: G.scores.slice(0, 6),
              t: net.tie,
              w: net.win == null || typeof net.win !== 'number' ? -1 : net.win
          }
        : {
              m: net.match,
              rs: net.rs,
              fo: net.forfeit ? 1 : 0,
              p: PHASES.indexOf(G.phase),
              pt: +G.phaseT.toFixed(2),
              tm: +G.timer.toFixed(1),
              r: G.round,
              s: f ? [G.scoreRed, G.scoreBlue] : [G.scoreBlue, G.scoreRed],
              w: net.win == null || net.win === 'draw' ? -1 : net.win === 'blue' ? f : 1 - f
          };
    const others = otherPeers();
    for (const p of others) if (dc.open(p.peer)) dc.sendEv(p.peer, { g });
    if (others.some(p => !dc.open(p.peer))) send({ g });
}
export function readRound(p) {
    const g = p.presence.g;
    if (!g || p.peer !== net.roster.h || g.m !== net.match || !Array.isArray(g.s)) return;
    const ph = PHASES[g.p];
    if (!ph) return;
    net.forfeit = !!g.fo;
    if (g.fo) net.win = isFFA() ? (g.w == null || g.w < 0 ? -1 : Math.round(num(g.w, 0, 5))) : g.w === -1 ? 'draw' : relTeam(g.w);
    if (isFFA()) net.tie = num(g.t, 0, 63, 0);
    if (isFFA()) G.scores = g.s.slice(0, 6).map(v => Math.round(num(v, 0, 9)));
    else {
        const s = g.s.map(v => Math.round(num(v, 0, 9)));
        G.scoreBlue = s[net.side];
        G.scoreRed = s[1 - net.side];
    }
    G.timer = num(g.tm, -5, 120, G.timer);
    if (g.rs !== net.rs) {
        net.rs = g.rs;
        G.round = Math.round(num(g.r, 1, 9, 1));
        resetRound();
        beginIntro();
    }
    if (ph === G.phase) return;
    if (ph === 'fight') startFight();
    else if (ph === 'end') endRound(isFFA() ? (g.w == null || g.w < 0 ? 'draw' : Math.round(num(g.w, 0, 5))) : g.w === -1 ? 'draw' : relTeam(g.w));
    else if (ph === 'over') {
        net.win = isFFA() ? (g.w == null || g.w < 0 ? -1 : Math.round(num(g.w, 0, 5))) : g.w === -1 ? 'draw' : relTeam(g.w);
        finishMatch();
    }
}
// a broken barrel or crate, so that every device removes the same one
export function netBreak(id) {
    if (net.live) for (const p of otherPeers()) dc.sendEv(p.peer, { b: id });
}
export function netEvent(victim, from, kind, dmg, heavy, type) {
    if (!net.live) return;
    net.evOut.push([
        ++net.evId,
        victim.id,
        from.id,
        KINDS.indexOf(kind),
        Math.round(dmg),
        heavy ? 1 : 0,
        AT.indexOf(type),
        victim.shieldHits || 0,
        victim.helmetHits || 0,
        victim.shieldBroken ? 1 : 0,
        victim.helmetOff ? 1 : 0
    ]);
    if (net.evOut.length > 14) net.evOut.shift();
    net.sendT = 0;
}
export function readEvents(p) {
    readEventsList(p.peer, p.presence.ev, p.presence.rs);
}
export function readEventsList(peer, list, rs) {
    if (!Array.isArray(list) || rs !== net.rs) return;
    for (const e of list.slice(-14)) {
        if (!Array.isArray(e) || !(e[0] > (net.evIn[peer] || 0))) continue;
        net.evIn[peer] = e[0];
        const v = fighters[e[1]],
            f = fighters[e[2]],
            kind = KINDS[e[3]];
        if (!v || !f || !kind || ownerOf(v.id) !== peer || v.team === f.team) continue;
        outcome(v, f, kind, num(e[4], 0, 100), !!e[5], AT[e[6]] || 'right');
        if (e.length > 7) applyGearState(v, num(e[7], 0, 8), num(e[8], 0, 8), !!e[9], !!e[10]);
    }
}
// محاولة إصابة من المهاجم: [haId, victimId, fromId, typeIdx, power*100, victimX*100, victimZ*100, victimYaw*1000, tMs]
export function netHitAttempt(from, victim, type, power) {
    if (!net.live || !from || !victim || victim.id === from.id) return;
    net.haOut.push([
        ++net.haId,
        victim.id,
        from.id,
        AT.indexOf(type),
        Math.round((power || 1) * 100),
        Math.round(victim.pos.x * 100),
        Math.round(victim.pos.z * 100),
        Math.round(victim.yaw * 1000),
        performance.now()
    ]);
    while (net.haOut.length && performance.now() - net.haOut[0][8] > 260) net.haOut.shift(); // حد زمني لمنع ضرر متأخر
    if (net.haOut.length > 20) net.haOut.shift();
    net.sendT = 0;
}
export function readAttempts(p) {
    readAttemptsList(p.peer, p.presence.ha, p.presence.rs);
}
export function readAttemptsList(peer, list, rs) {
    if (!Array.isArray(list) || rs !== net.rs) return;
    for (const a of list.slice(-20)) {
        if (!Array.isArray(a) || !(a[0] > (net.haIn[peer] || 0))) continue;
        net.haIn[peer] = a[0];
        const v = fighters[a[1]],
            from = fighters[a[2]],
            type = AT[a[3]] || 'right';
        if (!v || !from || !type || ownerOf(v.id) !== SELF_ID) continue; // أنا صاحب الضحية وحدي أحسم
        // ساعة كل جهاز مستقلة: نقيس العمر نسبةً لأسرع رسالة وصلت من نفس الطرف
        const gap = performance.now() - num(a[8], 0, 1e12),
            base = net.haOff[peer];
        if (base === undefined || gap < base) net.haOff[peer] = gap;
        else if (gap - base > 450) continue; // محاولة قديمة: ارفض
        const seen = performance.now(),
            key = from.id + ':' + v.id;
        const refused = rejectAttempt({
            distance: Math.hypot(v.pos.x - from.pos.x, v.pos.z - from.pos.z),
            range: from.stats(type).range,
            now: seen,
            last: lastHit.get(key)
        });
        if (refused) {
            net.rejected = (net.rejected || 0) + 1;
            continue;
        }
        lastHit.set(key, seen);
        v.receive(
            from,
            type,
            num(a[4], 10, LIMITS.maxPower * 100, 100) / 100,
            num(a[5], -1400, 1400) / 100,
            num(a[6], -1400, 1400) / 100,
            num(a[7], -31416, 31416) / 1000
        );
    }
}
export function buildKnights() {
    return fighters
        .filter(f => f.local)
        .map(f => [
            f.id,
            r2(f.pos.x),
            r2(f.pos.z),
            r2(f.yaw),
            r2(f.vel.x + f.push.x),
            r2(f.vel.z + f.push.z),
            Math.round(f.hp),
            Math.round(f.stam),
            ST.indexOf(f.st),
            r2(f.t),
            r2(f.dur),
            AT.indexOf(f.attack),
            f.q,
            f.swing || 0,
            (f.charged ? 1 : 0) |
                (f.holding && f.holding === f.attack ? 2 : 0) |
                (f.alive ? 4 : 0) |
                (f.riposte > 0 ? 8 : 0) |
                (f.morphed ? 16 : 0) |
                (f.surge ? 32 : 0),
            f.target ? f.target.id : -1,
            r2(f.power || 1),
            f.bandages,
            Math.max(0, HIT_POSE.indexOf(f.hitPose))
        ]);
}
export function dcPosPacket(seq, f) {
    const x = Math.round(clamp(f.pos.x, -14, 14) * 100),
        z = Math.round(clamp(f.pos.z, -14, 14) * 100),
        yaw = Math.round(f.yaw * 1000);
    const vx = Math.round(clamp(f.vel.x + f.push.x, -14, 14) * 9),
        vz = Math.round(clamp(f.vel.z + f.push.z, -14, 14) * 9);
    return Uint8Array.of(
        seq >> 8,
        seq & 255,
        f.id,
        x >> 8,
        x & 255,
        z >> 8,
        z & 255,
        yaw >> 8,
        yaw & 255,
        vx & 255,
        vz & 255,
        Math.round(clamp(f.hp, 0, 100)),
        Math.round(clamp(f.stam, 0, 100)),
        f.alive ? 1 : 0
    );
}
export function dcApplyPos(pa) {
    const id = pa[0],
        o = pa[1];
    const f = fighters[o.fid];
    if (!f || f.local || ownerOf(f.id) !== id) return;
    const now = performance.now(),
        prev = lastPos.get(f.id);
    if (prev) {
        const refused = rejectSpeed({ dist: Math.hypot(o.x - prev.x, o.z - prev.z), dt: (now - prev.t) / 1000 });
        if (refused) {
            net.rejected = (net.rejected || 0) + 1;
            return;
        }
    }
    lastPos.set(f.id, { x: o.x, z: o.z, t: now });
    f.net = { x: o.x, z: o.z, yaw: o.yaw, vx: o.vx, vz: o.vz, age: 0 };
    f.hp = o.hp;
    f.stam = o.stam;
    if (!o.alive && f.alive) f.die(null);
}
export function sendKnights(dt) {
    if ((net.sendT -= dt) > 0) return;
    net.sendT = 0.04;
    net.tick++;
    const knights = buildKnights();
    const peers = otherPeers();
    if (peers.some(p => !dc.open(p.peer))) send({ rs: net.rs, n: net.tick, ev: net.evOut, ha: net.haOut, k: knights });
    // الحالة تُرسل فور تغيرها (بداية ضربة/صد) وليس كل 200ms فقط
    const sig = knights.map(k => [k[8], k[11], k[12], k[13], k[14]].join()).join(';');
    const stateNow = sig !== net.kSig || net.tick % 5 === 0;
    net.kSig = sig;
    // القناة الموثوقة: كل حدث مرة واحدة
    const ev = net.evOut.filter(x => x[0] > net.dcEv),
        ha = net.haOut.filter(x => x[0] > net.dcHa);
    if (ev.length) net.dcEv = ev[ev.length - 1][0];
    if (ha.length) net.dcHa = ha[ha.length - 1][0];
    for (const p of peers) {
        if (!dc.open(p.peer)) continue;
        for (const f of fighters) if (f.local) dc.sendPos(p.peer, dcPosPacket(net.tick, f));
        if (stateNow) dc.sendEv(p.peer, { k: knights });
        if (ev.length) dc.sendEv(p.peer, { e: ev });
        if (ha.length) dc.sendEv(p.peer, { h: ha });
    }
    if (net.host && net.tick % 12 === 0) sendRound();
}
export function readKnights(p) {
    if (dc.open(p.peer)) return; // قناة البيانات لها الأولوية على MQTT
    const list = p.presence.k;
    if (!Array.isArray(list) || p.presence.rs !== net.rs) return;
    for (const a of list.slice(0, 5)) latency.push(p.peer, applyKnight, [p.peer, a]);
}
export function applyKnight(pa) {
    const peer = pa[0],
        a = pa[1];
    if (!Array.isArray(a) || !a.every(Number.isFinite)) return;
    const f = fighters[a[0]],
        st = ST[a[8]];
    if (!f || f.local || !st || ownerOf(f.id) !== peer) return;
    const nx = num(a[1], -14, 14),
        nz = num(a[2], -14, 14),
        now = performance.now(),
        prev = lastPos.get(f.id);
    if (prev && rejectSpeed({ dist: Math.hypot(nx - prev.x, nz - prev.z), dt: (now - prev.t) / 1000 })) {
        net.rejected = (net.rejected || 0) + 1;
        return;
    }
    lastPos.set(f.id, { x: nx, z: nz, t: now });
    f.net = { x: nx, z: nz, yaw: a[3], vx: num(a[4], -14, 14), vz: num(a[5], -14, 14), age: 0 };
    f.hp = num(a[6], 0, 100);
    f.stam = num(a[7], 0, 100);
    f.bandages = a[17];
    // Older clients omit this. A missing value keeps the default hit pose.
    if (a.length > 18) f.hitPose = HIT_POSE[a[18]] || 'hit';
    const q = a[12],
        attack = AT[a[11]] || null,
        fl = a[14],
        T = fighters[a[15]];
    f.target = T && T.team !== f.team ? T : f.target;
    f.holding = fl & 2 ? attack : null;
    f.riposte = fl & 8 ? 0.2 : 0;
    f.surge = !!(fl & 32);
    if (!(fl & 4)) {
        if (f.alive) f.die(null);
        return;
    }
    if (!f.alive) return;
    if (f.predict > 0 && st !== f.st) return;
    const same = q === f.q && st === f.st;
    if (same) {
        f.behind = 0;
        f.dur = num(a[10], 0, 4);
        f.charged = !!(fl & 1);
        f.surge = !!(fl & 32);
        f.power = num(a[16], 0, 3, 1);
        if (Math.abs(f.t - a[9]) > 0.3) f.t = num(a[9], 0, 4);
        return;
    }
    // المحاكاة المحلية قد تسبق آخر حزمة بقليل
    if (q < f.q && (f.behind = (f.behind || 0) + 1) < 10) return;
    f.behind = 0;
    const switched = st === 'windup' && f.st === 'windup' && a[13] === f.netSwing && !!attack && attack !== f.attack;
    if (a[13] !== f.netSwing) {
        f.netSwing = a[13];
        f.swing = ++G.swingCounter;
        f.hitSet.clear();
        f.landed = false;
    }
    f.attack = ['windup', 'active', 'recover'].includes(st) ? attack : null;
    if (st === 'active' && !f.attack) return;
    f.set(st, num(a[10], 0, 4));
    f.t = num(a[9], 0, 4);
    f.q = q;
    f.morphed = !!(fl & 16);
    f.windStart = switched ? f.t : 0;
    f.charged = !!(fl & 1);
    f.power = num(a[16], 0, 3, 1);
    if (st === 'windup') f.windT = Math.max(f.windStart + 0.05, (f.charged ? f.dur - HEAVY.extra : f.dur) * 0.8);
    if (switched) f.morphFx();
    if (st === 'heal') sfx.playBandage(f.pos);
    else if (st === 'dash') sfx.playWhoosh(0.6, f.pos);
    else if (st === 'active') sfx.playWhoosh(f.charged ? 0.8 : 1.15, f.pos);
}
export function moveRemote(f, dt) {
    const n = f.net;
    if (!n) return;
    n.age += dt;
    const a = Math.min(n.age, 0.18),
        x = n.x + n.vx * a,
        z = n.z + n.vz * a;
    const k = Math.hypot(x - f.pos.x, z - f.pos.z) > 2.5 ? 1 : 1 - Math.exp(-14 * dt);
    f.pos.x += (x - f.pos.x) * k;
    f.pos.z += (z - f.pos.z) * k;
    f.vel.x += (n.vx - f.vel.x) * k;
    f.vel.z += (n.vz - f.vel.z) * k;
    f.pos.y = lerp(f.pos.y, getTerrainHeight(f.pos.x, f.pos.z) + 0.015, 1 - Math.exp(-18 * dt));
    if (f.alive) {
        f.quat.slerp(tmpQ.setFromAxisAngle(UP, n.yaw), 1 - Math.exp(-14 * dt));
        tmpV.set(0, 0, 1).applyQuaternion(f.quat);
        f.yaw = Math.atan2(tmpV.x, tmpV.z);
    }
}
export function backToRoom() {
    voice.stop();
    ping.stop();
    net.live = false;
    hideResult();
    startDemo();
    $('start-overlay').classList.add('hidden');
    $('online').classList.remove('hidden');
    if (net.host) {
        if (net.server) sendServer('room.end');
        net.roster.live = false;
        pushRoster();
    }
    showNet();
}
export function clearLeftovers() {
    ['btn-resume', 'btn-quit-match', 'menu-live-note', 'lock-reticle', 'threat-indicator'].forEach(id => $(id).classList.add('hidden'));
    $('banner').classList.remove('show');
    document.querySelectorAll('.combat-popup').forEach(el => el.remove());
    G.heartT = 0;
    G.paused = false;
}
export function leaveToMain() {
    if (net.room) leaveRoom(true);
    voice.stop();
    ping.stop();
    net.forfeit = false;
    net.win = null;
    hideResult();
    startDemo();
    clearLeftovers();
    $('online').classList.add('hidden');
    $('settings').classList.add('hidden');
    $('edit-bar').classList.add('hidden');
    $('start-overlay').classList.remove('hidden');
}

export function setup1() {
    // يزيل الفراغات حتى يطابق رقم كل لاعب ترتيبه (حر للجميع فقط؛ في الفرق الخانة تحدد الفريق)
    compactSlots = slots => {
        const full = slots.filter(Boolean);
        return [...full, ...Array(Math.max(0, 8 - full.length)).fill(null)];
    };
    relTeam = side => (side === net.side ? 'blue' : 'red');
    r2 = v => Math.round(v * 100) / 100;
}
