import { count, countStrike } from '../match/record.js';
import { trainingEvent } from '../match/training.js';
import { MORPH, blockDrainThisStep, canMorph, counterActive, counterFor, counterPerfect, mayRegen, morphTiming } from './rules.js';
import { DIFF } from '../ai/ai.js';
import { outcome, tmpQ, tmpV } from './outcome.js';
import { breakVoxel, collide, pillarBetween } from './physics.js';
import { POSES, UP, blendPose, pose } from './poses.js';
import { angDiff, clamp, lerp, rand } from '../core/math.js';
import { Quaternion, Vector3 } from '../core/vec.js';
import { G } from '../core/shared.js';
import { ATTACK_DATA, BANDAGE, CHARGEABLE, CLASH_CHANCE, HEAVY, PARRY, WALK_SPEED, family, sameKindStrike } from '../data/combat.js';
import { DEFAULT_LOADOUT, WEAPONS, blockCost, cleanLoadout, gearWeight, guardOf, rawDamage, stopsAtFirst, strikeStats, throughBlock } from '../data/weapons.js';
import { TUNE } from '../data/tune.js';
import { moveRemote, netEvent, netHitAttempt } from '../net/sync.js';
import { netBreak } from '../net/sync.js';
import { LOW_HP, lowHp } from '../data/low-hp.js';
import { startKillCam } from '../match/replay.js';
import { noteGearHit } from './gear.js';
import { shake } from '../match/state.js';
import { emit, world } from './hooks.js';

export let TRAIL_N, fighters, Knight;

