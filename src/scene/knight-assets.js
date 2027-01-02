const B = () => globalThis.BABYLON;

export let steel, darkSteel, mail, leather, brass, slit, blobMat, cloth, TEAM, FFA_N;

function pbr(scene, name, color, metallic, roughness) {
    const m = new (B().PBRMaterial)(name, scene);
    m.albedoColor = new (B().Color3)(((color >> 16) & 255) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255);
    m.metallic = metallic;
    m.roughness = roughness;
    m.environmentIntensity = 1;
    m.maxSimultaneousLights = 4;
    return m;
}

export function setup1() {
    const scene = globalThis.BABYLON.EngineStore.LastCreatedScene;
    steel = pbr(scene, 'steel', 0xb7c0c8, 0.9, 0.32);
    darkSteel = pbr(scene, 'darkSteel', 0x5c646c, 0.82, 0.4);
    mail = pbr(scene, 'mail', 0x6a727a, 0.75, 0.48);
    leather = pbr(scene, 'leather', 0x3a2a1c, 0.04, 0.86);
    brass = pbr(scene, 'brass', 0xc4a15a, 0.88, 0.34);
    slit = new (B().StandardMaterial)('slit', scene);
    slit.disableLighting = true;
    slit.emissiveColor = new (B().Color3)(0.02, 0.02, 0.02);
    blobMat = new (B().StandardMaterial)('blob', scene);
    blobMat.disableLighting = true;
    blobMat.emissiveColor = new (B().Color3)(0, 0, 0);
    blobMat.alpha = 0.28;
    blobMat.disableDepthWrite = true;
    cloth = (c, sheen) => {
        const m = pbr(scene, 'cloth', c, 0, 0.86);
        m.sheen = sheen;
        return m;
    };
    const team = (spark, trail) => ({ main: spark, alt: spark, spark, trail, fall: '#c4a090' });
    TEAM = {
        blue: team(0x2a5a9a, [0.62, 0.7, 0.82]),
        red: team(0xa33a32, [0.82, 0.52, 0.38]),
        p1: team(0xa33a32, [0.82, 0.52, 0.38]),
        p2: team(0x3a5434, [0.55, 0.72, 0.5]),
        p3: team(0x4a3458, [0.68, 0.55, 0.78]),
        p4: team(0x6a4a28, [0.82, 0.68, 0.4]),
        p5: team(0x2c5058, [0.5, 0.72, 0.74]),
        p6: team(0x5c4a30, [0.78, 0.7, 0.48])
    };
    FFA_N = 6;
}
