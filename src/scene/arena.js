import { MAPS, mapId } from '../data/maps.js';
import { G } from '../core/shared.js';
import { applyMapEnvironment, applyMapLight } from './lighting.js';
import { scene } from './renderer.js';
import { barkTex, fbm, floorTex, stoneTex, woodTex } from './textures.js';
import { clearLife, rememberLife } from './life.js';
import { emit } from '../combat/hooks.js';
import { glow, shadowGen } from './lighting.js';

const B = () => globalThis.BABYLON;

let blockId = 0;
export let ARENA_RADIUS,
    current,
    world,
    barrelMat,
    crateMat,
    lavaMat,
    ash,
    torchLights,
    torchFlames,
    sandRipples,
    voxelBlocks,
    obstaclePillars,
    rayTraceUniforms,
    rayPoolMat,
    fireSystems;

export function getTerrainHeight(x, z) {
    const r = Math.hypot(x, z);
    const bowl = Math.max(0, (r - 8.5) * 0.08);
    const map = MAPS[current || 'arena'];
    let n = (fbm(x * 0.22 + 10, z * 0.22 + 10) - 0.5) * map.bumps;
    if (map.special?.type === 'stream' && Math.abs(z) < map.special.half + 0.3) n -= 0.07 * Math.min(1, (map.special.half + 0.3 - Math.abs(z)) * 2);
    return bowl + n;
}

function pbr(name, tex, color, roughness = 0.9, metallic = 0.02) {
    const m = new (B().PBRMaterial)(name, scene);
    const hex = color ?? 0xffffff;
    const tint = tex?.map ? 0xffffff : hex;
    m.albedoColor = new (B().Color3)(((tint >> 16) & 255) / 255, ((tint >> 8) & 255) / 255, (tint & 255) / 255);
    if (tex?.map) m.albedoTexture = tex.map;
    if (tex?.normalMap) {
        m.bumpTexture = tex.normalMap;
        m.bumpTexture.level = 0.85;
    }
    m.metallic = metallic;
    m.roughness = roughness;
    m.environmentIntensity = 0.7;
    // The camera sits inside the ring, so wall faces must draw from both sides.
    m.backFaceCulling = false;
    // Headless and some phones allow only 14 vertex uniform buffers. Extra lights
    // push a new PBR shader over that limit and the mesh never draws.
    m.maxSimultaneousLights = 4;
    return m;
}

function addMesh(mesh, shadow = true) {
    mesh.parent = world;
    mesh.receiveShadows = true;
    if (shadow && shadowGen && mesh.getTotalVertices() > 24) shadowGen.addShadowCaster(mesh);
    return mesh;
}

function stamp(source, spots) {
    const clones = spots.map((s, i) => {
        const mesh = source.clone(source.name + i);
        mesh.position.set(s.x, s.y, s.z);
        mesh.rotation.y = s.yaw || 0;
        mesh.scaling.set(s.sx || 1, s.sy || 1, s.sz || 1);
        mesh.setEnabled(true);
        return mesh;
    });
    source.dispose();
    if (!clones.length) return null;
    const merged = B().Mesh.MergeMeshes(clones, true, true, undefined, false, false);
    if (!merged) return null;
    merged.parent = world;
    merged.receiveShadows = true;
    if (shadowGen) shadowGen.addShadowCaster(merged);
    return merged;
}

function ground(map) {
    const size = (ARENA_RADIUS + 10) * 2;
    const floor = B().MeshBuilder.CreateGround('floor', { width: size, height: size, subdivisions: 40 }, scene);
    const pos = floor.getVerticesData(B().VertexBuffer.PositionKind);
    for (let i = 0; i < pos.length; i += 3) pos[i + 1] = getTerrainHeight(pos[i], pos[i + 2]);
    floor.updateVerticesData(B().VertexBuffer.PositionKind, pos);
    floor.createNormals(true);
    floor.material = pbr('floor', floorTex(map.floor), map.ground, 0.94, 0.02);
    if (map.floor === 'sand') floor.material.albedoColor = new (B().Color3)(1.25, 1.12, 0.88);
    if (map.floor === 'ash') floor.material.albedoColor = new (B().Color3)(2.15, 1.55, 1.22);
    if (map.floor === 'grass') floor.material.albedoColor = new (B().Color3)(0.85, 1.05, 0.7);
    floor.receiveShadows = true;
    floor.parent = world;
}

