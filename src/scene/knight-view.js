// Rigged knight view. Combat state stays in combat/knight.js.
// Bodies: vinish.dev knight set, CC BY 4.0. Built-in shields and hip weapons are removed.
import { Knight, fighters } from '../combat/knight.js';
import { emit } from '../combat/hooks.js';
import { angDiff, clamp } from '../core/math.js';
import { G } from '../core/shared.js';
import { knightById } from '../data/cosmetics.js';
import { TUNE } from '../data/tune.js';
import { gearWeight } from '../data/weapons.js';
import { sfx } from '../audio/sfx.js';
import { sceneVerdict, sceneWinner } from '../match/verdict.js';
import { TEAM, steel } from './knight-assets.js';
import { scene } from './renderer.js';
import { getTerrainHeight } from './arena.js';
import { shadowGen } from './lighting.js';
import { buildShield, buildWeapon } from './weapon-models.js';
import { spawnSandRipple } from './particles.js';

function emitRipple(k) {
    if (G.quality === 0) return;
    spawnSandRipple(k.pos.x, k.pos.z);
}
import { applyLook } from './looks.js';

const B = () => globalThis.BABYLON;
const containers = new Map();
const loading = new Map();
const SCALE = 1;
const WALK_MPS = 1.35;
const RUN_MPS = 3.4;
const LOOP = /Idle|Walk|Run|Block|Cheer|Lie_Idle/;
const HIDE = /Shield|Wood_Shaft|Cape/;

function groupNamed(k, name) {
    return k.groups?.find(g => g.name === name || g.name.startsWith(name + '-')) || null;
}

function playOne(k, name, loop, speedRatio = 1, restart = false) {
    const next = groupNamed(k, name);
    if (!next) return false;
    if (!restart && k.clip === name && next.isPlaying) {
        next.speedRatio = speedRatio;
        return true;
    }
    for (const g of k.groups) {
        if (g === next) continue;
        if (g.isPlaying) {
            g.enableBlending = true;
            g.blendingSpeed = 0.12;
            g.stop();
        }
    }
    next.enableBlending = true;
    next.blendingSpeed = 0.14;
    next.start(loop, speedRatio);
    if (restart) next.goToFrame(next.from);
    k.clip = name;
    k.blend = null;
    return true;
}

function localMove(k) {
    const fx = Math.sin(k.yaw),
        fz = Math.cos(k.yaw);
    const rx = Math.cos(k.yaw),
        rz = -Math.sin(k.yaw);
    const fwd = k.vel.x * fx + k.vel.z * fz;
    const side = k.vel.x * rx + k.vel.z * rz;
    return { fwd, side, speed: Math.hypot(k.vel.x, k.vel.z) };
}

function blendClips(k, weights, speedRatio) {
    const key = weights.map(w => w[0] + w[1].toFixed(2)).join();
    for (const g of k.groups) g.setWeightForAllAnimatables?.(0);
    let lead = null;
    for (const [name, w] of weights) {
        if (w < 0.04) continue;
        const g = groupNamed(k, name);
        if (!g) continue;
        if (!g.isPlaying) g.start(true, speedRatio);
        g.speedRatio = speedRatio;
        g.enableBlending = true;
        g.blendingSpeed = 0.08;
        g.setWeightForAllAnimatables?.(w);
        if (!lead || w > (lead.w || 0)) lead = { g, w };
    }
    k.lead = lead?.g || null;
    k.blend = 'loco';
    k.clip = key;
}

function weaponFamily(k) {
    const id = k.loadout?.weapon;
    if (id === 'spear' || id === 'halberd' || id === 'glaive' || id === 'javelin') return 'pole';
    if (id === 'axe' || id === 'maul' || id === 'greatsword' || id === 'longsword' || id === 'zweihander') return '2h';
    if (id === 'dagger' || id === 'rapier') return 'dagger';
    return '1h';
}

