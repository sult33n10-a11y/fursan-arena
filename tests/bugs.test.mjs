// Regression tests for bugs B1–B10 (specification section 3.1).
import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, openPlayer, goOnline, createRoom, joinRoom, room, startMatch, kill, closeAll, sleep } from './harness.mjs';

let srv;
test.before(async () => { srv = await startServer(); });
test.after(() => srv.close());

async function solo(fn, opts) { const p = await openPlayer(srv, opts); try { await fn(p); } finally { await p.close(); } }
async function duel(p) {
    await p.click('#select-1v1'); await p.until('phase === "fight"', 60000);
    await p.t('fighters[1].set("stun", 600)'); // the bot must not interrupt
}
// records the longest windup and whether the strike ever became heavy
async function strikeWith(p, down, up, holdMs) {
    await p.t('(() => { player.holding = null; player.attack = null; player.queued = null; player.stam = 100; player.set("idle", 0); window.__rec = { dur: 0, charged: false }; clearInterval(window.__iv); window.__iv = setInterval(() => { if (player.st === "windup") window.__rec.dur = Math.max(window.__rec.dur, player.dur); if (player.charged) window.__rec.charged = true; }, 10); })()');
    await down(); await sleep(holdMs); await up(); await sleep(1600);
    return p.page.evaluate(() => window.__rec);
}

test('B1: a 50 ms tap on the side strike is never heavy; holding 700 ms is', { timeout: 120000 }, () => solo(async p => {
    await duel(p);
    const box = await p.page.locator('#btn-side-slash').boundingBox();
    const inputs = {
        button: [async () => { await p.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await p.page.mouse.down(); }, () => p.page.mouse.up()],
        mouse: [async () => { await p.page.mouse.move(333, 150); await p.page.mouse.down(); }, () => p.page.mouse.up()]
    };
    for (const k of ['KeyE', 'KeyR', 'Digit2', 'Digit3']) inputs[k] = [() => p.page.keyboard.down(k), () => p.page.keyboard.up(k)];
    const seen = {};
    for (const [name, [down, up]] of Object.entries(inputs)) seen[name] = await strikeWith(p, down, up, 50);
    console.log('  B1 taps:', JSON.stringify(seen));
    for (const [name, r] of Object.entries(seen)) { assert.equal(r.charged, false, name + ' tap became heavy'); assert.ok(r.dur > 0.28 && r.dur < 0.4, name + ' windup ' + r.dur); }
    const held = await strikeWith(p, inputs.button[0], inputs.button[1], 700);
    assert.equal(held.charged, true, 'holding must charge');
}));

test('B2: slots are compacted for 3 to 6 players, whoever leaves', { timeout: 60000 }, () => solo(async p => {
    for (let n = 3; n <= 6; n++) for (const gone of [0, Math.floor(n / 2), n - 1]) {
        const slots = Array.from({ length: 6 }, (_, i) => i < n && i !== gone ? 'p' + i : null);
        const out = await p.t(`compactSlots(${JSON.stringify(slots)})`);
        assert.deepEqual(out, [...slots.filter(Boolean), ...Array(8 - (n - 1)).fill(null)], `n=${n} gone=${gone}`);
    }
}));

for (const [label, leaver] of [['first', 0], ['middle', 1], ['last', 2]]) {
    test(`B2: free-for-all, the ${label} of three leaves and the match still starts`, { timeout: 150000 }, async () => {
        const ps = await room(srv, 3, 3);
        try {
            await ps[leaver].click('#net-leave');
            const rest = ps.filter((_, i) => i !== leaver);
            await rest[0].until('net.roster.order.length === 2', 20000);
            const hostFlags = await Promise.all(rest.map(p => p.t('net.host')));
            const host = rest[hostFlags.indexOf(true)]; assert.ok(host, 'a host remains');
            await host.click('#net-start');
            for (const p of rest) await p.until('net.live && phase === "fight"', 60000);
            await sleep(2500);
            const views = await Promise.all(rest.map(p => p.t('({ phase, slots: net.roster.slots.join(), me: net.slot, alive: fighters.map(f => f.alive), names: fighters.map(f => f.name) })')));
            for (const v of views) { assert.equal(v.phase, 'fight', JSON.stringify(views)); assert.deepEqual(v.alive, [true, true]); assert.ok(!v.names.includes('منسحب')); }
            assert.equal(views[0].slots, views[1].slots);
            assert.deepEqual(views.map(v => v.me).sort(), [0, 1]);
        } finally { await closeAll(ps); }
    });
}

