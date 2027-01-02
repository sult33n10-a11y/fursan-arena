// Shield shatter and helmet knock-off. The victim's device decides; other devices only show the result.
import { TUNE } from '../data/tune.js';
import { WEAPONS, family, guardOf } from '../data/weapons.js';
import { emit } from './hooks.js';

export function strongHit(from, type, heavy) {
    const weapon = WEAPONS[from.loadout?.weapon] || WEAPONS.sword;
    if (from.surge) return true;
    if (weapon.signature === family(type)) return true;
    // Any held heavy strike is a strong hit, and so is a heavy-weapon heavy.
    return !!heavy;
}

export function noteGearHit(victim, from, kind, type, heavy) {
    if (!victim || !strongHit(from, type, heavy)) return;
    const blocked = kind === 'guard' || kind === 'crush' || kind === 'perfect';
    if (blocked && victim.loadout?.shield !== 'none' && !victim.shieldBroken) {
        victim.shieldHits = (victim.shieldHits || 0) + 1;
        if (victim.shieldHits >= TUNE.gearBreak.shieldHits) breakShield(victim);
        else {
            victim.shieldCracked = true;
            emit('gear', { who: victim, shield: 'crack' });
        }
    }
    const head = type === 'overhead' || kind === 'hit';
    if (head && !victim.helmetOff) {
        victim.helmetHits = (victim.helmetHits || 0) + 1;
        if (victim.helmetHits >= TUNE.gearBreak.helmetHits) knockHelmet(victim);
    }
}

export function breakShield(victim) {
    if (!victim || victim.shieldBroken || victim.loadout?.shield === 'none') return;
    victim.shieldBroken = true;
    victim.shieldCracked = true;
    victim.guard = guardOf(victim.loadout, true);
    emit('gear', { who: victim, shield: 'break' });
    emit('sfx', { name: 'playShieldBreak', args: [victim.loadout.shield, victim.pos] });
    emit('sparks', { pos: { x: victim.pos.x, y: victim.pos.y + 1.15, z: victim.pos.z }, color: 0xffe1a8, count: 18, speed: 8 });
}

export function knockHelmet(victim) {
    if (!victim || victim.helmetOff) return;
    victim.helmetOff = true;
    emit('gear', { who: victim, helmet: 'off' });
    emit('sfx', { name: 'playHelmetOff', args: [victim.pos] });
}

export function applyGearState(victim, shieldHits, helmetHits, shieldBroken, helmetOff) {
    if (!victim) return;
    victim.shieldHits = shieldHits || 0;
    victim.helmetHits = helmetHits || 0;
    victim.shieldCracked = victim.shieldHits > 0;
    if (shieldBroken) breakShield(victim);
    else if (victim.shieldCracked) emit('gear', { who: victim, shield: 'crack' });
    if (helmetOff) knockHelmet(victim);
}