function attackClip(k) {
    const family = weaponFamily(k);
    const type = k.attack || 'right';
    if (family === 'pole') {
        if (type === 'thrust') return '2H_Melee_Attack_Stab';
        if (type === 'overhead') return '2H_Melee_Attack_Chop';
        return type === 'left' ? '2H_Melee_Attack_Spin' : '2H_Melee_Attack_Slice';
    }
    if (family === '2h') {
        if (type === 'thrust') return '2H_Melee_Attack_Stab';
        if (type === 'overhead') return '2H_Melee_Attack_Chop';
        if (k.charged) return '2H_Melee_Attack_Spinning';
        return '2H_Melee_Attack_Slice';
    }
    if (type === 'thrust') return '1H_Melee_Attack_Stab';
    if (type === 'overhead') return '1H_Melee_Attack_Chop';
    if (type === 'left') return '1H_Melee_Attack_Slice_Diagonal';
    return '1H_Melee_Attack_Slice_Horizontal';
}

function dodgeClip(k) {
    const move = localMove(k);
    if (move.fwd < -0.4) return 'Dodge_Backward';
    if (move.side > 0.45) return 'Dodge_Right';
    if (move.side < -0.45) return 'Dodge_Left';
    return 'Dodge_Forward';
}

function hitClip(k) {
    if (k.dur >= TUNE.logDown - 0.05) return k.t > k.dur * 0.55 ? 'Lie_StandUp' : 'Lie_Down';
    if (k.hitPose === 'hitSide') return 'Hit_B';
    return 'Hit_A';
}

function combatClip(k) {
    const winner = sceneWinner(sceneVerdict());
    if ((G.phase === 'end' || G.phase === 'over') && winner === k) {
        const pick = TUNE.celebrations.find(c => c.id === (k.celebration || 'cheer')) || TUNE.celebrations[0];
        return { name: pick.clip, loop: true, sync: false };
    }
    if (!k.alive || k.st === 'dead') return { name: 'Death_A', loop: false, sync: true };
    if (k.st === 'dash') return { name: dodgeClip(k), loop: false, sync: true };
    if (k.st === 'crouch') return { name: 'Idle', loop: true, sync: false };
    if (k.st === 'stun') return { name: 'Hit_B', loop: false, sync: true };
    if (k.st === 'hit') return { name: hitClip(k), loop: false, sync: true };
    if (k.st === 'heal') return { name: 'Use_Item', loop: false, sync: true };
    if (k.st === 'parry') {
        const perfect = k.t <= (k.guard?.perfect || 0.28);
        return { name: perfect ? 'Block_Hit' : 'Blocking', loop: !perfect, sync: false };
    }
    if (k.st === 'parryEnd') return { name: 'Block', loop: false, sync: true };
    if (k.st === 'windup' || k.st === 'active' || k.st === 'recover')
        return { name: attackClip(k), loop: false, sync: true, restart: k.st === 'windup' && k.t < 0.05 };
    return null;
}

function bone(root, name) {
    const nodes = root.getChildTransformNodes?.(false) || [];
    return nodes.find(n => n.name === name || n.name.startsWith(name + '-')) || null;
}

function fitToBone(node, boneNode) {
    if (!boneNode) return;
    boneNode.computeWorldMatrix(true);
    const s = boneNode.absoluteScaling?.x || boneNode.scaling?.x || 1;
    node.scaling.setAll(1 / Math.max(s, 0.001));
}

function gripWeapon(sword) {
    // Hand_R local +Y points back along the forearm. Flip the blade so it
    // leaves the fist forward, with the crossguard seated in the gauntlet.
    sword.rotationQuaternion = null;
    sword.rotation.set(Math.PI, 0, 0);
    sword.position.set(0.01, -0.03, 0.02);
}

function mountShield(shield) {
    // LowerArm_L: the shield face looks out from the vambrace, gauntlet behind it.
    shield.rotationQuaternion = null;
    shield.rotation.set(Math.PI / 2, 0, Math.PI / 2);
    shield.position.set(0.02, 0.02, 0.18);
}

function bindTrail(k) {
    if (k.trail) {
        const mat = k.trail.material;
        k.trail.dispose();
        mat?.dispose();
    }
    k.trail = null;
    k.trailOn = false;
    if (G.quality === 0 || !k.sword) return;
    const tip = (k.sword.getChildMeshes?.() || []).find(mesh => mesh.name === 'tip') || k.sword;
    const trail = new (B().TrailMesh)('weapon-trail', tip, scene, 0.07, G.quality >= 2 ? 20 : 12, true);
    const mat = new (B().StandardMaterial)('weapon-trail-mat', scene);
    mat.disableLighting = true;
    mat.emissiveColor = new (B().Color3)(1, 0.86, 0.55);
    mat.alpha = 0.85;
    mat.backFaceCulling = false;
    trail.material = mat;
    trail.isPickable = false;
    trail.stop();
    k.trail = trail;
}

