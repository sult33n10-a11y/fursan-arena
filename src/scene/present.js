// Turns combat events into sound, particles and Arabic popups.
import { sfx } from '../audio/sfx.js';
import { on, world } from '../combat/hooks.js';
import { G } from '../core/shared.js';
import { flash, hitArc, popup, staminaShake } from '../ui/hud.js';
import { crowdReact } from '../match/crowd.js';
import { TEAM } from './knight-assets.js';
import { scene } from './renderer.js';
import { clearBlood, spawnBlood, spawnDebris, spawnDust, spawnEffekseerRing, spawnSandRipple, spawnSparks } from './particles.js';
import { buzz } from '../core/haptics.js';
import * as arena from './arena.js';
import { inStream, MAPS } from '../data/maps.js';

export function setup1() {
    world.height = (x, z) => arena.getTerrainHeight(x, z);
    world.pillars = arena.obstaclePillars;
    world.blocks = arena.voxelBlocks;
    world.map = arena.current;
    world.inStream = z => inStream(world.map, z);
    on('map', id => {
        world.map = id;
        clearBlood();
    });
    on('blood', d => spawnBlood(d.pos, d.heavy, d));
    on('haptic', d => buzz(d.kind));
    world.streamSpeed = 1;
    void MAPS;
    on('sfx', d => sfx[d.name]?.(...(d.args || [])));
    on('popup', d => (d.raw ? popup(...d.raw) : popup(d.text, d.color, d.who, d.big)));
    on('stamina', () => staminaShake());
    on('flash', d => flash(d.color));
    on('hitArc', d => hitArc(d.from));
    on('sparks', d => spawnSparks(d.pos, d.color ?? TEAM[d.team]?.spark, d.count, d.speed, d.dir));
    on('dust', d => spawnDust(d.pos, d.strength, d.dir));
    on('gear', d => {
        if (d.shield === 'crack') d.who.showGearWear?.('crack');
        if (d.shield === 'break') {
            d.who.showGearWear?.('break');
            spawnDebris(d.who.pos, 'shield');
        }
        if (d.helmet === 'off') {
            d.who.showGearWear?.('helmet');
            spawnDebris(d.who.pos, 'helmet');
        }
    });
    on('ring', d => spawnEffekseerRing(d.pos, d.color ?? TEAM[d.team]?.spark, d.scale));
    on('ripple', d => spawnSandRipple(d.x, d.z));
    on('crowd', d => crowdReact(d.kind));
    on('voxel:break', d => {
        scene.remove(d.block);
        spawnSparks(d.block.position, 0xb07840, 12 * G.fxScale, 5);
        sfx.playHitThud(false, d.block.position);
    });
    on('voxel:sync', () => arena.syncBlockMesh());
    on('voxel:spawn', d => {
        arena.spawnVoxelBlock(d.x, d.y, d.z);
        const last = arena.voxelBlocks[arena.voxelBlocks.length - 1];
        if (last) last.rotation.y = d.yaw;
    });
    void G;
}
