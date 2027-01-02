// Specification 4: switching, start countdown, clarity words and the camera, inside the real game.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, openPlayer, room, startMatch, closeAll, sleep } from './harness.mjs';
import { openSim } from './sim.mjs';

let srv;
test.before(async () => { srv = await startServer(); });
test.after(() => srv.close());

// A single-player fight driven step by step, with the bot held still.
async function fight(fn, opts) {
    const p = await openSim(srv, opts);
    try {
        await p.t(`window.__run = s => { for (let i = 0; i < Math.round(s * 60); i++) { fighters[1].set('stun', 9); step(1 / 60); } }; launch(1); __run(3.2)`);
        await fn(p);
        assert.deepEqual(p.errors, []);
    } finally { await p.close(); }
}

test('3-2-1 then fight', { timeout: 90000 }, async () => {
    const p = await openSim(srv);
    try {
        const seen = await p.t(`(() => { launch(1); const out = []; for (let i = 0; i < 200; i++) { step(1 / 60); const s = $('banner').firstElementChild.textContent; if (out.at(-1) !== s) out.push(s); } return [out, phase]; })()`);
        assert.deepEqual(seen, [['3', '2', '1', 'قاتل!'], 'fight']);
    } finally { await p.close(); }
});

test('all six switches happen once, keep the swing and cost 8 stamina', { timeout: 90000 }, () => fight(async p => {
    for (const [from, to] of [['right', 'overhead'], ['right', 'thrust'], ['overhead', 'left'], ['overhead', 'thrust'], ['thrust', 'right'], ['thrust', 'overhead']]) {
        const r = await p.t(`(() => { player.reset(0, 4, Math.PI); player.strike('${from}'); __run(0.1); const swing = player.swing, stam = player.stam; player.strike('${to}'); const out = [player.attack, player.st, player.swing === swing, Math.round(stam - player.stam), player.dur - player.t >= 0.299]; player.strike('${from}'); out.push(player.attack); __run(2); return out; })()`);
        assert.deepEqual(r, [to, 'windup', true, 8, true, to], `${from} to ${to}`);
    }
}));

test('a late press is queued as the next strike and a switched strike cannot be heavy', { timeout: 90000 }, () => fight(async p => {
    assert.deepEqual(await p.t(`(() => { player.strike('right'); __run(0.35); player.strike('thrust'); return [player.attack, player.queued]; })()`), ['right', 'thrust']);
    assert.equal(await p.t(`(() => { player.reset(0, 4, Math.PI); player.strike('right'); __run(0.05); player.strike('overhead'); player.holding = 'overhead'; __run(0.55); return player.charged; })()`), false);
}));

test('missed strikes are explained and no more than three words show at once', { timeout: 90000 }, () => fight(async p => {
    const words = () => p.page.evaluate(() => [...document.querySelectorAll('.combat-popup')].map(e => e.textContent));
    await p.t(`(() => { player.reset(0, 8, Math.PI); player.strike('thrust'); __run(1.2); })()`);
    assert.ok((await words()).includes('خارج المدى'));
    await p.t(`(() => { for (let i = 0; i < 9; i++) popup('x' + i, '#fff'); })()`);
    assert.equal((await words()).length, 3);
}));

test('low stamina dims the attack buttons; low health reddens the edges', { timeout: 90000 }, () => fight(async p => {
    await p.t(`(() => { player.stam = 2; player.regenWait = 9; player.hp = 10; __run(0.1); })()`);
    assert.equal(await p.page.locator('#btn-overhead.spent').count(), 1);
    assert.ok(+(await p.page.evaluate(() => document.getElementById('low-hp').style.opacity)) > 0.5);
}));