function skinnedWorldPositions(mesh) {
    mesh.computeWorldMatrix(true);
    mesh.skeleton?.prepare();
    const local = mesh.getPositionData(true, true);
    if (!local) return null;
    const world = mesh.getWorldMatrix();
    const out = new Float32Array(local.length);
    const p = new (B().Vector3)();
    for (let i = 0; i < local.length; i += 3) {
        p.set(local[i], local[i + 1], local[i + 2]);
        const w = B().Vector3.TransformCoordinates(p, world);
        out[i] = w.x;
        out[i + 1] = w.y;
        out[i + 2] = w.z;
    }
    return out;
}

function headWeight(vertex, head, indices, weights) {
    let w = 0;
    for (let j = 0; j < 4; j++) {
        if (indices[vertex * 4 + j] === head) w += weights[vertex * 4 + j];
    }
    return w;
}

function splitHelmet(mesh) {
    const key = (mesh.name || '') + (mesh.material?.name || '');
    // Face, hair, and cloth stay on the head. The built-in plume leaves with the helm.
    if (/Face_|Skin_|Hair_|Leather|Sole|Cloth/i.test(key)) return null;
    const bones = mesh.skeleton?.bones;
    const head = bones?.findIndex(b => b.name === 'Head' || b.name.startsWith('Head-')) ?? -1;
    const bi = mesh.getVerticesData(B().VertexBuffer.MatricesIndicesKind);
    const wt = mesh.getVerticesData(B().VertexBuffer.MatricesWeightsKind);
    const idx = mesh.getIndices();
    if (head < 0 || !bi || !wt || !idx?.length) return null;
    const helmIdx = [];
    const bodyIdx = [];
    for (let i = 0; i < idx.length; i += 3) {
        // Helmet shells on these rigs are weighted entirely to the head bone.
        const helm = headWeight(idx[i], head, bi, wt) >= 0.5 && headWeight(idx[i + 1], head, bi, wt) >= 0.5 && headWeight(idx[i + 2], head, bi, wt) >= 0.5;
        (helm ? helmIdx : bodyIdx).push(idx[i], idx[i + 1], idx[i + 2]);
    }
    if (!helmIdx.length) return null;
    if (!bodyIdx.length) return mesh;
    // Instantiated knights share the container geometry. Splitting one index buffer
    // would strip the helmet from every later knight of the same skin.
    mesh.makeGeometryUnique();
    const helm = mesh.clone(mesh.name + '-helm');
    if (!helm) return null;
    // clone() shares geometry, so the helm needs its own index buffer.
    helm.makeGeometryUnique();
    helm.setIndices(helmIdx);
    mesh.setIndices(bodyIdx);
    helm.skeleton = mesh.skeleton;
    helm.parent = mesh.parent;
    helm.material = mesh.material;
    helm.receiveShadows = true;
    helm.refreshBoundingInfo(true);
    mesh.refreshBoundingInfo(true);
    return helm;
}

function prepareHelmets(k) {
    k.helmPieces = [];
    for (const mesh of [...(k.metalMeshes || [])]) {
        const helm = splitHelmet(mesh);
        if (!helm) continue;
        k.helmPieces.push(helm);
        if (helm !== mesh) {
            k.metalMeshes.push(helm);
            if (shadowGen && helm.getTotalVertices() > 40) shadowGen.addShadowCaster(helm);
        }
    }
}

