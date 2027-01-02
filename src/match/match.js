import { resetStats } from './record.js';
import { chooseMap, syncLoadouts } from './loadout.js';
import { ffaSpawns } from '../data/maps.js';
import { current, loadMap, resetBlocks } from '../scene/arena.js';
import { localProfile, record } from '../net/profile.js';
import { TUNE } from '../data/tune.js';
import { sendServer } from '../net/server/client.js';
import { stopTraining } from './training.js';
import { COUNTDOWN } from '../combat/rules.js';
import { sfx } from '../audio/sfx.js';
import { Knight, fighters } from '../combat/knight.js';
import { G } from '../core/shared.js';
import { $ } from '../core/storage.js';
import { crowdReact } from './crowd.js';
import { tourneyOver } from './tourney.js';
import { WINS, isFFA } from './state.js';
import { net } from '../net/common.js';
import { leaveRoom } from '../net/lobby.js';
import { nameFighter, sendRound } from '../net/sync.js';
import { FFA_N } from '../scene/knight-assets.js';
import { clearInput } from '../ui/controls.js';
import { banner, buildFFAScoreboard } from '../ui/hud.js';
import { applyLayout, editing } from '../ui/layout.js';
import { clearBlood } from '../scene/particles.js';

// خانات المباراة: 0 و2 فريق، 1 و3 الفريق الآخر؛ فريقك يظهر عندك أزرق دائماً
export function spawnTeams(n) {
    fighters.splice(0).forEach(f => f.dispose());
    const count =
        n === 3
            ? net.live && net.roster
                ? Math.max(
                      2,
                      net.roster.slots.reduce((top, s, i) => (s ? i + 1 : top), 0)
                  )
                : FFA_N
            : n === 4
              ? 8
              : n * 2;
    const side = net.live ? net.side : 0,
        me = Math.min(net.live ? net.slot : 0, count - 1);
    for (let i = 0; i < count; i++) {
        let team, name;
        if (n === 3) {
            team = i === me ? 'blue' : 'p' + (i + 1);
            name = i === me ? 'أنت' : net.live ? 'فارس' : 'فارس آلي';
        } else {
            const blue = i % 2 === side,
                second = blue ? i !== me : i > 1;
            team = blue ? 'blue' : 'red';
            name = i === me ? 'أنت' : net.live ? 'فارس' : 'فارس آلي';
        }
        const f = new Knight(team, i === me ? 0 : 1, name);
        f.id = i;
        f.bot = G.demo || i !== me;
        fighters.push(f);
    }
    G.player = fighters[me];
    G.player.celebration = localProfile().celebration || 'cheer';
    G.ally = n !== 3 ? fighters.find(f => f !== G.player && f.team === 'blue') || null : null;
    fighters.forEach(nameFighter);
}
export function resetRound() {
    resetBlocks();
    const ring = isFFA() ? ffaSpawns(current, fighters.length) : null;
    fighters.forEach(f => {
        if (isFFA()) {
            const { x, z } = ring[f.id];
            f.reset(x, z, Math.atan2(-x, -z));
        } else {
            const a = f.id % 2 === 0,
                x = G.mode === 2 ? (f.id > 1 ? 1.6 : -1.6) * (a ? 1 : -1) : 0;
            f.reset(x, a ? 4.6 : -4.6, a ? Math.PI : 0);
        }
    });
    fighters.forEach(f => {
        f.target = isFFA() ? (f.id + 1 < fighters.length ? fighters[f.id + 1] : fighters[0]) : fighters[f.id ^ 1];
    });
    G.timer = 120;
    G.hitStop = G.hitVis = G.slowMo = G.shakeAmt = 0;
    G.visHold = false;
    G.camYaw = G.player.yaw;
}
export function startMatch(n) {
    if (net.room) leaveRoom();
    launch(n);
}
export function launch(n) {
    clearBlood();
    stopTraining();
    sfx.init();
    G.demo = false;
    sfx.setLive(true);
    G.paused = false;
    G.mode = n;
    G.round = 1;
    G.scoreBlue = G.scoreRed = 0;
    G.scores = [0, 0, 0, 0, 0, 0];
    resetStats();
    chooseMap();
    spawnTeams(n);
    syncLoadouts();
    resetRound();
    clearInput();
    G.camReady = false;
    $('start-overlay').classList.add('hidden');
    hideResult();
    $('hud').classList.remove('hidden');
    const ffa = isFFA();
    const many = ffa || n === 4;
    $('ally-hud').classList.toggle('hidden', n === 1 || many);
    $('enemy2-hud').classList.toggle('hidden', n === 1 || n === 4);
    $('enemy1-hud').classList.toggle('hidden', many);
    $('score-blue').classList.toggle('hidden', ffa);
    $('score-red').classList.toggle('hidden', ffa);
    $('ffa-scoreboard').classList.toggle('hidden', !many);
    $('mode-badge').textContent = n === 1 ? '1 ضد 1' : n === 2 ? '2 ضد 2' : n === 4 ? '4 ضد 4' : 'حر للجميع';
    if (many) buildFFAScoreboard();
    applyLayout();
    beginIntro();
}
export function beginIntro() {
    G.phase = 'intro';
    G.phaseT = COUNTDOWN;
    G.count = 0;
    sfx.playDrums();
    countdown();
}
// العد 3-2-1 من زمن المقدمة نفسه، فيظهر عند الضيف كما عند المضيف
export function countdown() {
    if (G.demo || G.phase !== 'intro') return;
    const n = Math.min(COUNTDOWN, Math.ceil(G.phaseT));
    if (n < 1 || n === G.count) return;
    G.count = n;
    syncLoadouts();
    const title =
        G.mode === 1 ? 'الجولة ' + G.round + ' — أول من يفوز بجولتين' : G.mode === 3 ? 'آخر فارس يبقى يفوز بالمباراة' : 'آخر فريق يبقى يفوز بالمباراة';
    banner(String(n), title + ' — استعد');
}
export function startDemo() {
    stopTraining();
    net.live = false;
    G.demo = true;
    G.mode = 2;
    G.effects = false;
    loadMap('arena');
    sfx.setLive(false);
    spawnTeams(2);
    resetRound();
    G.phase = 'fight';
    G.camReady = false;
    $('hud').classList.add('hidden');
    $('lock-reticle').classList.add('hidden');
    $('threat-indicator').classList.add('hidden');
}
export function hideResult() {
    $('result-overlay').classList.add('hidden');
    $('result-overlay').classList.remove('flex');
}
export function openMenu() {
    if (editing || !$('settings').classList.contains('hidden')) return;
    const running = !G.demo && G.phase !== 'over';
    G.paused = running && !net.live;
    clearInput();
    if (!net.live) sfx.setLive(false);
    $('btn-resume').classList.toggle('hidden', !running);
    $('btn-resume').textContent = net.live ? 'العودة للمباراة الجارية' : 'متابعة المباراة';
    $('btn-quit-match').classList.toggle('hidden', !running);
    $('menu-live-note').classList.toggle('hidden', !(running && net.live));
    $('start-overlay').classList.remove('hidden');
}

