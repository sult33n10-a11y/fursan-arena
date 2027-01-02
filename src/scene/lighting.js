import { scene } from './renderer.js';

const B = () => globalThis.BABYLON;

export let skyMat, hemiLight, sunLight, fillLight, rimLight, d, godRays, shadowGen, glow, skybox;

function rgb(hex) {
    return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
}

export function applyMapLight(map) {
    if (!map || !scene) return;
    hemiLight.diffuse = new (B().Color3)(...rgb(map.hemi.sky));
    hemiLight.groundColor = new (B().Color3)(...rgb(map.hemi.ground));
    hemiLight.intensity = map.hemi.power;
    sunLight.diffuse = new (B().Color3)(...rgb(map.sun.color));
    sunLight.intensity = map.sun.power * 0.85;
    fillLight.diffuse = new (B().Color3)(...rgb(map.fill || 0x8a97a8));
    scene.clearColor = new (B().Color4)(...rgb(map.fog.color), 1);
}

const ENV = {
    arena: 'assets/env/sky_1k.hdr',
    forest: 'assets/env/forest_1k.hdr',
    desert: 'assets/env/desert_1k.hdr',
    volcano: 'assets/env/volcano_1k.hdr',
    city: 'assets/env/city_1k.hdr'
};

export function applyMapEnvironment(id) {
    const url = ENV[id] || ENV.arena;
    const hdr = new (B().HDRCubeTexture)(url, scene, 128, false, true, false, true);
    const ready = () => {
        scene.environmentTexture = hdr;
        scene.environmentIntensity = id === 'volcano' ? 0.95 : 0.92;
        if (skybox) skybox.dispose();
        skybox = scene.createDefaultSkybox(hdr, true, 900, id === 'forest' ? 0.4 : 0.18, false);
        if (skybox) skybox.infiniteDistance = true;
    };
    if (hdr.isReady?.()) ready();
    else hdr.onLoadObservable.addOnce(ready);
    return hdr;
}

export function setup1() {
    hemiLight = new (B().HemisphericLight)('hemi', new (B().Vector3)(0, 1, 0), scene);
    hemiLight.intensity = 0.78;
    hemiLight.diffuse = new (B().Color3)(0.77, 0.71, 0.6);
    hemiLight.groundColor = new (B().Color3)(0.16, 0.14, 0.11);
    hemiLight.shadowEnabled = false;

    sunLight = new (B().DirectionalLight)('sun', new (B().Vector3)(-0.55, -0.72, -0.38), scene);
    sunLight.position = new (B().Vector3)(22, 16, 14);
    sunLight.intensity = 1.7;
    sunLight.diffuse = new (B().Color3)(1, 0.82, 0.62);
    sunLight.shadowEnabled = true;
    sunLight.autoCalcShadowZBounds = true;

    fillLight = new (B().DirectionalLight)('fill', new (B().Vector3)(0.45, -0.25, 0.4), scene);
    fillLight.intensity = 0.52;
    fillLight.diffuse = new (B().Color3)(0.55, 0.62, 0.72);
    fillLight.shadowEnabled = false;

    rimLight = new (B().DirectionalLight)('rim', new (B().Vector3)(0.35, -0.15, 0.85), scene);
    rimLight.intensity = 0.72;
    rimLight.diffuse = new (B().Color3)(0.62, 0.7, 0.82);
    rimLight.shadowEnabled = false;

    shadowGen = new (B().ShadowGenerator)(2048, sunLight);
    shadowGen.useBlurExponentialShadowMap = true;
    shadowGen.blurKernel = 16;
    shadowGen.bias = 0.004;
    shadowGen.darkness = 0.35;

    applyMapEnvironment('arena');

    glow = new (B().GlowLayer)('glow', scene, { blurKernelSize: 32 });
    glow.intensity = 0.45;
    godRays = null;
    skyMat = null;
    d = 16;
}
