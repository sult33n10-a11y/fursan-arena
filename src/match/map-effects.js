// Map ambience only. Combat is the same on every map.
import { sfx } from '../audio/sfx.js';
import { G } from '../core/shared.js';
import { MAPS, gustAt } from '../data/maps.js';
import { ash, current, lavaMat } from '../scene/arena.js';
import { scene } from '../scene/renderer.js';

let phase = 'calm',
    nextSound = 0;

export function mapStep(dt) {
    const map = MAPS[current],
        special = map.special;
    if (!G.demo) sfx.setAmbience(map.ambient);
    if (!G.demo && G.clock > nextSound) {
        nextSound = G.clock + 1.6 + Math.random() * 1.8;
        sfx.playAmbient(map.ambient);
    }
    if (ash) {
        const p = ash.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) {
            const y = p.getY(i) - dt * (0.25 + (i % 5) * 0.07);
            p.setY(i, y < 0 ? 8 : y);
        }
        p.needsUpdate = true;
    }
    if (lavaMat) lavaMat.alpha = 0.78 + Math.sin(G.clock * 2.6) * 0.12;
    let density = map.fog.density;
    if (special?.type === 'gust' && !G.demo && G.phase === 'fight') {
        const now = gustAt(special, 120 - G.timer);
        if (now !== phase && now === 'warn') sfx.playAmbient('gust');
        phase = now;
        if (now === 'blow') {
            density = special.density;
            if (Math.random() < dt * 4) sfx.playAmbient('wind');
        }
    }
    if (scene.fog) scene.fog.density += (density - scene.fog.density) * Math.min(1, dt * 3);
}