function ring(count, radius, make) {
    for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        make(Math.cos(a) * radius, Math.sin(a) * radius, a, i);
    }
}

function flameTexture() {
    const tex = new (B().DynamicTexture)('flameTex', { width: 64, height: 64 }, scene, false);
    const ctx = tex.getContext();
    const g = ctx.createRadialGradient(32, 40, 2, 32, 32, 28);
    g.addColorStop(0, 'rgba(255,240,180,1)');
    g.addColorStop(0.35, 'rgba(255,140,40,0.85)');
    g.addColorStop(1, 'rgba(80,10,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    tex.update();
    tex.hasAlpha = true;
    return tex;
}

let fireTex = null;

function brazier(x, z) {
    const y = getTerrainHeight(x, z);
    const iron = pbr('iron', stoneTex, 0x3a342e, 0.42, 0.72);
    const stand = B().MeshBuilder.CreateCylinder('brazier', { height: 0.95, diameterTop: 0.16, diameterBottom: 0.34, tessellation: 8 }, scene);
    stand.position.set(x, y + 0.48, z);
    stand.material = iron;
    addMesh(stand);
    const bowl = B().MeshBuilder.CreateCylinder('bowl', { height: 0.2, diameterTop: 0.78, diameterBottom: 0.36, tessellation: 10 }, scene);
    bowl.position.set(x, y + 1.05, z);
    bowl.material = iron;
    addMesh(bowl);
    const rim = B().MeshBuilder.CreateTorus('rim', { diameter: 0.78, thickness: 0.06, tessellation: 12 }, scene);
    rim.position.set(x, y + 1.14, z);
    rim.material = iron;
    addMesh(rim, false);
    const flame = B().MeshBuilder.CreateSphere('flame', { diameter: 0.28, segments: 6 }, scene);
    flame.position.set(x, y + 1.32, z);
    const fm = new (B().StandardMaterial)('flame', scene);
    fm.disableLighting = true;
    fm.emissiveColor = new (B().Color3)(1, 0.48, 0.12);
    flame.material = fm;
    flame.parent = world;
    glow?.addIncludedOnlyMesh(flame);
    if (G.quality > 0) {
        if (!fireTex) fireTex = flameTexture();
        const ps = new (B().ParticleSystem)('fire', G.quality > 1 ? 28 : 14, scene);
        ps.particleTexture = fireTex;
        ps.emitter = new (B().Vector3)(x, y + 1.22, z);
        ps.minEmitBox = new (B().Vector3)(-0.08, 0, -0.08);
        ps.maxEmitBox = new (B().Vector3)(0.08, 0.05, 0.08);
        ps.color1 = new (B().Color4)(1, 0.72, 0.22, 0.9);
        ps.color2 = new (B().Color4)(1, 0.28, 0.05, 0.7);
        ps.colorDead = new (B().Color4)(0.2, 0.02, 0, 0);
        ps.minSize = 0.12;
        ps.maxSize = 0.34;
        ps.minLifeTime = 0.25;
        ps.maxLifeTime = 0.55;
        ps.emitRate = G.quality > 1 ? 36 : 18;
        ps.blendMode = B().ParticleSystem.BLENDMODE_ADD;
        ps.gravity = new (B().Vector3)(0, 1.4, 0);
        ps.direction1 = new (B().Vector3)(-0.2, 1.2, -0.2);
        ps.direction2 = new (B().Vector3)(0.2, 2.1, 0.2);
        ps.minEmitPower = 0.4;
        ps.maxEmitPower = 0.9;
        ps.updateSpeed = 0.02;
        ps.start();
        fireSystems.push(ps);
    }
    const light = new (B().PointLight)('torch', new (B().Vector3)(x, y + 1.45, z), scene);
    light.diffuse = new (B().Color3)(1, 0.55, 0.22);
    light.intensity = 1.55;
    light.range = 11;
    light.shadowEnabled = false;
    torchLights.push({ light, phase: Math.random() * 6 });
    torchFlames.push({ mesh: flame, phase: Math.random() * 6, baseY: y + 1.32 });
}

function banner(x, z, color) {
    const y = getTerrainHeight(x, z);
    const pole = B().MeshBuilder.CreateCylinder('pole', { height: 4.4, diameter: 0.07, tessellation: 6 }, scene);
    pole.position.set(x, y + 2.2, z);
    pole.material = pbr('wood', woodTex, 0x4a3424, 0.78, 0.04);
    addMesh(pole, false);
    const cloth = B().MeshBuilder.CreatePlane('banner', { width: 0.85, height: 1.7 }, scene);
    cloth.position.set(x + 0.42, y + 2.7, z);
    const m = new (B().PBRMaterial)('banner', scene);
    m.albedoColor = new (B().Color3)(((color >> 16) & 255) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255);
    m.metallic = 0;
    m.roughness = 0.86;
    m.backFaceCulling = false;
    cloth.material = m;
    cloth.parent = world;
    rememberLife(cloth, 'banner');
}

function columnSource() {
    const mesh = B().MeshBuilder.CreateCylinder('columnSrc', { height: 4.4, diameterTop: 0.62, diameterBottom: 0.78, tessellation: 10 }, scene);
    mesh.material = pbr('stone', stoneTex, 0x8a7a62, 0.86, 0.04);
    return mesh;
}

function column(x, z, h = 4.2) {
    const y = getTerrainHeight(x, z);
    const mesh = B().MeshBuilder.CreateCylinder('column', { height: h, diameterTop: 0.58, diameterBottom: 0.74, tessellation: 10 }, scene);
    mesh.position.set(x, y + h / 2, z);
    mesh.material = pbr('stone', stoneTex, 0x8a7a62, 0.86, 0.04);
    addMesh(mesh);
}

function buildArenaMap() {
    const stone = pbr('fortStone', stoneTex, 0x8a7a62, 0.88, 0.03);
    const wallSrc = B().MeshBuilder.CreateBox('wallSrc', { width: 3.3, height: 2.6, depth: 0.7 }, scene);
    wallSrc.material = stone;
    const merlonSrc = B().MeshBuilder.CreateBox('merlonSrc', { width: 0.7, height: 0.7, depth: 0.55 }, scene);
    merlonSrc.material = stone;
    const col = columnSource();
    const walls = [],
        merlons = [],
        cols = [];
    ring(16, ARENA_RADIUS + 1.6, (x, z, a, i) => {
        const y = getTerrainHeight(x, z);
        walls.push({ x: x * 1.12, y: y + 1.3, z: z * 1.12, yaw: -a });
        merlons.push({ x: x * 1.12, y: y + 2.9, z: z * 1.12, yaw: -a });
        cols.push({ x, y: y + 2.2, z });
        if (i % 2 === 0) banner(x * 0.9, z * 0.9, i < 8 ? 0x8a3030 : 0x2a4a8a);
    });
    stamp(wallSrc, walls);
    stamp(merlonSrc, merlons);
    stamp(col, cols);
    ring(6, ARENA_RADIUS - 1.6, (x, z) => brazier(x, z));
    // مدرجات خلف السور: حلقة مفتوحة حتى لا تغطي أرض الحلبة
    const standSrc = B().MeshBuilder.CreateBox('standSrc', { width: 4.2, height: 1.15, depth: 1.6 }, scene);
    standSrc.material = stone;
    const stands = [];
    ring(18, ARENA_RADIUS + 4.6, (x, z, a) => stands.push({ x, y: getTerrainHeight(x, z) + 0.4, z, yaw: -a }));
    stamp(standSrc, stands);
}

function buildForest() {
    const trunk = B().MeshBuilder.CreateCylinder('trunkSrc', { height: 6.2, diameterTop: 0.32, diameterBottom: 0.62, tessellation: 8 }, scene);
    trunk.material = pbr('bark', barkTex, 0x3a2a1c, 0.92, 0.02);
    const crown = B().MeshBuilder.CreateSphere('crownSrc', { diameter: 3.4, segments: 6 }, scene);
    crown.material = pbr('leaf', null, 0x2c4324, 0.95, 0);
    const crownB = B().MeshBuilder.CreateSphere('crownSrcB', { diameter: 2.6, segments: 6 }, scene);
    crownB.material = pbr('leafB', null, 0x3a5230, 0.95, 0);
    const trunks = [],
        crowns = [],
        crownsB = [];
    ring(16, ARENA_RADIUS + 2.4, (x, z, a, i) => {
        const y = getTerrainHeight(x, z);
        trunks.push({ x, y: y + 3.1, z, yaw: a });
        (i % 2 ? crowns : crownsB).push({ x, y: y + 4.7, z, yaw: a, sy: 0.9, sx: 1.15, sz: 1.15 });
    });
    stamp(trunk, trunks);
    stamp(crown, crowns);
    stamp(crownB, crownsB);
    // أطلال
    const ruin = pbr('ruin', stoneTex, 0x6a6258, 0.9, 0.03);
    for (const [x, z, h] of [
        [-9.5, 6.2, 2.4],
        [9.2, -6.4, 1.8]
    ]) {
        const wall = B().MeshBuilder.CreateBox('ruin', { width: 3.2, height: h, depth: 0.55 }, scene);
        wall.position.set(x, getTerrainHeight(x, z) + h / 2, z);
        wall.rotation.y = 0.4;
        wall.material = ruin;
        addMesh(wall);
    }
    const stream = B().MeshBuilder.CreateGround('stream', { width: ARENA_RADIUS * 2.1, height: 1.9 }, scene);
    stream.position.y = -0.03;
    const water = new (B().PBRMaterial)('water', scene);
    water.albedoColor = new (B().Color3)(0.1, 0.26, 0.3);
    water.metallic = 0.15;
    water.roughness = 0.12;
    water.alpha = 0.74;
    water.environmentIntensity = 1.2;
    stream.material = water;
    stream.parent = world;
    for (const log of [
        [2.4, 1.6],
        [-2.4, -1.6]
    ]) {
        const mesh = B().MeshBuilder.CreateCylinder('log', { height: 1.7, diameter: 0.42, tessellation: 8 }, scene);
        mesh.rotation.z = Math.PI / 2;
        mesh.position.set(log[0], getTerrainHeight(log[0], log[1]) + 0.22, log[1]);
        mesh.material = pbr('log', barkTex, 0x4a3424, 0.88, 0.02);
        addMesh(mesh);
    }
}

function buildDesert() {
    const fortMat = pbr('fort', stoneTex, 0x8a7352, 0.9, 0.03);
    const fort = B().MeshBuilder.CreateBox('fortSrc', { width: 2.6, height: 5.2, depth: 2.6 }, scene);
    fort.material = fortMat;
    const cap = B().MeshBuilder.CreateBox('fortCap', { width: 3.1, height: 0.45, depth: 3.1 }, scene);
    cap.material = fortMat;
    const forts = [],
        caps = [];
    ring(6, ARENA_RADIUS + 7.5, (x, z, a) => {
        forts.push({ x, y: 2.5, z, yaw: a });
        caps.push({ x, y: 5.2, z, yaw: a });
    });
    stamp(fort, forts);
    stamp(cap, caps);
    const col = columnSource();
    const cols = [];
    ring(8, ARENA_RADIUS + 1.6, (x, z) => cols.push({ x, y: getTerrainHeight(x, z) + 2.1, z }));
    stamp(col, cols);
    const dune = B().MeshBuilder.CreateSphere('duneSrc', { diameter: 8, segments: 6 }, scene);
    dune.material = pbr('dune', floorTex('sand'), 0xe0c8a0, 0.96, 0);
    const dunes = [];
    ring(8, ARENA_RADIUS + 12, (x, z, a, i) => dunes.push({ x, y: -1.6, z, yaw: a, sx: 1.4 + (i % 3) * 0.2, sy: 0.28, sz: 1.1 }));
    stamp(dune, dunes);
}

function buildVolcano() {
    const rock = B().MeshBuilder.CreatePolyhedron('rockSrc', { type: 1, size: 1.5 }, scene);
    rock.material = pbr('basalt', ashTexSafe(), 0x1a1618, 0.82, 0.06);
    const rocks = [];
    ring(10, ARENA_RADIUS + 1.6, (x, z, a, i) => {
        rocks.push({ x, y: getTerrainHeight(x, z) + 1.05, z, yaw: a, sx: 1 + (i % 3) * 0.25, sy: 0.9 + (i % 2) * 0.3, sz: 1 });
    });
    stamp(rock, rocks);
    const lava = B().MeshBuilder.CreateTorus('lava', { diameter: 25, thickness: 2.4, tessellation: 36 }, scene);
    lava.position.y = 0.02;
    lavaMat = new (B().StandardMaterial)('lava', scene);
    lavaMat.disableLighting = true;
    lavaMat.emissiveColor = new (B().Color3)(0.95, 0.28, 0.04);
    lava.material = lavaMat;
    lava.parent = world;
    glow?.addIncludedOnlyMesh(lava);
    if (G.quality > 0) {
        for (const [x, z] of [
            [ARENA_RADIUS + 1.2, 0],
            [-(ARENA_RADIUS + 1.2), 0]
        ]) {
            const light = new (B().PointLight)('lavaLight', new (B().Vector3)(x, 0.8, z), scene);
            light.diffuse = new (B().Color3)(1, 0.32, 0.06);
            light.intensity = 1.4;
            light.range = 9;
            light.shadowEnabled = false;
            torchLights.push({ light, phase: Math.random() * 6, lava: true });
        }
    }
    const positions = [];
    for (let i = 0; i < 70; i++) positions.push((Math.random() - 0.5) * 24, Math.random() * 8, (Math.random() - 0.5) * 24);
    ash = {
        positions,
        geometry: {
            attributes: {
                position: {
                    count: 70,
                    getY: i => positions[i * 3 + 1],
                    setY: (i, y) => {
                        positions[i * 3 + 1] = y;
                    },
                    needsUpdate: false
                }
            }
        },
        mesh: null
    };
    const pcs = new (B().PointsCloudSystem)('ash', 3, scene);
    pcs.addPoints(70, (particle, i) => {
        particle.position.set(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
        particle.color = new (B().Color4)(0.55, 0.42, 0.32, 0.65);
    });
    pcs.buildMeshAsync().then(mesh => {
        ash.mesh = mesh;
        mesh.parent = world;
    });
    ash.system = pcs;
}

function ashTexSafe() {
    return floorTex('ash');
}

function buildCity() {
    const house = B().MeshBuilder.CreateBox('houseSrc', { width: 2.5, height: 3.4, depth: 2.3 }, scene);
    house.material = pbr('house', stoneTex, 0x6a5a4a, 0.9, 0.03);
    const roof = B().MeshBuilder.CreateCylinder('roofSrc', { height: 2.6, diameter: 2.2, tessellation: 4 }, scene);
    roof.material = pbr('roof', woodTex, 0x5a3024, 0.82, 0.02);
    const tower = B().MeshBuilder.CreateCylinder('towerSrc', { height: 7.2, diameterTop: 1.6, diameterBottom: 2, tessellation: 10 }, scene);
    tower.material = pbr('tower', stoneTex, 0x5a5248, 0.86, 0.03);
    const houses = [],
        roofs = [],
        towers = [];
    ring(12, ARENA_RADIUS + 2.6, (x, z, a, i) => {
        const h = 3.1 + (i % 4) * 0.35;
        houses.push({ x, y: h / 2, z, yaw: -a, sy: h / 3.4 });
        roofs.push({ x, y: h + 0.7, z, yaw: -a + Math.PI / 4 });
        if (i % 3 === 0) banner(x * 0.84, z * 0.84, 0x6a3030);
    });
    ring(4, ARENA_RADIUS + 0.8, (x, z, a) => towers.push({ x, y: 3.6, z, yaw: a }));
    stamp(house, houses);
    stamp(roof, roofs);
    stamp(tower, towers);
}

export function buildArena() {
    const map = MAPS[current];
    ground(map);
    for (const o of map.obstacles) {
        if (o.kind === 'pillar' || o.kind === 'column') column(o.x, o.z, 3.4);
        else if (o.kind === 'trunk') {
            const trunk = B().MeshBuilder.CreateCylinder('obs', { height: 5.2, diameterTop: 0.55, diameterBottom: 0.85, tessellation: 8 }, scene);
            trunk.position.set(o.x, 2.6, o.z);
            trunk.material = pbr('obs', barkTex, 0x3a2a1c, 0.9, 0.02);
            addMesh(trunk);
        } else {
            const rock = B().MeshBuilder.CreateBox('obs', { width: 1.5, height: 1.15, depth: 1.25 }, scene);
            rock.position.set(o.x, 0.55, o.z);
            rock.rotation.y = o.x * 0.2;
            rock.material = pbr('obs', stoneTex, 0x4a4038, 0.9, 0.03);
            addMesh(rock);
        }
    }
    if (current === 'arena') buildArenaMap();
    else if (current === 'forest') buildForest();
    else if (current === 'desert') buildDesert();
    else if (current === 'volcano') buildVolcano();
    else buildCity();
    encloseArena();
    plantGrass(map);
}

// Closed fighting ring. Walls sit just outside the play radius so the horizon is stone, trees or rock, not an open backdrop.
function encloseArena() {
    const theme = {
        arena: { wall: 0x8a7a62, cap: 0x6e624e, h: 4.6, tex: stoneTex },
        forest: { wall: 0x4a5340, cap: 0x2c4324, h: 5.2, tex: stoneTex },
        desert: { wall: 0x6e5436, cap: 0x4e3a24, h: 6.2, tex: stoneTex },
        volcano: { wall: 0x3a3032, cap: 0x241e20, h: 6.2, tex: stoneTex },
        city: { wall: 0x6a6056, cap: 0x3e3832, h: 6.6, tex: stoneTex }
    }[current] || { wall: 0x8a7a62, cap: 0x6e624e, h: 4.6, tex: stoneTex };
    const wallMat = pbr('ringWall', theme.tex, theme.wall, 0.9, 0.03);
    const capMat = pbr('ringCap', theme.tex, theme.cap, 0.88, 0.03);
    const tint = hex => new (B().Color3)(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255);
    wallMat.albedoColor = tint(theme.wall);
    capMat.albedoColor = tint(theme.cap);
    // 22 boxes of width 3.6 leave gaps on a ring of radius 15.7. Overlap them so the horizon stays closed.
    const ringRadius = ARENA_RADIUS + 2.2;
    const span = (Math.PI * 2 * ringRadius) / 22 + 0.45;
    const wallSrc = B().MeshBuilder.CreateBox('ringWallSrc', { width: span, height: theme.h, depth: 1.15 }, scene);
    wallSrc.material = wallMat;
    const capSrc = B().MeshBuilder.CreateBox('ringCapSrc', { width: span + 0.2, height: 0.42, depth: 1.35 }, scene);
    capSrc.material = capMat;
    const walls = [],
        caps = [];
    ring(22, ringRadius, (x, z, a) => {
        const y = getTerrainHeight(x, z);
        walls.push({ x, y: y + theme.h / 2, z, yaw: -a });
        caps.push({ x, y: y + theme.h + 0.15, z, yaw: -a });
    });
    stamp(wallSrc, walls);
    stamp(capSrc, caps);
    if (current === 'forest') {
        const trunk = B().MeshBuilder.CreateCylinder('ringTrunk', { height: 7.4, diameterTop: 0.28, diameterBottom: 0.55, tessellation: 7 }, scene);
        trunk.material = pbr('ringBark', barkTex, 0x3a2a1c, 0.92, 0.02);
        const crown = B().MeshBuilder.CreateSphere('ringCrown', { diameter: 3.1, segments: 5 }, scene);
        crown.material = pbr('ringLeaf', null, 0x2a4022, 0.95, 0);
        const trunks = [],
            crowns = [];
        ring(18, ARENA_RADIUS + 3.6, (x, z, a) => {
            const y = getTerrainHeight(x, z);
            trunks.push({ x, y: y + 3.7, z, yaw: a });
            crowns.push({ x, y: y + 6.3, z, yaw: a });
        });
        stamp(trunk, trunks);
        stamp(crown, crowns);
    }
    if (current === 'arena') {
        const body = B().MeshBuilder.CreateBox('crowdSrc', { width: 0.28, height: 0.7, depth: 0.22 }, scene);
        body.material = pbr('crowd', null, 0x6a4038, 0.9, 0);
        const people = [];
        const n = G.quality === 0 ? 18 : 36;
        ring(n, ARENA_RADIUS + 3.5, (x, z, a, i) => people.push({ x, y: getTerrainHeight(x, z) + 1.55, z, yaw: -a, sy: 0.85 + (i % 3) * 0.08 }));
        stamp(body, people);
    }
    if (current === 'volcano' && lavaMat) {
        const lip = B().MeshBuilder.CreateTorus('craterLip', { diameter: (ARENA_RADIUS + 2.2) * 2, thickness: 0.35, tessellation: 28 }, scene);
        lip.position.y = 0.2;
        lip.material = lavaMat;
        lip.parent = world;
    }
}

function plantGrass(map) {
    if (map.floor !== 'grass' && current !== 'arena' && current !== 'city') return;
    const count = G.quality === 0 ? 70 : G.quality === 1 ? 180 : 320;
    const blade = B().MeshBuilder.CreatePlane('grass', { width: 0.18, height: 0.55 }, scene);
    const mat = new (B().PBRMaterial)('grass', scene);
    mat.albedoColor = current === 'forest' ? new (B().Color3)(0.28, 0.46, 0.2) : new (B().Color3)(0.42, 0.5, 0.24);
    mat.metallic = 0;
    mat.roughness = 0.95;
    mat.backFaceCulling = false;
    mat.maxSimultaneousLights = 4;
    blade.material = mat;
    blade.parent = world;
    const matrices = [];
    for (let i = 0; i < count; i++) {
        const a = i * 2.399;
        const r = 8.6 + (i % 17) * 0.42;
        const x = Math.cos(a) * r,
            z = Math.sin(a) * r;
        const m = B().Matrix.Compose(
            new (B().Vector3)(1, 0.8 + (i % 5) * 0.08, 1),
            B().Quaternion.RotationYawPitchRoll(a, 0, 0),
            new (B().Vector3)(x, getTerrainHeight(x, z) + 0.22, z)
        );
        matrices.push(m);
    }
    const buf = new Float32Array(matrices.length * 16);
    matrices.forEach((m, i) => m.copyToArray(buf, i * 16));
    blade.thinInstanceSetBuffer('matrix', buf, 16, true);
    rememberLife(blade, 'grass');
}

export function syncBlockMesh() {
    for (const b of voxelBlocks) {
        if (!b.mesh) continue;
        b.mesh.position.set(b.position.x, b.position.y, b.position.z);
        b.mesh.rotation.y = b.rotation.y;
        b.mesh.setEnabled(true);
    }
}

export function spawnVoxelBlock(x, y, z) {
    const barrel = MAPS[current]?.special?.type === 'barrels';
    const mesh = barrel
        ? B().MeshBuilder.CreateCylinder('barrel', { height: 0.62, diameter: 0.6, tessellation: 10 }, scene)
        : B().MeshBuilder.CreateBox('crate', { size: 0.58 }, scene);
    mesh.material = pbr('crate', woodTex, 0x5a3c24, 0.84, 0.02);
    mesh.parent = world;
    const block = {
        position: { x, y, z },
        rotation: { y: 0 },
        userData: { id: ++blockId },
        mesh,
        dispose() {
            mesh.dispose();
        }
    };
    mesh.position.set(x, y, z);
    voxelBlocks.push(block);
    syncBlockMesh();
    return block;
}

function clearBlocks() {
    blockId = 0;
    voxelBlocks.splice(0).forEach(b => b.dispose());
}

function clearFires() {
    for (const ps of fireSystems) ps.dispose();
    fireSystems.length = 0;
}

export function resetBlocks() {
    clearBlocks();
    const special = MAPS[current].special;
    if (current === 'arena')
        [
            [-8.5, 0.3, -5],
            [-7.9, 0.3, -5],
            [-8.2, 0.9, -5],
            [8.5, 0.3, 5],
            [7.9, 0.3, 5],
            [8.2, 0.9, 5]
        ].forEach(c => spawnVoxelBlock(c[0], c[1], c[2]));
    if (special?.type === 'barrels')
        for (const p of special.spots) for (const dx of [-0.32, 0.32]) spawnVoxelBlock(p.x + dx, getTerrainHeight(p.x + dx, p.z) + 0.31, p.z);
}

function showLoad(on, pct) {
    const bar = document.getElementById('map-load'),
        fill = document.getElementById('map-load-bar');
    if (!bar) return;
    bar.classList.toggle('hidden', !on);
    if (fill && pct != null) fill.style.width = pct + '%';
}

export function loadMap(id) {
    const next = mapId(id);
    if (next === current) return;
    showLoad(true, 20);
    if (world) {
        clearFires();
        // Floor, stone, wood and bark textures are shared by every map. Disposing
        // them with the old map leaves the next map's materials waiting forever.
        const mats = new Set();
        for (const mesh of world.getChildMeshes(false)) {
            if (mesh.material) mats.add(mesh.material);
        }
        world.dispose(false, false);
        for (const mat of mats) mat.dispose(false, false);
        clearLife();
    }
    // Torch and lava lights live on the scene, not on the map root. Leaving them
    // behind makes the next map's shaders fail to compile.
    for (const torch of torchLights) torch.light.dispose();
    current = next;
    emit('map', next);
    const map = MAPS[next];
    world = new (B().TransformNode)('world', scene);
    torchLights.length = 0;
    torchFlames.length = 0;
    ash = lavaMat = null;
    obstaclePillars.splice(0, obstaclePillars.length, ...map.obstacles.map(o => ({ x: o.x, y: 0, z: o.z, r: o.r })));
    scene.fog = G.quality === 0 ? { color: map.fog.color, density: map.fog.density * 0.7 } : { color: map.fog.color, density: map.fog.density };
    applyMapLight(map);
    showLoad(true, 55);
    const hdr = applyMapEnvironment(next);
    buildArena();
    resetBlocks();
    showLoad(true, 85);
    const done = () => showLoad(false, 100);
    if (!hdr || hdr.isReady?.()) done();
    else hdr.onLoadObservable.addOnce(done);
    setTimeout(done, 1200);
}

export function setup1() {
    ARENA_RADIUS = 13.5;
    torchLights = [];
    torchFlames = [];
    sandRipples = [];
    voxelBlocks = [];
    obstaclePillars = [];
    fireSystems = [];
    rayTraceUniforms = { uTime: { value: 0 } };
    rayPoolMat = null;
    barrelMat = crateMat = null;
    loadMap('arena');
}
