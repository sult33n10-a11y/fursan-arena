// Engine-agnostic 3D math used by combat, camera projection and the Babylon facade.
const te = new Float32Array(16);

export class Vector2 {
    constructor(x = 0, y = 0) {
        this.x = x;
        this.y = y;
    }
    set(x, y) {
        this.x = x;
        this.y = y;
        return this;
    }
}

export class Vector3 {
    constructor(x = 0, y = 0, z = 0) {
        this.x = x;
        this.y = y;
        this.z = z;
    }
    set(x, y, z) {
        this.x = x;
        this.y = y;
        this.z = z;
        return this;
    }
    setScalar(s) {
        this.x = this.y = this.z = s;
        return this;
    }
    setY(y) {
        this.y = y;
        return this;
    }
    copy(v) {
        this.x = v.x;
        this.y = v.y;
        this.z = v.z;
        return this;
    }
    clone() {
        return new Vector3(this.x, this.y, this.z);
    }
    add(v) {
        this.x += v.x;
        this.y += v.y;
        this.z += v.z;
        return this;
    }
    sub(v) {
        this.x -= v.x;
        this.y -= v.y;
        this.z -= v.z;
        return this;
    }
    subVectors(a, b) {
        this.x = a.x - b.x;
        this.y = a.y - b.y;
        this.z = a.z - b.z;
        return this;
    }
    addScaledVector(v, s) {
        this.x += v.x * s;
        this.y += v.y * s;
        this.z += v.z * s;
        return this;
    }
    multiplyScalar(s) {
        this.x *= s;
        this.y *= s;
        this.z *= s;
        return this;
    }
    lengthSq() {
        return this.x * this.x + this.y * this.y + this.z * this.z;
    }
    length() {
        return Math.hypot(this.x, this.y, this.z);
    }
    normalize() {
        const l = this.length() || 1;
        return this.multiplyScalar(1 / l);
    }
    dot(v) {
        return this.x * v.x + this.y * v.y + this.z * v.z;
    }
    lerp(v, k) {
        this.x += (v.x - this.x) * k;
        this.y += (v.y - this.y) * k;
        this.z += (v.z - this.z) * k;
        return this;
    }
    lerpVectors(a, b, k) {
        this.x = a.x + (b.x - a.x) * k;
        this.y = a.y + (b.y - a.y) * k;
        this.z = a.z + (b.z - a.z) * k;
        return this;
    }
    distanceTo(v) {
        return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z);
    }
    applyMatrix4(m) {
        const e = m.elements,
            x = this.x,
            y = this.y,
            z = this.z;
        const w = e[3] * x + e[7] * y + e[11] * z + e[15] || 1;
        this.x = (e[0] * x + e[4] * y + e[8] * z + e[12]) / w;
        this.y = (e[1] * x + e[5] * y + e[9] * z + e[13]) / w;
        this.z = (e[2] * x + e[6] * y + e[10] * z + e[14]) / w;
        return this;
    }
    applyQuaternion(q) {
        const x = this.x,
            y = this.y,
            z = this.z,
            qx = q.x,
            qy = q.y,
            qz = q.z,
            qw = q.w;
        const ix = qw * x + qy * z - qz * y;
        const iy = qw * y + qz * x - qx * z;
        const iz = qw * z + qx * y - qy * x;
        const iw = -qx * x - qy * y - qz * z;
        this.x = ix * qw + iw * -qx + iy * -qz - iz * -qy;
        this.y = iy * qw + iw * -qy + iz * -qx - ix * -qz;
        this.z = iz * qw + iw * -qz + ix * -qy - iy * -qx;
        return this;
    }
    project(camera) {
        camera.updateMatrixWorld();
        return this.applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
    }
}

export class Euler {
    constructor(x = 0, y = 0, z = 0, order = 'XYZ') {
        this._x = x;
        this._y = y;
        this._z = z;
        this.order = order;
        this._onChange = null;
    }
    get x() {
        return this._x;
    }
    set x(v) {
        this._x = v;
        this._onChange?.();
    }
    get y() {
        return this._y;
    }
    set y(v) {
        this._y = v;
        this._onChange?.();
    }
    get z() {
        return this._z;
    }
    set z(v) {
        this._z = v;
        this._onChange?.();
    }
    set(x, y, z, order = this.order) {
        this._x = x;
        this._y = y;
        this._z = z;
        this.order = order;
        this._onChange?.();
        return this;
    }
    copy(e) {
        return this.set(e.x, e.y, e.z, e.order);
    }
}

