import { ServerRoom } from './server/room.js';
import { account, connect, enabled, ensureAccount, on, sendServer } from './server/client.js';
import { flush } from './profile.js';
import { setSelfId } from './transport.js';
import { showRecovery } from '../ui/account.js';
import { voice, voiceRoute } from '../audio/voice.js';
import { G } from '../core/shared.js';
import { $, store } from '../core/storage.js';
import { abandonMatch, hideResult, startDemo } from '../match/match.js';
import { capOf } from '../match/state.js';
import { cleanName, net, netFail, netMsg, num, send } from './common.js';
import { utf8 } from './mqtt.js';
import { onRoomPeers } from './room.js';
import { ping } from './rtc.js';
import { SELF_ID, netTransport } from './transport.js';
import { showNet } from '../ui/online.js';

export let mm, entering, newCode;

export async function openOnline() {
    $('start-overlay').classList.add('hidden');
    $('online').classList.remove('hidden');
    $('net-name').value = net.name;
    showNet();
    if (net.api) return;
    netMsg('جارٍ الاتصال...');
    if (enabled()) return connectServer();
    try {
        await Promise.race([netTransport.connect(), new Promise((_, rj) => setTimeout(() => rj(new Error('timeout')), 22000))]);
    } catch (e) {
        return netFail(e);
    }
    net.api = netTransport.api();
    netMsg('');
    showNet();
    net.api.onPeers(showOpenRooms, netFail);
}
// وضع السيرفر: الحساب يُنشأ عند أول اتصال، والغرف برمز من السيرفر بلا قائمة عامة
export async function connectServer() {
    try {
        saveName();
        const recovery = await ensureAccount(net.name);
        await connect();
        setSelfId(account.id);
        flush();
        if (recovery) showRecovery(recovery);
    } catch (e) {
        net.api = null;
        return netMsg(e.message || 'الأونلاين غير متاح الآن');
    }
    net.server = true;
    net.api = { peers: () => [], onPeers: () => {}, presence: () => Promise.resolve() };
    netMsg('');
    showNet();
    showOpenRooms();
}
export function showOpenRooms() {
    if (!net.api) return;
    const box = $('net-rooms');
    const now = performance.now();
    const list = net.api
        .peers()
        .map(p => p.presence.open)
        .filter(o => o && /^\d{4}$/.test(o.code) && o.code !== net.code && o.mode === net.homeMode && now - (o.t || now) < 6000);
    box.replaceChildren(
        ...list.slice(0, 8).map(o => {
            const cap = capOf(o.mode),
                n = Math.round(num(o.n, 1, cap, 1));
            const b = document.createElement('button');
            b.textContent = `غرفة ${cleanName(o.name) || 'فارس'} · ${n}/${cap}${o.live ? ' · تلعب الآن' : ''}`;
            b.disabled = n >= cap || o.live;
            b.addEventListener('click', () => enterRoom(o.code, false));
            return b;
        })
    );
    $('net-none').classList.toggle('hidden', list.length > 0);
}
export function saveName() {
    net.name = cleanName($('net-name').value) || 'فارس';
    $('net-name').value = net.name;
    store.set('name', net.name);
}
export function mmAnnounce() {
    if (!mm.active || !netTransport.client || !netTransport.client.ok) return;
    netTransport.client.publish('cva1/mm/' + mm.mode + '/seek/' + SELF_ID, utf8(JSON.stringify({ peer: SELF_ID, name: net.name, t: mm.startT })));
}
export function mmAnnounceRoom() {
    if (!net.random || !net.host || !net.room || !net.roster || !netTransport.client || !netTransport.client.ok) return;
    const r = net.roster;
    if (r.live) return;
    netTransport.client.publish(
        'cva1/mm/' + r.mode + '/room/' + SELF_ID,
        utf8(JSON.stringify({ code: net.code, mode: r.mode, order: r.order.slice(0, capOf(r.mode)), live: false }))
    );
}
export function mmDraw() {
    if (!mm.active) return;
    const cap = capOf(mm.mode),
        n = Math.min(mm.peers.size + 1, cap);
    $('net-mm-count').textContent = `${n}/${cap}`;
    $('net-mm-msg').textContent = mm.mode === 3 && n >= 2 ? 'اكتمل حد البدء. تبدأ قريباً...' : 'جارٍ البحث عن لاعبين...';
    const offer = mm.mode === 2 && Date.now() - mm.startT >= 45000 && !mm.keepLooking;
    $('net-mm-bots').classList.toggle('hidden', !offer);
}
// After 45 s the leader may fill the empty 2v2 seats with bots instead of waiting.
export function fillBots() {
    if (net.server) return sendServer('queue.fillBots');
    if (!mm.active || mm.mode !== 2) return;
    const seekers = [...mm.peers.values(), { peer: SELF_ID, name: net.name, t: mm.startT }].sort((a, b) => a.t - b.t || (a.peer < b.peer ? -1 : 1));
    mm.active = false;
    clearInterval(mm.timer);
    mm.timer = 0;
    mm.room = newCode();
    net.fillBots = true;
    $('net-mm-area').classList.add('hidden');
    enterRoom(mm.room, true, { mode: 2, order: seekers.slice(0, 4).map(g => g.peer), random: true });
}
export function mmTick() {
    if (!mm.active || mm.room) return;
    const now = Date.now();
    for (const [id, p] of [...mm.peers]) if (now - p.seen > 3000) mm.peers.delete(id);
    const cap = capOf(mm.mode);
    const seekers = [...mm.peers.values(), { peer: SELF_ID, name: net.name, t: mm.startT }].sort((a, b) => a.t - b.t || (a.peer < b.peer ? -1 : 1));
    const group = seekers.slice(0, cap),
        host = group[0].peer;
    if (host !== SELF_ID) return;
    const settled = now - mm.startT >= 1000 || group.length >= cap;
    if (!settled) return;
    const need = mm.mode === 3 ? 2 : cap;
    if (group.length < need) return;
    mm.active = false;
    clearInterval(mm.timer);
    mm.timer = 0;
    mm.room = newCode();
    $('net-mm-area').classList.add('hidden');
    enterRoom(mm.room, true, { mode: mm.mode, order: group.map(g => g.peer), random: true });
}
export function mmStart(mode) {
    saveName();
    netMsg('');
    if (net.server) {
        mm.mode = mode;
        mm.active = false;
        $('net-code-area').classList.add('hidden');
        $('net-mm-area').classList.remove('hidden');
        $('net-mm-count').textContent = `1/${capOf(mode)}`;
        sendServer('queue.join', { mode });
        return;
    }
    mm.mode = mode;
    mm.active = true;
    mm.peers = new Map();
    mm.startT = Date.now();
    mm.room = null;
    netTransport.client.subscribe('cva1/mm/' + mode + '/#').catch(() => {});
    mmAnnounce();
    $('net-code-area').classList.add('hidden');
    $('net-mm-area').classList.remove('hidden');
    mmDraw();
    clearInterval(mm.timer);
    mm.timer = setInterval(() => {
        mmAnnounce();
        mmTick();
        mmDraw();
    }, 500);
}
export function mmStop() {
    if (net.server) {
        sendServer('queue.leave');
        $('net-mm-area').classList.add('hidden');
        return;
    }
    mm.active = false;
    clearInterval(mm.timer);
    mm.timer = 0;
    mm.peers = new Map();
    mm.room = null;
    if (netTransport.client && netTransport.client.ok) netTransport.client.publish('cva1/mm/' + mm.mode + '/seek/' + SELF_ID, new Uint8Array(0));
    $('net-mm-area').classList.add('hidden');
}
export function retryCode() {
    const opts = { mode: net.homeMode, random: net.random, order: net.preOrder };
    const room = net.room;
    leaveRoom(true, true);
    Promise.resolve(room?.leave?.())
        .catch(() => {})
        .then(() => enterRoom(newCode(), true, opts));
}
export async function enterRoom(code, create, opts) {
    if (entering || !net.api) return;
    entering = true;
    saveName();
    netMsg(create ? 'جارٍ إنشاء الغرفة...' : 'جارٍ الدخول...');
    try {
        const o = opts || {};
        const room = net.server
            ? await new ServerRoom(account.id).enter(create && !o.random, o.mode || net.homeMode, code)
            : await netTransport.join('arena-' + code);
        if (net.server) code = room.code;
        Object.assign(net, {
            room,
            code,
            roster: null,
            me: '',
            seen: {},
            evOut: [],
            evIn: {},
            haOut: [],
            haIn: {},
            live: false,
            slot: -1,
            match: 0,
            want: null,
            joinedAt: performance.now(),
            creating: create,
            random: !!o.random,
            preOrder: o.order && o.order.length ? o.order.slice() : []
        });
        if (o.mode) net.homeMode = o.mode;
        send({ name: net.name, creating: !!create, roster: null, g: null, k: null, ev: null, want: null });
        net.unsub = [
            room.onPeers(onRoomPeers, e => {
                netFail(e);
                leaveRoom(true);
            }),
            room.onVoice(voiceRoute)
        ];
    } catch (e) {
        netFail(e);
    }
    entering = false;
}
export function leaveRoom(keepMsg, keepRecord) {
    const room = net.room;
    if (!room) return;
    net.unsub.forEach(f => f());
    const was = net.live;
    if (was && G.phase !== 'over') abandonMatch('quit');
    if (was) {
        voice.stop();
        try {
            send({ bye: 1 });
            room.publish();
        } catch (e) {}
    }
    ping.stop();
    const lc = net.code;
    if (net.random && netTransport.client && netTransport.client.ok)
        netTransport.client.publish('cva1/mm/' + (net.roster ? net.roster.mode : net.homeMode) + '/room/' + SELF_ID, new Uint8Array(0));
    net.room = null;
    net.roster = null;
    room.leave().catch(() => {});
    if (!net.random && !keepRecord) netTransport.clearOpen(lc); // عند تصادم الرمز لا نمسح إعلان غرفة غيرنا
    net.random = false;
    net.ffaCd = 0;
    net.live = false;
    if (!keepMsg) netMsg('');
    if (was) {
        hideResult();
        startDemo();
        $('start-overlay').classList.add('hidden');
        $('online').classList.remove('hidden');
    }
    showNet();
}

export function setup1() {
    // أحداث المطابقة من السيرفر
    on('queue', d => {
        $('net-mm-count').textContent = `${Math.min(d.have, d.cap)}/${d.cap}`;
        $('net-mm-bots').classList.toggle('hidden', !d.offerBots);
    });
    on('match.found', d => {
        $('net-mm-area').classList.add('hidden');
        if (net.room) leaveRoom(true);
        $('start-overlay').classList.add('hidden');
        $('online').classList.remove('hidden');
        net.homeMode = d.mode;
        net.fillBots = !!d.bots;
        enterRoom(d.code, d.host === account.id, { mode: d.mode, order: d.order, random: true });
    });
    // ---------- مطابقة اللاعبين العشوائيين (بنقرة واحدة بدون رمز) ----------
    mm = { mode: 0, active: false, peers: new Map(), startT: 0, room: null, timer: 0 };

    entering = false;
    // رمز غير مستخدم في قائمة الغرف المعلنة؛ الغرف غير المعلنة تُكتشف بعد الدخول (retryCode)
    newCode = () => {
        let c;
        do c = String(1000 + Math.floor(Math.random() * 9000));
        while (netTransport.openRooms.has(c));
        return c;
    };
}