function bakeHelmetFly(mesh) {
    const world = skinnedWorldPositions(mesh);
    const idx = mesh.getIndices();
    if (!world || !idx?.length) return null;
    // The skinned buffer still holds the whole body. Keep only the helm triangles.
    const remap = new Map();
    const packed = [];
    const indices = [];
    for (let i = 0; i < idx.length; i++) {
        const src = idx[i];
        let next = remap.get(src);
        if (next === undefined) {
            next = remap.size;
            remap.set(src, next);
            packed.push(world[src * 3], world[src * 3 + 1], world[src * 3 + 2]);
        }
        indices.push(next);
    }
    let cx = 0;
    let cy = 0;
    let cz = 0;
    const n = packed.length / 3;
    for (let i = 0; i < packed.length; i += 3) {
        cx += packed[i];
        cy += packed[i + 1];
        cz += packed[i + 2];
    }
    cx /= n;
    cy /= n;
    cz /= n;
    const positions = new Float32Array(packed.length);
    for (let i = 0; i < packed.length; i += 3) {
        positions[i] = packed[i] - cx;
        positions[i + 1] = packed[i + 1] - cy;
        positions[i + 2] = packed[i + 2] - cz;
    }
    const fly = new (B().Mesh)(mesh.name + '-fly', scene);
    const data = new (B().VertexData)();
    data.positions = positions;
    data.indices = indices;
    const normals = [];
    B().VertexData.ComputeNormals(positions, indices, normals);
    data.normals = normals;
    data.applyToMesh(fly);
    fly.material = mesh.material;
    fly.isPickable = false;
    fly.position.set(cx, cy, cz);
    return fly;
}

function attachGear(k) {
    const hand = bone(k.model, 'Hand_R');
    const arm = bone(k.model, 'LowerArm_L') || bone(k.model, 'Hand_L');
    k.sword = new (B().TransformNode)('sword', scene);
    k.sword.parent = hand || k.model;
    gripWeapon(k.sword);
    fitToBone(k.sword, hand);
    buildWeapon(k.loadout.weapon, k.sword);
    bindTrail(k);
    if (k.loadout.shield !== 'none') {
        k.shield = buildShield(k.loadout.shield);
        const mount = new (B().TransformNode)('shield-mount', scene);
        mount.parent = arm || k.model;
        fitToBone(mount, arm);
        k.shield.parent = mount;
        mountShield(k.shield);
        k.shieldMount = mount;
    }
}

function skinFile(k) {
    const id = k.pendingLook?.look?.knight || k.knightId || 'plate';
    const file = knightById(id).file;
    const lod = G.quality === 0 ? '-lod' : '';
    return { id, file: file + lod };
}

export function preloadSkin(file) {
    return loadSkin(file);
}

function loadSkin(file) {
    if (containers.has(file)) return Promise.resolve(containers.get(file));
    if (loading.has(file)) return loading.get(file);
    const job = B()
        .SceneLoader.LoadAssetContainerAsync('assets/knights/vinish/', file + '.glb', scene)
        .then(c => {
            containers.set(file, c);
            loading.delete(file);
            // The glTF loader raises every scene material to the current light count.
            // Headless and some phones only allow 14 vertex uniform buffers, so a
            // raised count makes the next shader fail and the arena disappears.
            for (const mat of scene.materials) {
                if (mat.maxSimultaneousLights > 4) mat.maxSimultaneousLights = 4;
            }
            return c;
        })
        .catch(err => {
            loading.delete(file);
            console.error(err);
        });
    loading.set(file, job);
    return job;
}

