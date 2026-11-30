// main.js — EMBERWILD main game loop, state initialization, UI hit-testing, and camera orchestration

import { CAMP_ORIGIN, createWorld, updateWorld } from './world.js';
import {
  consumeFood,
  createPlayer,
  setPlayerNotice,
  triggerDash,
  triggerSwing,
  updatePlayer,
} from './player.js';
import {
  addFloatingText,
  attemptHarvestSwing,
  createResourceField,
  updateGatherSystem,
} from './gather.js';
import {
  confirmStructurePlacement,
  createStructure,
  triggerCraftRecipe,
  updateStructures,
} from './craft.js';
import {
  attemptCombatSwing,
  createInitialCreatures,
  updateCreatures,
} from './creatures.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { createRenderer, renderFrame } from './render.js';
import { applyShotPreset, getShotParams } from './shots.js';

const VIEW_WIDTH = 1280;
const VIEW_HEIGHT = 720;

function pointInRect(px, py, rect) {
  return rect && px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
}

export function createGameState(seed = 1, audio) {
  const world = createWorld(seed);
  const player = createPlayer();
  const resources = createResourceField(world);
  const structures = [
    createStructure('campfire', CAMP_ORIGIN.x - 48, CAMP_ORIGIN.y + 6, 0),
  ];
  const creatures = createInitialCreatures(world);

  const camera = {
    x: Math.max(0, Math.min(world.width - VIEW_WIDTH, player.x - VIEW_WIDTH * 0.5)),
    y: Math.max(0, Math.min(world.height - VIEW_HEIGHT, player.y - VIEW_HEIGHT * 0.5)),
  };

  setPlayerNotice(player, 'Gather timber & flint before nightfall — wolves hunt in the dark', 4.5);

  return {
    seed,
    world,
    player,
    resources,
    structures,
    creatures,
    drops: [],
    particles: [],
    floatingTexts: [],
    camera,
    audio,
    input: null,
    craftMenuOpen: false,
    placingType: null,
    shotMode: null,
    frozen: false,
    fireCrackleTimer: 0,
  };
}

function updateCamera(state, dt) {
  const { player, input, camera, world } = state;
  // Subtle lookahead toward cursor so player spots wolves before they arrive
  const lookX = ((input.mouseX / VIEW_WIDTH) - 0.5) * 140;
  const lookY = ((input.mouseY / VIEW_HEIGHT) - 0.5) * 90;
  const targetX = Math.max(0, Math.min(world.width - VIEW_WIDTH, player.x + lookX - VIEW_WIDTH * 0.5));
  const targetY = Math.max(0, Math.min(world.height - VIEW_HEIGHT, player.y + lookY - VIEW_HEIGHT * 0.5));
  const blend = Math.min(1, dt * 6.5);
  camera.x += (targetX - camera.x) * blend;
  camera.y += (targetY - camera.y) * blend;
}

function handlePrimaryAction(state, renderer, sx, sy) {
  state.audio.unlock();

  if (!state.player.alive) {
    if (pointInRect(sx, sy, renderer.uiRects.restartButton)) {
      resetLiveGame(state);
    }
    return;
  }

  // 1. Check Craft toggle button
  if (pointInRect(sx, sy, renderer.uiRects.craftButton)) {
    state.craftMenuOpen = !state.craftMenuOpen;
    if (state.craftMenuOpen) state.placingType = null;
    return;
  }

  // 2. Check Hotbar slot clicks
  for (const slotRect of renderer.uiRects.hotbarSlots) {
    if (pointInRect(sx, sy, slotRect)) {
      state.player.selectedSlot = slotRect.index;
      return;
    }
  }

  // 3. Check Craft recipe clicks
  if (state.craftMenuOpen) {
    for (const row of renderer.uiRects.recipeRows) {
      if (pointInRect(sx, sy, row)) {
        triggerCraftRecipe(row.id, state);
        return;
      }
    }
  }

  // 4. Confirm structure placement if active
  const worldX = sx + state.camera.x;
  const worldY = sy + state.camera.y;
  if (state.placingType) {
    confirmStructurePlacement(state, worldX, worldY);
    return;
  }

  // 5. Swing axe/hand to strike wolves/wildlife or harvest trees/flint/berries
  const aimAngle = Math.atan2(worldY - state.player.y, worldX - state.player.x);
  if (triggerSwing(state.player, aimAngle, state.audio)) {
    const hitCreature = attemptCombatSwing(
      state.player,
      state.creatures,
      state.drops,
      state.particles,
      state.floatingTexts,
      state.audio
    );
    if (!hitCreature) {
      attemptHarvestSwing(
        state.player,
        state.resources,
        state.drops,
        state.particles,
        state.floatingTexts,
        state.audio
      );
    }
  }
}