export class Quaternion {
    constructor(x = 0, y = 0, z = 0, w = 1) {
        this._x = x;
        this._y = y;
        this._z = z;
        this._w = w;
        this._onChange = null;
    }
    get x() {
        return this._x;
    }
    set x(v) {
        this._x = v;
        this._onChange?.();
    }
    get y() {
        return this._y;
    }
    set y(v) {
        this._y = v;
        this._onChange?.();
    }
    get z() {
        return this._z;
    }
    set z(v) {
        this._z = v;
        this._onChange?.();
    }
    get w() {
        return this._w;
    }
    set w(v) {
        this._w = v;
        this._onChange?.();
    }
    set(x, y, z, w) {
        this._x = x;
        this._y = y;
        this._z = z;
        this._w = w;
        this._onChange?.();
        return this;
    }
    copy(q) {
        return this.set(q.x, q.y, q.z, q.w);
    }
    clone() {
        return new Quaternion(this.x, this.y, this.z, this.w);
    }
    setFromAxisAngle(axis, angle) {
        const h = angle / 2,
            s = Math.sin(h);
        return this.set(axis.x * s, axis.y * s, axis.z * s, Math.cos(h));
    }
    setFromEuler(e) {
        const c1 = Math.cos(e.x / 2),
            c2 = Math.cos(e.y / 2),
            c3 = Math.cos(e.z / 2);
        const s1 = Math.sin(e.x / 2),
            s2 = Math.sin(e.y / 2),
            s3 = Math.sin(e.z / 2);
        return this.set(s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 + s1 * s2 * c3, c1 * c2 * c3 - s1 * s2 * s3);
    }
    setFromUnitVectors(from, to) {
        let r = from.dot(to) + 1;
        if (r < 1e-6) {
            r = 0;
            if (Math.abs(from.x) > Math.abs(from.z)) this.set(-from.y, from.x, 0, r);
            else this.set(0, -from.z, from.y, r);
        } else this.set(from.y * to.z - from.z * to.y, from.z * to.x - from.x * to.z, from.x * to.y - from.y * to.x, r);
        return this.normalize();
    }
    normalize() {
        let l = Math.hypot(this.x, this.y, this.z, this.w);
        if (l === 0) this.set(0, 0, 0, 1);
        else {
            l = 1 / l;
            this.set(this.x * l, this.y * l, this.z * l, this.w * l);
        }
        return this;
    }
    multiply(q) {
        return this.multiplyQuaternions(this, q);
    }
    multiplyQuaternions(a, b) {
        const qax = a.x,
            qay = a.y,
            qaz = a.z,
            qaw = a.w;
        const qbx = b.x,
            qby = b.y,
            qbz = b.z,
            qbw = b.w;
        return this.set(
            qax * qbw + qaw * qbx + qay * qbz - qaz * qby,
            qay * qbw + qaw * qby + qaz * qbx - qax * qbz,
            qaz * qbw + qaw * qbz + qax * qby - qay * qbx,
            qaw * qbw - qax * qbx - qay * qby - qaz * qbz
        );
    }
    slerp(q, t) {
        if (t === 0) return this;
        if (t === 1) return this.copy(q);
        const x = this.x,
            y = this.y,
            z = this.z,
            w = this.w;
        let cos = w * q.w + x * q.x + y * q.y + z * q.z;
        let qx = q.x,
            qy = q.y,
            qz = q.z,
            qw = q.w;
        if (cos < 0) {
            cos = -cos;
            qx = -qx;
            qy = -qy;
            qz = -qz;
            qw = -qw;
        }
        if (cos > 0.9995) {
            this.set(x + (qx - x) * t, y + (qy - y) * t, z + (qz - z) * t, w + (qw - w) * t);
            return this.normalize();
        }
        const theta = Math.acos(cos),
            s = Math.sin(theta);
        const a = Math.sin((1 - t) * theta) / s,
            b = Math.sin(t * theta) / s;
        return this.set(x * a + qx * b, y * a + qy * b, z * a + qz * b, w * a + qw * b);
    }
    setFromRotationMatrix(m) {
        const e = m.elements;
        const m11 = e[0],
            m12 = e[4],
            m13 = e[8],
            m21 = e[1],
            m22 = e[5],
            m23 = e[9],
            m31 = e[2],
            m32 = e[6],
            m33 = e[10];
        const trace = m11 + m22 + m33;
        if (trace > 0) {
            const s = 0.5 / Math.sqrt(trace + 1);
            this.set((m32 - m23) * s, (m13 - m31) * s, (m21 - m12) * s, 0.25 / s);
        } else if (m11 > m22 && m11 > m33) {
            const s = 2 * Math.sqrt(1 + m11 - m22 - m33);
            this.set(0.25 * s, (m12 + m21) / s, (m13 + m31) / s, (m32 - m23) / s);
        } else if (m22 > m33) {
            const s = 2 * Math.sqrt(1 + m22 - m11 - m33);
            this.set((m12 + m21) / s, 0.25 * s, (m23 + m32) / s, (m13 - m31) / s);
        } else {
            const s = 2 * Math.sqrt(1 + m33 - m11 - m22);
            this.set((m13 + m31) / s, (m23 + m32) / s, 0.25 * s, (m21 - m12) / s);
        }
        return this;
    }
}

