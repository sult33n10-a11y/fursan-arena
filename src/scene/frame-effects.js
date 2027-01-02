import { sfx } from '../audio/sfx.js';
import { G } from '../core/shared.js';
import { $ } from '../core/storage.js';
import { lavaMat, sandRipples, torchFlames, torchLights } from './arena.js';
import { tickLife } from './life.js';
import { updateBlood, updateDebris } from './particles.js';

export function updateEffects(dt) {
    tickLife(G.clock);
    updateBlood(dt);
    updateDebris(dt);
    if (!G.demo && G.player?.alive && G.phase === 'fight' && G.player.hp < 30 && (G.heartT -= dt) <= 0) {
        G.heartT = 0.6 + G.player.hp / 80;
        sfx.playHeart();
    }
    const hurt = !G.demo && G.player?.alive && G.player.hp < 30 ? 0.25 + ((30 - G.player.hp) / 30) * 0.65 : 0;
    $('low-hp').style.opacity = hurt.toFixed(2);
    for (const f of torchFlames) {
        if (!f.mesh) continue;
        const w = Math.sin(G.clock * 11 + f.phase) * 0.6 + Math.sin(G.clock * 19 + f.phase * 1.7) * 0.4;
        f.mesh.position.y = f.baseY + w * 0.05;
        f.mesh.scaling.set(1 + w * 0.1, 1.08 + w * 0.2, 1 + w * 0.1);
    }
    for (const t of torchLights) {
        const flicker = Math.sin(G.clock * 9 + t.phase) * 0.22 + Math.sin(G.clock * 17.3 + t.phase * 2.1) * 0.12;
        t.light.intensity = (t.lava ? 1.15 : 1.25) + flicker;
    }
    if (lavaMat) {
        const pulse = 0.82 + Math.sin(G.clock * 2.2) * 0.12 + Math.sin(G.clock * 5.1) * 0.06;
        lavaMat.emissiveColor.set(0.95 * pulse, 0.28 * pulse, 0.04);
    }
    for (let i = sandRipples.length - 1; i >= 0; i--) {
        sandRipples[i].life -= dt;
        if (sandRipples[i].life <= 0) sandRipples.splice(i, 1);
    }
    G.shakeAmt *= Math.exp(-8 * dt);
    G.blurKick *= Math.exp(-7 * dt);
    const blur = $('motion-blur-overlay');
    if (blur) blur.style.opacity = G.blurKick > 0.03 ? G.blurKick.toFixed(2) : 0;
}

export function setup1() {
    G.heartT = 0;
}
