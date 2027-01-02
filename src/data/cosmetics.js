// Specification 6.7. Visual only: nothing here changes health, damage, range or hit size.
import { TUNE } from './tune.js';
export const CLOTHS = [
    ['blue', 'أزرق ملكي', 0x2a4060],
    ['crimson', 'قرمزي', 0x6a3030],
    ['olive', 'زيتوني', 0x4a5430],
    ['gold', 'ذهبي', 0x8a6a32],
    ['violet', 'بنفسجي', 0x4a3458],
    ['orange', 'برتقالي', 0x7a4a28],
    ['teal', 'فيروزي', 0x2c5058],
    ['ivory', 'عاجي', 0xc8bca4],
    ['brown', 'بني', 0x4a3424],
    ['grey', 'رمادي', 0x5a5c60],
    ['black', 'أسود', 0x1c1c1e],
    ['rose', 'وردي داكن', 0x6a3a48]
].map(([id, name, color]) => ({ id, name, color, price: 0 }));
export const METALS = [
    ['steel', 'فولاذ', 0x8e949c, 0],
    ['iron', 'حديد داكن', 0x4a4e54, 0],
    ['copper', 'نحاس', 0x8a5438, 0],
    ['bronze', 'برونز', 0x7a6234, 0],
    ['goldm', 'ذهب', 0xb08a42, 0]
].map(([id, name, color, price]) => ({ id, name, color, price }));

export const PIECES = ['helmet', 'plume', 'armor', 'gloves', 'shieldFace', 'weaponLook', 'emblem'];

const S = (id, name, cloth, cloth2, metal, pieces, unlock) => ({ id, name, colors: { cloth, cloth2, metal }, pieces, unlock });
export const SKINS = [
    S('recruit', 'المجند', 'brown', 'ivory', 'steel', { helmet: 'open', plume: 'none' }, {}),
    S('guard', 'الحارس الأزرق', 'blue', 'grey', 'steel', { helmet: 'great', plume: 'short' }, {}),
    S('arena', 'فارس الساحة', 'crimson', 'gold', 'steel', { helmet: 'great', plume: 'tall' }, { price: 300 }),
    S('desert', 'حارس الصحراء', 'ivory', 'brown', 'bronze', { helmet: 'turban', plume: 'none' }, { price: 500 }),
    S('forest', 'صياد الغابة', 'olive', 'brown', 'iron', { helmet: 'hood', plume: 'none' }, { price: 500 }),
    S('lava', 'ابن الحمم', 'black', 'orange', 'iron', { helmet: 'great', plume: 'none', armor: 'cracked' }, { price: 600 }),
    S('city', 'حارس المدينة', 'grey', 'ivory', 'copper', { helmet: 'open', plume: 'short', armor: 'checks' }, { price: 500 }),
    S('falcon', 'الصقر', 'ivory', 'gold', 'steel', { helmet: 'wings', plume: 'none' }, { price: 800 }),
    S('night', 'فارس الليل', 'black', 'violet', 'iron', { helmet: 'closed', plume: 'short' }, { price: 800 }),
    S('iron', 'الدرع الحديدي', 'grey', 'black', 'iron', { helmet: 'closed', plume: 'none', armor: 'heavy' }, { price: 700 }),
    S('duelist', 'المبارز', 'teal', 'black', 'steel', { helmet: 'open', plume: 'tall', gloves: 'long' }, { price: 700 }),
    S('general', 'اللواء', 'gold', 'crimson', 'goldm', { helmet: 'wings', plume: 'tall', emblem: 'banner' }, { price: 900 })
];
export const skinById = id => SKINS.find(s => s.id === id) || SKINS[1];
// vinish.dev knight bodies. Plate is free. The others are bought with gold. Cosmetic only.
export const KNIGHTS = [
    { id: 'plate', name: 'فارس الصفيح', file: 'plate-armour-knight' },
    { id: 'black', name: 'الفارس الأسود', file: 'black-knight' },
    { id: 'great', name: 'فارس الخوذة الكبرى', file: 'great-helm-knight' },
    { id: 'brigandine', name: 'فارس الجسرندين', file: 'brigandine-knight' },
    { id: 'chain', name: 'فارس الزرد', file: 'chain-mail-knight' }
];
export const PLUMES = [
    ['crimson', 'قرمزي', 0xa31d28],
    ['ivory', 'عاجي', 0xe6dcc4],
    ['gold', 'ذهبي', 0xc4a15a],
    ['blue', 'أزرق', 0x2a5a9a],
    ['black', 'أسود', 0x1c1c1e],
    ['green', 'أخضر', 0x2f6a3a],
    ['violet', 'بنفسجي', 0x5a3a78],
    ['white', 'أبيض', 0xf2f0ea]
].map(([id, name, color]) => ({ id, name, color }));
export const knightById = id => KNIGHTS.find(k => k.id === id) || KNIGHTS[0];
export const plumeById = id => PLUMES.find(p => p.id === id) || PLUMES[0];
// Rank reward pieces. Cosmetic only, shown once the rank is reached.
export const RANK_PIECES = [
    { id: 'crest-major', rank: 11, name: 'شارة الرائد' },
    { id: 'helmet-colonel', rank: 12, name: 'خوذة المقدم' },
    { id: 'banner', rank: 13, name: 'راية العقيد' },
    { id: 'shield-brigadier', rank: 14, name: 'ترس العميد' }
];

