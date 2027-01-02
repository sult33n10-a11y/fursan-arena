import { MeshoptDecoder } from '../assets/knights/meshopt_decoder.mjs';
import { pollGamepad } from './ui/gamepad.js';

await MeshoptDecoder.ready;
MeshoptDecoder.useWorkers?.(0);
globalThis.MeshoptDecoder = MeshoptDecoder;
if (globalThis.BABYLON?.MeshoptCompression?.Configuration) {
    globalThis.BABYLON.MeshoptCompression.Configuration.decoder.url = 'assets/knights/meshopt_decoder.js';
}
// Startup order and the game loop.
import { G } from './core/shared.js';
import { startDemo } from './match/match.js';
import { step } from './match/step.js';
import { applyQuality, autoQuality, tickResolution } from './scene/quality.js';
import { camera, renderer, scene } from './scene/renderer.js';
import * as sceneRenderer from './scene/renderer.js';
import * as sceneTextures from './scene/textures.js';
import * as sceneLighting from './scene/lighting.js';
import * as sceneArena from './scene/arena.js';
import * as sceneParticles from './scene/particles.js';
import * as audioSfx from './audio/sfx.js';
import * as dataCombat from './data/combat.js';
import * as coreMath from './core/math.js';
import * as combatPoses from './combat/poses.js';
import * as sceneKnightAssets from './scene/knight-assets.js';
import * as matchState from './match/state.js';
import * as combatKnight from './combat/knight.js';
import * as combatOutcome from './combat/outcome.js';
import * as aiAi from './ai/ai.js';
import * as coreStorage from './core/storage.js';
import * as uiHud from './ui/hud.js';
import * as uiControls from './ui/controls.js';
import * as uiMenu from './ui/menu.js';
import * as uiLayout from './ui/layout.js';
import * as uiSettings from './ui/settings.js';
import * as sceneQuality from './scene/quality.js';
import * as sceneCamera from './scene/camera.js';
import * as sceneFrameEffects from './scene/frame-effects.js';
import * as netCommon from './net/common.js';
import * as netMqtt from './net/mqtt.js';
import * as netTransport from './net/transport.js';
import * as netRtc from './net/rtc.js';
import * as audioVoice from './audio/voice.js';
import * as netLobby from './net/lobby.js';
import * as netRoom from './net/room.js';
import * as netSync from './net/sync.js';
import * as uiOnline from './ui/online.js';
import * as uiGamepad from './ui/gamepad.js';
import * as uiTraining from './ui/training-menu.js';
import * as uiAccount from './ui/account.js';
import * as uiSocial from './ui/social.js';
import * as uiConnection from './ui/connection.js';
import * as uiLoadout from './ui/loadout.js';
import * as uiProfile from './ui/profile.js';
import * as uiMaps from './ui/map-pick.js';
import * as uiApp from './ui/app.js';
import { setupTourney } from './match/tourney.js';
import { skipKillCam } from './match/replay.js';
import * as sceneKnightView from './scene/knight-view.js';
import * as scenePresent from './scene/present.js';

export let last, frames, fpsT, slowFor, simAcc;

const STEP = 1 / 60;

export function loop(now) {
    requestAnimationFrame(loop);
    pollGamepad();
    const real = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (!G.paused) {
        // Fixed 60 Hz steps keep combat timing steady when a frame runs long.
        simAcc = Math.min((simAcc || 0) + real, STEP * 3);
        let steps = 0;
        while (simAcc >= STEP && steps < 3) {
            step(STEP);
            simAcc -= STEP;
            steps++;
        }
    }
    if (G.preview) G.preview.tick();
    renderer.render(G.preview?.scene || scene, G.preview?.camera || camera);
    tickResolution(real);
    frames++;
    fpsT += real;
    if (fpsT >= 1) {
        const fps = Math.round(frames / fpsT);
        frames = fpsT = 0;
        // خفض تلقائي للجودة إذا بقي الأداء منخفضاً
        slowFor = fps < 46 && !document.hidden ? slowFor + 1 : 0;
        if (autoQuality && slowFor >= 2 && G.quality > 0) {
            G.quality--;
            slowFor = 0;
            applyQuality();
        }
    }
}

addEventListener('pointerdown', () => skipKillCam());
function start() {
    last = performance.now();
    frames = 0;
    fpsT = 0;
    slowFor = 0;
    simAcc = 0;
    startDemo();
    applyQuality();
    /*TEST*/
    requestAnimationFrame(loop);
}

// The order matters: each step uses what the earlier ones created.
const STEPS = [
    sceneRenderer.setup1,
    sceneTextures.setup1,
    sceneLighting.setup1,
    sceneArena.setup1,
    sceneParticles.setup1,
    audioSfx.setup1,
    dataCombat.setup1,
    coreMath.setup1,
    combatPoses.setup1,
    sceneKnightAssets.setup1,
    matchState.setup1,
    combatKnight.setup1,
    sceneKnightView.setup1,
    combatOutcome.setup1,
    aiAi.setup1,
    coreStorage.setup1,
    matchState.setup2,
    uiHud.setup1,
    uiControls.setup1,
    uiMenu.setup1,
    uiLayout.setup1,
    uiSettings.setup1,
    sceneQuality.setup1,
    sceneCamera.setup1,
    sceneFrameEffects.setup1,
    netCommon.setup1,
    netMqtt.setup1,
    netTransport.setup1,
    netRtc.setup1,
    audioVoice.setup1,
    netLobby.setup1,
    netRoom.setup1,
    netSync.setup1,
    uiOnline.setup1,
    uiGamepad.setup1,
    uiTraining.setup1,
    uiAccount.setup1,
    uiSocial.setup1,
    uiConnection.setup1,
    uiLoadout.setup1,
    uiProfile.setup1,
    uiMaps.setup1,
    uiApp.setup1,
    setupTourney,
    scenePresent.setup1
];
if (STEPS.every(step_ => step_() !== false)) start();
