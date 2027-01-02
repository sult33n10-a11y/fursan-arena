# Balance

Measured in the real game code with fixed seeds, bot logic against a scripted or bot player. These are simulations, not people: expect to adjust after play.

## Difficulty (`node tests/balance/run.mjs 50`)

Targets: seconds until an idle player falls, and the win rate of an average scripted player.

| Level | Target | Result |
|---|---|---|
| easy | 25 s, 80-95% | 25.3 s, 87% |
| normal | 14 s, 50-65% | 13.3 s, 59% |
| hard | 8 s, 25-40% | 8.1 s, 28% |

| Value (old -> new) | easy | normal | hard |
|---|---|---|---|
| parry | .22 -> .66 | .46 -> .57 | .68 -> .55 |
| perfect | .15 -> .27 | .32 -> .30 | .50 -> .34 |
| dodge | .04 -> .11 | .10 -> .12 | .16 -> .16 |
| gap (s) | 1.75 -> 3.15 | 1.10 -> 2.50 | .70 -> 1.18 |
| damage | .65 -> .43 | .90 -> .72 | 1.10 -> .99 |

Reason: the old values were far from the targets (easy 11 s, hard 0% wins).

## Light and heavy strikes

A tap is light. Holding the same attack button for `TUNE.strike.hold` (0.30 s) makes it heavy. Light is faster and cheaper. Heavy winds up longer, hits harder, costs more stamina, and counts as a strong hit for shield break and helmet knock-off. The timed counters stay the same: side is ducked, thrust is blocked, overhead is dodged.

Damage stacks in this order: weapon and signature first, then the light or heavy multiplier, then riposte, then the one low-HP strike. A heavy low-HP signature strike is therefore heavy × 2, not a separate third bonus.

## Weapons (`node tests/balance/weapons.mjs 200`)

Per-hit damage follows weapon weight. The dagger is the lowest on every strike, one-handed weapons sit below the longsword, and the heavy two-handers hit hardest. Strike flavour stays: the spear thrust is strong, the maul thrust is weak.

Heavier weapons also walk and turn slower, dodge for more stamina and a shorter dash, recover stamina more slowly, cost more stamina to swing, and push harder. The dagger is the reverse: fastest walk, cheapest dodge, longest dash, lowest knockback. Two-handed weapons cannot carry a shield. A carried shield multiplies the weapon's walk, turn, dodge and recovery, so the same shield is slower on a mace than on a dagger.

Desert walking uses the weapon's own desert factor and the shield factor, not only one hand versus two.

Raw damage below includes the type bonus (cut 0, chop 17.5%, blunt 35%), no shield, roll 1. Walk is the bare speed multiplier. Before this pass every bare weapon walked at 1.04, dodged for 22 stamina (the dagger later used 15), and only the maul had extra knockback (1.4).

| Weapon | Damage before | Damage after | Windup before -> after | Walk after | Dodge cost after | Knockback after |
|---|---|---|---|---|---|---|
| dagger | 32 / 31 / 43 | 21 / 17 / 21 | 0.70 -> 0.60 | 1.07 | 18 | 0.70 |
| mace | 33 / 17 / 35 | 23 / 18 / 28 | 0.80 -> 0.80 | 1.04 | 22 | 1.10 |
| sword | 26 / 18 / 34 | 23 / 19 / 27 | 0.85 -> 0.87 | 1.043 | 21 | 0.86 |
| falchion | 32 / 16 / 38 | 23 / 18 / 29 | 0.92 -> 0.90 | 1.042 | 21 | 0.94 |
| spear | 24 / 18 / 19 | 22 / 23 / 22 | 1.25 -> 1.25 | 1.03 | 23 | 0.95 |
| longsword | 24 / 20 / 32 | 24 / 20 / 32 | 1.00 -> 1.00 | 1.035 | 22 | 1.00 |
| halberd | 23 / 18 / 31 | 27 / 24 / 34 | 1.39 -> 1.54 | 1.015 | 25 | 1.18 |
| axe | 30 / 13 / 38 | 32 / 18 / 40 | 1.29 -> 1.36 | 1.02 | 24 | 1.22 |
| greatsword | 25 / 15 / 37 | 28 / 18 / 39 | 1.29 -> 1.40 | 1.01 | 25 | 1.28 |
| maul | 36 / 13 / 47 | 36 / 18 / 48 | 1.51 -> 1.56 | 1.00 | 26 | 1.45 |

## Shields

No shield is the fastest guard and the weakest cover. Each larger shield blocks better, holds longer, and costs less stamina to block, and pays with slower walking, a costlier dodge, slower recovery, a slower windup and a narrower perfect window. No guard is strictly better than the next.

A normal parry lets about 10% through. Weaker cover leaks a little more (`guardLeak` in `src/data/tune.js`). A heavy war hammer still lets more through. A perfect parry lets none through.

Sword with each guard, after this pass:

| Guard | Block light / heavy | Block cost | Hold s | Perfect s | Walk | Dodge cost | Regen | Windup |
|---|---|---|---|---|---|---|---|---|
| none, before | unused in damage, 0.75 / 0.52 | 1.10 | 0.95 | 0.18 | 1.04 | 22 | 15 | 0.96 |
| none, after | 0.76 / 0.58 | 1.10 | 0.95 | 0.18 | 1.043 | 21 | 16 | 0.96 |
| small, before | unused, 0.88 / 0.72 | 0.85 | 1.10 | 0.16 | 1.00 | 24 | 14 | 1.00 |
| small, after | 0.90 / 0.76 | 0.88 | 1.15 | 0.16 | 1.003 | 24 | 15.0 | 1.00 |
| medium, before | unused, 0.95 / 0.84 | 0.70 | 1.50 | 0.14 | 0.95 | 28 | 13 | 1.03 |
| medium, after | 0.95 / 0.86 | 0.72 | 1.55 | 0.14 | 0.953 | 27 | 14.1 | 1.04 |
| large, before | unused, 1.00 / 0.95 | 0.55 | 2.20 | 0.12 | 0.87 | 36 | 11 | 1.08 |
| large, after | 1.00 / 0.95 | 0.58 | 2.20 | 0.12 | 0.873 | 33 | 12.5 | 1.08 |

