# Architecture

Static files, ES modules, no build step. Babylon.js 9.40.0 and its glTF loader are classic scripts (`babylon.js`, `babylonjs.loaders.min.js`).

| Folder | What is in it |
|---|---|
| `src/main.js` | imports every module, runs their `setup` functions in order, the game loop |
| `src/core/` | `shared.js` (state written by more than one module), storage, math |
| `src/data/` | pure tables and formulas: combat, weapons, ranks, cosmetics, progression, maps |
| `src/combat/` | knight, poses, outcome, physics, and the pure `rules.js` and `validate.js` |
| `src/ai/` | the bot and the difficulty values |
| `src/match/` | match flow, fixed step, statistics, loadouts, map effects, training |
| `src/net/` | WebRTC, room, sync; `mqtt.js` (public brokers) and `server/` (own server) |
| `src/scene/` | renderer, lighting, arena and maps, camera, looks, weapon models |
| `src/audio/` | synthesized effects and voice |
| `src/ui/` | HUD, controls, menus and screens |
| `server/` | Cloudflare Worker and Durable Objects; imports `src/data/progression.js` |

Each module exports its functions and a `setupN()` holding its start-up statements.

## Who decides what
- The attacker's device detects a hit (`sweep`), the victim's device decides it (`receive`) and announces the outcome. Health is changed only by the owner of the knight.
- The room host owns the round state, the timer, and the choice of map, map effects and equal gear.
- Timed map effects follow the round timer, so every device shows them at the same moment.
- With a server, it decides ranks, gold, friends, rooms and matchmaking. It never carries combat data.

## Combat and the screen
`src/combat/` does not import scene, audio, or UI code. It asks for sound, sparks, and Arabic words through `src/combat/hooks.js`. `src/scene/present.js` and `src/scene/knight-view.js` answer those requests.
Publishing can run `node tools/stamp.mjs`, which writes hashed copies into `dist/`. The source tree itself still needs no build step.
