import { getTerrainHeight, sandRipples } from './arena.js';
import { scene } from './renderer.js';
import { G } from '../core/shared.js';

const B = () => globalThis.BABYLON;
const drops = [];
const marks = [];
const rings = [];
const dust = [];
const flashes = [];
const freeDrops = [];
const freeSparks = [];
const freeMarks = [];
const freeRings = [];
const freeDust = [];
const ringMats = new Map();
const sparkMats = new Map();
let dropMesh, markMesh, sparkMesh, ringMesh, dustMesh;
let lightPool = [];

function ensureBlood() {
    if (dropMesh) return;
    dropMesh = B().MeshBuilder.CreateSphere('blood', { diameter: 0.11, segments: 4 }, scene);
    const mat = new (B().StandardMaterial)('bloodMat', scene);
    mat.disableLighting = true;
    mat.emissiveColor = new (B().Color3)(0.28, 0.0, 0.015);
    dropMesh.material = mat;
    dropMesh.isVisible = false;
    markMesh = B().MeshBuilder.CreateDisc('mark', { radius: 0.45, tessellation: 12 }, scene);
    markMesh.rotation.x = Math.PI / 2;
    const mm = new (B().StandardMaterial)('markMat', scene);
    mm.disableLighting = true;
    mm.emissiveColor = new (B().Color3)(0.22, 0.0, 0.012);
    mm.alpha = 0.85;
    markMesh.material = mm;
    markMesh.isVisible = false;
    sparkMesh = B().MeshBuilder.CreateSphere('spark', { diameter: 0.06, segments: 3 }, scene);
    const sm = new (B().StandardMaterial)('sparkMat', scene);
    sm.disableLighting = true;
    sm.emissiveColor = new (B().Color3)(1, 0.78, 0.32);
    sparkMesh.material = sm;
    sparkMesh.isVisible = false;
    dustMesh = B().MeshBuilder.CreateSphere('dust', { diameter: 0.22, segments: 4 }, scene);
    const dm = new (B().StandardMaterial)('dustMat', scene);
    dm.disableLighting = true;
    dm.emissiveColor = new (B().Color3)(0.55, 0.46, 0.32);
    dm.alpha = 0.42;
    dustMesh.material = dm;
    dustMesh.isVisible = false;
    ringMesh = B().MeshBuilder.CreateTorus('hitRing', { diameter: 0.4, thickness: 0.05, tessellation: 16 }, scene);
    const rm = new (B().StandardMaterial)('ringMat', scene);
    rm.disableLighting = true;
    rm.emissiveColor = new (B().Color3)(0.85, 0.7, 0.32);
    rm.alpha = 0.8;
    ringMesh.material = rm;
    ringMesh.isVisible = false;
}

function take(pool, source, name) {
    const mesh = pool.pop() || source.createInstance(name);
    mesh.setEnabled(true);
    mesh.isVisible = true;
    return mesh;
}

function give(pool, mesh) {
    mesh.setEnabled(false);
    mesh.isVisible = false;
    pool.push(mesh);
}

