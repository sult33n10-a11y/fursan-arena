// Ranks, gold, statistics and history (specification 6). Runs on the server, and locally offline.
import { RANKS, unlockedShields, unlockedWeapons } from './ranks.js';
import { DEFAULT_LOADOUT, cleanLoadout } from './weapons.js';
import { KNIGHTS, PLUMES, SKINS, owns, priceOf } from './cosmetics.js';
import { TUNE } from './tune.js';

export const HISTORY = 50;
export const STAT_KEYS = [
    'slash',
    'overhead',
    'thrust',
    'active',
    'reached',
    'hits',
    'dealt',
    'taken',
    'blocked',
    'blocks',
    'perfect',
    'ripostes',
    'riposteHits',
    'counters',
    'morphs',
    'morphHits',
    'dodges',
    'takedowns',
    'bandages',
    'largePerfect'
];

export function emptyProfile() {
    return {
        rank: 1,
        gold: 0,
        wins: 0,
        losses: 0,
        draws: 0,
        onlineWins: 0,
        ffaWins: 0,
        streak: 0,
        longest: 0,
        time: 0,
        trained: 0,
        stats: {},
        mapWins: {},
        weaponWins: {},
        weaponPerfect: {},
        weaponMatches: {},
        recent: [],
        days: {},
        seen: [],
        history: [],
        bought: [],
        titles: 0,
        loadout: { weapon: 'sword', shield: 'none' },
        look: { skin: 'guard', knight: 'plate', plume: 'crimson' },
        celebration: 'cheer',
        sets: [],
        shop: 1
    };
}
export const accuracy = list => {
    const active = list.reduce((s, m) => s + m[1], 0);
    return active ? Math.round((list.reduce((s, m) => s + m[0], 0) / active) * 100) : 0;
};
export function valueOf(profile, key) {
    if (key === 'accuracy') return profile.recent.length >= 20 ? accuracy(profile.recent) : 0;
    if (key === 'trained' || key === 'onlineWins' || key === 'ffaWins' || key === 'streak') return profile[key];
    return profile.stats[key] || 0;
}
// promotion is rank by rank with no skipping, and never downwards
function promote(profile) {
    let gold = 0;
    while (profile.rank < RANKS.length) {
        const next = RANKS[profile.rank];
        if (profile.wins < next.wins || (next.need && valueOf(profile, next.need.key) < next.need.value)) break;
        profile.rank++;
        gold += next.gold;
    }
    profile.gold += gold;
    return gold;
}
export function progress(profile) {
    const next = RANKS[profile.rank];
    if (!next) return null;
    return {
        name: next.name,
        wins: profile.wins,
        winsNeeded: next.wins,
        need: next.need && { ...next.need, have: Math.min(next.need.value, valueOf(profile, next.need.key)) }
    };
}
const num = (v, max = 1e5) => (Number.isFinite(v) ? Math.max(0, Math.min(max, v)) : 0);

