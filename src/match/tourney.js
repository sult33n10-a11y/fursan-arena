// Eight-knight single elimination. The player fights; the other bouts are decided at once.
import { fighters } from '../combat/knight.js';
import { G } from '../core/shared.js';
import { $, store } from '../core/storage.js';
import { WEAPONS } from '../data/weapons.js';
import { localProfile } from '../net/profile.js';
import { tourneyPrize } from '../data/progression.js';
import { crowdReact } from './crowd.js';
import { launch } from './match.js';

const NAMES = ['سالم', 'فهد', 'ناصر', 'راكان', 'بدر', 'ماجد', 'تركي'];
const ARMS = Object.keys(WEAPONS);
const ROUND = ['ربع النهائي', 'نصف النهائي', 'النهائي'];
const LEVEL = ['easy', 'normal', 'hard'];
const TOURNEY_NAME = 'بطولة الساحة';
const TITLE = 'بطل بطولة الساحة';
const NS = 'http://www.w3.org/2000/svg';

export function startTournament() {
    const arms = ARMS.slice();
    const knights = [{ name: store.get('name', '') || 'أنت', weapon: localProfile().loadout.weapon, you: true }];
    for (let i = 0; i < 7; i++) knights.push({ name: NAMES[i], weapon: arms[(i + 1) % arms.length], you: false });
    G.tourney = { knights, round: 0, alive: knights.map((_, i) => i), prize: 0, lineup: [], just: -1, name: TOURNEY_NAME };
    showBracket();
}

let lossTimer = 0;

function showBracket(opts = {}) {
    const t = G.tourney;
    if (!t) return;
    if (opts.go !== false) {
        resolveAi(t);
        t.lineup[t.round] = t.alive.slice();
    }
    const box = $('tourney');
    box.classList.remove('hidden');
    $('tourney-round').textContent = `${t.name} · ${ROUND[Math.min(t.round, 2)] || ROUND[2]}`;
    $('tourney-list').replaceChildren(drawBracket(t));
    $('tourney-go').classList.toggle('hidden', opts.go === false);
    $('start-overlay').classList.add('hidden');
    t.just = -1;
}

const pairs = ids => {
    const out = [];
    for (let i = 0; i < ids.length; i += 2) out.push([ids[i], ids[i + 1]]);
    return out;
};

function resolveAi(t) {
    const next = [];
    for (const [a, b] of pairs(t.alive)) {
        if (t.knights[a].you || t.knights[b].you) next.push(a, b);
        else next.push(Math.random() < 0.5 ? a : b);
    }
    // keep the player's pair in place; AI winners wait until the player's bout ends
    t.pending = next;
}

export function beginBout() {
    const t = G.tourney;
    if (!t) return;
    $('tourney').classList.add('hidden');
    const pair = pairs(t.alive).find(([a, b]) => t.knights[a].you || t.knights[b].you);
    const foe = t.knights[pair[0]].you ? pair[1] : pair[0];
    G.difficulty = LEVEL[t.round];
    G.tourneyFoe = t.knights[foe];
    store.set('map', 'arena');
    launch(1);
    const enemy = fighters.find(f => f !== G.player);
    if (enemy) {
        enemy.name = enemy.baseName = t.knights[foe].name;
        enemy.setLoadout({ weapon: t.knights[foe].weapon, shield: 'none' });
        enemy.name = t.knights[foe].name;
    }
    G.player.setLoadout(localProfile().loadout);
    fighters.forEach(f => {
        f.hp = 100;
        f.stam = 100;
    });
}

