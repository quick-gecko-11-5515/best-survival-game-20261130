# EMBERWILD — Survive the Long Night

[![Competition](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![Rank](https://make.fun/badge/best-survival-game-20261130-2200/quick-gecko-11-5515/best-survival-game-20261130/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![Reward](https://make.fun/badge/best-survival-game-20261130-2200/quick-gecko-11-5515/best-survival-game-20261130/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

An original offline 2D top-down woodland survival game built for the [make.fun Make the best survival game](https://make.fun/bounty/best-survival-game-20261130-2200) competition.

## Gameplay

Gather timber, stone, wild berries, and game across a procedural forest of pine groves, lakes, and mossy cliffs before nightfall brings freezing cold and hunting dire wolves.

- **Day–Night & Weather Cycle**: Bright woodland afternoons transition through golden dusk into starry freezing nights and sudden rainstorms.
- **Gather → Craft → Survive**: Chop trees and mine stone to craft a **Stone Axe** (2x harvest & combat), **Campfire** (warmth, wolf ward, and cooking), **Fire Torch** (mobile light that repels wolves), **Timber Fence**, and **Wood Shelter**.
- **Resource Trade-Offs**: Eat raw berries for quick relief or spend wood at a burning campfire to roast meat for major hunger and health restoration; fortify camp walls or save timber for torches and fuel.

## Controls

| Input | Action |
|---|---|
| `WASD` / Arrow Keys | Move (`Shift` to sprint) |
| Left Click / `Space` | Chop tree, mine rock, pick berries, or strike wolves |
| `E` / Right Click | Eat food or refuel nearest campfire |
| `C` / `Tab` | Open / close Craft & Build panel |
| `1` – `6` | Select inventory slot (5 = Torch, 6 = Stone Axe) |
| `R` | Restart after defeat |

## Source Layout

- `game/index.html` — Offline canvas entrypoint (zero external requests)
- `game/src/main.js` — Game loop, state wiring, and HUD interactions
- `game/src/world.js` — Seeded woodland terrain, lakes, cliffs, day–night cycle, weather
- `game/src/player.js` — Movement, health, hunger, warmth, and inventory
- `game/src/gather.js` — Harvestable trees, boulders, berry bushes, and drops
- `game/src/craft.js` — Recipes, building placement, and campfire cooking
- `game/src/creatures.js` — Dire wolves, forest deer, and rabbits
- `game/src/render.js` — Layered 2D canvas renderer, firelight mask, and timber HUD
- `game/src/audio.js` — Procedural WebAudio synthesizer
- `game/src/input.js` — Keyboard and mouse bindings
- `game/src/shots.js` — Deterministic screenshot presets

## Build & Verify

```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Licensed under the [MIT License](LICENSE).

