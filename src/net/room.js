import { DIFF } from '../ai/ai.js';
import { voice } from '../audio/voice.js';
import { fighters } from '../combat/knight.js';
import { G } from '../core/shared.js';
import { $ } from '../core/storage.js';
import { abandonMatch, endForfeit, hideResult, startDemo } from '../match/match.js';
import { capOf } from '../match/state.js';
import { net, netMsg, netPeers, num, peerName, send } from './common.js';
import { leaveRoom, mmAnnounceRoom, mmStart, retryCode } from './lobby.js';
import { dc } from './rtc.js';
import { hostStart, nameFighter, readAttempts, readEvents, readKnights, readRound, sendRound, startOnline } from './sync.js';
import { TUNE } from '../data/tune.js';

function fillTeamBots(r, n) {
    const blue = [0, 2, 4, 6].filter(i => i < n && r.slots[i]).length;
    const red = [1, 3, 5, 7].filter(i => i < n && r.slots[i]).length;
    const want = Math.max(blue, red, 1);
    for (const side of [0, 1]) {
        let have = side === 0 ? blue : red;
        for (let i = side; i < n && have < want; i += 2) {
            if (r.slots[i]) continue;
            r.slots[i] = botId(i);
            have++;
        }
    }
    for (let i = 0; i < n; i++) if (!r.slots[i]) r.slots[i] = botId(i);
}
import { showNet } from '../ui/online.js';
import { DROP_HOLD_MS, botId, dropState, isBotId } from './drop.js';
import { banner } from '../ui/hud.js';

export let ownerOf;

export function onRoomPeers(ch) {
    const mine = ch.peers.find(p => p.sameTab);
    if (mine) net.me = mine.peer;
    const now = performance.now();
    for (const p of [...ch.joined, ...ch.updated])
        if (p.kind === 'viewer') {
            net.seen[p.peer] = now;
            if (p.presence && p.presence.bye) net.seen[p.peer] = -1e12;
            if (p.sameTab) continue;
            readRoster(p);
            if (net.live) {
                if (!dc.open(p.peer)) readRound(p);
                readKnights(p);
                readEvents(p);
                readAttempts(p);
            }
        }
    if (net.live) fighters.forEach(nameFighter);
    showNet();
}
// ---------- قائمة اللاعبين والمضيف ----------
export function readRoster(p) {
    const r = p.presence.roster;
    if (!r || r.h !== p.peer || !Array.isArray(r.slots) || !Array.isArray(r.order)) return;
    const cur = net.roster;
    if (!cur) netMsg('');
    if (cur && cur.h !== r.h && (r.t < cur.t || (r.t === cur.t && r.h > cur.h))) return;
    if (net.creating && r.h !== net.me) return retryCode(); // الرمز مستخدم
    net.creating = false;
    net.roster = {
        t: num(r.t, 0, 1e6),
        h: r.h,
        order: r.order.slice(0, 8).map(String),
        mode: r.mode === 1 || r.mode === 3 || r.mode === 4 ? r.mode : 2,
        diff: DIFF[r.diff] ? r.diff : 'normal',
        slots: [0, 1, 2, 3, 4, 5, 6, 7].map(i => (typeof r.slots[i] === 'string' ? r.slots[i] : null)),
        m: num(r.m, 0, 1e15),
        live: !!r.live
    };
    syncMatch();
}
export function pushRoster() {
    const r = net.roster;
    send({ roster: r });
    if (!net.random)
        net.api.presence({ open: { code: net.code, name: net.name, n: r.order.length, live: r.live, mode: r.mode, t: Date.now() } }).catch(() => {});
    syncMatch();
    showNet();
}
export function syncMatch() {
    const r = net.roster,
        i = r.slots.indexOf(net.me);
    if (r.live && r.m !== net.match && i >= 0 && !net.live) return startOnline();
    if (net.live && ((!r.live && G.phase !== 'over') || (i < 0 && r.live))) {
        voice.stop();
        if (i < 0 && r.live) abandonMatch('dropped');
        net.live = false;
        hideResult();
        startDemo();
        $('start-overlay').classList.add('hidden');
        $('online').classList.remove('hidden');
        netMsg(i < 0 ? 'خرجت من المباراة بسبب انقطاع. احتُسبت خسارة. ستدخل المباراة القادمة.' : '');
    } else if (net.live) {
        fighters.forEach(f => {
            const slot = r.slots[f.id];
            const bot = isBotId(slot);
            f.local = slot === net.me || (bot && net.host);
            f.bot = bot;
            f.frozen = !!(slot && net.lost[slot]);
            // a seat stays filled through the hold; only a seat that was never taken is empty
            if (!slot && f.alive && !net.lostHold) {
                f.alive = false;
                f.hp = 0;
                f.attack = null;
                f.set('dead', 1);
            }
            nameFighter(f);
        });
        const held = Object.keys(net.lost);
        G.hold = held.length && r.mode !== 3 ? held[0] : null;
        const note = $('hold-note');
        if (note) {
            note.classList.toggle('hidden', !G.hold);
            if (G.hold)
                note.textContent =
                    'بانتظار عودة ' + peerName(G.hold) + ' · ' + Math.max(0, Math.ceil((DROP_HOLD_MS - (performance.now() - net.lost[G.hold])) / 1000)) + ' ث';
        }
        for (const id of [...voice.pcs.keys()]) if (!r.slots.includes(id)) voice.drop(id);
    }
}
export function claimHost(gone) {
    const r = net.roster || {
        t: 0,
        order: [net.me],
        mode: net.homeMode,
        diff: G.difficulty,
        slots: [net.me, null, null, null, null, null, null, null],
        m: 0,
        live: false
    };
    net.roster = {
        ...r,
        t: r.t + 1,
        h: net.me,
        live: !!(net.live && G.phase !== 'over'),
        order: r.order.filter(p => p !== gone).slice(0, capOf(r.mode)),
        slots: r.slots.map(p => (p === gone ? null : p))
    };
    if (net.live) sendRound();
    pushRoster();
}
export function claimHostRandom(mode, order) {
    const cap = capOf(mode),
        slots = Array(8).fill(null);
    order.slice(0, cap).forEach((id, i) => (slots[i] = id));
    net.roster = { t: 1, h: net.me, order: order.slice(0, cap), mode, diff: G.difficulty, slots, m: 0, live: false };
    pushRoster();
    mmAnnounceRoom();
}

