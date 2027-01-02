import { DIFF } from '../ai/ai.js';
import { G } from '../core/shared.js';
import { store } from '../core/storage.js';
import { FFA_N } from '../scene/knight-assets.js';

export let isFFA, capOf, WINS, shake;

export function setup1() {
    isFFA = () => G.mode === 3;
    capOf = m => (m === 3 ? FFA_N : m === 4 ? 8 : m * 2);
}

export function setup2() {
    G.player = null;
    G.ally = null;
    G.demo = true;
    G.mode = 1;
    G.phase = 'fight';
    G.phaseT = 0;
    G.paused = false;
    G.difficulty = DIFF[store.get('difficulty', '')] ? store.get('difficulty', '') : 'normal';
    G.round = 1;
    G.count = 0;
    G.stats = null;
    G.matchStart = 0;
    G.map = 'arena';
    G.training = null;
    G.scoreBlue = 0;
    G.scoreRed = 0;
    G.scores = [0, 0, 0, 0, 0];
    G.timer = 120;
    G.clock = 0;
    G.hitStop = 0;
    G.hitVis = 0;
    G.visHold = false;
    G.slowMo = 0;
    G.shakeAmt = 0;
    G.blurKick = 0;
    G.fxScale = 1;
    WINS = 2;
    // يتبع إعداد «اهتزاز الشاشة»، وأصله يحترم تقليل الحركة في النظام
    G.shakeOn = store.get('shake', matchMedia('(prefers-reduced-motion: reduce)').matches ? '0' : '1') === '1';
    G.bloodLevel = store.get('blood', '1') === '0' ? 'off' : store.get('blood', '1') === 'low' ? 'low' : 'full';
    G.bloodOn = G.bloodLevel !== 'off';
    G.hapticsOn = store.get('haptics', '1') !== '0';
    shake = n => {
        if (G.shakeOn) G.shakeAmt = Math.max(G.shakeAmt, n);
    };

    G.flashTimer = 0;
}
