// Weapon balance (specification 6.10): bot against bot in the real game code.
// node tests/balance/weapons.mjs [duels per pair]
import { startServer } from '../harness.mjs';
import { openSim } from '../sim.mjs';

const N = +process.argv[2] || 20;
const srv = await startServer();
let p = await openSim(srv);
let pairs = 0;
const duels = (a, b, n, seed) =>
    p.page.evaluate(
        ([a, b, n, seed]) =>
            window.__t(`(() => {
                difficulty = 'normal';
                let wins = 0;
                for (let s = 0; s < ${n}; s++) {
                    window.__seed(${seed} + s); clock = 0; swingCounter = 0; startDemo(); mode = 1; spawnTeams(1); resetRound();
                    const swap = s % 2, me = fighters[swap], foe = fighters[1 - swap];
                    me.setLoadout(${JSON.stringify(a)}); foe.setLoadout(${JSON.stringify(b)});
                    for (let i = 0; i < 60 * 90 && me.alive && foe.alive; i++) step(1 / 60);
                    wins += me.hp > foe.hp ? 1 : me.hp === foe.hp ? 0.5 : 0;
                }
                return wins / ${n};
            })()`),
        [a, b, n, seed]
    );
const weapons = [
    'longsword',
    'sword',
    'falchion',
    'shamshir',
    'mace',
    'khopesh',
    'rapier',
    'axe',
    'warpick',
    'spear',
    'javelin',
    'dagger',
    'flail',
    'glaive',
    'greatsword',
    'halberd',
    'zweihander',
    'maul'
];
const bare = w => ({ weapon: w, shield: 'none' });
const table = Object.fromEntries(weapons.map(w => [w, {}]));
for (let i = 0; i < weapons.length; i++)
    for (let j = i + 1; j < weapons.length; j++) {
        const r = await duels(bare(weapons[i]), bare(weapons[j]), N, 1000 * i + j);
        table[weapons[i]][weapons[j]] = Math.round(r * 100);
        table[weapons[j]][weapons[i]] = Math.round((1 - r) * 100);
        console.error(weapons[i], weapons[j], Math.round(r * 100));
        pairs++;
        // A long headless session eventually crashes the page. Reopen it and keep the table.
        if (pairs % 8 === 0) {
            await p.close();
            p = await openSim(srv);
        }
    }
for (const w of weapons) {
    const all = Object.values(table[w]);
    console.log(w, 'average', Math.round(all.reduce((x, y) => x + y, 0) / all.length), 'best', Math.max(...all), JSON.stringify(table[w]));
}
for (const w of ['sword', 'falchion', 'mace', 'dagger'])
    for (const shield of ['small', 'medium', 'large']) {
        console.log(w, shield, 'vs longsword', Math.round((await duels({ weapon: w, shield }, bare('longsword'), N * 2, 5000)) * 100));
        pairs++;
        if (pairs % 8 === 0) {
            await p.close();
            p = await openSim(srv);
        }
    }
if (p.errors.length) console.log(p.errors[0]);
await p.close();
srv.close();
