const B = () => globalThis.BABYLON;

export let sandTex, stoneTex, woodTex, metalTex, dirtTex, grassTex, cobbleTex, ashTex, barkTex, clothTex, leatherTex;

export function hash2(x, y) {
    const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return s - Math.floor(s);
}
export function noise2D(x, y) {
    const ix = Math.floor(x),
        iy = Math.floor(y);
    const fx = x - ix,
        fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash2(ix, iy);
    const b = hash2(ix + 1, iy);
    const c = hash2(ix, iy + 1);
    const d = hash2(ix + 1, iy + 1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
export function fbm(x, y) {
    return noise2D(x, y) * 0.5 + noise2D(x * 2.1, y * 2.1) * 0.3 + noise2D(x * 4.3, y * 4.3) * 0.2;
}

function fileTex(url, scene, repeat = 8) {
    const tex = new (B().Texture)(url, scene, false, true, B().Texture.TRILINEAR_SAMPLINGMODE);
    tex.uScale = repeat;
    tex.vScale = repeat;
    tex.wrapU = tex.wrapV = B().Texture.WRAP_ADDRESSMODE;
    tex.anisotropicFilteringLevel = 4;
    return tex;
}

function pack(scene, diff, nor, repeat) {
    return {
        map: fileTex(diff, scene, repeat),
        normalMap: nor ? fileTex(nor, scene, repeat) : null
    };
}

export function setup1() {
    const scene = globalThis.BABYLON.EngineStore.LastCreatedScene;
    sandTex = pack(scene, 'assets/tex/sand_diff.jpg', 'assets/tex/sand_nor.jpg', 16);
    grassTex = pack(scene, 'assets/tex/grass_diff.jpg', 'assets/tex/grass_nor.jpg', 14);
    cobbleTex = pack(scene, 'assets/tex/cobble_diff.jpg', 'assets/tex/cobble_nor.jpg', 12);
    ashTex = pack(scene, 'assets/tex/rock_diff.jpg', 'assets/tex/rock_nor.jpg', 10);
    dirtTex = pack(scene, 'assets/tex/dirt_diff.jpg', 'assets/tex/sand_nor.jpg', 12);
    stoneTex = pack(scene, 'assets/tex/stone_diff.jpg', 'assets/tex/stone_nor.jpg', 2);
    woodTex = pack(scene, 'assets/tex/wood_diff.jpg', 'assets/tex/wood_nor.jpg', 2);
    barkTex = pack(scene, 'assets/tex/bark_diff.jpg', 'assets/tex/bark_nor.jpg', 2);
    metalTex = { map: null, normalMap: null };
    clothTex = { map: null };
    leatherTex = { map: null };
}

export const floorTex = kind => ({ sand: sandTex, dirt: dirtTex, grass: grassTex, cobble: cobbleTex, ash: ashTex })[kind] || dirtTex;
