import { record } from '../net/profile.js';
// Training round: movement, strikes, counters, signature, stamina and the low-HP strike.
import { G } from '../core/shared.js';
import { $, store } from '../core/storage.js';
import { angDiff } from '../core/math.js';
import { launch } from './match.js';
import { banner } from '../ui/hud.js';
import { leaveToMain } from '../net/sync.js';

export const STEPS = [
    { text: 'تحرّك بعصا التحكم واقترب من خصمك', need: { near: 1 } },
    { text: 'أصبه بضربة جانبية وفوقية وطعنة', need: { slash: 1, overhead: 1, thrust: 1 } },
    { text: 'المس الزر لضربة خفيفة، ثم أبقه مضغوطاً لحظة لضربة ثقيلة', need: { heavy: 1 } },
    { text: 'الجانبية تُتفادى بالانحناء، والطعنة بالصد، والفوقية بالمراوغة. أتقن التوقيت 3 مرات', need: { guard: 1, perfect: 3 }, attacks: true },
    { text: 'بعد التوقيت المثالي اضرب فوراً: ضربة مرتدة مرتين', need: { riposte: 2 }, attacks: true },
    { text: 'أثناء تجهيز ضربتك اضغط ضربة أخرى لتبديلها، مرتين', need: { morph: 2 } },
    { text: 'وأنت في وضع الصد اضرب بنفس نوع ضربته: هجوم مضاد', need: { counter: 1 }, attacks: true },
    { text: 'تفادَ ضربته، ثم استخدم الضمادة', need: { dodge: 1, bandage: 1 }, attacks: true },
    { text: 'أصب بضربة السلاح المميزة', need: { signature: 1 } },
    { text: 'اضرب حتى تنخفض اللياقة، ثم انتظر حتى تعود', need: { stamina: 1 } },
    { text: 'عندما تنخفض صحتك، وجّه ضربة العودة الحمراء', need: { surge: 1 } }
];

function draw() {
    const t = G.training;
    if (!t) return;
    const s = STEPS[t.step];
    const total = Object.values(s.need).reduce((a, b) => a + b, 0),
        done = Object.keys(s.need).reduce((a, k) => a + Math.min(s.need[k], t.got[k] || 0), 0);
    $('train-text').textContent = s.text;
    $('train-mark').textContent = `${t.step + 1}/${STEPS.length}` + (total > 1 ? ` · ${done}/${total}` : '');
}
function begin(step) {
    G.training = { step, got: {}, next: 2, wait: 0 };
    if (STEPS[step].need.bandage && G.player) {
        G.player.hp = 60;
        G.player.bandages = 1;
    }
    if (STEPS[step].need.surge && G.player) {
        G.player.hp = 28;
        G.player.surgeUsed = false;
    }
    draw();
}
export function startTraining() {
    store.set('training-offered', '1');
    $('train-offer').classList.add('hidden');
    launch(1);
    begin(0);
    $('train-bar').classList.remove('hidden');
    opponent().name = 'فارس التدريب';
    $('n-e1').textContent = 'فارس التدريب';
}
const opponent = () => G.player.target;
export function stopTraining() {
    G.training = null;
    $('train-bar').classList.add('hidden');
}
export function trainingEvent(name) {
    const t = G.training;
    if (!t || !(name in STEPS[t.step].need)) return;
    // ثلاث صدّات مثالية تأتي بعد صدّة عادية
    t.got[name] = (t.got[name] || 0) + 1;
    draw();
    const need = STEPS[t.step].need;
    if (Object.keys(need).every(k => (t.got[k] || 0) >= need[k])) {
        if (t.step + 1 < STEPS.length) {
            banner('أحسنت', `${t.step + 1}/${STEPS.length}`);
            begin(t.step + 1);
        } else {
            store.set('trained', '1');
            record({ id: 'training', result: 'training' });
            leaveToMain();
            $('train-done').classList.remove('hidden');
        }
    }
}
// المدرب: يقف في الخطوات الأولى، ويهاجم ببطء يتدرّج إلى العادي حين تتطلب الخطوة ذلك
export function trainerThink(k, dt) {
    const t = G.training,
        me = G.player;
    k.moveX = k.moveZ = 0;
    k.target = me;
    k.hp = 100;
    k.stam = 100;
    me.hp = Math.max(me.hp, STEPS[t.step].need.surge ? 20 : 30);
    if (STEPS[t.step].need.stamina) {
        if (me.stam < 40) t.spent = true;
        if (t.spent && me.stam > 70) trainingEvent('stamina');
    } else me.stam = Math.max(me.stam, 45);
    const dx = me.pos.x - k.pos.x,
        dz = me.pos.z - k.pos.z,
        dist = Math.hypot(dx, dz) || 1;
    if (t.step === 0 && dist < 2.6 && G.phase === 'fight') return trainingEvent('near');
    if (!STEPS[t.step].attacks) return;
    if (dist > 2.2) {
        k.moveX = (dx / dist) * 0.7;
        k.moveZ = (dz / dist) * 0.7;
    }
    if (k.st === 'idle' && (t.next -= dt) <= 0 && dist < 2.5 && Math.abs(angDiff(Math.atan2(dx, dz), k.yaw)) < 0.5) {
        t.next = 2;
        const type = ['right', 'overhead', 'thrust', 'left'][(t.wait = (t.wait + 1) % 4)];
        if (k.strike(type)) {
            const slow = Math.max(1, 1.9 - 0.3 * (t.got.perfect || 0) - (t.step > 3 ? 0.5 : 0));
            k.dur *= slow;
            k.windT = k.dur * 0.8;
        }
    }
}
