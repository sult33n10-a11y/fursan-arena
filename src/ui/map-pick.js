// Map selection with a small colour thumbnail and one line about each map.
import { $, store } from '../core/storage.js';
import { MAPS, MAP_IDS, mapId } from '../data/maps.js';
import { announce } from '../match/loadout.js';

const hex = rgb =>
    '#' +
    rgb
        .map(v =>
            Math.round(v * 255)
                .toString(16)
                .padStart(2, '0')
        )
        .join('');
const draw = () => {
    const chosen = mapId(store.get('map', 'arena'));
    for (const b of $('map-pick').children) b.setAttribute('aria-pressed', b.dataset.map === chosen);
    $('map-line').textContent = MAPS[chosen].line;
};
export function setup1() {
    $('map-pick').replaceChildren(
        ...MAP_IDS.map(id => {
            const m = MAPS[id],
                b = document.createElement('button'),
                thumb = document.createElement('i');
            b.dataset.map = id;
            b.textContent = m.name;
            thumb.style.background = `linear-gradient(${hex(m.sky.zenith)}, ${hex(m.sky.horizon)} 55%, #${m.ground.toString(16).padStart(6, '0')} 56%)`;
            b.prepend(thumb);
            b.addEventListener('click', () => {
                store.set('map', id);
                draw();
                announce();
            });
            return b;
        })
    );
    draw();
}
