import test from 'node:test';
import assert from 'node:assert/strict';
import { WEAPONS, strikeStats, rawDamage, throughBlock, cleanLoadout } from '../../src/data/weapons.js';

// Range stays on the specification table. Signature strikes are stronger and a little faster.
const TABLE = {
    longsword: [
        [24, 32, 20],
        [2.5, 2.55, 2.95],
        [0.46, 0.54, 0.38]
    ],
    sword: [
        [21.54, 26.22, 17.79],
        [2.42, 2.47, 2.86],
        [0.414, 0.486, 0.342]
    ],
    falchion: [
        [22.75, 28.7, 17.82],
        [2.35, 2.4, 2.77],
        [0.423, 0.497, 0.35]
    ],
    axe: [
        [27.2, 34.0, 15.3],
        [2.48, 2.52, 2.92],
        [0.63, 0.73, 0.52]
    ],
    spear: [
        [22.58, 23.21, 29.01],
        [3.47, 3.54, 4.1],
        [0.469, 0.551, 0.387]
    ],
    mace: [
        [17.0, 20.7, 13.3],
        [2.23, 2.27, 2.63],
        [0.37, 0.43, 0.3]
    ],
    dagger: [
        [21.0, 21.0, 16.07],
        [2.1, 2.14, 2.48],
        [0.28, 0.32, 0.23]
    ],
    maul: [
        [26.7, 35.5, 13.3],
        [2.3, 2.35, 2.71],
        [0.607, 0.713, 0.502]
    ],
    greatsword: [
        [28.0, 39.0, 18.0],
        [2.78, 2.83, 3.27],
        [0.64, 0.76, 0.53]
    ],
    halberd: [
        [23.0, 27.65, 20.4],
        [3.17, 3.24, 3.75],
        [0.71, 0.83, 0.59]
    ]
};
test('weapon range and windup match the specification, and damage matches the weight table', () => {
    for (const [id, [dmg, range, wind]] of Object.entries(TABLE))
        ['right', 'overhead', 'thrust'].forEach((strike, i) => {
            const s = strikeStats({ weapon: id }, strike);
            const bare = WEAPONS[id].hands === 1 ? 0.96 : 1; // the table is before the no-shield speed bonus
            const family = strike === 'right' ? 'side' : strike;
            const signed = WEAPONS[id].signature === family;
            assert.ok(Math.abs(s.dmg - dmg[i] * (signed ? 1.05 : 1)) <= 0.2, `${id} ${strike} damage ${s.dmg}`);
            assert.ok(Math.abs(s.range - range[i]) <= 0.011, `${id} ${strike} range ${s.range}`);
            assert.ok(Math.abs(s.wind / bare - wind[i] * (signed ? 0.94 : 1)) <= 0.02, `${id} ${strike} windup ${s.wind}`);
        });
});
test('the check example of 6.5: a charged longsword overhead through each guard', () => {
    const raw = rawDamage({ weapon: 'longsword' }, 'overhead', { power: 1.45 });
    assert.ok(Math.abs(raw - 46.4) < 1e-9);
    const through = (weapon, shield) => throughBlock(raw, { weapon, shield }, true);
    // a heavy parry leaks less as the guard gets better: none, then small, medium, large
    const leaked = [through('longsword'), through('sword', 'small'), through('sword', 'medium'), through('sword', 'large')];
    assert.ok(leaked[0] >= leaked[1] && leaked[1] >= leaked[2] && leaked[2] >= leaked[3], leaked.join());
    assert.ok(throughBlock(100, { weapon: 'longsword' }, true) > throughBlock(100, { weapon: 'sword', shield: 'large' }, true));
    assert.ok(leaked[3] <= 5, 'the large shield stays near the old 10% heavy pass');
});
test('a two-handed weapon cannot carry a shield', () => {
    assert.deepEqual(cleanLoadout({ weapon: 'axe', shield: 'large' }), { weapon: 'axe', shield: 'none' });
    assert.deepEqual(cleanLoadout({ weapon: 'x', shield: 'y' }), { weapon: 'sword', shield: 'none' });
    assert.equal(cleanLoadout({ weapon: 'zweihander', shield: 'tower' }).shield, 'none');
    assert.equal(cleanLoadout({ weapon: 'rapier', shield: 'buckler' }).shield, 'buckler');
});
