// Specification 4.5 (training) and 8.4 (gamepad).
import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, openPlayer, sleep } from './harness.mjs';
import { openSim } from './sim.mjs';

let srv;
test.before(async () => {
    srv = await startServer();
});
test.after(() => srv.close());

test('training is offered once to a new player and can be skipped', { timeout: 90000 }, async () => {
    const p = await openPlayer(srv, { storage: {} });
    try {
        assert.ok(await p.page.locator('#train-offer').isVisible());
        await p.click('#train-skip');
        await p.page.reload();
        await sleep(1500);
        assert.equal(await p.page.locator('#train-offer').isVisible(), false);
    } finally {
        await p.close();
    }
});

test('a player can finish every training step and cannot fall', { timeout: 200000 }, async () => {
    const p = await openSim(srv);
    try {
        const out = await p.t(`(() => {
            const log = [], e = () => fighters[1], me = () => player;
            const run = (s, each) => { for (let i = 0; i < s * 60; i++) { each?.(); step(1 / 60); } };
            const face = () => { const m = me(), t = e(); t.pos.set(0, t.pos.y, -1); m.pos.set(0, m.pos.y, 1); m.yaw = Math.PI; t.yaw = 0; m.target = t; };
            const until = (cond, act, limit = 90) => { for (let i = 0; i < limit * 60 && !cond(); i++) { act?.(); step(1 / 60); } };
            const at = () => (training ? training.step : 11);
            const strike = type => { face(); me().stam = 100; me().strike(type); run(1.6, face); };
            startTraining(); run(3.2);
            face(); run(0.2); log.push(at());
            for (const t of ['right', 'overhead', 'thrust']) strike(t);
            log.push(at());
            face(); me().stam = 100; me().holding = 'overhead'; me().strike('overhead'); run(2, face); me().holding = null; log.push(at());
            // صد عادي ثم ثلاثة صدات مثالية
            const block = early => { let done = -1; return () => { face(); const t = e(); if (t.st === 'windup' && done !== t.swing && t.dur - t.t + ATTACK_DATA[t.attack].act * 0.4 <= early) { done = t.swing; me().endParry(); me().parryCd = 0; if (me().st !== 'windup') { me().set('idle', 0); me().stam = 100; if (t.attack === 'left' || t.attack === 'right') me().crouch(); else if (t.attack === 'overhead') me().dash(0, -1); else me().parry(); } } if (me().st === 'parry' && me().t > early + 0.25) me().endParry(); }; };
            until(() => (training.got.guard || 0) >= 1, block(0.6));
            until(() => at() !== 3, block(0.12)); log.push(at());
            const riposte = block(0.12);
            until(() => at() !== 4, () => { riposte(); if (me().riposte > 0) { me().stam = 100; me().strike('right'); } }); log.push(at());
            until(() => at() !== 5, () => { face(); if (me().st === 'idle') { me().stam = 100; me().strike('right'); me().strike('overhead'); } }, 20); log.push(at());
            until(() => at() !== 6, () => { face(); const t = e(); if (me().st === 'idle') me().parry(); if (me().st === 'parry' && t.st === 'windup' && t.dur - t.t < 0.25) { me().stam = 100; me().strike(t.attack); } if (me().st === 'parry' && me().t > 0.8) me().endParry(); }); log.push(at());
            const hpBefore = me().hp;
            until(() => (training.got.dodge || 0) >= 1, () => { face(); if (e().st === 'windup' && me().st === 'idle') { me().stam = 100; me().dash(1, 0); } });
            run(2.5); me().set('idle', 0); me().hp = 60; me().bandage(); until(() => me().st === 'idle', null, 8); log.push(at());
            const sig = { side: 'right', thrust: 'thrust', overhead: 'overhead' }[WEAPONS[me().loadout.weapon].signature] || 'right';
            until(() => at() !== 8, () => { if (me().st === 'idle') strike(sig); }, 12); log.push(at());
            me().stam = 20; run(0.2); me().stam = 80; run(0.2); log.push(at());
            me().hp = 28; me().surgeUsed = false; until(() => at() !== 10, () => { if (me().st === 'idle') strike('right'); }, 12); log.push(at());
            return [log, training === null, store.get('trained', ''), me().alive, hpBefore >= 30];
        })()`);
        assert.deepEqual(out, [[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], true, '1', true, true]);
        assert.deepEqual(p.errors, []);
    } finally {
        await p.close();
    }
});

const padInit = () => {
    const pad = { connected: true, axes: [0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false })) };
    window.__pad = pad;
    navigator.getGamepads = () => [pad];
};
test('gamepad: standard actions, on-screen symbols, remap and menus', { timeout: 150000 }, async () => {
    const p = await openPlayer(srv, { init: padInit });
    const tap = async i => {
        await p.page.evaluate(i => {
            __pad.buttons[i].pressed = true;
        }, i);
        await sleep(250);
        await p.page.evaluate(i => {
            __pad.buttons[i].pressed = false;
        }, i);
        await sleep(250);
    };
    try {
        await tap(13);
        await tap(0); // التنقل في القائمة: أول زر ثم تأكيد
        await p.until('!demo', 15000);
        await p.until('phase === "fight"', 60000);
        await p.t('fighters[1].set("stun", 600)');
        for (const [button, attack] of [
            [5, /right|left/],
            [7, /overhead/],
            [3, /thrust/]
        ]) {
            await p.t('player.reset(0, 4, Math.PI)');
            await tap(button);
            assert.match(await p.t('String(player.attack || player.queued)'), attack);
        }
        assert.equal(await p.page.textContent('#btn-side-slash .key-hint'), 'R1');
        await p.page.keyboard.press('KeyZ');
        assert.equal(await p.page.textContent('#btn-side-slash .key-hint'), 'E');
        await p.page.evaluate(() => {
            __pad.axes = [0, -1];
        });
        await sleep(300);
        assert.ok(await p.t('moveVector().some(v => Math.abs(v) > 0.5)'));
        await p.page.evaluate(() => {
            __pad.axes = [0, 0];
        });
        await tap(9);
        assert.ok(await p.page.locator('#start-overlay').isVisible());
        await tap(9);
        assert.equal(await p.page.locator('#start-overlay').isVisible(), false);
        await p.click('#menu-btn');
        await p.click('#btn-menu-settings');
        await p.click('#pad-map [data-action="thrust"]');
        await tap(2);
        assert.equal(await p.page.textContent('#pad-map [data-action="thrust"]'), 'طعن: X');
        assert.deepEqual(p.errors, []);
    } finally {
        await p.close();
    }
});