// Single-player results come from the browser, so only plausible ones count.
export function plausible(match) {
    const rounds = Math.max(1, num(match.rounds, 5) || 1),
        s = match.stats || {};
    const strikes = num(s.slash) + num(s.overhead) + num(s.thrust);
    return num(match.duration, 3600) >= 20 * rounds && strikes <= num(match.duration, 3600) * 3 + 5;
}
function counts(profile, match, day) {
    if (match.result !== 'win') return false;
    if (match.forfeit && match.duration < 30) return false;
    const today = (profile.days[day] ||= { solo: 0, vs: {} });
    const solo = !match.online || match.bots;
    if (solo) {
        const level = match.difficulty || 'normal';
        if ((level === 'easy' && profile.rank >= 3) || (level === 'normal' && profile.rank >= 6)) return false;
        if (today.solo >= 30) return false;
        today.solo++;
        return true;
    }
    if ((match.opponents || []).some(id => (today.vs[id] || 0) >= 5)) return false;
    for (const id of match.opponents || []) today.vs[id] = (today.vs[id] || 0) + 1;
    return true;
}
// Gold change for one finished match. Practice against bots and training pay nothing.
export function purseFor(match) {
    if (!match || match.result === 'training' || match.result === 'uncounted' || match.practice) return 0;
    const win = TUNE.purse.win;
    if (match.result === 'win') {
        if (match.mode === 3) {
            const field = Math.max(2, Math.min(6, match.field || match.players?.length || 2));
            return win * (field - 1);
        }
        return win;
    }
    if (match.result === 'draw') return match.tourney ? 0 : TUNE.purse.draw;
    if (match.result === 'loss') return match.online || match.tourney || match.quit || match.dropped ? -TUNE.purse.loss : 0;
    return 0;
}
export function tourneyPrize(field = 8, defeated = 3) {
    const win = TUNE.purse.win;
    const bouts = win * defeated;
    const bonus = win * field * TUNE.purse.tourneyField;
    return { bouts, bonus, total: bouts + bonus, field, defeated, win };
}
// Adds one match to the profile. Returns null if it was already counted or is not acceptable.
export function applyMatch(profile, match) {
    if (!match || typeof match.id !== 'string' || match.id.length > 60 || profile.seen.includes(match.id)) return null;
    if (!['win', 'loss', 'draw', 'uncounted', 'training'].includes(match.result)) return null;
    if (match.result === 'training') {
        profile.trained = 1;
        const gold = promote(profile);
        return { counted: false, rank: profile.rank, rankUp: gold > 0, gold, purse: 0 };
    }
    if (!match.online && !match.quit && !match.dropped && !plausible(match)) return null;
    profile.seen = [...profile.seen.slice(-199), match.id];
    const day = new Date(match.date || Date.now()).toISOString().slice(0, 10);
    for (const old of Object.keys(profile.days)) if (old !== day) delete profile.days[old];
    const online = !!match.online && !match.bots;
    const stats = {};
    for (const k of STAT_KEYS) stats[k] = num(match.stats?.[k]);
    const loadout = cleanLoadout(match.loadout);
    let counted = false;
    if (match.result !== 'uncounted') {
        counted = counts(profile, match, day);
        for (const k of STAT_KEYS) profile.stats[k] = (profile.stats[k] || 0) + stats[k];
        profile.time += num(match.duration, 3600);
        profile.weaponMatches[loadout.weapon] = (profile.weaponMatches[loadout.weapon] || 0) + 1;
        profile.weaponPerfect[loadout.weapon] = (profile.weaponPerfect[loadout.weapon] || 0) + stats.perfect;
        if (match.result === 'loss') (profile.losses++, (profile.streak = 0));
        if (match.result === 'draw') (profile.draws++, (profile.streak = 0));
        if (counted) {
            profile.wins++;
            profile.streak++;
            profile.longest = Math.max(profile.longest, profile.streak);
            if (online) profile.onlineWins++;
            if (online && match.mode === 3) profile.ffaWins++;
            if (match.map) profile.mapWins[match.map] = (profile.mapWins[match.map] || 0) + 1;
            profile.weaponWins[loadout.weapon] = (profile.weaponWins[loadout.weapon] || 0) + 1;
            if (loadout.shield === 'none') profile.stats.bareWins = (profile.stats.bareWins || 0) + 1;
        }
        if (counted || match.result !== 'win') profile.recent = [...profile.recent.slice(-19), [stats.reached, stats.active]];
    }
    const practice = !match.online && !match.tourney;
    let paid = 0;
    if (match.result === 'loss') paid = practice ? 0 : purseFor(match);
    else if (match.result !== 'uncounted' && (!practice || counted)) paid = purseFor({ ...match, practice: false });
    if (paid) profile.gold = Math.max(0, profile.gold + paid);
    const gold = promote(profile);
    profile.history.unshift({
        id: match.id,
        date: match.date || Date.now(),
        mode: match.mode,
        map: match.map || 'arena',
        online: !!match.online,
        difficulty: match.difficulty,
        result: match.result,
        rounds: match.score,
        duration: Math.round(num(match.duration, 3600)),
        loadout,
        forfeit: !!match.forfeit,
        players: (match.players || []).slice(0, 6),
        stats,
        counted,
        purse: paid
    });
    profile.history.length = Math.min(profile.history.length, HISTORY);
    return { counted, rank: profile.rank, rankUp: gold > 0, gold, purse: paid, balance: profile.gold };
}
// Keep skins the player already earned under the old map and statistic rules.
export function migrateProfile(profile) {
    profile.kept ||= [];
    if (!profile.celebration) profile.celebration = 'cheer';
    const keep = (id, yes) => {
        if (yes && !profile.kept.includes(id)) profile.kept.push(id);
    };
    keep('desert', (profile.mapWins?.desert || 0) >= 10);
    keep('forest', (profile.mapWins?.forest || 0) >= 10);
    keep('lava', (profile.mapWins?.volcano || 0) >= 10);
    keep('city', (profile.mapWins?.city || 0) >= 10);
    keep('iron', (profile.stats?.largePerfect || 0) >= 25);
    keep('duelist', (profile.stats?.bareWins || 0) >= 25);
    if (profile.rank >= 15) keep('general', true);
    if (profile.rank >= 2) profile.keptGear = true;
    if (profile.shop !== 1) {
        const veteran = profile.wins > 0 || profile.history?.length || profile.rank > 1 || profile.bought?.length || profile.gold > 0;
        if (veteran) profile.keptGear = true;
        else profile.loadout = { weapon: 'sword', shield: 'none' };
        profile.shop = 1;
    }
    if (!owns(profile, 'weapon', profile.loadout?.weapon)) profile.loadout = { weapon: 'sword', shield: 'none' };
    if (!owns(profile, 'knight', profile.look?.knight)) profile.look = { ...(profile.look || {}), knight: 'plate' };
    return profile;
}
export function setLoadout(profile, l, trial = false) {
    const next = cleanLoadout(l);
    if (!trial && !owns(profile, 'weapon', next.weapon)) return false;
    if (!trial && !owns(profile, 'shield', next.shield)) next.shield = 'none';
    if (!trial) profile.loadout = next;
    return true;
}
export function setLook(profile, look) {
    const skin = SKINS.some(s => s.id === look?.skin) && owns(profile, 'skin', look.skin) ? look.skin : profile.look.skin;
    const next = { skin };
    for (const [key, kind] of [
        ['cloth', 'cloth'],
        ['cloth2', 'cloth'],
        ['metal', 'metal']
    ])
        if (look?.[key] && owns(profile, kind, look[key])) next[key] = look[key];
    const knight = owns(profile, 'knight', look?.knight) ? look.knight : profile.look.knight || 'plate';
    const plume = PLUMES.some(p => p.id === look?.plume) ? look.plume : profile.look.plume || 'crimson';
    next.knight = knight;
    next.plume = plume;
    profile.look = next;
}
// One operation that cannot repeat: owned items are not charged again.
export function buy(profile, kind, id) {
    const price = priceOf(kind, id),
        key = kind + ':' + id;
    if (!['skin', 'cloth', 'metal', 'weapon', 'shield', 'knight'].includes(kind) || !price || profile.bought.includes(key) || profile.gold < price)
        return false;
    profile.gold -= price;
    profile.bought.push(key);
    return true;
}
export function mastery(profile, weapon) {
    const wins = profile.weaponWins[weapon] || 0;
    if (wins >= 60) return 5;
    if (wins >= 30 && (profile.weaponPerfect[weapon] || 0) >= 50) return 4;
    return wins >= 15 ? 3 : wins >= 5 ? 2 : 1;
}
export function publicProfile(p) {
    const { seen, days, ...rest } = p;
    const best = Object.entries(p.weaponWins).sort((a, b) => b[1] - a[1])[0];
    return {
        ...rest,
        history: undefined,
        progress: progress(p),
        winRate: p.wins + p.losses + p.draws ? Math.round((p.wins / (p.wins + p.losses + p.draws)) * 100) : 0,
        bestWeapon: best?.[0] || null
    };
}
