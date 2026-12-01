// EMBERWILD — Main game loop, state wiring, HUD actions & deterministic shot bootstrap.

import { createWorld, updateWorld, WORLD_W, WORLD_H } from './world.js';
import { createPlayer, updatePlayer, consumeFood } from './player.js';
import { spawnResources, hitResource, updateResources } from './gather.js';
import { RECIPES, craftRecipe, updateStructures, refuelNearestCampfire } from './craft.js';
import { spawnCreatures, hitCreature, updateCreatures } from './creatures.js';
import { renderGame } from './render.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { parseShotParams, applyShotPreset } from './shots.js';

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const { shot, seed } = parseShotParams();
const audio = createAudio();

function buildState(seedVal) {
  const world = createWorld(seedVal);
  const player = createPlayer(1420, 1020);
  const state = {
    world, player, audio,
    nodes: spawnResources(world),
    creatures: spawnCreatures(world),
    structures: [
      { id: 1, kind: 'campfire', x: 1350, y: 1035, r: 20, angle: 0, hp: 90, fuel: 85 },
    ],
    drops: [], particles: [], embers: [], popups: [],
    camera: { x: player.x, y: player.y },
    shake: 0, craftOpen: false, showTitle: true,
    shotFrozen: false, gameOverReason: '',
    addPopup(x, y, text, color = '#fff') {
      state.popups.push({ x, y, text, color, life: 1.25, maxLife: 1.25 });
    },
    spawnParticles(x, y, color, n = 8) {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + (i % 2) * 0.4;
        const sp = 45 + (i % 4) * 28;
        state.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, color, life: 0.45, maxLife: 0.45 });
      }
    },
  };
  return state;
}

let state = buildState(seed);
if (shot) applyShotPreset(state, shot);

function doPrimaryAction() {
  const p = state.player;
  if (!p.alive || p.swingTimer > 0) return;
  p.swingTimer = p.swingDur;
  p.swingAngle = p.facing;
  if (!hitCreature(state)) hitResource(state);
}

function handleClick(mx, my) {
  if (state.showTitle) { state.showTitle = false; return; }
  if (!state.player.alive) { state = buildState(seed); state.showTitle = false; return; }
  if (state.craftOpen) {
    const px = canvas.width - 332, py = 122;
    if (mx >= px && mx <= px + 312 && my >= py && my <= py + 432) {
      const idx = Math.floor((my - (py + 56)) / 60);
      if (idx >= 0 && idx < RECIPES.length) craftRecipe(state, RECIPES[idx].id);
      return;
    }
  }
  const slotX0 = canvas.width / 2 - 216;
  if (my >= canvas.height - 86 && my <= canvas.height - 16 && mx >= slotX0 && mx <= slotX0 + 432) {
    state.player.selectedSlot = Math.floor((mx - slotX0) / 72);
    return;
  }
  doPrimaryAction();
}

const input = createInput(canvas, {
  onSlot(i) { state.player.selectedSlot = i; },
  onToggleCraft() { if (!state.showTitle) state.craftOpen = !state.craftOpen; },
  onInteract() {
    if (state.showTitle || !state.player.alive) return;
    if (!refuelNearestCampfire(state)) consumeFood(state.player, state);
  },
  onPrimary() { if (!state.showTitle) doPrimaryAction(); },
  onClick: handleClick,
  onRestart() { if (!state.player.alive) { state = buildState(seed); state.showTitle = false; } },
});

function updateEffects(dt) {
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 22);
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i];
    pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.life -= dt;
    if (pt.life <= 0) state.particles.splice(i, 1);
  }
  for (let i = state.embers.length - 1; i >= 0; i--) {
    const em = state.embers[i];
    em.x += em.vx * dt; em.y += em.vy * dt; em.life -= dt;
    if (em.life <= 0) state.embers.splice(i, 1);
  }
  for (let i = state.popups.length - 1; i >= 0; i--) {
    const pp = state.popups[i];
    pp.y -= 26 * dt; pp.life -= dt;
    if (pp.life <= 0) state.popups.splice(i, 1);
  }
}

let lastT = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  input.worldX = input.mouseX - canvas.width / 2 + state.camera.x;
  input.worldY = input.mouseY - canvas.height / 2 + state.camera.y;

  if (!state.showTitle && !state.shotFrozen) {
    updateWorld(state.world, dt);
    updatePlayer(state.player, input, state, dt);
    updateResources(state, dt);
    updateStructures(state, dt);
    updateCreatures(state, dt);
    updateEffects(dt);
    const tx = Math.max(640, Math.min(WORLD_W - 640, state.player.x + Math.cos(state.player.facing) * 38));
    const ty = Math.max(360, Math.min(WORLD_H - 360, state.player.y + Math.sin(state.player.facing) * 28));
    state.camera.x += (tx - state.camera.x) * Math.min(1, dt * 6);
    state.camera.y += (ty - state.camera.y) * Math.min(1, dt * 6);
  }
  renderGame(ctx, state);
  requestAnimationFrame(loop);
}

renderGame(ctx, state);
window.__EMBERWILD_READY__ = true;
requestAnimationFrame(loop);

