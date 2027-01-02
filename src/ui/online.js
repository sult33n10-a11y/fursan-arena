import { $ } from '../core/storage.js';
import { capOf } from '../match/state.js';
import { net, netMsg, peerName } from '../net/common.js';
import { enterRoom, fillBots, leaveRoom, mm, mmStart, mmStop, newCode, openOnline, saveName, showOpenRooms } from '../net/lobby.js';
import { hostStart } from '../net/sync.js';

export let netView;

export function showNet() {
    const r = net.roster,
        inRoom = !!net.room,
        ready = inRoom && r && r.order.includes(net.me);
    $('net-home').classList.toggle('hidden', inRoom);
    $('net-room').classList.toggle('hidden', !ready);
    $('net-create').disabled = $('net-join').disabled = $('net-code-btn').disabled = $('net-random-btn').disabled = !net.api;
    $('net-title').textContent = ready ? 'غرفة ' + net.code : 'العب مع أصدقائك';
    if (!ready) return;
    const cap = capOf(r.mode),
        n = r.order.length;
    if (r.live) $('net-wait').textContent = 'المباراة جارية. ستدخل المباراة القادمة.';
    else if (net.lobbyLeft > 0) $('net-wait').textContent = `اللاعبون: ${n}/${cap} — تبدأ خلال ${Math.ceil(net.lobbyLeft)} ث`;
    else if (net.random) $('net-wait').textContent = `اللاعبون: ${n}/${cap}`;
    else $('net-wait').textContent = net.host ? 'اضغط ابدأ المباراة. بانتظار اللاعبين.' : `بانتظار ${peerName(r.h)} ليبدأ المباراة.`;
    const view = JSON.stringify([r, net.me, r.order.map(peerName)]);
    if (view === netView) return;
    netView = view;
    const ffa = r.mode === 3;
    const cell = i => {
        const id = r.slots[i],
            b = document.createElement('button');
        b.textContent = id ? peerName(id) + (id === net.me ? ' (أنت)' : '') : 'فارغ';
        b.className = id ? (id === net.me ? 'me' : 'taken') : 'free';
        b.disabled = true;
        return b;
    };
    $('net-ffa').classList.toggle('hidden', !ffa);
    document.querySelector('#net-room > .teams').classList.toggle('hidden', ffa);
    if (ffa) $('net-ffa-slots').replaceChildren(...[0, 1, 2, 3, 4, 5].map(cell));
    else if (r.mode === 4) {
        $('net-a').replaceChildren(...[0, 2, 4, 6].map(cell));
        $('net-b').replaceChildren(...[1, 3, 5, 7].map(cell));
    } else {
        $('net-a').replaceChildren(...[0, 2].filter(i => i < r.mode * 2).map(cell));
        $('net-b').replaceChildren(...[1, 3].filter(i => i < r.mode * 2).map(cell));
    }
    $('net-start').classList.toggle('hidden', !net.host);
    $('net-start').disabled = r.live || r.order.length < 2;
}

export function setup1() {
    // ---------- واجهة الغرفة ----------
    netView = '';
    $('btn-online').addEventListener('click', openOnline);
    $('net-create').addEventListener('click', () => enterRoom(newCode(), true, { mode: net.homeMode }));
    $('net-join').addEventListener('click', () => {
        const c = $('net-code')
            .value.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
            .replace(/\D/g, '');
        if (c.length !== 4) return netMsg('اكتب رمز الغرفة من 4 أرقام.');
        enterRoom(c, false);
    });
    $('net-leave').addEventListener('click', () => leaveRoom());
    $('net-start').addEventListener('click', hostStart);
    $('net-back').addEventListener('click', () => {
        mmStop();
        if (net.room) leaveRoom();
        $('online').classList.add('hidden');
        $('start-overlay').classList.remove('hidden');
    });
    document.querySelectorAll('[data-homemode]').forEach(b =>
        b.addEventListener('click', () => {
            net.homeMode = +b.dataset.homemode;
            document.querySelectorAll('[data-homemode]').forEach(x => x.setAttribute('aria-pressed', +x.dataset.homemode === net.homeMode));
            showOpenRooms();
        })
    );
    $('net-none-create').addEventListener('click', () => $('net-create').click());
    $('net-code-btn').addEventListener('click', () => {
        saveName();
        $('net-code-area').classList.remove('hidden');
        $('net-mm-area').classList.add('hidden');
        showOpenRooms();
    });
    $('net-random-btn').addEventListener('click', () => mmStart(net.homeMode));
    $('net-mm-cancel').addEventListener('click', () => {
        mmStop();
        showNet();
    });
    $('net-mm-fill').addEventListener('click', () => fillBots());
    $('net-mm-keep').addEventListener('click', () => {
        if (mm) mm.keepLooking = true;
        $('net-mm-bots').classList.add('hidden');
    });
}
