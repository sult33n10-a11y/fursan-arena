import { METALS, plumeById, skinById } from '../data/cosmetics.js';
import { TEAM } from './knight-assets.js';
import { scene } from './renderer.js';

let wearTex = null;
function wearTexture() {
    if (wearTex) return wearTex;
    wearTex = new (B().Texture)('assets/tex/dirt_diff.jpg', scene);
    wearTex.uScale = 3.2;
    wearTex.vScale = 3.2;
    return wearTex;
}

function weatherMetal(mesh) {
    const m = mesh.material;
    if (!m || m._worn) return;
    m._worn = true;
    // A detail map on these glTF materials rendered the armour black. Keep the authored albedo
    // and only roughen the metal so plate still reads as steel.
    const dark = m.albedoColor && Math.max(m.albedoColor.r, m.albedoColor.g, m.albedoColor.b) < 0.36;
    if (!m.bumpTexture && !dark) {
        m.bumpTexture = wearTexture();
        m.bumpTexture.level = 0.22;
    }
    if (m.roughness !== undefined) m.roughness = Math.min(0.58, Math.max(m.roughness ?? 0.34, 0.36));
    m.environmentIntensity = 1.15;
    if (m.albedoColor && Math.max(m.albedoColor.r, m.albedoColor.g, m.albedoColor.b) < 0.28) {
        m.albedoColor = m.albedoColor.scale(1.35);
    }
}
const B = () => globalThis.BABYLON;
const ARMOR = /^(Plate|Mail|Gilt)/;
const PLUME = /^Plume/;
const CLOTH = /^(Cloth|Brig)/;

function hexColor(hex) {
    return new (B().Color3)(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255);
}

function lighten(hex) {
    const r = Math.min(255, Math.round(((hex >> 16) & 255) * 0.55 + 110));
    const g = Math.min(255, Math.round(((hex >> 8) & 255) * 0.55 + 110));
    const b = Math.min(255, Math.round((hex & 255) * 0.55 + 110));
    return (r << 16) | (g << 8) | b;
}

function materialKey(mesh) {
    return (mesh.material?.name || '').replace(/\d+$/, '');
}

function tintArmor(mesh, hex, steel) {
    if (!mesh?.material) return;
    const m = mesh.material;
    if (!m._baseAlbedo && m.albedoColor) m._baseAlbedo = m.albedoColor.clone();
    if (m._baseMetallic === undefined) m._baseMetallic = m.metallic;
    if (m._baseRoughness === undefined) m._baseRoughness = m.roughness;
    const base = m._baseAlbedo || hexColor(0x8a9098);
    const tint = hexColor(hex);
    const dark = Math.max(base.r, base.g, base.b) < 0.18;
    if (steel) {
        // Authored plate stays steel. A light multiply keeps mail texture visible.
        m.albedoColor = base.clone();
    } else if (dark) {
        // Black plate stays dark metal. Hue shifts; the albedo is never lifted to silver.
        m.albedoColor = new (B().Color3)(
            Math.min(0.34, base.r * 0.7 + tint.r * 0.22),
            Math.min(0.34, base.g * 0.7 + tint.g * 0.22),
            Math.min(0.36, base.b * 0.7 + tint.b * 0.22)
        );
    } else {
        // Multiply the metal tint so plate, gilt and mail keep their PBR response.
        m.albedoColor = new (B().Color3)(
            Math.min(1, base.r * (0.18 + tint.r * 1.35)),
            Math.min(1, base.g * (0.18 + tint.g * 1.35)),
            Math.min(1, base.b * (0.18 + tint.b * 1.35))
        );
    }
    if (m.metallic !== undefined) {
        m.metallic = Math.min(0.86, m._baseMetallic ?? m.metallic ?? 0.8);
        m.roughness = Math.max(m._baseRoughness ?? m.roughness ?? 0.32, 0.28);
    }
    m.environmentIntensity = 1.2;
}

function paint(mesh, hex, metallic, roughness) {
    if (!mesh?.material) return;
    mesh.material.albedoColor = hexColor(hex);
    if (mesh.material.metallic !== undefined) {
        mesh.material.metallic = metallic;
        mesh.material.roughness = roughness;
    }
}

export function lookParts(k) {
    return k.metalMeshes || [];
}

function plumePart(name, parent, color, opts) {
    const mesh = B().MeshBuilder.CreateCylinder(name, opts, scene);
    const mat = new (B().PBRMaterial)(name + '-mat', scene);
    mat.albedoColor = hexColor(color);
    mat.metallic = 0;
    mat.roughness = 0.84;
    mat.maxSimultaneousLights = 4;
    mesh.material = mat;
    mesh.parent = parent;
    return mesh;
}

const CREST = { plate: 0.14, black: 0.16, great: 0.18, brigandine: 0.15, chain: 0.16 };

