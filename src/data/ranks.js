// Ranks are skill and prestige. They do not unlock weapons, shields, or shop skins.
import { TUNE } from './tune.js';

const NAMES = ['جندي', 'جندي أول', 'عريف', 'وكيل رقيب', 'رقيب', 'رقيب أول', 'رئيس رقباء', 'ملازم', 'ملازم أول', 'نقيب', 'رائد', 'مقدم', 'عقيد', 'عميد', 'لواء'];
const CRESTS = [
    'شارة الجندي',
    'شارة الجندي الأول',
    'شارة العريف',
    'شارة الوكيل',
    'شارة الرقيب',
    'شارة الرقيب الأول',
    'شارة رئيس الرقباء',
    'شارة الملازم',
    'شارة الملازم الأول',
    'شارة النقيب',
    'شارة الرائد',
    'خوذة المقدم',
    'راية العقيد',
    'ترس العميد',
    'شارة اللواء'
];
export const RANKS = TUNE.ranks.map((row, i) => ({
    name: NAMES[i],
    wins: row.wins,
    need: row.need,
    gold: row.gold,
    badge: NAMES[i],
    crest: CRESTS[i]
}));
export const ALL_WEAPONS = [
    'sword',
    'longsword',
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
export const unlockedWeapons = profile => ALL_WEAPONS.filter(id => !profile || ownsGear(profile, 'weapon', id));
export const unlockedShields = profile => ['none', 'buckler', 'small', 'medium', 'large', 'tower'].filter(id => !profile || ownsGear(profile, 'shield', id));
function ownsGear(profile, kind, id) {
    if (profile.keptGear) return true;
    if (kind === 'weapon') return id === 'sword' || profile.bought?.includes('weapon:' + id);
    return id === 'none' || profile.bought?.includes('shield:' + id);
}
export const rankBadge = rank => RANKS[Math.max(0, Math.min(RANKS.length, rank) - 1)]?.badge || RANKS[0].badge;
export const rankCrest = rank => RANKS[Math.max(0, Math.min(RANKS.length, rank) - 1)]?.crest || RANKS[0].crest;