// sword raised high, held out to the side, or planted in front
let cheers;
function cheerPose(i) {
    cheers ||= [pose([0.1, 0.75, 0.25], [0, 1, 0.1]), pose([-0.55, 0.45, 0.2], [-0.8, 0.6, 0]), pose([0, 0.1, 0.45], [0, -1, 0.15])];
    return cheers[i];
}
export function setup1() {
    TRAIL_N = 14;
    G.swingCounter = 0;
    fighters = [];

    Knight = class Knight {
        constructor(team, slot, name) {
            this.team = team;
            this.slot = slot;
            this.name = this.baseName = name;
            this.id = 0;
            this.local = true;
            this.bot = true;
            this.frozen = false;
            this.net = null;
            this.q = 0;
            this.pos = new Vector3();
            this.vel = new Vector3();
            this.push = new Vector3();
            this.moveX = 0;
            this.moveZ = 0;
            this.quat = new Quaternion();
            this.yaw = 0;
            this.pose = pose([0, 0, 0.4], [0, 1, 0]);
            this.from = pose([0, 0, 0.4], [0, 1, 0]);
            this.body = 0.86 + (((slot + 3) * 0.17 + (team === 'red' ? 0.2 : 0.05)) % 0.3);
            this.stride = 0;
            this.phase = Math.random() * 6;
            this.tip = new Vector3();
            this.hilt = new Vector3();
            this.loadout = { ...DEFAULT_LOADOUT };
            this.guard = guardOf(this.loadout);
            this.build();
            this.reset(0, 0, 0);
        }
        setLoadout(l) {
            const next = cleanLoadout(l);
            if (next.weapon === this.loadout.weapon && next.shield === this.loadout.shield) return;
            this.loadout = next;
            this.guard = guardOf(next);
            this.mountWeapon();
        }
        stats(type) {
            return strikeStats(this.loadout, type, this.attack === type ? !!this.charged : false);
        }
        becomeHeavy() {
            if (this.charged || this.morphed || !this.attack) return;
            const light = strikeStats(this.loadout, this.attack, false);
            this.charged = true;
            const heavy = strikeStats(this.loadout, this.attack, true);
            this.power *= heavy.dmg / Math.max(0.01, light.dmg);
            this.dur = Math.max(this.t + 0.14, heavy.wind * (this.swingSpeed || 1));
            this.spend(Math.max(0, heavy.stam - light.stam));
            this.glint = 0.32;
            emit('sfx', { name: 'playWhoosh', args: [0.55, this.pos] });
        }
        reset(x, z, yaw) {
            this.pos.set(x, world.height(x, z), z);
            this.vel.set(0, 0, 0);
            this.push.set(0, 0, 0);
            this.yaw = yaw;
            this.quat.setFromAxisAngle(UP, yaw);
            this.hp = 100;
            this.stam = 100;
            this.regenWait = 0;
            this.alive = true;
            this.st = 'idle';
            this.t = 0;
            this.dur = 0;
            this.attack = null;
            this.queued = null;
            this.wantParry = false;
            this.parryCd = 0;
            this.q = 0;
            this.net = null;
            this.netSwing = -1;
            this.predict = 0;
            this.behind = 0;
            this.riposte = 0;
            this.invuln = 0;
            this.holding = null;
            this.charged = false;
            this.counter = 0;
            this.armor = false;
            this.morphed = false;
            this.surge = false;
            this.surgeUsed = false;
            this.shieldHits = 0;
            this.helmetHits = 0;
            this.shieldBroken = false;
            this.shieldCracked = false;
            this.helmetOff = false;
            this.guard = guardOf(this.loadout);
            this.restoreGear?.();
            this.windStart = 0;
            this.swingSpeed = 1;
            this.glint = 0;
            this.poise = 0;
            this.sinceHit = 99;
            this.bandages = 1;
            this.windT = 1;
            this.dead = 0;
            this.layBlood = 0;
            this.target = null;
            this.hitSet = new Set();
            this.hitPose = 'hit';
            this.blockDir = null;
            this.ai = {
                next: rand(0.6, 1.4),
                side: Math.random() < 0.5 ? 1 : -1,
                sideT: 1,
                seen: 0,
                parryAt: -1,
                dashAt: -1,
                crouchAt: -1,
                feintAt: -1,
                release: 0,
                stuck: 0,
                lastX: x,
                lastZ: z
            };
            blendPose(this.pose, POSES.guard, POSES.guard, 1);
            this.trailPts.length = 0;
            this.fall.rotation.set(0, 0, 0);
            this.fall.position.set(0, 0, 0);
        }
        set(st, dur) {
            this.q++;
            this.st = st;
            this.t = 0;
            this.dur = dur;
            blendPose(this.from, this.pose, this.pose, 1);
        }
        spend(n) {
            this.stam = Math.max(0, this.stam - n);
            this.regenWait = 0.85;
        }
        get busy() {
            return this.st !== 'idle';
        }

        // ---------- أوامر القتال ----------
        strike(type) {
            if (!this.alive) return false;
            // ضغطة أثناء التجهيز: تبديل الضربة إن سمحت القاعدة، وإلا تبقى هي الضربة التالية
            if (this.st === 'windup') {
                if (canMorph(this, type)) return this.morph(type);
                if (type !== this.attack) this.queued = type;
                return false;
            }
            const late = this.st === 'recover' && this.t > this.dur * 0.35;
            // هجوم مضاد: من وضع الصد بنفس نوع ضربة الخصم القادمة
            const counter =
                (this.st === 'parry' || this.st === 'parryEnd') &&
                this.riposte <= 0 &&
                fighters.some(
                    f =>
                        f.team !== this.team &&
                        (f.st === 'windup' || f.st === 'active') &&
                        f.attack &&
                        family(f.attack) === family(type) &&
                        f.pos.distanceTo(this.pos) < 3.5
                );
            if (this.st === 'active' || (this.st === 'recover' && !late) || (this.st === 'parryEnd' && !counter)) {
                this.queued = type;
                return false;
            }
            if (this.st !== 'idle' && this.st !== 'parry' && !late && !counter) return false;
            const a = strikeStats(this.loadout, type, false);
            if (this.stam < a.stam * 0.6) {
                if (this === G.player && !G.demo) {
                    emit('stamina');
                    emit('popup', { text: 'لا طاقة!', color: '#7dd3fc', who: this });
                }
                return false;
            }
            const combo = late && this.landed;
            this.spend(a.stam);
            this.attack = type;
            this.queued = null;
            this.landed = false;
            this.hitSet.clear();
            this.swing = ++G.swingCounter;
            this.power = this.riposte > 0 ? 1.35 : 1;
            this.surge = !this.surgeUsed && lowHp(this.hp);
            if (this.surge) {
                this.surgeUsed = true;
                this.power *= LOW_HP.damage;
                emit('sfx', { name: 'playSurge', args: [this.pos] });
            }
            this.fromRiposte = this.riposte > 0;
            if (this.fromRiposte && this === G.player) count('ripostes');
            this.charged = false;
            this.armor = this.riposte > 0;
            this.counter = counter ? 0.7 : 0;
            const speed = this.riposte > 0 ? 0.5 : combo ? 0.82 : 1;
            this.riposte = 0;
            this.morphed = false;
            this.windStart = 0;
            this.swingSpeed = speed;
            this.set('windup', a.wind * speed);
            this.windT = this.dur * 0.8;
            return true;
        }
        // نفس الضربة (نفس رقم السيف ونفس قائمة من أُصيبوا) بشكل آخر
        morph(type) {
            const next = morphTiming(this.t, this.dur, this.stats(type).wind, this.swingSpeed);
            this.spend(MORPH.cost);
            this.attack = type;
            this.morphed = true;
            this.holding = null;
            this.queued = null;
            this.set('windup', next.dur);
            this.t = this.windStart = next.t;
            this.windT = Math.max(next.t + 0.1, next.dur * 0.8);
            this.morphFx();
            if (this === G.player) trainingEvent('morph');
            if (this === G.player) count('morphs');
            if (this === G.player && !G.demo) emit('popup', { text: 'تبديل', color: '#fde68a', who: this });
            return true;
        }
        morphFx() {
            this.glint = 0.18;
            emit('sfx', { name: 'playScrape', args: [this.pos] });
        }
        parry() {
            if (!this.alive) return;
            // الضغط على الصد أثناء التجهيز = خداع (Feint)
            if (this.st === 'windup') {
                if (this.t < this.dur * 0.72 && this.stam > 10) {
                    this.spend(10);
                    this.attack = null;
                    this.set('parryEnd', 0.12);
                    if (this === G.player && !G.demo) emit('popup', { text: 'خداع', color: '#fde68a', who: this });
                }
                return;
            }
            const late = this.st === 'recover' && this.t > this.dur * 0.45;
            if ((this.st !== 'idle' && this.st !== 'heal' && !late) || this.parryCd > 0) return;
            this.attack = null;
            this.queued = null;
            this.set('parry', this.guard.hold);
        }
        endParry() {
            if (this.st === 'parry') {
                this.parryCd = 0.25;
                this.set('parryEnd', PARRY.recover);
            }
        }
        dash(x, z) {
            if (this.alive && this.stam < this.guard.dodge * 0.67 && this === G.player && !G.demo) emit('stamina');
            if (!this.alive || this.stam < this.guard.dodge * 0.67) return;
            const early = this.st === 'windup' && this.t < this.dur * 0.5;
            if (this.st !== 'idle' && this.st !== 'parry' && this.st !== 'parryEnd' && this.st !== 'heal' && !early) return;
            const l = Math.hypot(x, z);
            if (l < 0.2) {
                x = -Math.sin(this.yaw);
                z = -Math.cos(this.yaw);
            } else {
                x /= l;
                z /= l;
            }
            this.spend(this.guard.dodge);
            this.attack = null;
            this.set('dash', this.guard.dash ?? TUNE.dash);
            if (this === G.player && G.training && fighters.some(f => f !== this && (f.st === 'windup' || f.st === 'active'))) trainingEvent('dodge');
            this.invuln = TUNE.counter.dodge.active;
            this.dashX = x;
            this.dashZ = z;
            emit('sfx', { name: 'playWhoosh', args: [0.6, this.pos] });
            emit('ripple', { x: this.pos.x, z: this.pos.z });
            emit('dust', { pos: this.pos, strength: 1.1 + gearWeight(this.loadout, this.knightId), dir: { x: this.dashX, z: this.dashZ } });
            if (this === G.player && !G.demo) G.blurKick = 1;
        }
        // Duck is the timed counter for a side strike only. One hook: controls, bots and the network all call this.
        crouch() {
            const cost = this.guard.dodge;
            if (this.alive && this.stam < cost * 0.67 && this === G.player && !G.demo) emit('stamina');
            if (!this.alive || this.stam < cost * 0.67) return;
            const early = this.st === 'windup' && this.t < this.dur * 0.5;
            if (this.st !== 'idle' && this.st !== 'parry' && this.st !== 'parryEnd' && this.st !== 'heal' && !early) return;
            this.spend(cost);
            this.attack = null;
            this.queued = null;
            const w = gearWeight(this.loadout, this.knightId);
            const recover = TUNE.weight.lightRecover + (TUNE.weight.heavyRecover - TUNE.weight.lightRecover) * w;
            this.set('crouch', TUNE.counter.duck.dur + recover * 0.35);
            emit('sfx', { name: 'playWhoosh', args: [1.35, this.pos] });
            if (this === G.player && !G.demo) G.blurKick = 0.45;
        }

        bandage() {
            if (!this.alive || this.st !== 'idle' || !this.bandages || this.hp > 94) return false;
            this.bandages--;
            this.set('heal', BANDAGE.time);
            if (this === G.player) trainingEvent('bandage');
            if (this === G.player) count('bandages');
            emit('sfx', { name: 'playBandage', args: [this.pos] });
            return true;
        }
        // يُستدعى على جهاز صاحب الفارس المضروب فقط: يحسم النتيجة ثم يطبقها ويبلغ البقية
        receive(from, type, power, ox, oz, oy) {
            power = power || 1;
            const a = from.stats(type),
                heavy = !!from.charged;
            const vx = ox !== undefined ? ox : this.pos.x,
                vz = oz !== undefined ? oz : this.pos.z,
                vy = oy !== undefined ? oy : this.yaw;
            const nx = vx - from.pos.x,
                nz = vz - from.pos.z,
                nl = Math.hypot(nx, nz) || 1;
            const facing = (Math.sin(vy) * -nx + Math.cos(vy) * -nz) / nl;
            const ready = this.st === 'windup' && facing > 0.15;
            const answer = counterFor(type);
            const ducking = answer === 'duck' && this.st === 'crouch' && counterActive('duck', this.t);
            const blocking = answer === 'block' && this.st === 'parry' && facing > 0.15 && counterActive('block', this.t);
            const dodging = answer === 'dodge' && this.st === 'dash' && counterActive('dodge', this.t);
            let kind = 'hit',
                dmg = 0;
            if (ducking) kind = counterPerfect('duck', this.t) ? 'perfect' : 'dodge';
            else if (dodging) kind = counterPerfect('dodge', this.t) ? 'perfect' : 'dodge';
            else if (this.alive && from.alive && this.st === 'active' && this.attack && sameKindStrike(this.attack, type) && Math.random() < CLASH_CHANCE)
                kind = 'clash';
            else if (ready && this.counter > 0 && family(type) === family(this.attack)) kind = 'counter';
            else if (ready && this.armor)
                kind = 'armor'; // المرتدة تحمي صاحبها من ضربة واحدة أثناء تجهيزها
            else if (blocking)
                kind =
                    counterPerfect('block', this.t) ||
                    this.t <= this.guard.perfect + (this.loadout.weapon === 'longsword' ? 0.03 : 0) + (WEAPONS[this.loadout.weapon].perfectBonus || 0)
                        ? 'perfect'
                        : this.stam <= blockCost(from.loadout, this.loadout, type, from.charged)
                          ? 'crush'
                          : 'guard';
            if (kind === 'hit' || kind === 'guard' || kind === 'crush') {
                let raw = rawDamage(from.loadout, type, { power, roll: 0.93 + Math.random() * 0.14, distance: nl, heavy: !!from.charged });
                if (from.bot && !this.bot) raw *= DIFF[G.difficulty].dmg;
                // a block lets part of the damage through but never takes the last point of health
                if (kind === 'hit') dmg = Math.max(1, Math.round(raw * (facing < -0.35 ? 1.3 : 1)));
                else dmg = Math.max(0, Math.min(Math.floor(this.hp) - 1, throughBlock(raw, this.loadout, from.charged, from.loadout, this.shieldBroken)));
            }
            outcome(this, from, kind, dmg, heavy, type);
            if (this.local) noteGearHit(this, from, kind, type, heavy);
            netEvent(this, from, kind, dmg, heavy, type);
        }
        die(from) {
            this.alive = false;
            if (!G.demo && (this === G.player || fighters.filter(f => f.alive).length <= 1)) startKillCam(this, !!from?.surge);
            this.attack = null;
            emit('sfx', { name: 'playDeath', args: [this] });
            emit('sfx', { name: 'cheer', args: [true] });
            this.dead = 0.001;
            this.set('dead', 1);
            this.surge = false;
            emit('ring', { pos: this.pos.clone().setY(this.pos.y + 0.9), team: this.team, scale: 3.4 });
            emit('dust', { pos: this.pos, strength: 1.6, dir: { x: 0, z: 0 } });
            shake(0.22 + (from ? (WEAPONS[from.loadout?.weapon]?.knockback || 1) * 0.08 : 0));
            if (!G.demo) {
                G.slowMo = 0.55;
                emit('popup', { text: this === G.player ? 'سقطت!' : 'سقط ' + this.name, color: '#f87171', who: this, big: true });
            }
            if (from && from.ai) from.ai.next = 1;
        }

        // ---------- التحديث ----------
        update(dt) {
            if (this.frozen) {
                if (!G.visHold) this.animate(dt);
                return;
            }
            this.t += dt;
            this.predict -= dt;
            this.counter -= dt;
            this.invuln -= dt;
            this.parryCd -= dt;
            this.riposte -= dt;
            this.regenWait -= dt;
            this.poise -= dt;
            this.sinceHit += dt;
            this.glint -= dt;
            if (this.alive && mayRegen({ st: this.st, t: this.t, regenWait: this.regenWait })) this.stam = Math.min(100, this.stam + this.guard.regen * dt);
            const a = this.attack && this.stats(this.attack);
            switch (this.st) {
                case 'windup':
                    // Tap stays light. Holding past the tuned time turns the same strike heavy.
                    if (!this.charged && !this.morphed && this.holding === this.attack && this.t >= TUNE.strike.hold) this.becomeHeavy();
                    if ((this.charged || this.holding !== this.attack || this.morphed) && this.t >= this.dur) {
                        this.set('active', a.act);
                        if (this === G.player) countStrike(this.attack);
                        emit('sfx', {
                            name: 'playWhoosh',
                            args: [
                                ((a.heavy || this.charged ? 0.8 : 1.15) / Math.sqrt(WEAPONS[this.loadout.weapon].windup)) *
                                    (WEAPONS[this.loadout.weapon].tone || 1),
                                this.pos
                            ]
                        });
                        if (this.charged || Math.random() < 0.45) emit('sfx', { name: 'playEffort', args: [this, this.charged] });
                        if (this === G.player && !G.demo) G.blurKick = 0.7;
                    }
                    break;
                case 'active':
                    this.sweep(a);
                    if (this.st === 'active' && this.t >= this.dur) {
                        if (this === G.player && !G.demo && !this.hitSet.size) {
                            const near = Math.min(...fighters.filter(e => e.team !== this.team && e.alive).map(e => e.pos.distanceTo(this.pos)));
                            emit('popup', { text: near > a.range ? 'خارج المدى' : 'أخطأت', color: '#cbd5e1', who: this });
                        }
                        this.set('recover', a.rec * (this.landed ? 0.85 : 1.1));
                    }
                    break;
                case 'recover':
                    if (this.queued && this.t > this.dur * 0.36) {
                        const q = this.queued;
                        this.queued = null;
                        if (this.strike(q)) break;
                    }
                    if (this.t >= this.dur) {
                        this.attack = null;
                        this.set('idle', 0);
                    }
                    break;
                case 'parry': {
                    const drain = blockDrainThisStep(this.loadout.shield, this.t, dt);
                    if (drain > 0) {
                        this.spend(drain);
                        if (this.stam <= 0) {
                            this.endParry();
                            if (this === G.player && !G.demo) {
                                emit('stamina');
                                emit('popup', { text: 'انقطع الصد', color: '#7dd3fc', who: this });
                            }
                            break;
                        }
                    }
                    if (this.t >= this.dur) this.endParry();
                    break;
                }
                case 'parryEnd':
                    if (this.queued && (this.riposte > 0 || this.t >= this.dur)) {
                        const q = this.queued;
                        this.queued = null;
                        this.set('idle', 0);
                        this.strike(q);
                        break;
                    }
                case 'heal':
                    if (this.st === 'heal') this.hp = Math.min(100, this.hp + (BANDAGE.heal / BANDAGE.time) * dt);
                case 'dash':
                case 'crouch':
                case 'hit':
                case 'stun':
                    if (this.t >= this.dur) {
                        this.queued = null;
                        this.set('idle', 0);
                    }
                    break;
            }
            this.move(dt);
            if (!G.visHold) this.animate(dt);
        }
        // النصل يعبر الأهداف زاويةً زاوية، فالضربة الجانبية تصيب من تمر به أولاً
        sweep(a) {
            if (!this.local) return; // صاحب الفارس فقط يكشف الضربات (الأونلاين) لتجنب الحساب المزدوج
            const k = this.t / this.dur;
            for (const e of fighters) {
                if (e.team === this.team || !e.alive || this.hitSet.has(e)) continue;
                const dx = e.pos.x - this.pos.x,
                    dz = e.pos.z - this.pos.z,
                    dist = Math.hypot(dx, dz);
                const rel = angDiff(Math.atan2(dx, dz), this.yaw);
                if (dist > a.range || Math.abs(rel) > a.arc) continue;
                if (stopsAtFirst(this.loadout, this.charged) && [...this.hitSet].some(h => h !== 'wood')) break;
                const need = a.side ? clamp(0.5 + (a.side * rel) / (a.arc * 2), 0.08, 0.92) : 0.4;
                if (k < need || pillarBetween(this.pos, e.pos)) continue;
                this.hitSet.add(e);
                if (e.local) e.receive(this, this.attack, this.power);
                else netHitAttempt(this, e, this.attack, this.power); // خصم أونلاين: محاولة إصابة تُحسم على جهازه
                if (this.st !== 'active') return;
                if (stopsAtFirst(this.loadout, this.charged)) break;
            }
            if (k > 0.4 && !this.hitSet.has('wood')) {
                const b = world.blocks.find(v => {
                    const dx = v.position.x - this.pos.x,
                        dz = v.position.z - this.pos.z;
                    return v.position.y < this.pos.y + 2 && Math.hypot(dx, dz) < 1.7 && Math.abs(angDiff(Math.atan2(dx, dz), this.yaw)) < 0.6;
                });
                if (b) {
                    this.hitSet.add('wood');
                    netBreak(b.userData.id);
                    breakVoxel(b);
                }
            }
        }
        move(dt) {
            if (!this.local) return moveRemote(this, dt);
            let mx = this.moveX,
                mz = this.moveZ,
                sp = 1;
            const st = this.st;
            if (st === 'windup') sp = 0.72;
            else if (st === 'active') sp = 0.35;
            else if (st === 'recover') sp = 0.55;
            else if (st === 'parry') sp = 0.5;
            else if (st === 'crouch') sp = 0.28;
            else if (st === 'stun' || st === 'hit' || st === 'dead') sp = 0;
            const slow = 1;
            const fx = Math.sin(this.yaw),
                fz = Math.cos(this.yaw);
            if (mx * fx + mz * fz < -0.3) sp *= 0.78;
            const load = gearWeight(this.loadout, this.knightId);
            let tx = mx * WALK_SPEED * this.guard.speed * sp * slow,
                tz = mz * WALK_SPEED * this.guard.speed * sp * slow;
            if (st === 'active') {
                tx += fx * 1.9;
                tz += fz * 1.9;
            }
            if (st === 'dash') {
                const s = TUNE.dashSpeed * (1 - (0.55 * this.t) / this.dur);
                this.vel.x = this.dashX * s;
                this.vel.z = this.dashZ * s;
            } else {
                const accel = TUNE.weight.lightAccel + (TUNE.weight.heavyAccel - TUNE.weight.lightAccel) * load;
                const k = 1 - Math.exp(-accel * dt);
                this.vel.x += (tx - this.vel.x) * k;
                this.vel.z += (tz - this.vel.z) * k;
            }
            this.pos.x += (this.vel.x + this.push.x) * dt;
            this.pos.z += (this.vel.z + this.push.z) * dt;
            this.push.multiplyScalar(Math.exp(-7 * dt));
            collide(this);
            this.pos.y = lerp(this.pos.y, world.height(this.pos.x, this.pos.z) + 0.015, 1 - Math.exp(-18 * dt));
            // 11. دوران سلس بالكواتيرنيون نحو الهدف
            if (this.alive && this.target && st !== 'stun') {
                const want = Math.atan2(this.target.pos.x - this.pos.x, this.target.pos.z - this.pos.z);
                const turn = TUNE.weight.lightTurn + (TUNE.weight.heavyTurn - TUNE.weight.lightTurn) * load;
                const rate = (st === 'active' ? 2.5 : st === 'windup' ? 8 : 11) * (this.guard.turn ?? 1) * turn;
                this.quat.slerp(tmpQ.setFromAxisAngle(UP, want), 1 - Math.exp(-rate * dt));
                tmpV.set(0, 0, 1).applyQuaternion(this.quat);
                this.yaw = Math.atan2(tmpV.x, tmpV.z);
            }
        }
    };
}
