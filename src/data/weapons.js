// Specification 6.2-6.5. Pure data and formulas: no Three.js, no UI.
import { TUNE } from './tune.js';
export const BASE = {
    overhead: { wind: 0.54, act: 0.2, rec: 0.44, dmg: 32, stam: 18, range: 2.55, arc: 0.55, heavy: true },
    side: { wind: 0.46, act: 0.24, rec: 0.38, dmg: 24, stam: 15, range: 2.5, arc: 1.25 },
    thrust: { wind: 0.38, act: 0.18, rec: 0.44, dmg: 20, stam: 13, range: 2.95, arc: 0.38 }
};
// [hands, type, damage, range, windup, side, thrust, overhead, noShield class]
const W = (name, hands, type, damage, range, windup, side, thrust, overhead) => ({
    name,
    hands,
    type,
    damage,
    range,
    windup,
    factor: { side, thrust, overhead }
});
// Per-hit damage follows weight: dagger lowest, one-handers low-mid, longsword mid, heavy two-handers highest.
// Factors keep strike flavour (spear thrust, maul weak thrust). Fairness is tuned with speed, stamina and recovery (docs/BALANCE.md).
export const WEAPONS = {
    longsword: {
        ...W('السيف الطويل', 2, 'cut', 1, 1, 1, 1, 1, 1),
        speed: 1.035,
        turn: 1.01,
        dodge: 22,
        dash: 0.3,
        regen: 15,
        knockback: 1,
        desert: 0.97,
        trait: 'صده أقوى من صد الأسلحة الأخرى. أقوى ضرباته الجانبية.',
        parryBonus: 0.08,
        signature: 'side'
    },
    sword: {
        ...W('السيف القصير', 1, 'cut', 0.88, 0.97, 0.9, 1.02, 1.011, 0.931),
        stamMul: 0.96,
        speed: 1.043,
        turn: 1.03,
        dodge: 21,
        dash: 0.31,
        regen: 16,
        knockback: 0.86,
        desert: 0.99,
        signature: 'side',
        trait: 'سيف قصير متوازن. أقوى ضرباته الجانبية.'
    },
    falchion: {
        ...W('السيف العربي', 1, 'cut', 0.95, 0.94, 0.92, 0.998, 0.938, 0.944),
        stamMul: 1.06,
        recMul: 1.08,
        speed: 1.042,
        turn: 1.025,
        dodge: 21,
        dash: 0.3,
        regen: 16,
        knockback: 0.94,
        desert: 0.99,
        signature: 'side',
        trait: 'السيف العربي أقوى في الضربة الجانبية.'
    },
    axe: {
        ...W('الفأس', 2, 'chop', 1.08, 0.99, 1.36, 1.051, 0.709, 0.985),
        stamMul: 0.9,
        recMul: 0.84,
        speed: 1.028,
        turn: 0.99,
        dodge: 24,
        dash: 0.29,
        regen: 14,
        knockback: 1.22,
        desert: 0.95,
        signature: 'overhead',
        trait: 'الفأس أقوى في الضربة من فوق.'
    },
    spear: {
        ...W('الرمح', 2, 'cut', 0.98, 1.39, 1.02, 0.96, 1.48, 0.74),
        closePenalty: true,
        recMul: 0.76,
        stamMul: 0.86,
        speed: 1.034,
        turn: 1,
        dodge: 23,
        dash: 0.29,
        regen: 15,
        knockback: 0.95,
        desert: 0.97,
        trait: 'الرمح أقوى في الطعن، والطعنة الناجحة تدفع الخصم للخلف.',
        thrustPush: 2.2,
        signature: 'thrust'
    },
    mace: {
        ...W('الصولجان', 1, 'blunt', 0.74, 0.89, 0.8, 0.959, 0.901, 0.876),
        stamMul: 0.9,
        speed: 1.04,
        turn: 1.02,
        dodge: 22,
        dash: 0.3,
        regen: 16,
        knockback: 1.1,
        desert: 0.98,
        signature: 'overhead',
        trait: 'الصولجان أقوى في الضربة من فوق.'
    },
    dagger: {
        ...W('الخنجر', 1, 'cut', 0.82, 0.84, 0.6, 1.067, 0.98, 0.801),
        noCleave: true,
        recMul: 0.68,
        stamMul: 0.6,
        dodge: 18,
        dash: 0.32,
        regen: 18,
        speed: 1.07,
        turn: 1.06,
        knockback: 0.7,
        desert: 1,
        perfectBonus: 0.03,
        trait: 'أسرع سلاح وأقصر مدى. ضربته أخف، وأقوى ضرباته الطعن.',
        signature: 'thrust'
    },
    maul: {
        ...W('مطرقة الحرب', 2, 'blunt', 1.15, 0.92, 1.32, 0.966, 0.58, 0.966),
        knockback: 1.45,
        stamMul: 1.12,
        recMul: 1.02,
        speed: 1,
        turn: 0.97,
        dodge: 26,
        dash: 0.27,
        regen: 13,
        desert: 0.93,
        trait: 'المطرقة أقوى في الضربة من فوق، والثقيلة تمرّر 20% عبر الصد العادي.',
        heavyThrough: true,
        signature: 'overhead'
    },
    greatsword: {
        ...W('السيف العظيم', 2, 'cut', 1.12, 1.11, 1.4, 1.042, 0.804, 1.088),
        sideArc: 1.45,
        stamMul: 1.22,
        recMul: 1.14,
        speed: 1.01,
        turn: 0.98,
        dodge: 25,
        dash: 0.28,
        regen: 13,
        knockback: 1.28,
        desert: 0.94,
        signature: 'side',
        trait: 'السيف العظيم أقوى في الضربة الجانبية الواسعة.'
    },
    halberd: {
        ...W('المطرد', 2, 'chop', 0.96, 1.27, 1.54, 0.997, 1.064, 0.9),
        closePenalty: true,
        stamMul: 1.04,
        recMul: 0.98,
        speed: 1.015,
        turn: 0.985,
        dodge: 25,
        dash: 0.28,
        regen: 14,
        knockback: 1.18,
        desert: 0.95,
        signature: 'overhead',
        trait: 'المطرد أقوى في الضربة من فوق، ويضعف إذا اقترب الخصم.'
    },
    shamshir: {
        ...W('الشمشير', 1, 'cut', 0.88, 0.96, 0.88, 1.04, 1.02, 0.9),
        stamMul: 1.08,
        recMul: 1.08,
        speed: 1.048,
        turn: 1.04,
        dodge: 20,
        dash: 0.31,
        regen: 16,
        knockback: 0.9,
        desert: 1,
        sideArc: 1.38,
        tone: 1.12,
        signature: 'side',
        trait: 'الشمشير سيف عربي منحنٍ، وأقوى ضرباته الجانبية السريعة.'
    },
    rapier: {
        ...W('المغزل', 1, 'cut', 0.9, 1.08, 0.72, 1.02, 1.28, 0.98),
        stamMul: 0.78,
        recMul: 0.86,
        speed: 1.055,
        turn: 1.05,
        dodge: 19,
        dash: 0.32,
        regen: 17,
        knockback: 0.74,
        desert: 0.99,
        tone: 1.28,
        signature: 'thrust',
        trait: 'المغزل سريع المدى في الطعن، وضعيف في الضربة الجانبية.'
    },
    flail: {
        ...W('نجم الصباح', 1, 'blunt', 0.92, 0.93, 1.12, 0.9, 0.78, 1.08),
        stamMul: 1.04,
        recMul: 1.04,
        speed: 1.028,
        turn: 1.01,
        dodge: 23,
        dash: 0.29,
        regen: 15,
        knockback: 1.16,
        desert: 0.97,
        leak: 0.08,
        tone: 0.82,
        signature: 'overhead',
        trait: 'نجم الصباح يضرب من فوق، وسلسلته تجعل توقيت الصد أصعب ويمرّر جزءاً أكبر.'
    },
    warpick: {
        ...W('معول الحرب', 1, 'chop', 0.94, 0.9, 0.98, 0.9, 0.92, 1.16),
        stamMul: 1.02,
        speed: 1.032,
        turn: 1.015,
        dodge: 22,
        dash: 0.3,
        regen: 15,
        knockback: 1.08,
        desert: 0.98,
        tone: 0.9,
        signature: 'overhead',
        trait: 'معول الحرب يكسر الغطاء بضربة من فوق، ويضعف جانبياً.'
    },
    khopesh: {
        ...W('الخوبش', 1, 'cut', 0.93, 0.95, 0.95, 1.08, 1.0, 0.9),
        stamMul: 1.14,
        recMul: 1.12,
        speed: 1.038,
        turn: 1.02,
        dodge: 21,
        dash: 0.3,
        regen: 16,
        knockback: 0.98,
        desert: 0.99,
        sideArc: 1.42,
        hook: 1.4,
        tone: 1.05,
        signature: 'side',
        trait: 'الخوبش يخطف بالضربة الجانبية ويسحب الخصم خطوة.'
    },
    glaive: {
        ...W('القناطر', 2, 'cut', 1.02, 1.24, 1.32, 1.08, 0.92, 0.86),
        closePenalty: true,
        sideArc: 1.58,
        stamMul: 1.14,
        recMul: 1.08,
        speed: 1.018,
        turn: 0.99,
        dodge: 24,
        dash: 0.28,
        regen: 14,
        knockback: 1.12,
        desert: 0.96,
        tone: 0.95,
        signature: 'side',
        trait: 'القناطر تمسح جانباً بمدى طويل، وتضعف إذا التصق الخصم.'
    },
    zweihander: {
        ...W('ذو اليدين', 2, 'cut', 1.1, 1.28, 1.48, 1.05, 0.86, 1.02),
        sideArc: 1.5,
        stamMul: 1.18,
        recMul: 1.08,
        speed: 0.992,
        turn: 0.96,
        dodge: 27,
        dash: 0.26,
        regen: 12,
        knockback: 1.34,
        desert: 0.92,
        tone: 0.72,
        signature: 'side',
        trait: 'ذو اليدين أبطأ الأسلحة وأطولها مدى، وضربته الجانبية واسعة.'
    },
    javelin: {
        ...W('المزراق', 2, 'cut', 1.04, 1.16, 0.88, 1.02, 1.24, 0.96),
        closePenalty: true,
        stamMul: 0.9,
        recMul: 0.9,
        speed: 1.036,
        turn: 1.01,
        dodge: 22,
        dash: 0.3,
        regen: 15,
        knockback: 0.92,
        desert: 0.98,
        thrustPush: 1.4,
        tone: 1.18,
        signature: 'thrust',
        trait: 'المزراق رمح قصير سريع الطعن، وأقصر مدى من الرمح.'
    }
};
export const TYPES = {
    cut: { bonus: 0, drain: 0 },
    chop: { bonus: 0.175, drain: 0.1 },
    blunt: { bonus: 0.35, drain: 0.25 }
};
export const CLOSE = { distance: 1.2, factor: 0.82 };

