import { clamp, lerp } from '../core/math.js';
import { Vector3 } from '../core/vec.js';

export let UP, DOWN, pose, mirror, rightSwing, POSES, ikDir, ikPole, ikMid, ikEnd, ikTmp;

export function blendPose(out, a, b, k) {
    out.p.lerpVectors(a.p, b.p, k);
    out.d.lerpVectors(a.d, b.d, k);
    if (out.d.lengthSq() < 1e-4) out.d.set(0, 1, 0);
    out.d.normalize();
    out.tw = lerp(a.tw, b.tw, k);
    out.ln = lerp(a.ln, b.ln, k);
}
export function solveLimb(upper, lower, from, target, l1, l2, pole) {
    ikDir.subVectors(target, from);
    const dist = clamp(ikDir.length(), 0.08, l1 + l2 - 0.004);
    ikDir.normalize();
    const along = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
    const h = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    ikPole.copy(pole).addScaledVector(ikDir, -pole.dot(ikDir)).normalize();
    ikMid.copy(from).addScaledVector(ikDir, along).addScaledVector(ikPole, h);
    ikEnd.copy(from).addScaledVector(ikDir, dist);
    upper.position.copy(from);
    upper.quaternion.setFromUnitVectors(DOWN, ikTmp.subVectors(ikMid, from).normalize());
    lower.position.copy(ikMid);
    lower.quaternion.setFromUnitVectors(DOWN, ikTmp.subVectors(ikEnd, ikMid).normalize());
}

export function setup1() {
    UP = new Vector3(0, 1, 0);
    DOWN = new Vector3(0, -1, 0);

    // وضعيات السيف في فضاء الجذع: p موضع القبضة، d اتجاه النصل، tw لفّ الجذع، ln ميله
    pose = (p, d, tw = 0, ln = 0) => ({ p: new Vector3(...p), d: new Vector3(...d).normalize(), tw, ln });
    mirror = a => pose([-a.p.x, a.p.y, a.p.z], [-a.d.x, a.d.y, a.d.z], -a.tw, a.ln);
    rightSwing = {
        wind: pose([-0.58, 0.7, -0.36], [-0.95, 0.22, -0.55], -1.15, -0.08), // خلف الكتف، واضح من بعيد
        mid: pose([0.02, 0.36, 0.62], [0.05, 0.06, 1.0], 0.05, 0.12),
        end: pose([0.4, 0.2, 0.34], [0.95, -0.18, 0.25], 0.62, 0.1)
    };
    POSES = {
        guard: pose([-0.22, 0.0, 0.5], [0.48, 0.22, 0.76], -0.48, 0.3),
        parry: pose([-0.16, 0.38, 0.52], [0.9, 0.42, 0.1], 0, -0.03),
        hit: pose([-0.36, 0.08, 0.26], [-0.62, 0.15, 0.7], 0.35, -0.22),
        hitSide: pose([0.48, 0.08, 0.16], [0.92, 0.05, 0.15], 0.85, 0.08),
        hitOver: pose([-0.06, -0.22, 0.18], [0.05, -0.35, 0.85], 0.04, 0.72),
        hitThrust: pose([-0.42, 0.18, -0.12], [-0.15, 0.25, 0.55], -0.2, -0.34),
        stun: pose([-0.38, -0.08, 0.22], [-0.45, -0.72, 0.5], 0.2, 0.34),
        heal: pose([-0.1, 0.02, 0.34], [-0.5, -0.6, 0.62], 0.1, 0.26),
        right: rightSwing,
        left: { wind: mirror(rightSwing.wind), mid: mirror(rightSwing.mid), end: mirror(rightSwing.end) },
        overhead: {
            wind: pose([-0.02, 1.12, -0.28], [0.04, 0.22, -0.97], -0.08, -0.5),
            mid: pose([-0.04, 0.72, 0.5], [0, 0.55, 0.83], 0, 0.12),
            end: pose([0.0, 0.05, 0.56], [0, -0.42, 0.9], 0.08, 0.36)
        },
        thrust: {
            wind: pose([-0.52, 0.46, -0.4], [0.02, 0.04, 1.0], -0.18, 0.04), // مسحوب للخلف على خط مستقيم
            mid: pose([-0.1, 0.42, 0.5], [0.04, 0.02, 1.0], 0, 0.14),
            end: pose([0.0, 0.44, 0.66], [0, 0, 1.0], 0.32, 0.24)
        }
    };

    // عظمة ثنائية بحل IK تحليلي (تُستخدم للذراعين والساقين)
    ikDir = new Vector3();
    ikPole = new Vector3();
    ikMid = new Vector3();
    ikEnd = new Vector3();
    ikTmp = new Vector3();
}
