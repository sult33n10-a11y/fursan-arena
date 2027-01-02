import test from 'node:test';
import assert from 'node:assert/strict';
import { TUNE } from '../../src/data/tune.js';
import { WEAPONS, strikeStats } from '../../src/data/weapons.js';

test('every weapon has a faster cheaper light strike and a slower harder heavy strike', () => {
    assert.ok(TUNE.strike.hold >= 0.25 && TUNE.strike.hold <= 0.35);
    for (const id of Object.keys(WEAPONS)) {
        const light = strikeStats({ weapon: id }, 'right', false);
        const heavy = strikeStats({ weapon: id }, 'right', true);
        assert.ok(light.wind < heavy.wind, id + ' wind');
        assert.ok(light.dmg < heavy.dmg, id + ' damage');
        assert.ok(light.stam < heavy.stam, id + ' stamina');
    }
});
