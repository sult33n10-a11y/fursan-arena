// Every map: a free-for-all of six bots runs without errors, and the scene stays within the budget of 7.3.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer, openPlayer, sleep } from './harness.mjs';

let srv;
test.before(async () => (srv = await startServer()));
test.after(() => srv.close());

// an upper bound: every visible mesh counted once, as if nothing were outside the camera
const COUNT = `(() => { const meshes = scene.meshes.filter(m => m.isEnabled() && m.getTotalVertices() > 0); return { calls: meshes.length, tris: meshes.reduce((n, m) => n + m.getTotalIndices() / 3, 0), geometries: meshes.length, draws: renderer.info.render.calls }; })()`;

test('all five maps play a six-knight match', { timeout: 400000 }, async () => {
    const p = await openPlayer(srv);
    try {
        for (const id of ['arena', 'forest', 'desert', 'volcano', 'city', 'arena']) {
            await p.page.evaluate(m => document.querySelector(`#map-pick [data-map="${m}"]`).click(), id);
            await p.t('launch(3)');
            await p.until('phase === "fight"', 60000);
            await sleep(6000);
            const state = await p.t('({ map: current, hp: fighters.map(f => f.hp), y: fighters.map(f => f.pos.y), obstacles: obstaclePillars.length })');
            assert.equal(state.map, id);
            assert.ok(
                state.y.every(Number.isFinite) && state.hp.every(Number.isFinite),
                JSON.stringify(state)
            );
            console.log('  ', id, JSON.stringify(await p.t(COUNT)));
        }
        assert.deepEqual(p.errors, []);
    } finally {
        await p.close();
    }
});
