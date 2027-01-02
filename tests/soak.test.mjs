// Short soak: repeated matches and map loads must not throw or leave the page dead.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './harness.mjs';
import { openSim } from './sim.mjs';

let srv;
test.before(async () => {
    srv = await startServer();
});
test.after(() => srv.close());

test('repeated matches and map loads stay stable', { timeout: 180000 }, async () => {
    const p = await openSim(srv);
    try {
        const out = await p.t(`(() => {
            const maps = ['arena', 'forest', 'desert', 'volcano', 'city'];
            const samples = [];
            for (let i = 0; i < 24; i++) {
                window.__seed(40 + i);
                clock = 0;
                swingCounter = 0;
                if (typeof loadMap === 'function') loadMap(maps[i % maps.length]);
                launch(i % 5 === 0 ? 4 : i % 3 === 0 ? 3 : 1);
                for (let f = 0; f < 90; f++) step(1 / 60);
                samples.push(fighters.length);
            }
            return { samples, phase, errors: 0 };
        })()`);
        assert.equal(out.samples.length, 24);
        assert.ok(out.samples.every(n => n >= 2));
        assert.deepEqual(p.errors, []);
    } finally {
        await p.close();
    }
});
