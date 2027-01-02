import { brass, leather, steel } from './knight-assets.js';

const B = () => globalThis.BABYLON;

export const MODELS = {};

function metal(color) {
    const m = steel.clone('blade');
    if (color) m.albedoColor = new (B().Color3)(((color >> 16) & 255) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255);
    m.metallic = 0.92;
    m.roughness = 0.28;
    return m;
}

function add(parent, mesh, y = 0) {
    mesh.parent = parent;
    mesh.position.y = y;
    mesh.material = mesh.material || metal();
    return mesh;
}

function gripOf(parent, scene, height) {
    const grip = B().MeshBuilder.CreateCylinder('grip', { height, diameter: 0.034 }, scene);
    grip.material = leather;
    grip.parent = parent;
}

function guardOf(parent, scene, width) {
    const guard = B().MeshBuilder.CreateBox('guard', { width, height: 0.028, depth: 0.04 }, scene);
    guard.material = brass;
    guard.parent = parent;
    guard.position.y = 0.13;
}

function shaft(parent, scene, height, y, diameter = 0.035) {
    const haft = B().MeshBuilder.CreateCylinder('shaft', { height, diameter }, scene);
    haft.material = leather;
    add(parent, haft, y);
    return haft;
}

function tip(parent, scene, y, width = 0.05) {
    const point = B().MeshBuilder.CreateCylinder('tip', { height: 0.22, diameterTop: 0.002, diameterBottom: width }, scene);
    point.material = metal();
    add(parent, point, y);
    return point;
}

function straight(parent, scene, len, width) {
    const blade = B().MeshBuilder.CreateBox('blade', { width, height: len, depth: 0.012 }, scene);
    blade.material = metal();
    add(parent, blade, 0.16 + len / 2);
    tip(parent, scene, 0.16 + len + 0.04, width);
}

// A curved edge built from short segments, used by the shamshir, khopesh and glaive.
function curve(parent, scene, len, width, bend) {
    const steps = 5;
    for (let i = 0; i < steps; i++) {
        const piece = B().MeshBuilder.CreateBox('curve', { width: width * (1 - i * 0.08), height: len / steps, depth: 0.012 }, scene);
        piece.material = metal();
        piece.parent = parent;
        piece.position.y = 0.18 + (i + 0.5) * (len / steps);
        piece.position.x = Math.sin((i / steps) * bend) * 0.16;
        piece.rotation.z = -(i / steps) * bend;
    }
    tip(parent, scene, 0.2 + len, width * 0.7);
}

export function buildWeapon(kind, parent) {
    const scene = parent.getScene();
    const bladeMat = metal();
    gripOf(parent, scene, kind === 'dagger' || kind === 'rapier' ? 0.14 : 0.24);
    const pole = kind === 'spear' || kind === 'halberd' || kind === 'glaive' || kind === 'javelin';
    guardOf(parent, scene, pole ? 0.08 : kind === 'rapier' ? 0.16 : 0.26);

    if (pole) {
        const tall = kind === 'javelin' ? 1.05 : kind === 'glaive' ? 1.42 : 1.35;
        shaft(parent, scene, tall, tall / 2 + 0.05);
        if (kind === 'glaive') {
            const head = B().MeshBuilder.CreateBox('glaive', { width: 0.08, height: 0.42, depth: 0.016 }, scene);
            head.material = bladeMat;
            add(parent, head, tall + 0.12);
            head.rotation.z = -0.45;
            head.position.x = 0.08;
        } else {
            tip(parent, scene, tall + 0.16, 0.05);
        }
        if (kind === 'halberd') {
            const axe = B().MeshBuilder.CreateBox('axehead', { width: 0.28, height: 0.16, depth: 0.03 }, scene);
            axe.material = bladeMat;
            add(parent, axe, tall - 0.08);
            axe.position.x = 0.12;
        }
        return parent;
    }
    if (kind === 'axe' || kind === 'warpick') {
        shaft(parent, scene, 0.95, 0.5, 0.038);
        if (kind === 'warpick') {
            const pick = B().MeshBuilder.CreateCylinder('pick', { height: 0.34, diameterTop: 0.004, diameterBottom: 0.045 }, scene);
            pick.material = bladeMat;
            pick.parent = parent;
            pick.position.set(0.14, 0.92, 0);
            pick.rotation.z = Math.PI / 2;
        } else {
            const head = B().MeshBuilder.CreateBox('axehead', { width: 0.32, height: 0.2, depth: 0.04 }, scene);
            head.material = bladeMat;
            add(parent, head, 0.92);
            head.position.x = 0.1;
        }
        return parent;
    }
    if (kind === 'mace' || kind === 'maul' || kind === 'flail') {
        const tall = kind === 'maul' ? 1.05 : kind === 'flail' ? 0.62 : 0.72;
        shaft(parent, scene, tall, tall / 2 + 0.04, 0.04);
        if (kind === 'flail') {
            for (let i = 0; i < 3; i++) {
                const link = B().MeshBuilder.CreateTorus('link', { diameter: 0.05, thickness: 0.012 }, scene);
                link.material = brass;
                add(parent, link, 0.7 + i * 0.06);
            }
        }
        const head = B().MeshBuilder.CreateSphere('head', { diameter: kind === 'maul' ? 0.28 : kind === 'flail' ? 0.14 : 0.16, segments: 8 }, scene);
        head.material = bladeMat;
        add(parent, head, kind === 'maul' ? 1.08 : kind === 'flail' ? 0.96 : 0.78);
        return parent;
    }
    if (kind === 'shamshir') {
        curve(parent, scene, 0.74, 0.055, 0.9);
        return parent;
    }
    if (kind === 'khopesh') {
        curve(parent, scene, 0.62, 0.06, 1.35);
        return parent;
    }
    if (kind === 'rapier') {
        straight(parent, scene, 0.86, 0.022);
        return parent;
    }
    const len =
        kind === 'dagger' ? 0.32 : kind === 'zweihander' ? 1.18 : kind === 'greatsword' ? 0.98 : kind === 'longsword' ? 0.82 : kind === 'falchion' ? 0.7 : 0.64;
    const width = kind === 'falchion' ? 0.07 : kind === 'zweihander' ? 0.078 : kind === 'greatsword' ? 0.07 : 0.048;
    straight(parent, scene, len, width);
    return parent;
}

export function buildShield(kind) {
    const scene = globalThis.BABYLON.EngineStore.LastCreatedScene;
    const size = kind === 'tower' ? 0.86 : kind === 'large' ? 0.7 : kind === 'medium' ? 0.52 : kind === 'buckler' ? 0.28 : 0.36;
    const shield = B().MeshBuilder.CreateCylinder('shield', { height: kind === 'tower' ? 0.07 : 0.05, diameter: size, tessellation: 18 }, scene);
    shield.rotation.x = Math.PI / 2;
    if (kind === 'tower') shield.scaling.y = 1.35;
    const m = steel.clone('shield');
    m.metallic = 0.7;
    m.roughness = 0.4;
    shield.material = m;
    const rim = B().MeshBuilder.CreateTorus('rim', { diameter: size, thickness: 0.03 }, scene);
    rim.parent = shield;
    rim.material = brass;
    return shield;
}