function dress(k, container) {
    if (k.tabard) {
        k.tabard.material?.dispose();
        k.tabard.dispose();
        k.tabard = null;
    }
    k.tabards = [];
    if (k.model) {
        k.model.dispose();
        k.model = null;
    }
    k.teamRing?.dispose();
    k.teamRing = null;
    k.sword = null;
    k.shield = null;
    k.shieldMount = null;
    k.plumeMesh = null;
    for (const bit of k.helmFly || []) bit.mesh.dispose();
    k.helmFly = [];
    k.helmPieces = [];
    k.helmMeshes = [];
    const inst = container.instantiateModelsToScene(n => n + '-' + k.id + '-' + k.slot, false);
    k.model = inst.rootNodes[0];
    k.model.parent = k.root;
    k.model.scaling.setAll(SCALE);
    k.model.rotation.y = 0;
    k.groups = inst.animationGroups;
    for (const g of k.groups) {
        g.stop();
        g.enableBlending = true;
        g.blendingSpeed = 0.08;
    }
    k.metalMeshes = [];
    for (const mesh of k.model.getChildMeshes()) {
        const matName = mesh.material?.name || '';
        if (HIDE.test(mesh.name) || HIDE.test(matName)) {
            mesh.setEnabled(false);
            continue;
        }
        mesh.receiveShadows = true;
        if (shadowGen && mesh.getTotalVertices() > 40) shadowGen.addShadowCaster(mesh);
        if (mesh.material) {
            mesh.material = mesh.material.clone(mesh.material.name + k.slot);
            mesh.material.maxSimultaneousLights = 4;
        }
        k.metalMeshes.push(mesh);
    }
    prepareHelmets(k);
    attachGear(k);
    const ring = B().MeshBuilder.CreateTorus('team-ring', { diameter: 0.9, thickness: 0.045, tessellation: 20 }, scene);
    const ringMat = new (B().PBRMaterial)('team-ring-mat', scene);
    const spark = (TEAM[k.team] || TEAM.blue).spark;
    ringMat.albedoColor = new (B().Color3)(((spark >> 16) & 255) / 255, ((spark >> 8) & 255) / 255, (spark & 255) / 255);
    ringMat.emissiveColor = ringMat.albedoColor.scale(0.45);
    ringMat.metallic = 0.1;
    ringMat.roughness = 0.5;
    ring.material = ringMat;
    ring.parent = k.root;
    ring.position.y = 0.03;
    k.teamRing = ring;
    k.tabards = [];
    k.ready = true;
    k.lookKey = '';
    const pending = k.pendingLook;
    applyLook(k, pending?.look ?? null, pending || {});
}

