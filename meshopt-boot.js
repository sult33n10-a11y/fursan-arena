import { MeshoptDecoder } from './assets/knights/meshopt_decoder.mjs';

await MeshoptDecoder.ready;
globalThis.MeshoptDecoder = MeshoptDecoder;