function bloodScale() {
    if (G.bloodLevel === 'off' || G.bloodOn === false) return 0;
    if (G.bloodLevel === 'low') return 0.4;
    return 1;
}
function dropCap() {
    return G.quality === 0 ? 5 : G.quality === 1 ? 9 : 14;
}
function markCap() {
    return G.quality === 0 ? 6 : G.quality === 1 ? 10 : 16;
}
function placeMark(pos, scale, life, parent) {
    const mark = freeMarks.pop() || markMesh.createInstance('pool');
    mark.setEnabled(true);
    mark.isVisible = true;
    mark.visibility = 0.92;
    mark.scaling.setAll(scale);
    if (parent) {
        mark.parent = parent;
        mark.position.set((Math.random() - 0.5) * 0.18, 1.05 + Math.random() * 0.35, 0.22);
        mark.rotation.x = 0;
    } else {
        mark.parent = null;
        mark.rotation.x = Math.PI / 2;
        mark.position.set(pos.x, getTerrainHeight(pos.x, pos.z) + 0.03, pos.z);
    }
    marks.push({ mesh: mark, life, max: life });
    if (marks.length > markCap()) {
        const old = marks.shift();
        old.mesh.parent = null;
        give(freeMarks, old.mesh);
    }
}
export function spawnBlood(pos, heavy, extra = {}) {
    const scale = bloodScale();
    if (!scale) return;
    ensureBlood();
    const dmg = extra.dmg || (heavy ? 22 : 12);
    let n = 2 + dmg * 0.18;
    if (extra.signature) n *= 1.35;
    if (extra.surge) n *= 1.55;
    if (extra.kill) n *= 1.75;
    n = Math.min(dropCap(), Math.max(1, Math.round(n * scale * (G.fxScale || 1))));
    const dir = extra.dir || { x: 0, y: 0.2, z: 1 };
    const spray = 2.4 + Math.min(4, dmg * 0.08) + (extra.kill ? 1.4 : 0);
    for (let i = 0; i < n; i++) {
        const bit = take(freeDrops, dropMesh, 'drop');
        bit.material = dropMesh.material;
        bit.position.set(pos.x, pos.y || 1.2, pos.z);
        drops.push({
            mesh: bit,
            spark: false,
            life: 0.85,
            vx: dir.x * spray + (Math.random() - 0.5) * 1.6,
            vy: Math.max(0.4, dir.y * spray) + 1.1 + Math.random(),
            vz: dir.z * spray + (Math.random() - 0.5) * 1.6
        });
    }
    const armor = extra.victim?.root;
    if (armor && scale > 0.5) placeMark(pos, extra.kill ? 0.42 : 0.28, extra.kill ? 6.5 : 4.4, armor);
}