test('B3: after a finished match the new host can start within 10 s', { timeout: 200000 }, async () => {
    const ps = await room(srv, 3, 2);
    try {
        const [a, b] = ps;
        await startMatch(ps);
        await kill(b); await a.until('phase === "over"'); await b.until('phase === "over"');
        await b.click('#btn-rematch');              // guest returns to the room
        await sleep(1000);
        await a.click('#btn-back-menu');            // host leaves from the result screen
        await b.until('net.host && !net.roster.live', 10000);
        const c = await openPlayer(srv); ps.push(c);
        await joinRoom(c, await b.t('net.code'));
        await b.until('net.roster.order.length === 2 && !document.getElementById("net-start").disabled', 10000);
        await b.click('#net-start'); await c.until('net.live', 20000);
    } finally { await closeAll(ps); }
});

test('B3: the host dropping during combat does not end a three-player match', { timeout: 200000 }, async () => {
    const ps = await room(srv, 3, 3);
    try {
        await startMatch(ps);
        await ps[0].close();
        await sleep(10000);
        for (const p of ps.slice(1)) assert.equal(await p.t('phase'), 'fight');
        assert.equal((await Promise.all(ps.slice(1).map(p => p.t('net.host && net.roster.live')))).filter(Boolean).length, 1);
    } finally { await closeAll(ps); }
});

test('B4: with all channels open the broker gets fewer than 5 messages per second', { timeout: 150000 }, async () => {
    const ps = await room(srv, 1, 2);
    try {
        await startMatch(ps);
        for (const p of ps) assert.ok(await p.t('[...voice.pcs.keys()].length === 1 && [...voice.pcs.keys()].every(id => dc.open(id))'), 'data channel open');
        await sleep(3000);
        const from = Date.now(); await sleep(8000);
        const rate = srv.published.filter(m => m.t >= from).length / ((Date.now() - from) / 1000);
        console.log('  B4 broker messages per second (2 players):', rate.toFixed(1));
        assert.ok(rate < 5, 'rate ' + rate.toFixed(1));
        // the timer and hits still travel over the data channel
        const t0 = await ps[1].t('timer'); await sleep(2000); assert.ok(await ps[1].t('timer') < t0);
    } finally { await closeAll(ps); }
});

test('B5: a 2v2 draw says «تعادل» with a neutral icon', { timeout: 60000 }, () => solo(async p => {
    await p.t('(() => { launch(2); net.win = "draw"; net.forfeit = false; finishMatch(); })()');
    assert.equal(await p.page.textContent('#result-title'), 'تعادل');
    assert.equal(await p.page.textContent('#result-icon'), '⚔️');
}));

test('B5: free-for-all time out with a tie is a draw for the tied, a loss for the rest', { timeout: 200000 }, async () => {
    const ps = await room(srv, 3, 3);
    try {
        await startMatch(ps);
        await ps[2].t('player.hp = 40'); await sleep(1500);
        await ps[0].t('timer = 0.3');
        for (const p of ps) await p.until('phase === "over"', 20000);
        const titles = await Promise.all(ps.map(p => p.page.textContent('#result-title')));
        assert.deepEqual(titles, ['تعادل', 'تعادل', 'هزيمة']);
    } finally { await closeAll(ps); }
});