export const SHIELDS = {
    buckler: {
        name: 'ترس يد',
        block: 0.84,
        heavy: 0.68,
        cost: 0.96,
        hold: 1.02,
        perfect: 0.17,
        speed: 1.02,
        turn: 1.01,
        dodge: 1.06,
        dash: 0.99,
        regen: 0.97,
        windup: 0.98
    },
    small: {
        name: 'درع صغير',
        block: 0.9,
        heavy: 0.76,
        cost: 0.88,
        hold: 1.15,
        perfect: 0.16,
        speed: 1,
        turn: 0.98,
        dodge: 1.12,
        dash: 0.97,
        regen: 0.94,
        windup: 1
    },
    medium: {
        name: 'درع متوسط',
        block: 0.95,
        heavy: 0.86,
        cost: 0.72,
        hold: 1.55,
        perfect: 0.14,
        speed: 0.95,
        turn: 0.95,
        dodge: 1.28,
        dash: 0.93,
        regen: 0.88,
        windup: 1.04
    },
    large: {
        name: 'درع كبير',
        block: 1,
        heavy: 0.95,
        cost: 0.58,
        hold: 2.2,
        perfect: 0.12,
        speed: 0.87,
        turn: 0.9,
        dodge: 1.55,
        dash: 0.88,
        regen: 0.78,
        windup: 1.08
    },
    tower: {
        name: 'ترس برجي',
        block: 1,
        heavy: 0.98,
        cost: 0.5,
        hold: 2.55,
        perfect: 0.1,
        speed: 0.8,
        turn: 0.84,
        dodge: 1.72,
        dash: 0.84,
        regen: 0.7,
        windup: 1.12
    }
};
const BARE = { name: 'بلا درع', hold: 0.95, perfect: 0.18 };
function bare(id) {
    const w = WEAPONS[id];
    const [block, heavy, cost] = ['greatsword', 'halberd', 'axe', 'maul', 'glaive', 'zweihander'].includes(id)
        ? [0.88, 0.78, 0.95]
        : id === 'longsword' || id === 'spear' || id === 'javelin'
          ? [0.84, 0.72, 1]
          : id === 'dagger' || id === 'rapier'
            ? [0.7, 0.48, 1.18]
            : [0.76, 0.58, 1.1];
    return { ...BARE, block, heavy, cost, speed: w.speed, turn: w.turn, dodge: w.dodge, dash: w.dash, regen: w.regen, windup: w.hands === 1 ? 0.96 : 1 };
}
function shielded(id, shield) {
    const w = WEAPONS[id],
        s = SHIELDS[shield];
    return {
        ...s,
        speed: (w.speed * s.speed) / 1.04,
        turn: w.turn * s.turn,
        dodge: Math.round(w.dodge * s.dodge),
        dash: w.dash * s.dash,
        regen: w.regen * s.regen
    };
}
export const DEFAULT_LOADOUT = { weapon: 'sword', shield: 'none' };
export function cleanLoadout(l) {
    const weapon = Object.hasOwn(WEAPONS, l?.weapon) ? l.weapon : 'sword';
    const shield = WEAPONS[weapon].hands === 1 && Object.hasOwn(SHIELDS, l?.shield) ? l.shield : 'none';
    return { weapon, shield };
}
const ARMOR_WEIGHT = { chain: 0.05, brigandine: 0.12, plate: 0.18, great: 0.2, black: 0.22 };
const SHIELD_WEIGHT = { none: 0, buckler: 0.06, small: 0.1, medium: 0.2, large: 0.32, tower: 0.42 };
// 0 is the lightest kit, 1 the heaviest. Bandage does not change this.
export function gearWeight(loadout, knightId = 'plate') {
    const { weapon, shield } = cleanLoadout(loadout);
    const w = WEAPONS[weapon];
    const blade = Math.max(0, Math.min(1, (1.08 - (w.speed || 1)) / 0.09));
    return Math.max(0, Math.min(1, blade * 0.62 + (SHIELD_WEIGHT[shield] || 0) + (ARMOR_WEIGHT[knightId] ?? 0.14)));
}
export function guardOf(loadout, broken = false) {
    const { weapon, shield } = cleanLoadout(loadout);
    return shield === 'none' || broken ? bare(weapon) : shielded(weapon, shield);
}
export const family = strike => (strike === 'left' || strike === 'right' ? 'side' : strike);