// Called when a 1v1 match ends. Returns true if the tournament handled the result.
export function tourneyOver(playerWon, draw) {
    const t = G.tourney;
    if (!t) return false;
    if (draw) {
        $('tourney').classList.remove('hidden');
        $('tourney-round').textContent = 'تعادل — إعادة المباراة';
        return true;
    }
    if (!playerWon) {
        const you = t.alive.find(i => t.knights[i].you);
        const winners = [];
        for (const [a, b] of pairs(t.alive)) {
            if (a === you || b === you) winners.push(a === you ? b : a);
            else winners.push(t.pending.includes(a) ? a : b);
        }
        const played = t.round;
        t.lineup[played] = t.alive.slice();
        t.just = played;
        t.alive = winners;
        t.lineup[played + 1] = winners.slice();
        t.round = played + 1;
        showBracket({ go: false });
        $('tourney-round').textContent = `${t.name} · ${ROUND[played]}`;
        if (lossTimer) clearTimeout(lossTimer);
        lossTimer = setTimeout(() => {
            lossTimer = 0;
            $('tourney').classList.add('hidden');
            const sheet = $('result-overlay');
            sheet.classList.remove('hidden');
            sheet.classList.add('flex', 'lost');
            const reward = $('result-reward');
            const purse = G.purse;
            if (reward)
                reward.textContent =
                    purse?.delta < 0 ? `خسارة الذهب: −${-purse.delta} ذهب. الرصيد ${purse.gold}. الذهب لا ينزل تحت الصفر.` : 'كل هزيمة تعلّم توقيت الرد.';
            G.tourney = null;
        }, 1600);
        return true;
    }
    const you = t.alive.find(i => t.knights[i].you);
    const winners = [];
    for (const [a, b] of pairs(t.alive)) {
        if (a === you || b === you) winners.push(you);
        else winners.push(t.pending.includes(a) ? a : b);
    }
    t.lineup[t.round] = t.alive.slice();
    t.just = t.round;
    t.alive = winners;
    t.round++;
    if (t.round >= 3) {
        const champ = t.knights.find(k => k.you);
        const prize = tourneyPrize(t.knights.length, 3);
        stampTitle(prize);
        t.prize = prize.bonus;
        crowdReact('title');
        G.tourney = null;
        showChamp(champ ? champ.name : 'أنت', prize);
        return true;
    }
    showBracket();
    return true;
}

function stampTitle(prize) {
    const p = localProfile();
    const last = p.history && p.history[0];
    if (last && last.result === 'win' && !last.title) last.title = TITLE;
    p.titles = (p.titles || 0) + 1;
    // Bout wins were paid as each match ended. The championship bonus is one win reward per knight in the field.
    p.gold = (p.gold || 0) + prize.bonus;
    p.lastTitle = TITLE;
    store.set('profile', JSON.stringify(p));
}

function showChamp(name, prize) {
    $('tourney').classList.add('hidden');
    $('tw-kicker').textContent = TOURNEY_NAME;
    $('tw-champ').textContent = name;
    $('tw-title').textContent = TITLE;
    const line = $('tw-prize');
    if (line)
        line.textContent = `انتصارات الجدول: ${prize.defeated} × ${prize.win} = ${prize.bouts} ذهب. مكافأة البطولة: ${prize.field} × ${prize.win} = ${prize.bonus} ذهب. المجموع ${prize.total} ذهب.`;
    $('tourney-win').classList.remove('hidden');
}

