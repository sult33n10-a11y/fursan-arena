import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, openPlayer } from './harness.mjs';
import { openSim } from './sim.mjs';

test('a full tournament reaches the title', { timeout: 120000 }, async () => {
    const srv = await startServer();
    const p = await openPlayer(srv, { width: 800, height: 360 });
    try {
        await p.click('#btn-tourney');
        for (let round = 0; round < 3; round++) {
            await p.page.waitForSelector('#tourney:not(.hidden)');
            await p.click('#tourney-go');
            await p.until('phase === "fight"', 60000);
            for (let win = 0; win < 2; win++) {
                await p.t('(() => { const foe = fighters.find(f => f !== player); foe.hp = 0; foe.die(player); for (let i = 0; i < 400; i++) step(1/60); })()');
                if (win === 0) await p.until('phase === "fight" || phase === "intro"', 20000);
            }
            if (round < 2) await p.page.waitForSelector('#tourney:not(.hidden)', { timeout: 20000 });
        }
        const titles = await p.t('JSON.parse(localStorage.getItem("arena-profile") || "{}").titles || 0');
        assert.ok(titles >= 1, 'title recorded');
        assert.deepEqual(p.errors, []);
    } finally {
        await p.close();
        srv.close();
    }
});

test('maps do not change walking, knockdowns, or health', { timeout: 120000 }, async () => {
    const srv = await startServer();
    const p = await openSim(srv);
    try {
        await p.t(`window.__run = s => { for (let i = 0; i < Math.round(s * 60); i++) step(1 / 60); }`);
        const walk = map =>
            p.t(
                `(() => { launch(1); loadMap('${map}'); __run(3.2); player.setLoadout({ weapon: 'dagger', shield: 'none' }); player.vel.set(0, 0, 0); player.pos.set(0, 0, 0); player.yaw = 0; const z0 = player.pos.z; for (let i = 0; i < 30; i++) { player.moveX = 0; player.moveZ = 1; player.move(1 / 60); } return Math.abs(player.pos.z - z0); })()`
            );
        const arena = await walk('arena');
        const desert = await walk('desert');
        assert.ok(Math.abs(arena - desert) < 0.05, `arena ${arena} desert ${desert}`);
        const forest = await p.t(
            `(() => { launch(1); loadMap('forest'); __run(3.2); player.setLoadout({ weapon: 'dagger', shield: 'none' }); player.pos.set(2.4, 0, 1.6); player.dashX = 0; player.dashZ = 0; player.set('dash', 0.4); __run(0.05); return player.st; })()`
        );
        assert.equal(forest, 'dash');
        const heat = await p.t(`(() => { launch(1); loadMap('volcano'); __run(3.2); player.hp = 40; __run(2); return player.hp; })()`);
        assert.equal(heat, 40);
        assert.deepEqual(p.errors, []);
    } finally {
        await p.close();
        srv.close();
    }
});