// Cut and chop carry on to the next opponent; the dagger and a light blunt strike stop at the first.
export function stopsAtFirst(loadout, charged) {
    const w = WEAPONS[cleanLoadout(loadout).weapon];
    return !!w.noCleave || (w.type === 'blunt' && !charged);
}
export function strengthOf(weapon, heavy) {
    const row = TUNE.strike.weapons[weapon] || TUNE.strike.weapons.sword;
    return heavy ? row.heavy : row.light;
}
// The numbers of one strike with a loadout. Light is the tap; heavy is the held strike.
export function strikeStats(loadout, strike, heavy = null) {
    const { weapon } = cleanLoadout(loadout),
        w = WEAPONS[weapon],
        f = family(strike),
        b = BASE[f],
        guard = guardOf(loadout),
        slow = Math.sqrt(w.windup);
    const signed = w.signature === f;
    const strength = heavy === null ? { wind: 1, dmg: 1, stam: 1 } : strengthOf(weapon, heavy);
    return {
        wind: b.wind * w.windup * guard.windup * (signed ? 0.94 : 1) * strength.wind,
        act: b.act * slow,
        rec: b.rec * slow * (w.recMul ?? 1) * (heavy === null ? 1 : heavy ? 1.08 : 0.94),
        dmg: b.dmg * w.damage * w.factor[f] * (signed ? 1.05 : 1) * strength.dmg,
        stam: Math.round(((b.stam * (w.damage + w.windup) * (w.stamMul ?? 1)) / 2) * strength.stam),
        range: b.range * w.range,
        arc: f === 'side' && w.sideArc ? w.sideArc : b.arc,
        heavy: !!b.heavy,
        side: strike === 'right' ? 1 : strike === 'left' ? -1 : undefined
    };
}
// Damage before blocking (specification 6.5); `roll` is rand(0.93, 1.07).
export function rawDamage(loadout, strike, { power = 1, roll = 1, distance = Infinity, heavy = null } = {}) {
    const w = WEAPONS[cleanLoadout(loadout).weapon];
    const close = w.closePenalty && distance < CLOSE.distance ? CLOSE.factor : 1;
    return strikeStats(loadout, strike, heavy).dmg * power * (1 + TYPES[w.type].bonus) * roll * close;
}
export function throughBlock(raw, defender, charged, attacker, broken = false) {
    const atk = attacker && WEAPONS[cleanLoadout(attacker).weapon];
    const guard = guardOf(defender, broken || defender?.shieldBroken);
    // a normal parry lets about 10% through; weaker cover leaks more, and a heavy war hammer lets more
    const base = charged && atk?.heavyThrough ? TUNE.maulHeavyPass : TUNE.parryPass;
    const cover = charged ? guard.heavy : guard.block;
    // The flail chain wraps a late guard, so a normal block leaks a little more.
    return Math.max(0, Math.round(raw * (base + (atk?.leak || 0) + (1 - cover) * TUNE.guardLeak)));
}
export function blockCost(attacker, defender, strike, charged) {
    const w = WEAPONS[cleanLoadout(attacker).weapon],
        f = family(strike);
    return BASE[f].dmg * 0.75 * w.damage * w.factor[f] * (charged ? 1.9 : 1) * (1 + TYPES[w.type].drain) * guardOf(defender, defender?.shieldBroken).cost;
}
