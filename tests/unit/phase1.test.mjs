import test from 'node:test';
import assert from 'node:assert/strict';
import { TUNE } from '../../src/data/tune.js';
import { blockDrainPerSecond, blockDrainThisStep, mayRegen, strikeReact } from '../../src/combat/rules.js';

test('a short block drains nothing, and a larger shield then drains faster', () => {
    for (const shield of ['none', 'small', 'medium', 'large']) {
        assert.equal(blockDrainThisStep(shield, TUNE.blockGrace, 0.05), 0, shield);
        assert.equal(blockDrainThisStep(shield, TUNE.blockGrace - 0.01, 0.02), 0, shield);
    }
    const order = ['none', 'small', 'medium', 'large'];
    const rates = order.map(blockDrainPerSecond);
    assert.deepEqual(rates, [8, 14, 22, 32]);
    assert.ok(rates[0] < rates[1] && rates[1] < rates[2] && rates[2] < rates[3]);
    const over = order.map(s => blockDrainThisStep(s, 1.6, 1));
    assert.ok(over[0] < over[1] && over[1] < over[2] && over[2] < over[3], over.join(','));
    // the step that crosses the grace pays only the time after it
    const partial = blockDrainThisStep('large', 0.65, 0.1);
    assert.ok(Math.abs(partial - 32 * 0.05) < 1e-9, partial);
});

test('stamina does not regenerate while blocking, including past the grace period', () => {
    assert.equal(mayRegen({ st: 'parry', t: 0.2, regenWait: 0 }), false);
    assert.equal(mayRegen({ st: 'parry', t: TUNE.blockGrace + 0.4, regenWait: 0 }), false);
    assert.equal(mayRegen({ st: 'idle', t: 1, regenWait: 0 }), true);
    assert.equal(mayRegen({ st: 'idle', t: 1, regenWait: 0.4 }), false);
});

test('the body reacts differently to a side cut, an overhead, a thrust, and the two sides match', () => {
    assert.equal(strikeReact('left'), 'side');
    assert.equal(strikeReact('right'), 'side');
    assert.equal(strikeReact('overhead'), 'overhead');
    assert.equal(strikeReact('thrust'), 'thrust');
    assert.notEqual(strikeReact('overhead'), strikeReact('thrust'));
    assert.notEqual(strikeReact('left'), strikeReact('overhead'));
});
