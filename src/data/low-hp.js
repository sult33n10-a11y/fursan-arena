// One comeback strike per bout when health is under the line in tune.js.
import { TUNE } from './tune.js';

export const LOW_HP = { hp: TUNE.lowHp, damage: TUNE.lowHpDamage, stagger: TUNE.lowHpStagger };
export const lowHp = hp => hp < LOW_HP.hp;
