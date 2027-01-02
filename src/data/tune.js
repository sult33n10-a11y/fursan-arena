// Every number the owner may retune lives here.
export const TUNE = {
    // Match gold. Only a win pays. A loss takes `loss`, and gold never falls below zero.
    // A draw pays half a win. 4v4 pays every winner one win. FFA pays the winner one win per other fighter present.
    // Training and practice against bots pay nothing and take no loss penalty.
    purse: {
        win: 40,
        draw: 20,
        loss: 8,
        tourneyField: 1
    },
    // Kept so older notes that still say winGold read the same win reward.
    winGold: 40,
    // Rank thresholds and the gold paid on promotion. Names stay with the rank list.
    ranks: [
        { wins: 0, gold: 0, need: null },
        { wins: 3, gold: 100, need: { key: 'trained', value: 1, text: 'أتمم جولة التدريب' } },
        { wins: 8, gold: 150, need: { key: 'perfect', value: 10, text: 'صدّات مثالية' } },
        { wins: 15, gold: 200, need: { key: 'riposteHits', value: 10, text: 'ضربات مرتدة أصابت' } },
        { wins: 25, gold: 250, need: { key: 'onlineWins', value: 3, text: 'انتصارات أونلاين' } },
        { wins: 40, gold: 300, need: { key: 'counters', value: 15, text: 'هجمات مضادة ناجحة' } },
        { wins: 60, gold: 350, need: { key: 'onlineWins', value: 10, text: 'انتصارات أونلاين' } },
        { wins: 85, gold: 400, need: { key: 'streak', value: 3, text: 'انتصارات متتالية' } },
        { wins: 115, gold: 450, need: { key: 'onlineWins', value: 25, text: 'انتصارات أونلاين' } },
        { wins: 150, gold: 500, need: { key: 'morphHits', value: 30, text: 'إصابات بعد تبديل الضربة' } },
        { wins: 200, gold: 600, need: { key: 'onlineWins', value: 50, text: 'انتصارات أونلاين' } },
        { wins: 260, gold: 700, need: { key: 'perfect', value: 100, text: 'صدّات مثالية' } },
        { wins: 330, gold: 800, need: { key: 'ffaWins', value: 5, text: 'انتصارات حر للجميع' } },
        { wins: 420, gold: 900, need: { key: 'onlineWins', value: 100, text: 'انتصارات أونلاين' } },
        { wins: 550, gold: 1500, need: { key: 'accuracy', value: 45, text: '% دقة آخر 20 مباراة محتسبة' } }
    ],
    matchRank: { close: 2, wide: 5, closeMs: 15000, wideMs: 30000 },
    // Shop prices are win-reward multiples. A typical weapon is 8 wins (320). Some sit a little under or over.
    // Shields are cheaper. Knight skins cost a little more. Armor tint and plume colors stay free.
    shop: {
        weapon: {
            sword: 0,
            longsword: 280,
            falchion: 280,
            shamshir: 280,
            mace: 280,
            khopesh: 320,
            rapier: 320,
            axe: 320,
            warpick: 320,
            spear: 320,
            javelin: 320,
            dagger: 320,
            flail: 360,
            glaive: 360,
            greatsword: 360,
            halberd: 360,
            zweihander: 400,
            maul: 400
        },
        shield: { none: 0, buckler: 160, small: 200, medium: 240, large: 280, tower: 320 },
        knight: { plate: 0, chain: 320, brigandine: 360, black: 400, great: 440 },
        skin: {
            recruit: 0,
            guard: 0,
            arena: 320,
            desert: 360,
            forest: 360,
            city: 360,
            lava: 400,
            iron: 400,
            duelist: 400,
            falcon: 440,
            night: 440,
            general: 480
        }
    },
    parryPass: 0.1,
    maulHeavyPass: 0.2,
    guardLeak: 0.04,
    riposte: 1.15,
    // Low health: one comeback strike per bout. Decisive, and still stopped by the correct timed counter.
    lowHp: 32,
    lowHpDamage: 2,
    lowHpStagger: 0.62,
    dashSpeed: 9.5,
    dash: 0.3,
    // Holding a block is free until this moment, then stamina drains every second. A larger shield drains faster.
    blockGrace: 0.6,
    blockDrain: { none: 8, buckler: 10, small: 14, medium: 22, large: 32, tower: 38 },
    // Timed counters. The matching reaction only works inside `active` seconds after it starts.
    // Perfect timing, inside `perfect`, grants the riposte. A wrong or late reaction is a hit.
    counter: {
        side: 'duck',
        thrust: 'block',
        overhead: 'dodge',
        duck: { dur: 0.38, active: 0.28, perfect: 0.1, recover: 0.22 },
        block: { window: 0.36, perfect: 0.11 },
        dodge: { active: 0.22, perfect: 0.08 }
    },
    // Vibration lengths in milliseconds. A missing vibrate API is ignored.
    haptics: {
        hitTaken: 28,
        hitLanded: 16,
        parry: [12, 30, 18],
        surge: [20, 40, 36]
    },
    celebrations: [
        { id: 'cheer', name: 'هتاف', clip: 'Cheer' },
        { id: 'guard', name: 'وقفة الحارس', clip: 'Blocking' },
        { id: 'salute', name: 'تحية السيف', clip: 'Use_Item' }
    ],
    // Lobby starts with whoever is present once no one new has joined for this many seconds.
    lobbyWait: 30,
    lobbyMin: 2,
    // Tap is a light strike. Holding the same button for `hold` seconds turns it heavy.
    // Each weapon lists light and heavy multipliers for wind-up, damage and stamina.
    strike: {
        hold: 0.3,
        weapons: {
            sword: { light: { wind: 0.9, dmg: 0.8, stam: 0.82 }, heavy: { wind: 1.28, dmg: 1.28, stam: 1.34 } },
            longsword: { light: { wind: 0.9, dmg: 0.82, stam: 0.82 }, heavy: { wind: 1.3, dmg: 1.3, stam: 1.36 } },
            falchion: { light: { wind: 0.88, dmg: 0.84, stam: 0.8 }, heavy: { wind: 1.26, dmg: 1.34, stam: 1.32 } },
            shamshir: { light: { wind: 0.86, dmg: 0.72, stam: 0.78 }, heavy: { wind: 1.24, dmg: 1.22, stam: 1.3 } },
            mace: { light: { wind: 0.9, dmg: 0.86, stam: 0.84 }, heavy: { wind: 1.3, dmg: 1.36, stam: 1.38 } },
            khopesh: { light: { wind: 0.88, dmg: 0.85, stam: 0.82 }, heavy: { wind: 1.28, dmg: 1.34, stam: 1.34 } },
            rapier: { light: { wind: 0.84, dmg: 0.82, stam: 0.76 }, heavy: { wind: 1.22, dmg: 1.3, stam: 1.28 } },
            axe: { light: { wind: 0.92, dmg: 0.88, stam: 0.86 }, heavy: { wind: 1.34, dmg: 1.4, stam: 1.42 } },
            warpick: { light: { wind: 0.9, dmg: 0.86, stam: 0.84 }, heavy: { wind: 1.32, dmg: 1.38, stam: 1.4 } },
            spear: { light: { wind: 0.9, dmg: 0.86, stam: 0.84 }, heavy: { wind: 1.32, dmg: 1.36, stam: 1.38 } },
            javelin: { light: { wind: 0.86, dmg: 0.84, stam: 0.8 }, heavy: { wind: 1.24, dmg: 1.32, stam: 1.3 } },
            dagger: { light: { wind: 0.82, dmg: 0.88, stam: 0.74 }, heavy: { wind: 1.2, dmg: 1.32, stam: 1.26 } },
            flail: { light: { wind: 0.92, dmg: 0.86, stam: 0.86 }, heavy: { wind: 1.36, dmg: 1.4, stam: 1.42 } },
            glaive: { light: { wind: 0.92, dmg: 0.88, stam: 0.86 }, heavy: { wind: 1.34, dmg: 1.38, stam: 1.4 } },
            greatsword: { light: { wind: 0.92, dmg: 0.88, stam: 0.86 }, heavy: { wind: 1.36, dmg: 1.4, stam: 1.44 } },
            halberd: { light: { wind: 0.92, dmg: 0.88, stam: 0.86 }, heavy: { wind: 1.36, dmg: 1.38, stam: 1.42 } },
            zweihander: { light: { wind: 0.94, dmg: 0.88, stam: 0.88 }, heavy: { wind: 1.38, dmg: 1.42, stam: 1.46 } },
            maul: { light: { wind: 0.94, dmg: 0.88, stam: 0.88 }, heavy: { wind: 1.4, dmg: 1.44, stam: 1.48 } }
        }
    },
    // Strong hits that break a shield or knock a helmet off. Restored at the next round.
    gearBreak: {
        shieldHits: 2,
        helmetHits: 2,
        heavy: ['axe', 'maul', 'greatsword', 'halberd', 'glaive', 'zweihander', 'flail', 'warpick']
    },
    // Total gear weight drives walk, stride, acceleration, turn, dodge recovery, footsteps and dust.
    weight: {
        lightAccel: 18,
        heavyAccel: 7.5,
        lightTurn: 1.14,
        heavyTurn: 0.78,
        lightStride: 1.18,
        heavyStride: 0.76,
        lightStep: 0.62,
        heavyStep: 1.4,
        lightRecover: 0.16,
        heavyRecover: 0.34
    }
};

export const lightKnight = loadout =>
    (loadout.shield === 'none' || loadout.shield === 'small' || loadout.shield === 'buckler') &&
    !['maul', 'greatsword', 'axe', 'halberd', 'glaive', 'zweihander', 'javelin'].includes(loadout.weapon);