test('screen shake can be turned off and follows reduced motion by default', { timeout: 90000 }, async () => {
    const p = await openPlayer(srv, { init: () => { const m = window.matchMedia.bind(window); window.matchMedia = q => (/reduced-motion/.test(q) ? { matches: true } : m(q)); } });
    try {
        assert.equal(await p.page.textContent('#btn-shake'), 'اهتزاز الشاشة: مغلق');
        assert.equal(await p.t('(shake(1), shakeAmt)'), 0);
        await p.click('#btn-shake');
        assert.ok(await p.t('(shake(1), shakeAmt > 0.5)'));
    } finally { await p.close(); }
});

for (const [w, h] of [[390, 844], [360, 640], [844, 390]]) {
    test(`both fighters stay in the picture at ${w}x${h}`, { timeout: 90000 }, () => fight(async p => {
        for (const d of [1.5, 3, 5, 7]) for (const yaw of [0, 1.6, 3.1, 4.7]) {
            const r = await p.t(`(() => { const x = Math.sin(${yaw}) * ${d} / 2, z = Math.cos(${yaw}) * ${d} / 2; player.reset(-x, -z, ${yaw}); fighters[1].reset(x, z, ${yaw} + Math.PI); player.target = fighters[1]; camReady = false; camYaw = ${yaw}; updateCamera(0.016); camera.updateMatrixWorld(true); return [player, fighters[1]].map(f => { const v = f.pos.clone(); v.y += 1.1; v.project(camera); return [v.x, v.y, v.z]; }); })()`);
            for (const [x, y, z] of r) assert.ok(Math.abs(x) < 0.95 && Math.abs(y) < 0.95 && z < 1, JSON.stringify({ d, yaw, r }));
            assert.ok(Math.hypot((r[0][0] - r[1][0]) * w / 2, (r[0][1] - r[1][1]) * h / 2) > 30, 'hidden behind each other ' + JSON.stringify({ d, yaw, r }));
        }
    }, { width: w, height: h }));
}

test('the camera moves to the winner without a jump', { timeout: 90000 }, () => fight(async p => {
    const worst = await p.t(`(() => { let worst = 0, last = camera.position.clone(); const frame = () => { updateCamera(1 / 60); worst = Math.max(worst, camera.position.distanceTo(last)); last.copy(camera.position); }; shakeAmt = 0; player.die(null); for (let i = 0; i < 180; i++) frame(); phase = 'end'; for (let i = 0; i < 180; i++) frame(); return worst; })()`);
    assert.ok(worst < 0.6, String(worst));
}));

test('online: a switch reaches the other device and hits once', { timeout: 200000 }, async () => {
    for (const delay of [80, 200]) {
        const ps = await room(srv, 1, 2);
        try {
            await startMatch(ps);
            // تأخير اصطناعي على استقبال القنوات في الجهازين
            for (const p of ps) await p.t(`(() => { for (const k of ['applyKnight', 'netEvent']) void k; const push = latency.push; const open = dc.sendEv, pos = dc.sendPos; dc.sendEv = (...a) => setTimeout(() => open.apply(dc, a), ${delay}); dc.sendPos = (...a) => setTimeout(() => pos.apply(dc, a), ${delay}); })()`);
            await ps[0].t(`(() => { const f = fighters[0]; f.pos.set(0, f.pos.y, 1); f.yaw = Math.PI; })()`);
            await ps[1].t(`(() => { const f = fighters[1]; f.pos.set(0, f.pos.y, -1); f.yaw = 0; })()`);
            await sleep(800);
            const before = await ps[1].t('fighters[1].hp');
            await ps[0].t(`(() => { player.target = fighters[1]; player.strike('right'); setTimeout(() => player.strike('overhead'), 120); })()`);
            await ps[1].until(`fighters[0].attack === 'overhead'`, 5000);
            await sleep(1500);
            const after = await ps[1].t('fighters[1].hp');
            assert.ok(before - after >= 18 && before - after <= 45, `one overhead hit at ${delay} ms: ${before} -> ${after}`);
            assert.deepEqual(ps.flatMap(p => p.errors), []);
        } finally { await closeAll(ps); }
    }
});
