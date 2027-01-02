import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanLookPacket } from '../../src/data/cosmetics.js';

test('an online look keeps a known map skin and drops a forged one', () => {
    const ok = cleanLookPacket(['spear', 'none', 'desert', 'ivory', 'brown', 'bronze', 11]);
    assert.equal(ok.skin, 'desert');
    assert.equal(ok.rank, 11);
    const bad = cleanLookPacket(['spear', 'none', 'not-a-skin', 'nope', 'brown', 'not-a-metal', 3]);
    assert.equal(bad.skin, 'guard');
    assert.equal(bad.cloth, null);
    assert.equal(bad.metal, null);
    assert.equal(cleanLookPacket(['longsword', 'small', 'general', null, null, 'steel', 4]).skin, 'general');
    assert.equal(cleanLookPacket(['longsword', 'small', 'desert', null, null, 'steel']).rank, 1);
    assert.equal(cleanLookPacket(['longsword', 'small', 'desert', null, null, 'steel']).knight, 'plate');
    assert.equal(cleanLookPacket(['spear', 'none', 'guard', null, null, 'steel', 2, 'black', 'gold']).knight, 'black');
    assert.equal(cleanLookPacket(['spear', 'none', 'guard', null, null, 'steel', 2, 'nope', 'nope']).plume, 'crimson');
    assert.equal(cleanLookPacket('nope'), null);
});
