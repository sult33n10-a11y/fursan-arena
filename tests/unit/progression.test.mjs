import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyProfile, applyMatch, buy, setLoadout, mastery } from '../../src/data/progression.js';

let n = 0;
const win = (o = {}) => ({ id: 'm' + ++n, result: 'win', mode: 1, difficulty: 'hard', online: false, duration: 60, rounds: 2, stats: {}, ...o });

test('promotion needs wins and the extra condition, one rank at a time', () => {
    const p = emptyProfile();
    for (let i = 0; i < 9; i++) applyMatch(p, win());
    assert.equal(p.rank, 1, 'training not finished');
    applyMatch(p, { id: 'train', result: 'training' });
    assert.equal(p.rank, 2);
    applyMatch(p, win({ stats: { perfect: 10 } }));
    assert.equal(p.rank, 3);
    assert.equal(p.gold, 9 * 40 + 100 + 40 + 150);
});
test('easy and normal wins stop counting, and a loss never lowers the rank', () => {
    const p = { ...emptyProfile(), rank: 3 };
    assert.equal(applyMatch(p, win({ difficulty: 'easy' })).counted, false);
    assert.equal(applyMatch(p, win({ difficulty: 'normal' })).counted, true);
    p.rank = 6;
    assert.equal(applyMatch(p, win({ difficulty: 'normal' })).counted, false);
    applyMatch(p, win({ result: 'loss' }));
    assert.equal(p.rank, 6);
});
test('daily limits, forfeits, repeats and forged results', () => {
    const p = emptyProfile(), date = Date.UTC(2027, 0, 1);
    for (let i = 0; i < 8; i++) applyMatch(p, win({ online: true, opponents: ['B'], date }));
    assert.equal(p.wins, 5, 'five per day against the same player');
    for (let i = 0; i < 40; i++) applyMatch(p, win({ date }));
    assert.equal(p.wins, 35, 'thirty single-player wins per day');
    assert.equal(applyMatch(p, win({ online: true, opponents: ['C'], forfeit: true, duration: 12 })).counted, false);
    const m = win({ online: true, opponents: ['D'] });
    assert.ok(applyMatch(p, m));
    assert.equal(applyMatch(p, m), null);
    assert.equal(applyMatch(p, win({ duration: 5 })), null, 'too short to be real');
    assert.ok(p.history.length <= 50);
});
test('only wins pay, a counted loss can take gold, and gold never goes below zero', () => {
    const p = emptyProfile();
    applyMatch(p, win({ online: true, opponents: ['A'] }));
    assert.equal(p.gold, 40);
    applyMatch(p, win({ result: 'loss', online: true, opponents: ['B'] }));
    assert.equal(p.gold, 32);
    applyMatch(p, win({ result: 'draw', online: true, opponents: ['C'] }));
    assert.equal(p.gold, 52);
    applyMatch(p, win({ result: 'loss', online: false, difficulty: 'hard' }));
    assert.equal(p.gold, 52, 'practice against bots takes no penalty');
    p.gold = 3;
    applyMatch(p, win({ result: 'loss', online: true, opponents: ['D'], quit: true, duration: 4 }));
    assert.equal(p.gold, 0);
    applyMatch(p, win({ result: 'win', mode: 3, online: true, field: 6, opponents: ['E'] }));
    assert.equal(p.gold, 200, 'FFA pays one win for each other fighter');
});
test('gold is spent once and locked items stay locked', () => {
    const p = { ...emptyProfile(), gold: 400 };
    assert.ok(buy(p, 'skin', 'arena'));
    assert.ok(!buy(p, 'skin', 'arena'));
    assert.equal(p.gold, 80);
    assert.ok(!buy(p, 'metal', 'goldm'));
    assert.equal(setLoadout(p, { weapon: 'greatsword' }), false);
    p.gold = 400;
    assert.ok(buy(p, 'weapon', 'greatsword'));
    assert.equal(setLoadout(p, { weapon: 'greatsword' }), true);
    assert.equal(p.loadout.weapon, 'greatsword');
    p.weaponWins.longsword = 30;
    assert.equal(mastery(p, 'longsword'), 3);
    p.weaponPerfect.longsword = 50;
    assert.equal(mastery(p, 'longsword'), 4);
});