test('B6: the danger arrow appears in free-for-all', { timeout: 60000 }, () => solo(async p => {
    await p.t('launch(3)'); await p.until('phase === "fight"', 60000);
    const shown = await p.t('(() => { const [f, g] = fighters.filter(x => x !== player); player.target = g; f.target = player; f.pos.copy(player.pos); f.pos.x += 1.5; f.st = "windup"; updateMarkers(); return !document.getElementById("threat-indicator").classList.contains("hidden"); })()');
    assert.equal(shown, true);
}));

test('B7: nothing is left over after leaving a match', { timeout: 90000 }, () => solo(async p => {
    await duel(p);
    await p.t('(() => { popup("x", "#fff", player); banner("a", "b"); })()');
    await p.click('#menu-btn'); await p.click('#btn-quit-match'); await p.click('#quit-yes');
    const left = await p.page.evaluate(() => ({
        visible: ['btn-resume', 'btn-quit-match', 'lock-reticle', 'threat-indicator'].filter(id => !document.getElementById(id).classList.contains('hidden')),
        popups: document.querySelectorAll('.combat-popup').length,
        banner: document.getElementById('banner').classList.contains('show') ? document.querySelector('#banner strong').textContent : ''
    }));
    assert.deepEqual(left, { visible: [], popups: 0, banner: '' });
}));

test('B8: free-for-all capacity is 6 in the room list and in its name', { timeout: 60000 }, () => solo(async p => {
    await goOnline(p); await p.click('[data-homemode="3"]');
    const text = await p.t('(() => { net.api = { peers: () => [{ presence: { open: { code: "1234", mode: 3, n: 6, name: "x" } } }] }; showOpenRooms(); return document.getElementById("net-rooms").textContent; })()');
    assert.match(text, /6\/6/);
    const label = await p.page.textContent('[data-homemode="3"]');
    assert.match(label, /حر للجميع \(حتى 6 فرسان\)/); assert.match(label, /آخر فارس واقف يفوز/);
}));

test('B9: forfeit title, text and icon agree for winner and loser', { timeout: 60000 }, () => solo(async p => {
    const read = (mode, win) => p.t(`(() => { launch(${mode}); net.slot = 0; net.forfeit = true; net.win = ${JSON.stringify(win)}; finishMatch(); return ['result-icon', 'result-title', 'result-subtitle'].map(i => document.getElementById(i).textContent); })()`);
    for (const [mode, win] of [[1, 'blue'], [2, 'blue'], [3, 0]]) { const r = await read(mode, win); assert.equal(r[0], '🏆'); assert.equal(r[1], 'انتصار!'); }
    for (const [mode, win] of [[1, 'red'], [2, 'red'], [3, 1]]) {
        const r = await read(mode, win); assert.equal(r[0], '💀'); assert.equal(r[1], 'هزيمة');
        assert.doesNotMatch(r[2], /انسحب خصمك/);
    }
}));

test('B10: a new room never takes a code that is in use', { timeout: 150000 }, async () => {
    const forced = () => { Math.random = (orig => () => window.__force > 0 ? (window.__force--, 0.5) : orig())(Math.random); };
    const a = await openPlayer(srv, { init: forced }), b = await openPlayer(srv, { init: forced });
    try {
        const open = async p => { await goOnline(p); await p.click('#net-code-btn'); await p.page.evaluate(() => { window.__force = 1; }); await p.click('#net-create'); await p.until('!!net.roster && net.roster.order.includes(net.me)', 30000); return p.t('net.code'); };
        const first = await open(a);
        await a.t('netTransport.openInfo = null'); // the worst case: the room is not listed
        const second = await open(b);
        await sleep(3000);
        assert.notEqual(second, first);
        assert.equal(await a.t('net.roster.order.length'), 1);
        assert.equal(await b.t('net.roster.order.length'), 1);
    } finally { await closeAll([a, b]); }
});