export function startFight() {
    G.phase = 'fight';
    banner('قاتل!');
    sfx.playParryClang(true);
    sfx.cheer();
    sfx.startScore();
}
export function endRound(win) {
    sfx.stopScore();
    G.phase = 'end';
    G.phaseT = 2.4;
    if (isFFA()) {
        const winner = typeof win === 'number' && win >= 0 ? fighters[win] : null;
        sfx.playHorn(winner === G.player);
        fighters.forEach(f => {
            if (f.alive && f.local && f === winner) f.set('idle', 0);
        });
        banner(winner ? (winner === G.player ? 'فزت بالجولة' : 'فاز ' + winner.name) : 'تعادل', G.timer <= 0 ? 'انتهى الوقت' : '');
        return;
    }
    crowdReact('end');
    sfx.playHorn(win === 'blue');
    fighters.forEach(f => {
        if (f.alive && f.local && f.team === win) f.set('idle', 0);
    });
    banner(win === 'blue' ? 'فزت بالجولة' : win === 'red' ? 'خسرت الجولة' : 'تعادل', G.timer <= 0 ? 'انتهى الوقت' : '');
}
export function endForfeit(win) {
    if (!net.host || !net.live || G.phase === 'over') return;
    net.win = win;
    net.forfeit = true;
    G.phase = 'over';
    sendRound();
    finishMatch();
}
export function endElim() {
    if (G.phase === 'over') return;
    if (net.live && !net.host) return;
    G.phase = 'over';
    net.forfeit = false;
    sendRound();
    finishMatch();
}
function paintResult() {
    const title = $('result-title').textContent;
    const won = title === 'انتصار!';
    const lost = title === 'هزيمة';
    $('result-overlay').classList.toggle('won', won);
    $('result-overlay').classList.toggle('lost', lost);
    $('result-overlay').classList.toggle('draw', !won && !lost);
    $('result-kicker').textContent = won ? 'إنجاز في الحلبة' : lost ? 'المعركة لم تنتهِ بعد' : 'لا غالب ولا مغلوب';
    const reward = $('result-reward');
    if (reward) reward.textContent = purseText(won, lost);
    if (won) {
        sfx.playHorn(true);
        crowdReact('end');
    }
}
function purseText(won, lost) {
    const purse = G.purse;
    if (!purse) return won ? 'النصر يُحسب في رتبتك.' : lost ? 'كل هزيمة تعلّم توقيت الرد.' : '';
    if (purse.delta > 0 && purse.field > 2 && G.mode === 3)
        return `فزت على ${purse.field - 1} فرسان × ${purse.win} = +${purse.delta} ذهب. الرصيد ${purse.gold}.`;
    if (purse.delta > 0) return `+${purse.delta} ذهب. الرصيد ${purse.gold}.`;
    if (purse.delta < 0) return `خسارة الذهب: −${-purse.delta} ذهب. الرصيد ${purse.gold}. الذهب لا ينزل تحت الصفر.`;
    if (lost) return 'لا عقوبة ذهب في التدريب أو اللعب ضد الفارس الآلي.';
    return '';
}
export function abandonMatch(reason = 'quit') {
    if (G.demo || G.training || G.phase === 'over' || !G.stats) return;
    G.abandoned = reason;
    G.phase = 'over';
    report();
}
export function finishMatch() {
    G.phase = 'over';
    report();
    clearInput();
    if (net.forfeit) {
        const fw = net.win;
        const draw = isFFA() ? fw == null || fw < 0 : fw === 'draw';
        const meWon = isFFA() ? fw === net.slot : fw === 'blue';
        const champ = isFFA() && !draw ? fighters[fw] : null;
        $('result-icon').textContent = draw ? '⚔️' : meWon ? '🏆' : '💀';
        $('result-title').textContent = draw ? 'تعادل' : meWon ? 'انتصار!' : 'هزيمة';
        $('result-subtitle').textContent = draw
            ? 'غادر اللاعبون المباراة.'
            : meWon
              ? 'انسحب خصمك — حُسمت المباراة لصالحك.'
              : champ
                ? 'غادر المنافسون وفاز ' + champ.name + '.'
                : 'انتهت المباراة وفاز الفريق الآخر.';
        $('btn-rematch').textContent = 'العودة للقائمة الرئيسية';
        $('btn-back-menu').textContent = 'العودة للقائمة الرئيسية';
        $('start-overlay').classList.add('hidden');
        $('result-overlay').classList.remove('hidden');
        $('result-overlay').classList.add('flex');
        paintResult();
        return;
    }
    // تعادل: حالة ثالثة بأيقونة محايدة
    const tied = G.mode !== 1 && (isFFA() ? !(net.win >= 0) && (!net.tie || !!(net.tie & (1 << net.slot))) : net.win === 'draw');
    if (tied) {
        $('result-icon').textContent = '⚔️';
        $('result-title').textContent = 'تعادل';
        $('result-subtitle').textContent = isFFA() ? (net.tie ? 'انتهى الوقت وتساوت أعلى الصحة.' : 'سقط الجميع.') : 'تعادل الفريقان.';
    } else if (G.mode === 1) {
        const w = G.scoreBlue > G.scoreRed;
        $('result-icon').textContent = w ? '🏆' : '💀';
        $('result-title').textContent = w ? 'انتصار!' : 'هزيمة';
        $('result-subtitle').textContent = w
            ? `نصرك في الحلبة. حسمت المباراة ${G.scoreBlue} - ${G.scoreRed}.`
            : `النتيجة ${G.scoreBlue} - ${G.scoreRed}. راقب احمرار سيف الخصم واصدد قبل نزوله مباشرة.`;
    } else if (isFFA()) {
        const winner = typeof net.win === 'number' && net.win >= 0 ? fighters[net.win] : null;
        const meWon = winner === G.player;
        $('result-icon').textContent = meWon ? '🏆' : '💀';
        $('result-title').textContent = meWon ? 'انتصار!' : 'هزيمة';
        $('result-subtitle').textContent = winner
            ? meWon
                ? 'أنت آخر من بقي حياً!'
                : 'فاز ' + winner.name + ' — آخر من بقي حياً.'
            : 'تعادل في أعلى الصحة بين منافسيك.';
    } else {
        const w = net.win === 'blue';
        $('result-icon').textContent = w ? '🏆' : '💀';
        $('result-title').textContent = w ? 'انتصار!' : 'هزيمة';
        $('result-subtitle').textContent = w ? 'فريقك آخر من بقي!' : 'فاز الفريق الأحمر.';
    }
    if (G.tourney && tourneyOver(G.scoreBlue > G.scoreRed, G.scoreBlue === G.scoreRed)) {
        $('result-overlay').classList.add('hidden');
        $('result-overlay').classList.remove('flex');
        return;
    }
    $('btn-rematch').textContent = net.live ? 'العودة إلى الغرفة' : 'جولة جديدة ⚔️';
    $('btn-back-menu').textContent = net.live ? 'مغادرة الغرفة' : 'القائمة الرئيسية';
    $('start-overlay').classList.add('hidden');
    $('result-overlay').classList.remove('hidden');
    $('result-overlay').classList.add('flex');
    paintResult();
}
// نتيجة المباراة: تُحفظ في السجل، وأونلاين تُرسل للسيرفر ليتأكد من تطابقها
export function report() {
    if (G.demo || G.training || !G.stats) return;
    const slots = net.live && net.roster ? net.roster.slots : [];
    const side = net.live ? net.side : 0;
    let won = null; // خانات الفائزين
    if (isFFA()) won = typeof net.win === 'number' && net.win >= 0 ? [net.win] : [];
    else {
        const team = net.forfeit
            ? net.win === 'blue'
                ? side
                : net.win === 'red'
                  ? 1 - side
                  : null
            : G.mode === 1
              ? G.scoreBlue > G.scoreRed
                  ? side
                  : G.scoreBlue < G.scoreRed
                    ? 1 - side
                    : null
              : net.win === 'blue'
                ? side
                : net.win === 'red'
                  ? 1 - side
                  : null;
        won = team === null ? [] : fighters.map((f, i) => i).filter(i => i % 2 === team);
    }
    const mine = net.live ? net.slot : 0;
    const match = {
        id: net.live ? `${net.code}-${net.match}` : 'solo-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
        date: Date.now(),
        mode: G.mode,
        map: G.map || 'arena',
        online: net.live,
        difficulty: G.difficulty,
        result: !won.length ? 'draw' : won.includes(mine) ? 'win' : 'loss',
        duration: G.clock - G.matchStart,
        rounds: G.round,
        score: isFFA() ? G.scores.slice(0, fighters.length) : [G.scoreBlue, G.scoreRed],
        forfeit: net.live && net.forfeit,
        opponents: slots.filter((s, i) => s && i !== mine && (isFFA() || i % 2 !== mine % 2)),
        players: fighters.map((f, i) => ({
            name: f.name,
            team: isFFA() ? i : i % 2,
            hp: Math.round(f.hp),
            stats: (G.fighterStats && G.fighterStats[f.id]) || {}
        })),
        loadout: G.player.loadout,
        stats: G.stats,
        field: fighters.length,
        tourney: !!G.tourney,
        quit: G.abandoned === 'quit',
        dropped: G.abandoned === 'dropped',
        practice: !net.live && !G.tourney
    };
    if (G.abandoned) match.result = 'loss';
    G.stats = null;
    G.abandoned = null;
    const gain = record(match);
    G.purse = { delta: gain?.purse || 0, gold: gain?.balance ?? 0, win: TUNE.purse.win, field: match.field };
    const serverMatch = net.room?.view?.match;
    if (net.live && serverMatch)
        sendServer('result', {
            match: serverMatch,
            winners: won.map(i => slots[i]).filter(Boolean),
            stats: match.stats,
            seconds: match.duration,
            forfeit: match.forfeit
        });
}
export function checkRound(dt) {
    if (G.training && G.phase === 'fight') return; // التدريب بلا وقت ولا نهاية جولة
    if (net.live && !net.host) {
        G.timer -= G.phase === 'fight' ? dt : 0;
        G.phaseT -= dt;
        return;
    } // المضيف يقود الجولات
    if (G.phase === 'intro') {
        if ((G.phaseT -= dt) <= 0) {
            startFight();
            sendRound();
        }
        return;
    }
    if (G.phase === 'fight') {
        if (isFFA()) {
            const alive = fighters.filter(f => f.alive);
            if (G.demo) {
                if (alive.length <= 1) {
                    G.phase = 'end';
                    G.phaseT = 2.5;
                }
                return;
            }
            G.timer -= dt;
            if (alive.length <= 1) {
                net.win = alive.length === 1 ? alive[0].id : -1;
                net.tie = 0;
                endElim();
                return;
            }
            if (G.timer <= 0) {
                const top = Math.max(...alive.map(f => Math.round(f.hp))),
                    best = alive.filter(f => Math.round(f.hp) === top);
                net.win = best.length === 1 ? best[0].id : -1;
                net.tie = best.length === 1 ? 0 : best.reduce((m, f) => m | (1 << f.id), 0);
                endElim();
                return;
            }
            return;
        }
        const alive = t => fighters.filter(f => f.team === t && f.alive),
            b = alive('blue'),
            r = alive('red');
        if (G.demo) {
            if (!b.length || !r.length) {
                G.phase = 'end';
                G.phaseT = 2.5;
            }
            return;
        }
        G.timer -= dt;
        if (G.mode === 2 || G.mode === 4) {
            if (!b.length && !r.length) {
                net.win = 'draw';
                endElim();
                return;
            }
            if (!r.length) {
                net.win = 'blue';
                endElim();
                return;
            }
            if (!b.length) {
                net.win = 'red';
                endElim();
                return;
            }
            if (G.timer <= 0) {
                const hp = a => a.reduce((s, f) => s + f.hp, 0);
                net.win = hp(b) > hp(r) ? 'blue' : hp(b) < hp(r) ? 'red' : 'draw';
                endElim();
                return;
            }
            return;
        }
        let win = null;
        if (!b.length && !r.length) win = 'draw';
        else if (!r.length) win = 'blue';
        else if (!b.length) win = 'red';
        else if (G.timer <= 0) {
            const hp = a => a.reduce((s, f) => s + f.hp, 0);
            win = hp(b) > hp(r) ? 'blue' : hp(b) < hp(r) ? 'red' : 'draw';
        }
        if (!win) return;
        if (win === 'blue') G.scoreBlue++;
        if (win === 'red') G.scoreRed++;
        endRound(win);
        sendRound(win);
        return;
    }
    if (G.phase === 'end' && (G.phaseT -= dt) <= 0) {
        if (G.demo) {
            resetRound();
            G.phase = 'fight';
            return;
        }
        const done = isFFA() ? G.scores.some(x => x >= WINS) : G.scoreBlue >= WINS || G.scoreRed >= WINS;
        if (done && G.tourney && G.scoreBlue === G.scoreRed) {
            G.round++;
            resetRound();
            beginIntro();
            return;
        }
        if (done) finishMatch();
        else {
            G.round++;
            net.rs++;
            resetRound();
            beginIntro();
        }
        sendRound();
    }
}