function resetLiveGame(state) {
  const fresh = createGameState(state.seed, state.audio);
  Object.assign(state, fresh, { input: state.input });
}

export function bootGame() {
  const canvas = document.getElementById('game-canvas');
  if (!canvas) return;
  canvas.width = VIEW_WIDTH;
  canvas.height = VIEW_HEIGHT;
  const ctx = canvas.getContext('2d');
  const renderer = createRenderer(VIEW_WIDTH, VIEW_HEIGHT);
  const audio = createAudio();
  const { shot, seed } = getShotParams();

  const state = createGameState(seed, audio);

  const input = createInput(canvas, {
    onSelectSlot(index) {
      state.audio.unlock();
      state.player.selectedSlot = index;
      state.placingType = null;
    },
    onToggleCraft() {
      state.audio.unlock();
      state.craftMenuOpen = !state.craftMenuOpen;
      if (state.craftMenuOpen) state.placingType = null;
    },
    onInteract() {
      state.audio.unlock();
      consumeFood(
        state.player,
        state.structures,
        (x, y, text, color) => addFloatingText(state.floatingTexts, x, y, text, color),
        state.audio
      );
    },
    onQuickBuild() {
      state.audio.unlock();
      if (state.placingType === 'campfire') state.placingType = 'palisade';
      else if (state.placingType === 'palisade') state.placingType = 'shelter';
      else state.placingType = 'campfire';
      state.craftMenuOpen = false;
      setPlayerNotice(state.player, `Quick-build: ${state.placingType.toUpperCase()} — Left-click to place`);
    },
    onDash() {
      state.audio.unlock();
      let mx = 0;
      let my = 0;
      if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) my -= 1;
      if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) my += 1;
      if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) mx -= 1;
      if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) mx += 1;
      triggerDash(state.player, mx, my);
    },
    onToggleMute() {
      const muted = state.audio.toggleMute();
      setPlayerNotice(state.player, muted ? 'Audio muted' : 'Audio enabled', 1.8);
    },
    onRestart() {
      if (!state.player.alive) resetLiveGame(state);
    },
    onCancel() {
      state.placingType = null;
      state.craftMenuOpen = false;
    },
    onPrimaryClick(sx, sy) {
      handlePrimaryAction(state, renderer, sx, sy);
    },
    onSecondaryClick() {
      state.audio.unlock();
      if (state.placingType) {
        state.placingType = null;
        setPlayerNotice(state.player, 'Placement cancelled', 1.4);
      } else {
        consumeFood(
          state.player,
          state.structures,
          (x, y, text, color) => addFloatingText(state.floatingTexts, x, y, text, color),
          state.audio
        );
      }
    },
  });

  state.input = input;

  if (shot) {
    applyShotPreset(state, shot);
    renderFrame(ctx, renderer, state);
    window.__EMBERWILD_READY__ = true;
    window.__EMBERWILD_STATE__ = state;
    return;
  }

  let lastTime = performance.now();

  function tick(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    updateWorld(state.world, dt, false);
    updatePlayer(
      state.player,
      state.input,
      state.world,
      state.resources,
      state.structures,
      dt,
      state.camera,
      (x, y, text, color) => addFloatingText(state.floatingTexts, x, y, text, color),
      state.audio
    );
    updateGatherSystem(
      state.resources,
      state.drops,
      state.particles,
      state.floatingTexts,
      state.player,
      dt,
      state.audio
    );
    updateStructures(state.structures, state.particles, dt);
    updateCreatures(
      state.creatures,
      state.player,
      state.world,
      state.structures,
      state.particles,
      state.floatingTexts,
      dt,
      state.audio
    );
    updateCamera(state, dt);

    if (state.player.nearCampfire) {
      state.fireCrackleTimer -= dt;
      if (state.fireCrackleTimer <= 0) {
        state.audio.playFireCrackle();
        state.fireCrackleTimer = 1.6 + state.world.rng() * 1.8;
      }
    }

    renderFrame(ctx, renderer, state);
    requestAnimationFrame(tick);
  }

  window.__EMBERWILD_READY__ = true;
  window.__EMBERWILD_STATE__ = state;
  requestAnimationFrame(tick);
}

bootGame();
