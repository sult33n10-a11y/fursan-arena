// Pure combat rules: no Three.js and no UI, so they can be tested on their own.
import { family } from '../data/combat.js';
import { TUNE } from '../data/tune.js';

export const MORPH = { window: 0.6, minLeft: 0.3, cost: 8 };
export const POISE = { within: 1.5, time: 0.5 };
export const COUNTDOWN = 3;
export const BOT_OPENING = 1.5; // seconds of fighting before a bot may start a windup

// A windup can turn into a strike of another family, early enough and only once.
export function canMorph(k, type) {
    return (
        k.st === 'windup' &&
        !k.morphed &&
        !k.armor &&
        k.counter <= 0 &&
        k.t <= MORPH.window * k.dur &&
        family(type) !== family(k.attack) &&
        k.stam >= MORPH.cost
    );
}

// The new windup keeps the progress of the old one but always leaves a minimum to react to.
export function morphTiming(t, dur, wind, speed) {
    const next = Math.max(MORPH.minLeft, wind * speed);
    return { dur: next, t: Math.max(0, Math.min((t / dur) * next, next - MORPH.minLeft)) };
}

export function blockDrainPerSecond(shield) {
    const table = TUNE.blockDrain;
    return table[shield] ?? table.none;
}

// Stamina spent by one step of a held block. `t` is the time already spent in the block, after this step.
// Nothing is spent until the hold passes the grace period. The step that crosses the grace pays only the part after it.
export function blockDrainThisStep(shield, t, dt) {
    const grace = TUNE.blockGrace;
    if (!(dt > 0) || !(t > grace)) return 0;
    const start = Math.max(grace, t - dt);
    return blockDrainPerSecond(shield) * (t - start);
}

// A held block does not regenerate. That includes the whole grace, so a short block stays as cheap as before.
export function mayRegen({ st, t, regenWait }) {
    if (regenWait > 0) return false;
    if (st === 'parry' && t > TUNE.blockGrace) return false;
    if (st === 'parry') return false;
    return true;
}

// Which timed counter answers this strike. Side cuts share the duck.
export function counterFor(type) {
    if (type === 'left' || type === 'right') return TUNE.counter.side;
    if (type === 'thrust') return TUNE.counter.thrust;
    if (type === 'overhead') return TUNE.counter.overhead;
    return null;
}

// The reaction is inside its active window. `t` is seconds since the reaction started.
export function counterActive(kind, t) {
    const spec = TUNE.counter[kind];
    if (!spec) return false;
    const limit = spec.active ?? spec.window ?? 0;
    return t >= 0 && t <= limit;
}

export function counterPerfect(kind, t) {
    const spec = TUNE.counter[kind];
    return !!spec && t >= 0 && t <= spec.perfect;
}

// How the body answers a strike. The two side cuts share one reaction.
export function strikeReact(type) {
    if (type === 'left' || type === 'right') return 'side';
    if (type === 'overhead') return 'overhead';
    if (type === 'thrust') return 'thrust';
    return 'hit';
}

// Two hits close together give a short time in which the victim's action is not interrupted.
// The time starts when the stagger of the second hit ends. Returns whether this hit interrupts.
export function registerHit(v, stagger) {
    if (v.poise > 0) {
        v.sinceHit = 0;
        return false;
    }
    if (v.sinceHit <= POISE.within) v.poise = stagger + POISE.time;
    v.sinceHit = 0;
    return true;
}
