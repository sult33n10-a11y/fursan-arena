import { fighters } from '../combat/knight.js';

const live = [];

export function rememberLife(mesh, kind) {
    if (mesh) live.push({ mesh, kind, phase: live.length * 0.73, baseY: mesh.rotation?.y || 0 });
    return mesh;
}

function gust(clock) {
    return 0.55 + Math.sin(clock * 0.37) * 0.28 + Math.sin(clock * 1.13) * 0.17;
}

function nearbyPush(mesh) {
    if (!mesh?.position || !fighters.length) return 0;
    let push = 0;
    for (const f of fighters) {
        const dx = mesh.position.x - f.pos.x,
            dz = mesh.position.z - f.pos.z;
        const d = Math.hypot(dx, dz);
        if (d < 2.4) push += (1 - d / 2.4) * Math.hypot(f.vel?.x || 0, f.vel?.z || 0) * 0.08;
    }
    return Math.min(0.35, push);
}

export function tickLife(clock) {
    const wind = gust(clock);
    for (const item of live) {
        const mesh = item.mesh;
        if (!mesh?.rotation) continue;
        const wave = Math.sin(clock * 1.7 + item.phase);
        if (item.kind === 'banner') {
            mesh.rotation.y = item.baseY + wave * 0.18 * wind + nearbyPush(mesh);
            mesh.rotation.z = Math.sin(clock * 2.3 + item.phase) * 0.08 * wind;
        }
        if (item.kind === 'tree') mesh.rotation.z = wave * 0.045 * wind;
        if (item.kind === 'grass') mesh.rotation.z = Math.sin(clock * 1.35 + item.phase) * 0.11 * wind;
        if (item.kind === 'tabard') mesh.rotation.x = wave * 0.06 * wind;
    }
}

export function clearLife() {
    live.length = 0;
}
