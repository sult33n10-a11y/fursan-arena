# Protocol (version 1)

## HTTP
| Route | Purpose |
|---|---|
| `POST /v1/account` | new account `{name}` -> `{id, key, recovery}` |
| `POST /v1/account/recover` | `{id, recovery}` -> new key and recovery code |
| `GET/PATCH/DELETE /v1/me` | profile; name, strangers' challenges, loadout; delete needs `{confirm:"delete"}` |
| `POST /v1/me/recovery` | new recovery code, cancels the old one |
| `GET /v1/matches?cursor=` | history, 10 per page |
| `POST /v1/solo-result` | a single-player result |
| `POST /v1/ice` | ICE servers, only while in a room |
| `GET /v1/socket?id=` | WebSocket; the first message is `auth {key}` |

Authorization header: `Bearer <id>.<key>`. Only listed origins are accepted.

## Channel
Messages are `{v, t, id, d}`, at most 4 KB.

Client: `friend.list|add|accept|reject|remove`, `block`, `unblock`, `report`, `challenge.send|accept|decline`, `party.invite|join|ready|leave`, `queue.join|leave`, `room.create|join|leave|slot|config|start|end`, `signal`, `result`.

Server: `ready`, `error {code,text}`, `friends`, `friend.request`, `presence`, `challenge`, `challenge.closed`, `party`, `queue`, `match.found`, `room`, `signal`, `result.final`, `rank.up`.

## Between devices (WebRTC)
| Channel | Delivery | Content |
|---|---|---|
| `pos` | unreliable, unordered | 14-byte position packet with a sequence number |
| `ev` | reliable, ordered | `k` knight states, `g` round state, `e` outcomes (victim device decides; extra fields carry shield hits, helmet hits, shield broken, helmet off), `h` hit attempts, `p`/`o` ping, `b` broken barrel id. Knight flag bit 32 marks the one stronger low-health strike. State id `crouch` is appended after `heal` (index 11); earlier ids are unchanged. Hit-stop is not sent: each device plays it on its own picture, and an online match does not slow the shared clock. |

Room state carried as presence: `lo` = `[weapon, shield, skin, cloth, cloth2, metal, rank, knight, plume]`, `eq` equal gear, `mp` map, `fx` ignored (maps no longer change combat; older clients may still send it). A receiver keeps only known skin, cloth, metal, knight and plume ids. Rank is clamped to 1–15. The general skin and gold metal need rank 15. Rank reward pieces show only when that rank is high enough. An older six-item `lo` is read as rank 1. A packet without knight or plume uses the plate knight and a crimson plume.

## What a cheater can still do
Fighting is device to device. A victim's device refuses strikes from beyond the weapon's range plus 0.6 m, strikes closer than 300 ms apart and excess power, but a modified client can still ignore hits against itself, move too fast, or claim gear it has not unlocked. Single-player results come from the browser and can be forged within the plausibility limits.
