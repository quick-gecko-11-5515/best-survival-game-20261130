# EMBERWILD — Survive the Long Night

[![make.fun competition](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![Rank](https://make.fun/badge/best-survival-game-20261130-2200/quick-gecko-11-5515/best-survival-game-20261130/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![Reward](https://make.fun/badge/best-survival-game-20261130-2200/quick-gecko-11-5515/best-survival-game-20261130/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

An original top-down 2D wilderness survival game built for the [Make the best survival game](https://make.fun/bounty/best-survival-game-20261130-2200) bounty on make.fun.

## Overview

In **EMBERWILD**, you play a lone ranger marooned in a pine-and-lake wildland where every day is a race to prepare before nightfall. Chop timber, quarry flint outcrops, forage wildberries, and hunt forest wildlife to craft tools, kindle campfires, raise timber palisades, and survive prowling wolf packs through cold nights and passing rainstorms.

## Features

- **Dynamic Day–Night & Weather Cycle**: Sunlit forest days transition through amber dusk into starlit nights where temperatures drop and firelight carves out safe ground, punctuated by passing rain showers.
- **Gather → Craft → Survive Loop**: Harvest Wood, Flint, Wildberries, and Raw Venison to forge a Flint Axe (faster chopping & combat), Pitch Torch (portable light, warmth, and wolf deterrent), Campfire (heat, light, and cooking), Palisade Walls (wolf barriers), and a Timber Shelter (storm refuge & healing).
- **Meaningful Resource Trade-offs**: Eat raw berries immediately for quick relief or invest wood in a campfire to roast meat for triple sustenance; divide scarce timber between palisade defenses, torches, and keeping the fire alive.
- **Distinct Wilderness Creatures & Threat Awareness**: Stalking Timber Wolves (solitary by day, hunting in packs by night, recoiling from torchlight), darting Meadow Rabbits, and grazing Antlered Stags — paired with edge-of-screen threat chevrons so approaching danger reads before it strikes.
- **100% Offline & Original**: Pure HTML5 Canvas + vanilla ES modules + procedural WebAudio synthesis, zero external network requests, zero third-party assets.

## Controls

| Input | Action |
|---|---|
| `W A S D` / Arrow Keys | Move ranger |
| Mouse Aim + Left Click | Chop tree / mine flint / harvest / strike |
| `E` or Right Click | Eat selected food, cook meat at campfire, or forage |
| `1`–`6` | Select inventory hotbar slot |
| `C` or `Tab` | Toggle Craft & Build menu |
| `B` | Quick-place Campfire / Palisade / Shelter |
| `Space` | Quick evade dash |
| `M` | Mute / unmute WebAudio sound |

## Project Structure

- `main.ts` — Node 22 submission packager copying `game/` + `screenshots/` and emitting `dossier.json`.
- `vendor/makefun-game.ts` — Unmodified competition dossier builder.
- `game/index.html` — Static entry page.
- `game/src/main.js` — Main loop, game state orchestration, and startup.
- `game/src/world.js` — Seeded terrain generation (forest, lake, cliffs), day-night clock, temperature, and rain weather.
- `game/src/player.js` — Ranger locomotion, dash, health/hunger/warmth simulation, and swing mechanics.
- `game/src/gather.js` — Harvestable trees, flint outcrops, berry shrubs, loot drops, and floating pickup feedback.
- `game/src/craft.js` — Crafting recipes, cooking, structure placement (campfire, palisade, shelter), and fire fuel.
- `game/src/creatures.js` — Timber wolf pack AI, rabbit/stag wildlife AI, and offscreen danger indicators.
- `game/src/render.js` — Layered 2D canvas world renderer, dynamic night/fire lighting, rain effects, and wood-and-leaf HUD.
- `game/src/audio.js` — Procedural WebAudio sound synthesizer.
- `game/src/input.js` — Keyboard and pointer input handling.
- `game/src/shots.js` — Deterministic seeded screenshot states (`?shot=cover|night|craft|threat&seed=1`).

## License

MIT — see [LICENSE](./LICENSE).