function ensurePlume(k, color) {
    const head = k.model?.getChildTransformNodes?.(false).find(n => n.name === 'Head' || n.name.startsWith('Head-'));
    if (k.plumeMesh) {
        for (const child of k.plumeMesh.getChildMeshes?.() || []) {
            if ((child.name || '').startsWith('plume-socket')) continue;
            if (child.material) child.material.albedoColor = hexColor(color);
        }
        if (k.plumeMesh.material) k.plumeMesh.material.albedoColor = hexColor(color);
        k.plumeMesh.setEnabled(true);
        return;
    }
    const root = new (B().TransformNode)('plume', scene);
    root.parent = head || k.model;
    if (head) {
        head.computeWorldMatrix(true);
        const s = head.absoluteScaling?.x || 1;
        root.scaling.setAll(1 / Math.max(s, 0.001));
    }
    // Head local Y points up the skull. Seat the crest on the helmet, swept back.
    const crest = CREST[k.knightId] || 0.11;
    root.position.set(0, crest, 0.01);
    root.rotation.x = -0.28;
    const socket = plumePart('plume-socket', root, 0x3a2a1c, { height: 0.05, diameterTop: 0.045, diameterBottom: 0.055, tessellation: 8 });
    socket.position.y = 0.02;
    const main = plumePart('plume-main', root, color, { height: 0.38, diameterTop: 0.018, diameterBottom: 0.11, tessellation: 8 });
    main.position.set(0, 0.2, -0.03);
    main.rotation.x = -0.62;
    main.scaling.z = 0.55;
    const left = plumePart('plume-left', root, color, { height: 0.3, diameterTop: 0.014, diameterBottom: 0.08, tessellation: 7 });
    left.position.set(0.045, 0.16, -0.02);
    left.rotation.z = 0.46;
    left.rotation.x = -0.48;
    left.scaling.z = 0.5;
    const right = plumePart('plume-right', root, color, { height: 0.3, diameterTop: 0.014, diameterBottom: 0.08, tessellation: 7 });
    right.position.set(-0.045, 0.16, -0.02);
    right.rotation.z = -0.46;
    right.rotation.x = -0.48;
    right.scaling.z = 0.5;
    const back = plumePart('plume-back', root, color, { height: 0.26, diameterTop: 0.012, diameterBottom: 0.07, tessellation: 7 });
    back.position.set(0, 0.13, -0.04);
    back.rotation.x = -1.05;
    back.scaling.z = 0.48;
    k.plumeMesh = root;
    k.plume = { visible: true, scale: { x: 1 }, mesh: root };
}

export function applyLook(k, look, { clearTeams = false, opponent = false } = {}) {
    if (!k) return;
    const key = JSON.stringify([look, clearTeams, opponent]);
    k.pendingLook = { look, clearTeams, opponent };
    if (look?.knight && k.wear && k.knightId && k.knightId !== look.knight) {
        k.wear(look.knight);
        return;
    }
    if (key === k.lookKey && k.model) return;
    k.lookKey = key;
    if (!k.model) return;
    const team = TEAM[clearTeams && opponent ? 'red' : k.team] || TEAM.blue;
    const skin = look && skinById(look.skin);
    const metalId = look?.metal || skin?.colors.metal || 'steel';
    const metal = METALS.find(m => m.id === metalId) || METALS[0];
    const plume = plumeById(look?.plume);
    let sawPlume = false;
    for (const mesh of k.metalMeshes || []) {
        const matName = materialKey(mesh);
        if (PLUME.test(matName)) {
            sawPlume = true;
            const shade = /White/.test(matName) ? lighten(plume.color) : plume.color;
            paint(mesh, shade, 0, 0.82);
            continue;
        }
        if (ARMOR.test(matName)) {
            tintArmor(mesh, metal.color, metal.id === 'steel');
            weatherMetal(mesh);
            continue;
        }
        if (CLOTH.test(matName) && mesh.material) mesh.material.environmentIntensity = 0.8;
    }
    if (!sawPlume) ensurePlume(k, plume.color);
    else if (k.plumeMesh) k.plumeMesh.setEnabled(false);
    ensureTabard(k, team.spark);
    if (k.teamRing) {
        k.teamRing.material.emissiveColor = hexColor(team.spark);
        k.teamRing.material.albedoColor = hexColor(team.spark);
    }
    for (const tab of k.tabards || []) paint(tab, team.spark, 0, 0.88);
    if (k.helmetExtra) k.helmetExtra.dispose();
    k.helmetExtra = null;
}

function tabardCloth() {
    const mesh = new (B().Mesh)('tabard', scene);
    const data = new (B().VertexData)();
    // Narrow hanging cloth with a torn hem, so the breastplate stays visible.
    data.positions = [-0.07, 0.11, 0, 0.07, 0.11, 0, -0.07, -0.05, 0, -0.03, -0.13, 0, 0.01, -0.06, 0, 0.045, -0.14, 0, 0.07, -0.04, 0];
    data.indices = [0, 2, 1, 1, 2, 6, 2, 3, 4, 2, 4, 6, 4, 5, 6];
    const normals = [];
    B().VertexData.ComputeNormals(data.positions, data.indices, normals);
    data.normals = normals;
    data.applyToMesh(mesh);
    return mesh;
}

function ensureTabard(k, color) {
    if (k.tabard && !k.tabard.isDisposed()) {
        paint(k.tabard, color, 0, 0.9);
        return;
    }
    k.tabard = null;
    const chest = k.model?.getChildTransformNodes?.(false).find(n => n.name === 'Chest' || n.name.startsWith('Chest-'));
    const cloth = tabardCloth();
    const mat = new (B().PBRMaterial)('tabard-mat', scene);
    mat.albedoColor = hexColor(color);
    mat.metallic = 0;
    mat.roughness = 0.92;
    mat.maxSimultaneousLights = 4;
    mat.backFaceCulling = false;
    cloth.material = mat;
    cloth.parent = chest || k.model;
    if (chest) {
        chest.computeWorldMatrix(true);
        const s = chest.absoluteScaling?.x || 1;
        cloth.scaling.setAll(1 / Math.max(s, 0.001));
    }
    cloth.position.set(0, -0.06, 0.16);
    k.tabard = cloth;
    k.tabards = [cloth];
}

export function applyRankPieces(k, rank = 0) {
    if (!k) return;
    k.rank = rank;
    if (rank >= 12 && k.plumeMesh) k.plumeMesh.scaling.y = Math.max(k.plumeMesh.scaling.y, 1.12);
    if (rank >= 12 && k.plume) k.plume.scale.x = Math.max(k.plume.scale.x || 1, 1.45);
}
