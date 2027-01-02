// Who carries what: the local choice, and what the others announced in the room.
import { fighters } from '../combat/knight.js';
import { G } from '../core/shared.js';
import { store } from '../core/storage.js';
import { DEFAULT_LOADOUT } from '../data/weapons.js';
import { net, peerById, send } from '../net/common.js';
import { localProfile } from '../net/profile.js';
import { applyLook, applyRankPieces } from '../scene/looks.js';
import { mastery } from '../data/progression.js';
import { MAP_IDS, mapId } from '../data/maps.js';
import { KNIGHTS, METALS, PLUMES, cleanLookPacket, knightById } from '../data/cosmetics.js';
import { loadMap } from '../scene/arena.js';
import { preloadSkin } from '../scene/knight-view.js';

export function mine() {
    const p = localProfile();
    return { ...p.loadout, ...p.look, rank: p.rank };
}
// random matchmaking: a random map, never the same twice in a row
let randomMap = '';
function roomMap() {
    if (!net.random) return mapId(store.get('map', 'arena'));
    if (!randomMap) {
        const last = store.get('last-map', ''),
            others = MAP_IDS.filter(id => id !== last);
        randomMap = others[Math.floor(Math.random() * others.length)];
    }
    return randomMap;
}
// Sets the map for the match about to start: the host's choice online, ours otherwise.
// Older rooms may still send fx. It is ignored: maps no longer change combat.
export function chooseMap() {
    let id = mapId(store.get('map', 'arena'));
    if (net.live) {
        const host = net.host ? null : peerById(net.roster?.h)?.presence;
        id = mapId(host ? host.mp : roomMap());
        store.set('last-map', id);
        randomMap = '';
    }
    G.map = G.training ? 'arena' : id;
    G.effects = false;
    loadMap(G.map);
}
const pack = l => [l.weapon, l.shield, l.skin, l.cloth, l.cloth2, l.metal, l.rank || 1, l.knight || 'plate', l.plume || 'crimson'];
const pick = list => list[Math.floor(Math.random() * list.length)];
function botLook(f) {
    if (!f.botLook) {
        const metals = METALS.filter(m => m.price !== null);
        f.botLook = {
            weapon: 'longsword',
            shield: 'none',
            skin: 'guard',
            cloth: null,
            cloth2: null,
            metal: pick(metals).id,
            rank: 1,
            knight: pick(KNIGHTS).id,
            plume: pick(PLUMES).id
        };
    }
    return f.botLook;
}
const unpack = a => cleanLookPacket(a);

export function announce() {
    if (net.room)
        send({
            lo: pack(mine()),
            eq: store.get('equal', '0') === '1' ? 1 : 0,
            mp: roomMap(),
            fx: 0
        });
}
// equal gear is chosen by the host of the room
export function equalGear() {
    if (!net.live || !net.roster) return false;
    return net.host ? store.get('equal', '0') === '1' : !!peerById(net.roster.h)?.presence.eq;
}
// Called when a match starts and before every round.
export function syncLoadouts() {
    if (G.demo) return;
    const equal = equalGear(),
        clearTeams = store.get('clear-teams', '0') === '1';
    announce();
    for (const f of fighters) {
        let chosen = null;
        if (f === G.player) chosen = mine();
        else if (net.live) chosen = unpack(peerById(net.roster?.slots[f.id])?.presence.lo);
        else chosen = botLook(f);
        if (!G.training) f.setLoadout(equal ? DEFAULT_LOADOUT : chosen || DEFAULT_LOADOUT);
        const skin = knightById(chosen?.knight || 'plate').file + (G.quality === 0 ? '-lod' : '');
        preloadSkin(skin);
        applyLook(f, chosen, { ffa: G.mode === 3, clearTeams, opponent: f.team !== G.player.team });
        const hide = clearTeams && f.team !== G.player.team;
        applyRankPieces(f, hide ? 0 : chosen?.rank || 0);
        if (f === G.player) {
            const p = localProfile();
            f.mastery = mastery(p, f.loadout.weapon);
            f.mountWeapon();
            applyRankPieces(f, p.rank);
        }
    }
}