Bots wait less between swings when the weapon windup is shorter, and they read a short windup less reliably. Without that, the old gap ignored speed and the only way to keep the dagger fair was to raise its damage above heavier weapons.

Targets: average at most 55%, any single matchup at most 65%. Result, 200 duels per pair: every average is at most 55%, and every matchup is at most 64%. The dagger average is 50%.

```
longsword average 55 best 60 {"sword":45,"falchion":49,"axe":58,"spear":58,"mace":52,"dagger":56,"maul":56,"greatsword":59,"halberd":60}
sword average 55 best 61 {"longsword":55,"falchion":51,"axe":56,"spear":56,"mace":47,"dagger":51,"maul":60,"greatsword":55,"halberd":61}
falchion average 52 best 60 {"longsword":52,"sword":49,"axe":57,"spear":53,"mace":45,"dagger":56,"maul":60,"greatsword":50,"halberd":49}
axe average 48 best 55 {"longsword":42,"sword":44,"falchion":43,"spear":53,"mace":49,"dagger":55,"maul":47,"greatsword":53,"halberd":50}
spear average 47 best 60 {"longsword":42,"sword":44,"falchion":47,"axe":48,"mace":36,"dagger":46,"maul":49,"greatsword":51,"halberd":60}
mace average 54 best 64 {"longsword":49,"sword":53,"falchion":55,"axe":51,"spear":64,"dagger":46,"maul":63,"greatsword":59,"halberd":50}
dagger average 50 best 54 {"longsword":44,"sword":50,"falchion":44,"axe":45,"spear":54,"mace":54,"maul":49,"greatsword":52,"halberd":54}
maul average 47 best 53 {"longsword":44,"sword":40,"falchion":41,"axe":53,"spear":52,"mace":38,"dagger":52,"greatsword":48,"halberd":51}
greatsword average 46 best 52 {"longsword":41,"sword":45,"falchion":51,"axe":47,"spear":49,"mace":41,"dagger":49,"maul":52,"halberd":41}
halberd average 48 best 60 {"longsword":40,"sword":39,"falchion":51,"axe":51,"spear":41,"mace":50,"dagger":47,"maul":49,"greatsword":60}
sword small vs longsword 49
sword medium vs longsword 46
sword large vs longsword 42
falchion small vs longsword 50
falchion medium vs longsword 50
falchion large vs longsword 44
mace small vs longsword 43
mace medium vs longsword 47
mace large vs longsword 34
dagger small vs longsword 42
dagger medium vs longsword 45
dagger large vs longsword 44
```

Shield rows are the one-handed weapon with a shield against a bare longsword. The mace with a large shield is the weak row (34%). Shields were not tested against each other or against every weapon.

## Phase 2 visuals

Phase 2 does not change combat numbers. Block drain, crouch, hit-stop, shake, and the tables above are unchanged. Blood is a picture only: it does not change a hit, a block, or any number above.

## Held block and crouch (phase 1)

A block still costs nothing extra until `blockGrace` (0.6 s) in `src/data/tune.js`. After that it drains stamina every second: no shield 8, small 14, medium 22, large 32 (`blockDrain`). The drain stops the block at 0 stamina. Stamina does not regenerate during a block, including after the grace, so a tap stays as cheap as before and a long hold does not refill.

The crouch uses the dodge's stamina cost and the dodge's duration (`guard.dodge`, `guard.dash`). It is not a step. A left or right cut misses; overhead and thrust do not. Bots spend part of their old dodge chance on a crouch instead (`crouchShare`: easy 0.28, normal 0.35, hard 0.42), so the total chance to avoid stays the same. When the target is crouching they prefer an overhead (`punish`: easy 0.5, normal 0.8, hard 0.95), and a side wind-up can turn into that overhead. That chance is rolled once when the crouch starts. The strike pose (side, overhead, thrust, or the plain hit) is the last number in the knight packet. A packet without it still shows the plain hit.

Hit-stop, in real seconds, while the offline fight runs at 6% speed: light hit 0.09, heavy hit 0.15, block 0.05, guard break 0.08, perfect parry 0.10, clash 0.06, counter 0.10, armour 0.08. Online the shared clock does not slow. Camera shake, only when the shake setting is on (it starts off if the system asks for reduced motion): light hit 0.20 on you and 0.10 on a hit you land, heavy 0.34 and 0.16, block 0.14 and 0.07.

## Parry windows (seconds)
A normal parry lets about 10% of the damage through, and weaker cover leaks a little more. A heavy war hammer lets more through. A perfect parry lets none through. Perfect windows were narrowed. Riposte window is 1.15 s (was 0.8). The longsword keeps its extra 0.03 s perfect window. The dagger adds 0.03 s.

| Guard | Old perfect | New perfect |
|---|---|---|
| no shield | 0.30 | 0.18 |
| small | 0.28 | 0.16 |
| medium | 0.25 | 0.14 |
| large | 0.20 | 0.12 |

Low health (`src/data/tune.js`): below 32 HP, one strike per bout deals × 2 damage and staggers. The correct timed counter still avoids it.

## Maps
Maps are visual only. Walking, damage, and knockdowns are the same on every map. Obstacle symmetry and clear spawn points are unit tests.
