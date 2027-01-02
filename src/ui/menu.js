import { sfx } from '../audio/sfx.js';
import { clamp } from '../core/math.js';
import { G } from '../core/shared.js';
import { $, store } from '../core/storage.js';
import { abandonMatch, hideResult, openMenu, startDemo, startMatch } from '../match/match.js';
import { net } from '../net/common.js';
import { leaveRoom } from '../net/lobby.js';
import { backToRoom, leaveToMain } from '../net/sync.js';

export let goFullscreen, lockLandscape, enterFullscreenOnce, wasFullscreen, ensureFullscreen, diffBtns, showMute;

export function resume() {
    G.paused = false;
    sfx.setLive(true);
    $('start-overlay').classList.add('hidden');
}
export function showDiff() {
    diffBtns.forEach(b => b.setAttribute('aria-pressed', b.dataset.diff === G.difficulty));
}

export function setup1() {
    // ============================================================
    // 12ب. ملء الشاشة وقفل الاتجاه الأفقي (أندرويد)
    // ============================================================
    goFullscreen = () => {
        const el = document.documentElement;
        if (document.fullscreenElement) return Promise.resolve();
        if (el.requestFullscreen) return el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
        if (el.webkitRequestFullscreen) return el.webkitRequestFullscreen();
        return Promise.resolve();
    };
    lockLandscape = () => {
        try {
            const o = screen.orientation;
            if (o && o.lock && (o.type === 'portrait-primary' || o.type.startsWith('portrait'))) o.lock('landscape').catch(() => {});
        } catch (e) {
            /* غير مدعوم */
        }
    };
    // أول لمسة أو ضغطة زر تفعّل ملء الشاشة (تتطلب إيماءة مستخدم)
    enterFullscreenOnce = () => {
        goFullscreen().then(lockLandscape);
        removeEventListener('pointerdown', enterFullscreenOnce, true);
        removeEventListener('keydown', enterFullscreenOnce, true);
    };
    addEventListener('pointerdown', enterFullscreenOnce, true);
    addEventListener('keydown', enterFullscreenOnce, true);
    // إعادة الدخول لملء الشاشة عند فقدانه (بعد الخروج منه) بأول لمسة
    wasFullscreen = false;
    addEventListener('fullscreenchange', () => {
        lockLandscape();
        if (document.fullscreenElement) wasFullscreen = true;
    });
    ensureFullscreen = () => {
        if (wasFullscreen && !document.fullscreenElement) goFullscreen().then(lockLandscape);
    };
    addEventListener('pointerdown', ensureFullscreen, true);
    addEventListener('keydown', ensureFullscreen, true);
    document.addEventListener('gesturestart', () => {
        try {
            lockLandscape();
        } catch (e) {}
    });
    $('btn-play').addEventListener('click', () => startMatch(1));
    $('select-1v1').addEventListener('click', () => startMatch(1));
    $('select-4v4').addEventListener('click', () => startMatch(4));
    $('select-ffa').addEventListener('click', () => startMatch(3));
    $('btn-resume').addEventListener('click', resume);
    $('menu-btn').addEventListener('click', openMenu);
    $('btn-fullscreen').addEventListener('click', () => {
        goFullscreen().then(lockLandscape);
    });
    $('btn-quit-match').addEventListener('click', () => {
        $('quit-confirm').classList.remove('hidden');
    });
    $('quit-no').addEventListener('click', () => {
        $('quit-confirm').classList.add('hidden');
    });
    $('quit-yes').addEventListener('click', () => {
        $('quit-confirm').classList.add('hidden');
        abandonMatch('quit');
        leaveToMain();
    });
    $('btn-rematch').addEventListener('click', () => (net.forfeit ? leaveToMain() : net.live ? backToRoom() : startMatch(G.mode)));
    $('btn-back-menu').addEventListener('click', () => {
        if (net.forfeit) return leaveToMain();
        if (net.live) return leaveRoom();
        hideResult();
        startDemo();
        openMenu();
    });
    diffBtns = [...document.querySelectorAll('[data-diff]')];
    diffBtns.forEach(b =>
        b.addEventListener('click', () => {
            G.difficulty = b.dataset.diff;
            store.set('difficulty', G.difficulty);
            showDiff();
        })
    );
    showDiff();
    showMute = () => {
        $('btn-mute').textContent = sfx.muted ? 'الصوت: مغلق' : 'الصوت: يعمل';
    };
    sfx.muted = store.get('muted', '0') === '1';
    showMute();
    $('btn-mute').addEventListener('click', () => {
        sfx.muted = !sfx.muted;
        store.set('muted', sfx.muted ? '1' : '0');
        if (sfx.muted) {
            if (sfx.ctx) sfx.ctx.suspend();
        } else sfx.init();
        showMute();
    });
    sfx.volume = clamp(+store.get('volume2', '1') || 0, 0, 1);
    $('volume').value = Math.round(sfx.volume * 100);
    $('volume').addEventListener('input', e => {
        sfx.setVolume(e.target.value / 100);
        store.set('volume2', String(e.target.value / 100));
    });
}
