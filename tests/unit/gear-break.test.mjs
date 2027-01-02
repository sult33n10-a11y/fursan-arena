import test from 'node:test';
import assert from 'node:assert/strict';
import { strongHit } from '../../src/combat/gear.js';
import { TUNE } from '../../src/data/tune.js';
import { guardOf } from '../../src/data/weapons.js';

test('strong hits are signature strikes, heavy weapon heavies, and low-HP strikes', () => {
    assert.equal(TUNE.gearBreak.shieldHits, 2);
    assert.equal(TUNE.gearBreak.helmetHits, 2);
    assert.equal(strongHit({ loadout: { weapon: 'spear' }, surge: false }, 'thrust', false), true);
    assert.equal(strongHit({ loadout: { weapon: 'spear' }, surge: false }, 'right', false), false);
    assert.equal(strongHit({ loadout: { weapon: 'maul' }, surge: false }, 'right', true), true);
    assert.equal(strongHit({ loadout: { weapon: 'sword' }, surge: false }, 'thrust', true), true);
    assert.equal(strongHit({ loadout: { weapon: 'sword' }, surge: true }, 'thrust', false), true);
});

test('a broken shield falls back to the no-shield guard', () => {
    const whole = guardOf({ weapon: 'sword', shield: 'large' });
    const broken = guardOf({ weapon: 'sword', shield: 'large' }, true);
    const bare = guardOf({ weapon: 'sword', shield: 'none' });
    assert.equal(broken.block, bare.block);
    assert.ok(whole.block > broken.block);
});