export function shopPrice(kind, id) {
    return TUNE.shop[kind]?.[id] ?? 0;
}
// Does the profile own this item? Prices are checked against what was bought.
export function owns(profile, kind, id) {
    if (kind === 'weapon' || kind === 'shield' || kind === 'knight') {
        if (shopPrice(kind, id) === 0 && (kind !== 'shield' || id === 'none') && (kind !== 'weapon' || id === 'sword') && (kind !== 'knight' || id === 'plate'))
            return true;
        if (kind === 'shield' && id === 'none') return true;
        if (profile?.keptGear) return true;
        return !!profile?.bought?.includes(kind + ':' + id);
    }
    if (kind === 'skin') {
        const s = SKINS.find(x => x.id === id);
        if (!s) return false;
        const u = s.unlock;
        const price = shopPrice('skin', id) || u.price;
        if (price) return profile.bought.includes('skin:' + id) || (profile.kept || []).includes(id);
        return true;
    }
    const item = (kind === 'cloth' ? CLOTHS : METALS).find(x => x.id === id);
    if (!item) return false;
    if (item.price === null) return profile.rank >= 15;
    return !item.price || profile.bought.includes(kind + ':' + id);
}
// Incoming online look. Unknown ids and rank-locked items the claimed rank cannot hold are dropped.
export function cleanLookPacket(a) {
    if (!Array.isArray(a)) return null;
    const weapon = typeof a[0] === 'string' ? a[0] : 'longsword';
    const shield = typeof a[1] === 'string' ? a[1] : 'none';
    const rank = Number.isInteger(a[6]) ? Math.min(15, Math.max(1, a[6])) : 1;
    const skin = SKINS.some(s => s.id === a[2]) ? a[2] : 'guard';
    const cloth = CLOTHS.some(c => c.id === a[3]) ? a[3] : null;
    const cloth2 = CLOTHS.some(c => c.id === a[4]) ? a[4] : null;
    const metal = METALS.some(m => m.id === a[5]) ? a[5] : null;
    const knight = KNIGHTS.some(k => k.id === a[7]) ? a[7] : 'plate';
    const plume = PLUMES.some(p => p.id === a[8]) ? a[8] : 'crimson';
    return { weapon, shield, skin, cloth, cloth2, metal, rank, knight, plume };
}
export const priceOf = (kind, id) =>
    shopPrice(kind, id) ||
    (kind === 'skin'
        ? shopPrice('skin', id) || SKINS.find(s => s.id === id)?.unlock.price
        : (kind === 'cloth' ? CLOTHS : METALS).find(x => x.id === id)?.price) ||
    0;