const svgEl = (name, attrs) => {
    const n = document.createElementNS(NS, name);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
    return n;
};
const BRACKET_H = 300;
const NAME_W = 168;
const yOf = (round, i) => {
    const band = BRACKET_H / (8 >> round);
    return band * i + band / 2;
};
function drawBracket(t) {
    const svg = svgEl('svg', { viewBox: '0 0 1000 300', role: 'img', 'aria-label': 'جدول البطولة' });
    const X = [8, 240, 472, 704];
    for (let r = 0; r < 3; r++) {
        const n = 8 >> r;
        for (let i = 0; i < n; i += 2) {
            const y1 = yOf(r, i),
                y2 = yOf(r, i + 1),
                ym = (y1 + y2) / 2,
                x0 = X[r] + NAME_W,
                x1 = X[r + 1],
                mid = (x0 + x1) / 2;
            svg.append(svgEl('line', { x1: x0, y1, x2: mid, y2: y1, stroke: '#d9a53a', 'stroke-width': 1.4 }));
            svg.append(svgEl('line', { x1: x0, y1: y2, x2: mid, y2, stroke: '#d9a53a', 'stroke-width': 1.4 }));
            svg.append(svgEl('line', { x1: mid, y1, x2: mid, y2, stroke: '#d9a53a', 'stroke-width': 1.4 }));
            svg.append(svgEl('line', { x1: mid, y1: ym, x2: x1, y2: ym, stroke: '#d9a53a', 'stroke-width': 1.4 }));
        }
    }
    const cupY = yOf(3, 0);
    const cupX = X[3] + NAME_W + 36;
    svg.append(svgEl('line', { x1: X[3], y1: cupY, x2: cupX + 8, y2: cupY, stroke: '#d9a53a', 'stroke-width': 2 }));
    const cup = svgEl('g', { transform: `translate(${cupX} ${cupY - 22})` });
    cup.append(svgEl('path', { d: 'M8 6 h28 v14 c0 12-6 20-14 23 c-8-3-14-11-14-23 z', fill: '#e8c56b', stroke: '#8a5a12' }));
    cup.append(svgEl('path', { d: 'M8 12 h-8 c-5 0-8 5-6 10 c2 6 8 8 14 6', fill: 'none', stroke: '#e8c56b', 'stroke-width': 3 }));
    cup.append(svgEl('path', { d: 'M36 12 h8 c5 0 8 5 6 10 c-2 6-8 8-14 6', fill: 'none', stroke: '#e8c56b', 'stroke-width': 3 }));
    cup.append(svgEl('rect', { x: 18, y: 44, width: 8, height: 10, fill: '#e8c56b' }));
    cup.append(svgEl('rect', { x: 10, y: 54, width: 24, height: 5, rx: 2, fill: '#c8963e' }));
    svg.append(cup);
    for (let r = 0; r < 4; r++) {
        if (t.just >= 0 && r === t.just + 1) continue;
        const ids = t.lineup[r];
        const n = 8 >> r;
        const next = t.lineup[r + 1];
        for (let i = 0; i < n; i++) {
            const id = ids ? ids[i] : null;
            const knight = id == null ? null : t.knights[id];
            const name = knight ? String(knight.name || '—').slice(0, 16) : '—';
            const x = X[r];
            const y = yOf(r, i);
            const out = !!(next && id != null && !next.includes(id));
            const fly = t.just === r && next && id != null && next.includes(id);
            const text = svgEl('text', {
                x,
                y,
                fill: knight ? '#f3e2b8' : '#8a7a62',
                'font-size': 26,
                'font-weight': 800,
                'dominant-baseline': 'middle'
            });
            text.textContent = name;
            if (out) text.setAttribute('opacity', '0.28');
            if (fly) {
                const j = next.indexOf(id);
                text.append(svgEl('animate', { attributeName: 'x', from: x, to: X[r + 1], dur: '0.75s', fill: 'freeze' }));
                text.append(svgEl('animate', { attributeName: 'y', from: y, to: yOf(r + 1, j), dur: '0.75s', fill: 'freeze' }));
            }
            svg.append(text);
            if (out) {
                svg.append(svgEl('line', { x1: x, y1: y, x2: x + NAME_W, y2: y, stroke: '#e7c27a', 'stroke-width': 2.4 }));
            }
        }
    }
    return svg;
}

export function setupTourney() {
    $('btn-tourney').addEventListener('click', startTournament);
    $('tourney-go').addEventListener('click', beginBout);
    $('tourney-leave').addEventListener('click', () => {
        if (lossTimer) clearTimeout(lossTimer);
        lossTimer = 0;
        G.tourney = null;
        $('tourney').classList.add('hidden');
        $('start-overlay').classList.remove('hidden');
    });
    $('tw-record').addEventListener('click', () => {
        $('tourney-win').classList.add('hidden');
        $('btn-profile').click();
    });
    $('tw-close').addEventListener('click', () => {
        $('tourney-win').classList.add('hidden');
        $('start-overlay').classList.remove('hidden');
    });
}