export function setup1() {
    ownerOf = i => {
        const slot = net.roster.slots[i];
        return !slot || isBotId(slot) ? net.roster.h : slot;
    };
    // نبضة الغرفة: قبول الداخلين، وإخراج المنقطعين، ونقل الاستضافة
    setInterval(() => {
        if (!net.room || !net.me) return;
        const now = performance.now(),
            peers = netPeers(),
            here = new Set(peers.map(p => p.peer));
        const gone = id => {
            if (id === net.me || isBotId(id)) return false;
            const state = dropState(net.seen[id] || now, now, net.live);
            if (!net.live) return state === 'gone' && !here.has(id);
            return state !== 'here';
        };
        peers.forEach(p => {
            if (!net.seen[p.peer]) net.seen[p.peer] = now;
        });
        if (document.hidden) return;
        const r = net.roster;
        if (!r) {
            if (net.creating) {
                if (now - net.joinedAt > 1800) {
                    if (!net.server && peers.some(p => p.peer !== net.me)) return retryCode();
                    net.creating = false;
                    send({ creating: false });
                    if (net.random && net.preOrder.length) claimHostRandom(net.homeMode, net.preOrder);
                    else claimHost();
                    netMsg('');
                }
            } else if (now - net.joinedAt > 6000) {
                leaveRoom(true);
                netMsg('لم أجد غرفة بهذا الرمز.');
            }
            return;
        }
        if (!net.host) {
            if (!(r.h in net.seen)) net.seen[r.h] = now;
            if (gone(r.h) && r.order.filter(p => p !== r.h && !gone(p))[0] === net.me) claimHost(r.h);
            else if (!r.order.includes(net.me) && r.order.length >= capOf(r.mode)) {
                const m = r.mode,
                    wasRandom = net.random;
                leaveRoom(true);
                if (wasRandom) {
                    mmStart(m);
                    netMsg('الغرفة ممتلئة. جارٍ البحث من جديد...');
                } else netMsg('الغرفة ممتلئة.');
            }
            return;
        }
        let changed = false;
        if (net.live) {
            for (const id of r.slots.filter(s => s && !isBotId(s))) {
                const state = id === net.me ? 'here' : dropState(net.seen[id] || now, now, true);
                if (state === 'hold' && !net.lost[id]) {
                    net.lost[id] = now;
                    changed = true;
                } else if (state === 'here' && net.lost[id]) {
                    delete net.lost[id];
                    changed = true;
                    if (net.host) sendRound();
                } else if (state === 'replace' && r.slots.includes(id)) {
                    const slot = r.slots.indexOf(id);
                    r.slots[slot] = botId(slot);
                    r.order = r.order.filter(p => p !== id);
                    delete net.lost[id];
                    changed = true;
                }
            }
        } else {
            for (const id of r.order.slice())
                if (gone(id)) {
                    r.order = r.order.filter(p => p !== id);
                    r.slots = r.slots.map(s => (s === id ? null : s));
                    changed = true;
                }
        }
        for (const p of peers)
            if (!p.presence?.creating && !r.order.includes(p.peer) && !gone(p.peer) && r.order.length < capOf(r.mode)) {
                r.order = [...r.order, p.peer];
                changed = true;
            }
        if (!r.live) {
            const n = capOf(r.mode);
            for (let i = n; i < 8; i++)
                if (r.slots[i]) {
                    r.slots[i] = null;
                    changed = true;
                }
            for (const id of r.order) {
                const at = r.slots.indexOf(id);
                if (at < 0) {
                    const f = [0, 1, 2, 3, 4, 5, 6, 7].find(i => i < n && !r.slots[i]);
                    if (f != null) {
                        r.slots[f] = id;
                        changed = true;
                    }
                }
            }
            if (net.fillBots) {
                const n = capOf(r.mode);
                for (let i = 0; i < n; i++)
                    if (!r.slots[i]) {
                        r.slots[i] = botId(i);
                        changed = true;
                    }
                if (r.slots.slice(0, n).every(Boolean)) hostStart();
            } else {
                const present = r.order.filter(id => id === net.me || (net.seen[id] && now - net.seen[id] < 2500));
                if (present.length !== net.lobbyN) {
                    net.lobbyN = present.length;
                    net.lobbyAt = now;
                }
                const waited = net.lobbyAt ? now - net.lobbyAt : 0;
                net.lobbyLeft = present.length >= TUNE.lobbyMin ? Math.max(0, TUNE.lobbyWait - waited / 1000) : 0;
                if (present.length >= n) {
                    if (r.mode === 4) fillTeamBots(r, n);
                    hostStart();
                } else if (present.length >= TUNE.lobbyMin && waited >= TUNE.lobbyWait * 1000) {
                    if (r.mode === 4) fillTeamBots(r, n);
                    hostStart();
                }
                if (net.random) mmAnnounceRoom();
            }
        }
        if (r.live && !Object.keys(net.lost).length) {
            const present = id => id === net.me || isBotId(id) || (net.seen[id] && now - net.seen[id] < 6000);
            let fo = null;
            if (r.mode === 3) {
                const rem = r.slots.filter(id => id && present(id));
                if (rem.length <= 1) fo = rem.length === 1 ? r.slots.indexOf(rem[0]) : -1;
            } else {
                const sideA = r.slots.some((s2, i) => [0, 2].includes(i) && s2 && present(s2));
                const sideB = r.slots.some((s2, i) => [1, 3].includes(i) && s2 && present(s2));
                if (!sideA && !sideB) fo = 'draw';
                else if (!sideA || !sideB) fo = (sideB ? 1 : 0) === net.side ? 'blue' : 'red';
            }
            if (fo !== null) endForfeit(fo);
        }
        if (changed && net.live) syncMatch();
        if (changed) pushRoster();
    }, 400);
}