export class Matrix4 {
    constructor() {
        this.elements = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    }
    identity() {
        this.elements.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
        return this;
    }
    copy(m) {
        this.elements.set(m.elements);
        return this;
    }
    clone() {
        return new Matrix4().copy(this);
    }
    multiplyMatrices(a, b) {
        const ae = a.elements,
            be = b.elements,
            e = this.elements;
        for (let c = 0; c < 4; c++) {
            const b0 = be[c * 4],
                b1 = be[c * 4 + 1],
                b2 = be[c * 4 + 2],
                b3 = be[c * 4 + 3];
            e[c * 4] = ae[0] * b0 + ae[4] * b1 + ae[8] * b2 + ae[12] * b3;
            e[c * 4 + 1] = ae[1] * b0 + ae[5] * b1 + ae[9] * b2 + ae[13] * b3;
            e[c * 4 + 2] = ae[2] * b0 + ae[6] * b1 + ae[10] * b2 + ae[14] * b3;
            e[c * 4 + 3] = ae[3] * b0 + ae[7] * b1 + ae[11] * b2 + ae[15] * b3;
        }
        return this;
    }
    compose(position, quaternion, scale) {
        const e = this.elements;
        const x = quaternion.x,
            y = quaternion.y,
            z = quaternion.z,
            w = quaternion.w;
        const x2 = x + x,
            y2 = y + y,
            z2 = z + z;
        const xx = x * x2,
            xy = x * y2,
            xz = x * z2;
        const yy = y * y2,
            yz = y * z2,
            zz = z * z2;
        const wx = w * x2,
            wy = w * y2,
            wz = w * z2;
        const sx = scale.x,
            sy = scale.y,
            sz = scale.z;
        e[0] = (1 - (yy + zz)) * sx;
        e[1] = (xy + wz) * sx;
        e[2] = (xz - wy) * sx;
        e[3] = 0;
        e[4] = (xy - wz) * sy;
        e[5] = (1 - (xx + zz)) * sy;
        e[6] = (yz + wx) * sy;
        e[7] = 0;
        e[8] = (xz + wy) * sz;
        e[9] = (yz - wx) * sz;
        e[10] = (1 - (xx + yy)) * sz;
        e[11] = 0;
        e[12] = position.x;
        e[13] = position.y;
        e[14] = position.z;
        e[15] = 1;
        return this;
    }
    invert() {
        const e = this.elements;
        te.set(e);
        const n11 = te[0],
            n21 = te[1],
            n31 = te[2],
            n41 = te[3],
            n12 = te[4],
            n22 = te[5],
            n32 = te[6],
            n42 = te[7],
            n13 = te[8],
            n23 = te[9],
            n33 = te[10],
            n43 = te[11],
            n14 = te[12],
            n24 = te[13],
            n34 = te[14],
            n44 = te[15];
        const t11 = n23 * n34 * n42 - n24 * n33 * n42 + n24 * n32 * n43 - n22 * n34 * n43 - n23 * n32 * n44 + n22 * n33 * n44;
        const t12 = n14 * n33 * n42 - n13 * n34 * n42 - n14 * n32 * n43 + n12 * n34 * n43 + n13 * n32 * n44 - n12 * n33 * n44;
        const t13 = n13 * n24 * n42 - n14 * n23 * n42 + n14 * n22 * n43 - n12 * n24 * n43 - n13 * n22 * n44 + n12 * n23 * n44;
        const t14 = n14 * n23 * n32 - n13 * n24 * n32 - n14 * n22 * n33 + n12 * n24 * n33 + n13 * n22 * n34 - n12 * n23 * n34;
        const det = n11 * t11 + n21 * t12 + n31 * t13 + n41 * t14;
        if (det === 0) return this.identity();
        const id = 1 / det;
        e[0] = t11 * id;
        e[1] = (n24 * n33 * n41 - n23 * n34 * n41 - n24 * n31 * n43 + n21 * n34 * n43 + n23 * n31 * n44 - n21 * n33 * n44) * id;
        e[2] = (n22 * n34 * n41 - n24 * n32 * n41 + n24 * n31 * n42 - n21 * n34 * n42 - n22 * n31 * n44 + n21 * n32 * n44) * id;
        e[3] = (n23 * n32 * n41 - n22 * n33 * n41 - n23 * n31 * n42 + n21 * n33 * n42 + n22 * n31 * n43 - n21 * n32 * n43) * id;
        e[4] = t12 * id;
        e[5] = (n13 * n34 * n41 - n14 * n33 * n41 + n14 * n31 * n43 - n11 * n34 * n43 - n13 * n31 * n44 + n11 * n33 * n44) * id;
        e[6] = (n14 * n32 * n41 - n12 * n34 * n41 - n14 * n31 * n42 + n11 * n34 * n42 + n12 * n31 * n44 - n11 * n32 * n44) * id;
        e[7] = (n12 * n33 * n41 - n13 * n32 * n41 + n13 * n31 * n42 - n11 * n33 * n42 - n12 * n31 * n43 + n11 * n32 * n43) * id;
        e[8] = t13 * id;
        e[9] = (n14 * n23 * n41 - n13 * n24 * n41 - n14 * n21 * n43 + n11 * n24 * n43 + n13 * n21 * n44 - n11 * n23 * n44) * id;
        e[10] = (n12 * n24 * n41 - n14 * n22 * n41 + n14 * n21 * n42 - n11 * n24 * n42 - n12 * n21 * n44 + n11 * n22 * n44) * id;
        e[11] = (n13 * n22 * n41 - n12 * n23 * n41 - n13 * n21 * n42 + n11 * n23 * n42 + n12 * n21 * n43 - n11 * n22 * n43) * id;
        e[12] = t14 * id;
        e[13] = (n13 * n24 * n31 - n14 * n23 * n31 + n14 * n21 * n33 - n11 * n24 * n33 - n13 * n21 * n34 + n11 * n23 * n34) * id;
        e[14] = (n14 * n22 * n31 - n12 * n24 * n31 - n14 * n21 * n32 + n11 * n24 * n32 + n12 * n21 * n34 - n11 * n22 * n34) * id;
        e[15] = (n12 * n23 * n31 - n13 * n22 * n31 + n13 * n21 * n32 - n11 * n23 * n32 - n12 * n21 * n33 + n11 * n22 * n33) * id;
        return this;
    }
    decompose(position, quaternion, scale) {
        const e = this.elements;
        let sx = Math.hypot(e[0], e[1], e[2]);
        const sy = Math.hypot(e[4], e[5], e[6]);
        const sz = Math.hypot(e[8], e[9], e[10]);
        if (this.determinant() < 0) sx = -sx;
        position.set(e[12], e[13], e[14]);
        const m = this.clone();
        const invSx = 1 / (sx || 1),
            invSy = 1 / (sy || 1),
            invSz = 1 / (sz || 1);
        m.elements[0] *= invSx;
        m.elements[1] *= invSx;
        m.elements[2] *= invSx;
        m.elements[4] *= invSy;
        m.elements[5] *= invSy;
        m.elements[6] *= invSy;
        m.elements[8] *= invSz;
        m.elements[9] *= invSz;
        m.elements[10] *= invSz;
        quaternion.setFromRotationMatrix(m);
        scale.set(sx, sy, sz);
        return this;
    }
    determinant() {
        const e = this.elements;
        const n11 = e[0],
            n12 = e[4],
            n13 = e[8],
            n14 = e[12];
        const n21 = e[1],
            n22 = e[5],
            n23 = e[9],
            n24 = e[13];
        const n31 = e[2],
            n32 = e[6],
            n33 = e[10],
            n34 = e[14];
        const n41 = e[3],
            n42 = e[7],
            n43 = e[11],
            n44 = e[15];
        return (
            n41 * (n14 * n23 * n32 - n13 * n24 * n32 - n14 * n22 * n33 + n12 * n24 * n33 + n13 * n22 * n34 - n12 * n23 * n34) +
            n42 * (n11 * n23 * n34 - n11 * n24 * n33 + n14 * n21 * n33 - n13 * n21 * n34 + n13 * n24 * n31 - n14 * n23 * n31) +
            n43 * (n11 * n24 * n32 - n11 * n22 * n34 - n14 * n21 * n32 + n12 * n21 * n34 + n14 * n22 * n31 - n12 * n24 * n31) +
            n44 * (-n13 * n22 * n31 - n11 * n23 * n32 + n11 * n22 * n33 + n13 * n21 * n32 - n12 * n21 * n33 + n12 * n23 * n31)
        );
    }
    makePerspective(fov, aspect, near, far) {
        const e = this.elements;
        const top = near * Math.tan((Math.PI / 180) * 0.5 * fov);
        const height = 2 * top,
            width = aspect * height,
            left = -0.5 * width;
        const x = (2 * near) / width,
            y = (2 * near) / height;
        const a = -(far + near) / (far - near),
            b = (-2 * far * near) / (far - near);
        e[0] = x;
        e[4] = 0;
        e[8] = 0;
        e[12] = 0;
        e[1] = 0;
        e[5] = y;
        e[9] = 0;
        e[13] = 0;
        e[2] = 0;
        e[6] = 0;
        e[10] = a;
        e[14] = b;
        e[3] = 0;
        e[7] = 0;
        e[11] = -1;
        e[15] = 0;
        return this;
    }
    makePerspectiveOffCenter(left, right, top, bottom, near, far) {
        const e = this.elements;
        const x = (2 * near) / (right - left),
            y = (2 * near) / (top - bottom);
        const a = (right + left) / (right - left),
            b = (top + bottom) / (top - bottom);
        const c = -(far + near) / (far - near),
            d = (-2 * far * near) / (far - near);
        e[0] = x;
        e[4] = 0;
        e[8] = a;
        e[12] = 0;
        e[1] = 0;
        e[5] = y;
        e[9] = b;
        e[13] = 0;
        e[2] = 0;
        e[6] = 0;
        e[10] = c;
        e[14] = d;
        e[3] = 0;
        e[7] = 0;
        e[11] = -1;
        e[15] = 0;
        return this;
    }
    lookAt(eye, target, up) {
        const z = new Vector3().subVectors(eye, target).normalize();
        if (z.lengthSq() === 0) z.z = 1;
        const x = new Vector3();
        x.set(up.y * z.z - up.z * z.y, up.z * z.x - up.x * z.z, up.x * z.y - up.y * z.x);
        if (x.lengthSq() === 0) {
            if (Math.abs(up.z) === 1) z.x += 0.0001;
            else z.z += 0.0001;
            z.normalize();
            x.set(up.y * z.z - up.z * z.y, up.z * z.x - up.x * z.z, up.x * z.y - up.y * z.x);
        }
        x.normalize();
        const y = new Vector3().set(z.y * x.z - z.z * x.y, z.z * x.x - z.x * x.z, z.x * x.y - z.y * x.x);
        const e = this.elements;
        e[0] = x.x;
        e[4] = y.x;
        e[8] = z.x;
        e[1] = x.y;
        e[5] = y.y;
        e[9] = z.y;
        e[2] = x.z;
        e[6] = y.z;
        e[10] = z.z;
        return this;
    }
}

export class Color {
    constructor(v) {
        this.r = 1;
        this.g = 1;
        this.b = 1;
        if (v !== undefined) this.set(v);
    }
    set(v) {
        if (v instanceof Color) return this.copy(v);
        if (typeof v === 'number') return this.setHex(v);
        return this;
    }
    setHex(h) {
        this.r = ((h >> 16) & 255) / 255;
        this.g = ((h >> 8) & 255) / 255;
        this.b = (h & 255) / 255;
        return this;
    }
    setRGB(r, g, b) {
        this.r = r;
        this.g = g;
        this.b = b;
        return this;
    }
    multiplyScalar(s) {
        this.r *= s;
        this.g *= s;
        this.b *= s;
        return this;
    }
    copy(c) {
        this.r = c.r;
        this.g = c.g;
        this.b = c.b;
        return this;
    }
    getHex() {
        return ((this.r * 255) << 16) ^ ((this.g * 255) << 8) ^ ((this.b * 255) << 0);
    }
}
