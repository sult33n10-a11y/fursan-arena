import { sfx } from '../audio/sfx.js';
import { G } from '../core/shared.js';
import { $, store } from '../core/storage.js';
import { net } from '../net/common.js';
import { clearInput } from './controls.js';
import { loadLayout, startEdit } from './layout.js';
import { resume } from './menu.js';

export let setOpacity;

export function openSettings(from) {
    G.reopen = from;
    if (from === 'game') {
        clearInput();
        if (!net.live) {
            G.paused = true;
            sfx.setLive(false);
        }
    }
    $('start-overlay').classList.add('hidden');
    $('settings').classList.remove('hidden');
}
export function closeSettings() {
    $('settings').classList.add('hidden');
    if (G.reopen === 'game') resume();
    else $('start-overlay').classList.remove('hidden');
}

export function setup1() {
    $('btn-menu-settings').addEventListener('click', () => openSettings('menu'));
    $('settings-close').addEventListener('click', closeSettings);
    $('btn-edit').addEventListener('click', startEdit);
    setOpacity = v => {
        document.documentElement.style.setProperty('--ctl', v / 100);
    };
    $('opacity').value = store.get('opacity2', '70');
    setOpacity($('opacity').value);
    $('opacity').addEventListener('input', e => {
        setOpacity(e.target.value);
        store.set('opacity2', e.target.value);
    });
    loadLayout();
    const showShake = () => {
        $('btn-shake').textContent = G.shakeOn ? 'اهتزاز الشاشة: يعمل' : 'اهتزاز الشاشة: مغلق';
    };
    showShake();
    $('btn-shake').addEventListener('click', () => {
        G.shakeOn = !G.shakeOn;
        store.set('shake', G.shakeOn ? '1' : '0');
        showShake();
    });
    const savedBlood = store.get('blood', '1');
    G.bloodLevel = savedBlood === '0' ? 'off' : savedBlood === 'low' ? 'low' : 'full';
    G.bloodOn = G.bloodLevel !== 'off';
    const showBlood = () => {
        $('btn-blood').textContent = G.bloodLevel === 'off' ? 'الدم: مغلق' : G.bloodLevel === 'low' ? 'الدم: مخفف' : 'الدم: يعمل';
    };
    showBlood();
    $('btn-blood').addEventListener('click', () => {
        G.bloodLevel = G.bloodLevel === 'full' ? 'low' : G.bloodLevel === 'low' ? 'off' : 'full';
        G.bloodOn = G.bloodLevel !== 'off';
        store.set('blood', G.bloodLevel === 'off' ? '0' : G.bloodLevel === 'low' ? 'low' : '1');
        showBlood();
    });
    G.hapticsOn = store.get('haptics', '1') !== '0';
    const showHaptics = () => {
        $('btn-haptics').textContent = G.hapticsOn ? 'الاهتزاز: يعمل' : 'الاهتزاز: مغلق';
    };
    showHaptics();
    $('btn-haptics').addEventListener('click', () => {
        G.hapticsOn = !G.hapticsOn;
        store.set('haptics', G.hapticsOn ? '1' : '0');
        showHaptics();
    });
}
