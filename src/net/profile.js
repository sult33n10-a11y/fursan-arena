// The player's rank and history: on the server when there is one, otherwise kept on this device.
import { $, store } from '../core/storage.js';
import { applyMatch, emptyProfile, migrateProfile, publicProfile, setLoadout, setLook, buy } from '../data/progression.js';
import { RANKS } from '../data/ranks.js';
import { api, enabled, hasAccount } from './server/client.js';

export function localProfile() {
    try {
        return migrateProfile({ ...emptyProfile(), ...JSON.parse(store.get('profile', '{}')) });
    } catch {
        return emptyProfile();
    }
}
function save(p) {
    store.set('profile', JSON.stringify(p));
}
function edit(fn) {
    const p = localProfile();
    const out = fn(p);
    save(p);
    return out;
}
export const view = () => publicProfile(localProfile());
export const history = () => localProfile().history;
export const chooseLoadout = (l, trial = false) => edit(p => setLoadout(p, l, trial));
export const chooseLook = l => edit(p => setLook(p, l));
export const purchase = (kind, id) => edit(p => buy(p, kind, id));
export const saveSet = (i, set) => edit(p => (p.sets[i] = set));

const pending = () => {
    try {
        return JSON.parse(store.get('pending', '[]'));
    } catch {
        return [];
    }
};
// results played offline are sent when the connection comes back
export async function flush() {
    if (!enabled() || !hasAccount()) return;
    let list = pending();
    while (list.length) {
        try {
            await api('POST', '/v1/solo-result', list[0]);
        } catch (e) {
            if (e.code === 'offline' || e.code === 'rate_limited') break;
        }
        list = list.slice(1);
        store.set('pending', JSON.stringify(list));
    }
}
export function record(match) {
    const gain = edit(p => applyMatch(p, match));
    if (gain?.rankUp) showPromotion(gain.rank, gain.gold);
    if (!match.online && enabled() && match.result !== 'training') {
        store.set('pending', JSON.stringify([...pending(), match].slice(-50)));
        flush();
    }
    return gain;
}
export function showPromotion(rank, gold) {
    const r = RANKS[rank - 1];
    $('promo-rank').textContent = r.name;
    $('promo-reward').textContent = gold ? `+${gold} ذهب` : '';
    $('promo').classList.remove('hidden');
}
