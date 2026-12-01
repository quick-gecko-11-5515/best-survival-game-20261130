// EMBERWILD — Player movement, vitals (health/hunger/warmth), inventory & actions.

import { WORLD_W, WORLD_H, isPointInLake, isPointOnCliff, getDayPhase } from './world.js';

export const SLOT_KEYS = ['wood', 'stone', 'berry', 'meat', 'torch', 'axe'];

export function createPlayer(x = 1420, y = 1020) {
  return {
    x, y, vx: 0, vy: 0, r: 16,
    facing: 0, walkPhase: 0,
    health: 100, maxHealth: 100,
    hunger: 88, maxHunger: 100,
    warmth: 96, maxWarmth: 100,
    stamina: 100, nearFire: false,
    swingTimer: 0, swingDur: 0.24, swingAngle: 0,
    hurtFlash: 0, invuln: 0, alive: true,
    selectedSlot: 5, // 0..5 -> wood, stone, berry, meat, torch, axe
    inv: { wood: 4, stone: 2, berry: 3, meat: 0, cooked: 1, torch: 1, axe: 1 },
    stats: { gathered: 0, built: 0, wolvesSlain: 0 },
  };
}

export function addItem(player, key, amount) {
  player.inv[key] = (player.inv[key] || 0) + amount;
  if (amount > 0) player.stats.gathered += amount;
}

export function consumeFood(player, state) {
  if (player.inv.cooked > 0) {
    player.inv.cooked -= 1;
    player.hunger = Math.min(player.maxHunger, player.hunger + 44);
    player.health = Math.min(player.maxHealth, player.health + 14);
    state.addPopup(player.x, player.y - 26, '+44 Hunger  +14 HP', '#ffd166');
    state.audio.playPickup();
    return true;
  }
  if (player.inv.berry > 0) {
    player.inv.berry -= 1;
    player.hunger = Math.min(player.maxHunger, player.hunger + 14);
    player.health = Math.min(player.maxHealth, player.health + 3);
    state.addPopup(player.x, player.y - 26, '+14 Hunger (Berry)', '#f48fb1');
    state.audio.playPickup();
    return true;
  }
  return false;
}

export function hasTorchActive(player) {
  return player.selectedSlot === 4 && player.inv.torch > 0;
}

export function damagePlayer(player, amount, state, reason = 'Wolf Bite') {
  if (!player.alive || player.invuln > 0) return;
  player.health = Math.max(0, player.health - amount);
  player.hurtFlash = 0.45;
  player.invuln = 0.55;
  state.shake = Math.max(state.shake, 9);
  state.addPopup(player.x, player.y - 30, `-${Math.round(amount)} HP`, '#ff5252');
  state.audio.playHurt();
  if (player.health <= 0) {
    player.alive = false;
    state.gameOverReason = reason;
  }
}

export function updatePlayer(player, input, state, dt) {
  if (!player.alive) return;
  let mx = (input.keys.d || input.keys.arrowright ? 1 : 0) - (input.keys.a || input.keys.arrowleft ? 1 : 0);
  let my = (input.keys.s || input.keys.arrowdown ? 1 : 0) - (input.keys.w || input.keys.arrowup ? 1 : 0);
  const len = Math.hypot(mx, my);
  if (len > 0) { mx /= len; my /= len; }
  const sprinting = input.keys.shift && len > 0 && player.stamina > 8;
  const speed = (sprinting ? 235 : 168) * (player.hunger < 15 ? 0.82 : 1);
  if (sprinting) player.stamina = Math.max(0, player.stamina - 28 * dt);
  else player.stamina = Math.min(100, player.stamina + 18 * dt);

  const nx = Math.max(40, Math.min(WORLD_W - 40, player.x + mx * speed * dt));
  const ny = Math.max(40, Math.min(WORLD_H - 40, player.y + my * speed * dt));
  if (!isBlocked(state, nx, player.y, player.r)) player.x = nx;
  if (!isBlocked(state, player.x, ny, player.r)) player.y = ny;
  if (len > 0) player.walkPhase += dt * (sprinting ? 12 : 8);

  player.facing = Math.atan2(input.worldY - player.y, input.worldX - player.x);
  if (player.swingTimer > 0) player.swingTimer = Math.max(0, player.swingTimer - dt);
  if (player.hurtFlash > 0) player.hurtFlash = Math.max(0, player.hurtFlash - dt);
  if (player.invuln > 0) player.invuln = Math.max(0, player.invuln - dt);

  const phase = getDayPhase(state.world.timeOfDay);
  player.nearFire = false;
  for (const s of state.structures) {
    if (s.kind === 'campfire' && s.fuel > 0 && Math.hypot(player.x - s.x, player.y - s.y) < 185) {
      player.nearFire = true;
      break;
    }
  }
  const hasTorch = hasTorchActive(player);
  const hungerDrain = (sprinting ? 1.55 : 0.72) + (phase.isNight ? 0.18 : 0);
  player.hunger = Math.max(0, player.hunger - hungerDrain * dt);
  if (player.hunger <= 0) {
    player.health = Math.max(0, player.health - 3.6 * dt);
    if (player.health <= 0) { player.alive = false; state.gameOverReason = 'Starvation'; }
  }
  const warmthRate = player.nearFire ? 18 : hasTorch ? 4 : (phase.isNight ? -4.8 : 6.5) - state.world.rainIntensity * 2.2;
  player.warmth = Math.max(0, Math.min(player.maxWarmth, player.warmth + warmthRate * dt));
  if (player.warmth <= 0) {
    player.health = Math.max(0, player.health - 3.2 * dt);
    if (player.health <= 0) { player.alive = false; state.gameOverReason = 'Freezing Night'; }
  } else if (player.hunger > 60 && player.warmth > 50 && player.health < player.maxHealth) {
    player.health = Math.min(player.maxHealth, player.health + 1.2 * dt);
  }

}

function isBlocked(state, x, y, r) {
  if (isPointInLake(state.world, x, y, r - 6)) return true;
  if (isPointOnCliff(state.world, x, y, r - 8)) return true;
  for (const s of state.structures) {
    if (s.kind === 'fence' || s.kind === 'shelter') {
      if (Math.hypot(x - s.x, y - s.y) < r + s.r * 0.72) return true;
    }
  }
  return false;
}

