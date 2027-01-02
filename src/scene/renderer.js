// Native Babylon.js scene. Combat never imports this file.
import { Matrix4, Vector3 } from '../core/vec.js';

const B = () => globalThis.BABYLON;

export let canvas, glMessage, renderer, scene, camera;

class GameCamera {
    constructor(babylonScene) {
        this._cam = new (B().FreeCamera)('cam', new (B().Vector3)(0, 2.6, -6), babylonScene);
        this._cam.minZ = 0.1;
        this._cam.maxZ = 72;
        this._cam.fov = (56 * Math.PI) / 180;
        this.position = new Vector3(0, 2.6, -6);
        this.fov = 56;
        this.aspect = 1;
        this.near = 0.1;
        this.far = 72;
        this.matrixWorldInverse = new Matrix4();
        this.projectionMatrix = new Matrix4();
        this._target = new Vector3(0, 1, 0);
        this._viewOffset = null;
        babylonScene.activeCamera = this._cam;
    }
    lookAt(x, y, z) {
        if (x && typeof x === 'object') this._target.set(x.x, x.y, x.z);
        else this._target.set(x, y, z);
        this._cam.position.set(this.position.x, this.position.y, this.position.z);
        this._cam.setTarget(new (B().Vector3)(this._target.x, this._target.y, this._target.z));
    }
    updateProjectionMatrix() {
        this._cam.fov = (this.fov * Math.PI) / 180;
        this._cam.minZ = this.near;
        this._cam.maxZ = this.far;
        if (this._viewOffset) {
            const { fullW, fullH, x, y, w, h } = this._viewOffset;
            const top0 = this.near * Math.tan((Math.PI / 180) * 0.5 * this.fov);
            const height0 = 2 * top0,
                width0 = this.aspect * height0;
            let left = -0.5 * width0,
                top = top0,
                width = width0,
                height = height0;
            left += (x * width) / w;
            top -= (y * height) / h;
            width *= fullW / w;
            height *= fullH / h;
            this.projectionMatrix.makePerspectiveOffCenter(left, left + width, top, top - height, this.near, this.far);
            this._cam.freezeProjectionMatrix(B().Matrix.FromArray(Array.from(this.projectionMatrix.elements)));
        } else {
            this._cam.unfreezeProjectionMatrix?.();
            this.projectionMatrix.makePerspective(this.fov, this.aspect, this.near, this.far);
        }
    }
    setViewOffset(fullW, fullH, x, y, w, h) {
        this._viewOffset = { fullW, fullH, x, y, w, h };
        this.updateProjectionMatrix();
    }
    clearViewOffset() {
        this._viewOffset = null;
        this.updateProjectionMatrix();
    }
    updateMatrixWorld() {
        this._cam.position.set(this.position.x, this.position.y, this.position.z);
        this._cam.computeWorldMatrix(true);
        const view = this._cam.getViewMatrix();
        this.matrixWorldInverse.elements.set(view.m);
        if (!this._viewOffset) this.projectionMatrix.elements.set(this._cam.getProjectionMatrix().m);
    }
}

class GameRenderer {
    constructor(canvasEl) {
        this.domElement = canvasEl;
        this.toneMappingExposure = 1.02;
        this._pixelRatio = 1;
        this._dynScale = 1;
        this._engine = new (B().Engine)(canvasEl, true, {
            preserveDrawingBuffer: false,
            stencil: false,
            antialias: true,
            powerPreference: 'high-performance',
            doNotHandleContextLost: false
        });
    }
    applyScale() {
        this._engine.setHardwareScalingLevel(this._dynScale / this._pixelRatio);
    }
    setPixelRatio(v) {
        this._pixelRatio = v;
        this.applyScale();
    }
    setDynamicScale(v) {
        this._dynScale = v;
        this.applyScale();
    }
    setSize(w, h) {
        this.domElement.style.width = w + 'px';
        this.domElement.style.height = h + 'px';
        this._engine.setSize(w * this._pixelRatio, h * this._pixelRatio);
        this.applyScale();
    }
    render(targetScene, targetCamera) {
        const babylon = targetScene._babylon || targetScene;
        const cam = targetCamera._cam || camera._cam;
        if (targetCamera.updateMatrixWorld) targetCamera.updateMatrixWorld();
        if (targetScene.fog) {
            babylon.fogMode = B().Scene.FOGMODE_EXP2;
            babylon.fogDensity = targetScene.fog.density;
            const c = targetScene.fog.color;
            babylon.fogColor = new (B().Color3)(((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255);
        } else babylon.fogMode = B().Scene.FOGMODE_NONE;
        babylon.activeCamera = cam;
        // Adding a point light can raise a material's light count and force a shader
        // rebuild. Some GPUs then refuse the new shader and the mesh disappears.
        for (const mat of babylon.materials) {
            if (mat.maxSimultaneousLights > 4) mat.maxSimultaneousLights = 4;
        }
        babylon.imageProcessingConfiguration.toneMappingEnabled = true;
        babylon.imageProcessingConfiguration.toneMappingType = B().ImageProcessingConfiguration.TONEMAPPING_ACES;
        babylon.imageProcessingConfiguration.exposure = this.toneMappingExposure;
        babylon.imageProcessingConfiguration.contrast = 1.08;
        babylon.render();
    }
    getContext() {
        return this._engine._gl;
    }
    get info() {
        return {
            render: { calls: this._engine?._drawCalls?.current ?? 0 },
            memory: { geometries: scene?.meshes?.length ?? 0 }
        };
    }
}

export function setup1() {
    const readPads = navigator.getGamepads?.bind(navigator);
    let hidePads = true;
    if (readPads) {
        navigator.getGamepads = () => {
            if (hidePads) return [];
            return Array.from(readPads() || [])
                .filter(Boolean)
                .map(pad =>
                    typeof pad.id === 'string' && Number.isFinite(pad.index)
                        ? pad
                        : new Proxy(pad, { get: (t, k) => (k === 'id' ? 'Generic Pad' : k === 'index' ? 0 : t[k]) })
                );
        };
    }
    canvas = document.getElementById('game-canvas');
    glMessage = text => {
        document.getElementById('gl-error-text').textContent = text;
        document.getElementById('gl-error').classList.remove('hidden');
    };
    try {
        renderer = new GameRenderer(canvas);
    } catch (e) {
        glMessage('تعذر تشغيل الرسومات ثلاثية الأبعاد (WebGL). حدّث المتصفح أو فعّل تسريع الرسومات أو جرّب متصفحاً آخر.');
        return false;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    const babylon = new (B().Scene)(renderer._engine);
    babylon.useRightHandedSystem = true;
    babylon.skipPointerMovePicking = true;
    babylon.clearColor = new (B().Color4)(0.16, 0.14, 0.11, 1);
    babylon.environmentIntensity = 0.85;
    scene = babylon;
    scene._babylon = babylon;
    scene.fog = { color: 0x3a3228, density: 0.02 };
    scene.background = 0x2a241c;
    scene.environment = null;
    scene.add = () => scene;
    scene.remove = node => {
        if (!node) return scene;
        if (node.dispose) node.dispose();
        else if (node.mesh?.dispose) node.mesh.dispose();
        return scene;
    };
    scene.traverseVisible = fn => {
        for (const mesh of babylon.meshes) if (mesh.isEnabled()) fn(mesh);
    };
    camera = new GameCamera(babylon);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    hidePads = false;
}