export function spawnBloodPool(pos) {
    spawnBlood(pos, false);
}
export function clearBlood() {
    for (const d of drops) give(d.spark ? freeSparks : freeDrops, d.mesh);
    for (const m of marks) {
        m.mesh.parent = null;
        give(freeMarks, m.mesh);
    }
    for (const r of rings) give(freeRings, r.mesh);
    for (const d of dust) give(freeDust, d.mesh);
    drops.length = 0;
    marks.length = 0;
    rings.length = 0;
    dust.length = 0;
    for (const flash of flashes) flash.life = 0;
}
export function updateBlood(dt) {
    for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i];
        d.life -= dt;
        d.vy -= 9 * dt;
        d.mesh.position.x += d.vx * dt;
        d.mesh.position.y += d.vy * dt;
        d.mesh.position.z += d.vz * dt;
        if (d.spark) d.mesh.visibility = Math.max(0, d.life / 0.28);
        const ground = getTerrainHeight(d.mesh.position.x, d.mesh.position.z) + 0.04;
        if (!d.spark && d.mesh.position.y <= ground) {
            placeMark(d.mesh.position, 0.22 + Math.random() * 0.16, 4.8, null);
            give(freeDrops, d.mesh);
            drops.splice(i, 1);
            continue;
        }
        if (d.life <= 0) {
            give(d.spark ? freeSparks : freeDrops, d.mesh);
            drops.splice(i, 1);
        }
    }
    for (let i = marks.length - 1; i >= 0; i--) {
        const m = marks[i];
        m.life -= dt;
        m.mesh.visibility = Math.max(0, m.life / m.max);
        if (m.life <= 0) {
            m.mesh.parent = null;
            give(freeMarks, m.mesh);
            marks.splice(i, 1);
        }
    }
    for (let i = dust.length - 1; i >= 0; i--) {
        const d = dust[i];
        d.life -= dt;
        d.mesh.position.x += d.vx * dt;
        d.mesh.position.y += d.vy * dt;
        d.mesh.position.z += d.vz * dt;
        d.vy -= 0.4 * dt;
        const grow = 1 + (1 - d.life / d.max) * 1.4;
        d.mesh.scaling.setAll(grow);
        d.mesh.visibility = Math.max(0, d.life / d.max) * 0.7;
        if (d.life <= 0) {
            give(freeDust, d.mesh);
            dust.splice(i, 1);
        }
    }
    for (let i = flashes.length - 1; i >= 0; i--) {
        const flash = flashes[i];
        flash.life -= dt;
        flash.light.intensity = Math.max(0, flash.peak * (flash.life / flash.max));
        if (flash.life <= 0) {
            flash.light.setEnabled(false);
            flashes.splice(i, 1);
        }
    }
    for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        r.life -= dt;
        const s = 1 + (1 - r.life / r.max) * r.scale;
        r.mesh.scaling.setAll(s);
        r.mesh.visibility = Math.max(0, r.life / r.max);
        if (r.life <= 0) {
            give(freeRings, r.mesh);
            rings.splice(i, 1);
        }
    }
}
function sparkMaterial(hex) {
    let mat = sparkMats.get(hex);
    if (!mat) {
        mat = sparkMesh.material.clone('spark' + hex);
        mat.emissiveColor = new (B().Color3)(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255);
        sparkMats.set(hex, mat);
    }
    return mat;
}
function flashAt(pos, hex, peak) {
    const cap = G.quality === 0 ? 2 : G.quality === 1 ? 3 : 5;
    while (lightPool.length < cap) {
        const light = new (B().PointLight)('sparkLight' + lightPool.length, new (B().Vector3)(0, 1, 0), scene);
        light.range = 6.5;
        light.intensity = 0;
        light.shadowEnabled = false;
        light.setEnabled(false);
        lightPool.push(light);
    }
    const light = lightPool.find(l => !l.isEnabled()) || lightPool[0];
    light.position.set(pos.x, (pos.y || 1) + 0.15, pos.z);
    light.diffuse = new (B().Color3)(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255);
    light.setEnabled(true);
    const life = 0.11 + Math.min(0.08, peak * 0.02);
    flashes.push({ light, life, max: life, peak });
    light.intensity = peak;
}
export function spawnSparks(pos, color, count, speed = 7, dir = null) {
    ensureBlood();
    const cap = G.quality === 0 ? 6 : G.quality === 1 ? 10 : 16;
    const n = Math.min(Math.round((count || 6) * (G.fxScale || 1)), cap);
    const hex = color ?? 0xffcc66;
    const mat = sparkMaterial(hex);
    const dx = dir?.x || 0,
        dy = dir?.y || 0.35,
        dz = dir?.z || 0;
    const spray = Math.max(3, speed || 7);
    for (let i = 0; i < n; i++) {
        const bit = take(freeSparks, sparkMesh, 'spark');
        bit.material = mat;
        bit.visibility = 1;
        bit.position.set(pos.x, pos.y || 1.2, pos.z);
        const spread = 0.55;
        drops.push({
            mesh: bit,
            spark: true,
            life: 0.22 + Math.random() * 0.12,
            vx: dx * spray + (Math.random() - 0.5) * spray * spread,
            vy: dy * spray + 1.2 + Math.random() * spray * 0.35,
            vz: dz * spray + (Math.random() - 0.5) * spray * spread
        });
    }
    if (n > 0) flashAt(pos, hex, 1.4 + n * 0.18);
}
const debris = [];
const freeDebris = [];
let debrisMesh;
export function spawnDebris(pos, kind) {
    ensureBlood();
    if (!debrisMesh) {
        debrisMesh = B().MeshBuilder.CreateBox('debris', { width: 0.16, height: 0.1, depth: 0.04 }, scene);
        const mat = new (B().StandardMaterial)('debrisMat', scene);
        mat.diffuseColor = new (B().Color3)(0.35, 0.32, 0.28);
        debrisMesh.material = mat;
        debrisMesh.isVisible = false;
    }
    const n = kind === 'helmet' ? 1 : G.quality === 0 ? 3 : 5;
    for (let i = 0; i < n; i++) {
        const bit = freeDebris.pop() || debrisMesh.createInstance('bit');
        bit.setEnabled(true);
        bit.isVisible = true;
        bit.scaling.setAll(kind === 'helmet' ? 1.8 : 1);
        bit.position.set(pos.x, (pos.y || 0) + (kind === 'helmet' ? 1.7 : 1.15), pos.z);
        debris.push({
            mesh: bit,
            life: 1.6,
            vx: (Math.random() - 0.5) * 3.2,
            vy: 2.4 + Math.random() * 1.6,
            vz: (Math.random() - 0.5) * 3.2,
            spin: (Math.random() - 0.5) * 8
        });
    }
}
export function updateDebris(dt) {
    for (let i = debris.length - 1; i >= 0; i--) {
        const d = debris[i];
        d.life -= dt;
        d.vy -= 9 * dt;
        d.mesh.position.x += d.vx * dt;
        d.mesh.position.y += d.vy * dt;
        d.mesh.position.z += d.vz * dt;
        d.mesh.rotation.x += d.spin * dt;
        d.mesh.rotation.z += d.spin * 0.6 * dt;
        const ground = getTerrainHeight(d.mesh.position.x, d.mesh.position.z) + 0.05;
        if (d.mesh.position.y < ground) {
            d.mesh.position.y = ground;
            d.vy *= -0.25;
            d.vx *= 0.6;
            d.vz *= 0.6;
        }
        if (d.life <= 0) {
            d.mesh.setEnabled(false);
            d.mesh.isVisible = false;
            freeDebris.push(d.mesh);
            debris.splice(i, 1);
        }
    }
}
export function spawnDust(pos, strength = 1, dir = null) {
    ensureBlood();
    const cap = G.quality === 0 ? 4 : G.quality === 1 ? 7 : 10;
    const n = Math.min(cap, Math.max(1, Math.round(strength * (G.quality === 0 ? 1 : 2))));
    for (let i = 0; i < n; i++) {
        const bit = take(freeDust, dustMesh, 'dust');
        bit.visibility = 0.65;
        bit.scaling.setAll(0.7 + strength * 0.25);
        bit.position.set(pos.x + (Math.random() - 0.5) * 0.3, getTerrainHeight(pos.x, pos.z) + 0.08, pos.z + (Math.random() - 0.5) * 0.3);
        dust.push({
            mesh: bit,
            life: 0.38 + strength * 0.12,
            max: 0.5,
            vx: (dir?.x || 0) * 0.35 + (Math.random() - 0.5) * 0.8,
            vy: 0.35 + Math.random() * 0.4,
            vz: (dir?.z || 0) * 0.35 + (Math.random() - 0.5) * 0.8
        });
    }
    if (dust.length > cap * 3) give(freeDust, dust.shift().mesh);
}
export function spawnEffekseerRing(pos, color, scale) {
    ensureBlood();
    const mesh = freeRings.pop() || ringMesh.createInstance('ring');
    mesh.setEnabled(true);
    mesh.isVisible = true;
    mesh.position.set(pos.x, (pos.y || 1) + 0.2, pos.z);
    mesh.rotation.x = Math.PI / 2;
    mesh.scaling.setAll(1);
    mesh.visibility = 1;
    if (color) {
        let mat = ringMats.get(color);
        if (!mat) {
            mat = ringMesh.material.clone('ringMat' + color);
            mat.emissiveColor = new (B().Color3)(((color >> 16) & 255) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255);
            ringMats.set(color, mat);
        }
        mesh.material = mat;
    } else mesh.material = ringMesh.material;
    rings.push({ mesh, life: 0.28, max: 0.28, scale: scale || 2.4 });
}
export function spawnSandRipple(x, z) {
    sandRipples.push({ x, z, life: 1 });
    if (sandRipples.length > 8) sandRipples.shift();
}
export function drawSparks() {}
export function releaseSpark() {}
export const particles = [];
export const effekseerRings = [];

export function setup1() {
    ensureBlood();
}