export function setup1() {
    const K = Knight;
    K.prototype.build = function build() {
        this.root = new (B().TransformNode)('knight' + this.slot, scene);
        this.groups = [];
        this.clip = '';
        this.blend = null;
        this.lead = null;
        this.lastYaw = 0;
        this.ready = false;
        this.trailPts = [];
        this.fall = { rotation: { set() {}, x: 0, z: 0 }, position: { set() {}, y: 0 } };
        this.metalMeshes = [];
        this.tabards = [];
        this.bladeMat = steel;
        this.cape = null;
        this.rank = 0;
        this.arms = [-1, 1].map(() => ({ pad: { scale: { x: 1 } } }));
        this.plume = { visible: true, scale: { x: 1 } };
        this.helmetExtra = null;
        this.knightId = 'plate';
        const want = skinFile(this);
        this.knightId = want.id;
        loadSkin(want.file).then(container => {
            if (container && this.root) dress(this, container);
        });
    };
    K.prototype.wear = function wear(knightId) {
        const next = knightById(knightId).id;
        if (this.knightId === next && this.model) return;
        this.knightId = next;
        this.ready = false;
        const want = skinFile(this);
        loadSkin(want.file).then(container => {
            if (container && this.root) dress(this, container);
        });
    };
    K.prototype.restoreGear = function restoreGear() {
        if (this.shield) this.shield.setEnabled(true);
        if (this.shieldMount) this.shieldMount.setEnabled(true);
        for (const mesh of this.helmMeshes || this.helmPieces || []) mesh.setEnabled(true);
        if (this.plumeMesh && this.plume?.visible !== false) this.plumeMesh.setEnabled(true);
        this.shieldCrack?.dispose();
        this.shieldCrack = null;
        for (const bit of this.helmFly || []) bit.mesh.dispose();
        this.helmFly = [];
    };
    K.prototype.showGearWear = function showGearWear(kind) {
        if (kind === 'crack' && this.shield && !this.shieldCrack) {
            const crack = B().MeshBuilder.CreateBox('shield-crack', { width: 0.04, height: 0.28, depth: 0.02 }, scene);
            const mat = new (B().StandardMaterial)('crack', scene);
            mat.disableLighting = true;
            mat.emissiveColor = new (B().Color3)(0.08, 0.05, 0.03);
            crack.material = mat;
            crack.parent = this.shield;
            crack.position.set(0.04, 0.02, 0.03);
            crack.rotation.z = 0.5;
            this.shieldCrack = crack;
        }
        if (kind === 'break') {
            this.shield?.setEnabled(false);
            this.shieldMount?.setEnabled(false);
        }
        if (kind === 'helmet') {
            this.helmMeshes = (this.helmPieces || []).filter(mesh => mesh.isEnabled());
            for (const bit of this.helmFly || []) bit.mesh.dispose();
            this.helmFly = [];
            for (const mesh of this.helmMeshes) {
                // Quality 0 is the balance sim. A flying helm is visual only.
                const fly = G.quality === 0 ? null : bakeHelmetFly(mesh);
                if (fly) {
                    this.helmFly.push({
                        mesh: fly,
                        vx: Math.sin(this.yaw) * 1.4 + (Math.random() - 0.5) * 1.6,
                        vy: 3.2 + Math.random() * 1.1,
                        vz: Math.cos(this.yaw) * 1.4 + (Math.random() - 0.5) * 1.6,
                        spin: (Math.random() - 0.5) * 7
                    });
                }
                mesh.setEnabled(false);
            }
            this.plumeMesh?.setEnabled(false);
        }
    };
    K.prototype.mountWeapon = function mountWeapon() {
        if (!this.sword) return;
        for (const child of this.sword.getChildren()) child.dispose();
        buildWeapon(this.loadout.weapon, this.sword);
        bindTrail(this);
        if (this.shield) this.shield.dispose();
        this.shield = null;
        if (this.loadout.shield !== 'none') {
            this.shield = buildShield(this.loadout.shield);
            const arm = this.model && (bone(this.model, 'LowerArm_L') || bone(this.model, 'Hand_L') || this.model);
            this.shieldMount?.dispose();
            const mount = new (B().TransformNode)('shield-mount', scene);
            mount.parent = arm;
            fitToBone(mount, arm);
            this.shield.parent = mount;
            mountShield(this.shield);
            this.shieldMount = mount;
        }
    };
    K.prototype.dispose = function dispose() {
        if (this.trail) {
            const mat = this.trail.material;
            this.trail.dispose();
            mat?.dispose();
        }
        this.trail = null;
        for (const bit of this.helmFly || []) bit.mesh.dispose();
        this.helmFly = [];
        this.root?.dispose();
        this.model = null;
        this.groups = [];
    };
    K.prototype.animate = function animate(dt = 0.016) {
        if (!this.root) return;
        this.root.position.set(this.pos.x, getTerrainHeight(this.pos.x, this.pos.z), this.pos.z);
        this.root.rotation.y = this.yaw;
        if (this.staged) {
            this.root.rotation.x = -Math.PI / 2;
            this.root.position.y += 0.15;
        } else this.root.rotation.x = 0;
        if (!this.ready) return;
        const load = gearWeight(this.loadout, this.knightId);
        const stride = TUNE.weight.lightStride + (TUNE.weight.heavyStride - TUNE.weight.lightStride) * load;
        if (this.model) {
            const duck = this.st === 'crouch' ? Math.sin(Math.min(1, this.t / Math.max(0.08, this.dur)) * Math.PI) : 0;
            this.model.position.y += ((duck ? -0.34 : 0) - this.model.position.y) * (1 - Math.exp(-14 * dt));
            this.model.rotation.x += ((duck ? 0.22 : 0) - this.model.rotation.x) * (1 - Math.exp(-14 * dt));
            const pull = this.st === 'windup' && this.charged ? -0.08 : 0;
            this.model.position.z += (pull - (this.model.position.z || 0)) * (1 - Math.exp(-12 * dt));
        }
        const speed = Math.hypot(this.vel.x, this.vel.z);
        const wind = Math.sin(G.clock * 1.15 + this.slot) * 0.5 + Math.sin(G.clock * 2.4) * 0.25;
        const sway = wind * 0.16 + Math.min(0.28, speed * 0.06);
        if (this.plumeMesh) {
            this.plumeMesh.rotation.z = sway;
            this.plumeMesh.rotation.x = -0.28 - Math.min(0.22, speed * 0.05);
        }
        if (this.tabard) this.tabard.rotation.x = 0.08 + sway * 0.7 + Math.min(0.2, speed * 0.04);
        if (this.sword && (this.st === 'windup' || this.surge)) {
            const glow = this.surge ? 0.7 : this.charged ? 0.55 : this.holding === this.attack ? 0.18 : 0;
            for (const mesh of this.sword.getChildMeshes?.() || []) {
                if (mesh.material && mesh.material.emissiveColor) {
                    if (this.surge) mesh.material.emissiveColor.set(glow, glow * 0.12, glow * 0.08);
                    else mesh.material.emissiveColor.set(glow, glow * 0.82, glow * 0.35);
                }
            }
        }
        if (this.helmFly?.length) {
            for (const bit of this.helmFly) {
                bit.vy -= 9 * dt;
                bit.mesh.position.x += bit.vx * dt;
                bit.mesh.position.y += bit.vy * dt;
                bit.mesh.position.z += bit.vz * dt;
                bit.mesh.rotation.x += bit.spin * dt;
                bit.mesh.rotation.z += bit.spin * 0.55 * dt;
                bit.mesh.computeWorldMatrix(true);
                bit.mesh.refreshBoundingInfo();
                const floor = bit.mesh.getBoundingInfo().boundingBox.minimumWorld.y;
                if (floor < 0.08) {
                    bit.mesh.position.y += 0.08 - floor;
                    bit.vy *= -0.28;
                    bit.vx *= 0.72;
                    bit.vz *= 0.72;
                }
            }
        }
        if (this.trail) {
            const swinging = this.st === 'windup' || this.st === 'active';
            if (swinging && !this.trailOn) {
                this.trail.start();
                this.trailOn = true;
            } else if (!swinging && this.trailOn) {
                this.trail.stop();
                this.trailOn = false;
            }
            const tint = this.surge ? [1, 0.16, 0.1] : this.charged ? [1, 0.7, 0.28] : [1, 0.86, 0.55];
            this.trail.material.emissiveColor.set(tint[0], tint[1], tint[2]);
            // This renderer draws the Babylon scene without the trail's before-render hook.
            if (this.trailOn) this.trail.update();
        }
        this.stepAcc = (this.stepAcc || 0) + Math.hypot(this.vel.x, this.vel.z) * dt;
        const strideLen = 0.72 + load * 0.28;
        if (this.stepAcc > strideLen && this.alive) {
            this.stepAcc = 0;
            const gain = TUNE.weight.lightStep + (TUNE.weight.heavyStep - TUNE.weight.lightStep) * load;
            sfx.playStep?.(this.pos, gain);
            emit('dust', { pos: this.pos, strength: 0.45 + load, dir: this.vel });
            if (load > 0.45) emitRipple(this);
        }
        const combat = combatClip(this);
        if (combat) {
            const g = groupNamed(this, combat.name);
            const span = Math.max(0.08, g ? (g.to - g.from) / 24 : 0.8);
            const ratio = combat.sync ? span / Math.max(0.08, this.dur || span) : 1;
            playOne(this, combat.name, combat.loop || LOOP.test(combat.name), ratio, !!combat.restart);
            this.lastYaw = this.yaw;
            return;
        }
        const move = localMove(this);
        const turn = angDiff(this.yaw, this.lastYaw);
        this.lastYaw = this.yaw;
        if (move.speed < 0.22) {
            if (Math.abs(turn) > 0.04) {
                playOne(this, turn > 0 ? 'Running_Strafe_Left' : 'Running_Strafe_Right', true, clamp(Math.abs(turn) / Math.max(dt, 0.001) / 4, 0.6, 1.4));
                return;
            }
            const idle = weaponFamily(this) === '1h' || weaponFamily(this) === 'dagger' ? 'Idle' : '2H_Melee_Idle';
            playOne(this, this.target ? 'Blocking' : idle, true, 1);
            return;
        }
        const run = move.speed > 2.15;
        const mps = run ? RUN_MPS : WALK_MPS;
        const speedRatio = clamp((move.speed / mps) * stride, 0.55, 2.4);
        const fwd = move.fwd / move.speed;
        const side = move.side / move.speed;
        const weights = [];
        if (fwd > 0.15) weights.push([run ? 'Running_A' : 'Walking_A', fwd]);
        if (fwd < -0.15) weights.push(['Walking_Backwards', -fwd]);
        if (side > 0.15) weights.push(['Running_Strafe_Right', side]);
        if (side < -0.15) weights.push(['Running_Strafe_Left', -side]);
        if (!weights.length) weights.push([run ? 'Running_A' : 'Walking_A', 1]);
        const sum = weights.reduce((n, w) => n + w[1], 0) || 1;
        blendClips(
            this,
            weights.map(w => [w[0], w[1] / sum]),
            speedRatio
        );
        void fighters;
    };
}
