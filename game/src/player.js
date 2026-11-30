// player.js — Ranger movement, evade dash, survival stats (health, hunger, warmth), and hotbar inventory

import { CAMP_ORIGIN, isBlockedTerrain } from './world.js';

export const HOTBAR_SLOTS = [
  { key: 'wood', label: 'Wood', short: 'Wood' },
  { key: 'flint', label: 'Flint', short: 'Flint' },
  { key: 'berries', label: 'Berries', short: 'Berry' },
  { key: 'meat', label: 'Venison', short: 'Meat' },
  { key: 'torch', label: 'Torch', short: 'Torch' },
  { key: 'axe', label: 'Flint Axe', short: 'Axe' },
];

export function createPlayer() {
  return {
    x: CAMP_ORIGIN.x - 10,
    y: CAMP_ORIGIN.y + 18,
    vx: 0,
    vy: 0,
    radius: 16,
    speed: 195,
    facing: 0.2,
    walkCycle: 0,
    health: 100,
    maxHealth: 100,
    hunger: 88,
    maxHunger: 100,
    warmth: 92,
    maxWarmth: 100,
    alive: true,
    selectedSlot: 5, // Start with Axe slot highlighted if crafted, or slot 0
    inventory: {
      wood: 5,
      flint: 3,
      berries: 4,
      rawMeat: 1,
      cookedMeat: 1,
      torch: 1,
      axe: 1, // 1 = starter hatchet/flint axe ready, can upgrade/craft more
    },
    torchBurn: 100,
    swingTimer: 0,
    swingDuration: 0.28,
    swingCooldown: 0,
    swingAngle: 0,
    dashTimer: 0,
    dashCooldown: 0,
    dashDirX: 0,
    dashDirY: 0,
    hurtFlash: 0,
    nearCampfire: false,
    inShelter: false,
    treesChopped: 0,
    wolvesDefeated: 0,
    itemsCrafted: 0,
    statusNote: '',
    statusTimer: 0,
  };
}

export function isHoldingLitTorch(player) {
  return player.selectedSlot === 4 && player.inventory.torch > 0 && player.torchBurn > 0;
}

export function isHoldingAxe(player) {
  return player.selectedSlot === 5 && player.inventory.axe > 0;
}

export function setPlayerNotice(player, text, duration = 2.6) {
  player.statusNote = text;
  player.statusTimer = duration;
}

export function damagePlayer(player, amount, sourceLabel, addFloatingText, audio) {
  if (!player.alive) return;
  player.health = Math.max(0, player.health - amount);
  player.hurtFlash = 1;
  if (addFloatingText) {
    addFloatingText(player.x, player.y - 26, `-${Math.round(amount)} HP`, '#ff6b63');
  }
  if (audio) audio.playHurt();
  if (sourceLabel) {
    setPlayerNotice(player, sourceLabel, 2.2);
  }
  if (player.health <= 0) {
    player.alive = false;
  }
}

export function consumeFood(player, structures, addFloatingText, audio) {
  if (!player.alive) return false;
  const slotKey = HOTBAR_SLOTS[player.selectedSlot]?.key;

  // If standing near a lit campfire with raw meat, roast it first!
  if (player.nearCampfire && player.inventory.rawMeat > 0 && (slotKey === 'meat' || player.inventory.cookedMeat === 0)) {
    player.inventory.rawMeat -= 1;
    player.inventory.cookedMeat += 1;
    addFloatingText(player.x, player.y - 30, 'ROASTED VENISON!', '#ffb84d');
    setPlayerNotice(player, 'Roasted raw meat over the campfire');
    if (audio) audio.playCraft();
    return true;
  }

  if (slotKey === 'meat' && player.inventory.cookedMeat > 0) {
    player.inventory.cookedMeat -= 1;
    player.hunger = Math.min(player.maxHunger, player.hunger + 44);
    player.health = Math.min(player.maxHealth, player.health + 14);
    addFloatingText(player.x, player.y - 28, '+44 HUNGER  +14 HP', '#9bf07b');
    if (audio) audio.playEat();
    return true;
  }

  if ((slotKey === 'berries' || player.inventory.berries > 0) && player.inventory.berries > 0) {
    player.inventory.berries -= 1;
    player.hunger = Math.min(player.maxHunger, player.hunger + 14);
    player.health = Math.min(player.maxHealth, player.health + 3);
    addFloatingText(player.x, player.y - 28, '+14 HUNGER', '#e680ff');
    if (audio) audio.playEat();
    return true;
  }

  if (player.inventory.cookedMeat > 0) {
    player.inventory.cookedMeat -= 1;
    player.hunger = Math.min(player.maxHunger, player.hunger + 44);
    player.health = Math.min(player.maxHealth, player.health + 14);
    addFloatingText(player.x, player.y - 28, '+44 HUNGER  +14 HP', '#9bf07b');
    if (audio) audio.playEat();
    return true;
  }

  // Refuel nearby campfire if holding wood
  if (slotKey === 'wood' && player.inventory.wood > 0) {
    for (const st of structures) {
      if (st.type === 'campfire' && Math.hypot(st.x - player.x, st.y - player.y) < 95) {
        player.inventory.wood -= 1;
        st.fuel = Math.min(100, st.fuel + 35);
        addFloatingText(st.x, st.y - 28, '+FUEL', '#ffaa44');
        if (audio) audio.playCraft();
        return true;
      }
    }
  }

  return false;
}

export function triggerSwing(player, targetAngle, audio) {
  if (!player.alive || player.swingCooldown > 0) return false;
  player.facing = targetAngle;
  player.swingAngle = targetAngle;
  player.swingDuration = isHoldingAxe(player) ? 0.24 : 0.30;
  player.swingTimer = player.swingDuration;
  player.swingCooldown = isHoldingAxe(player) ? 0.30 : 0.42;
  if (audio) audio.playSwing();
  return true;
}

export function triggerDash(player, moveX, moveY) {
  if (!player.alive || player.dashCooldown > 0 || player.hunger < 6) return false;
  const len = Math.hypot(moveX, moveY);
  player.dashDirX = len > 0.1 ? moveX / len : Math.cos(player.facing);
  player.dashDirY = len > 0.1 ? moveY / len : Math.sin(player.facing);
  player.dashTimer = 0.16;
  player.dashCooldown = 1.15;
  player.hunger = Math.max(0, player.hunger - 2.5);
  return true;
}

export function updatePlayer(player, input, world, resources, structures, dt, camera, addFloatingText, audio) {
  if (!player.alive) return;

  player.swingTimer = Math.max(0, player.swingTimer - dt);
  player.swingCooldown = Math.max(0, player.swingCooldown - dt);
  player.dashTimer = Math.max(0, player.dashTimer - dt);
  player.dashCooldown = Math.max(0, player.dashCooldown - dt);
  player.hurtFlash = Math.max(0, player.hurtFlash - dt * 2.6);
  player.statusTimer = Math.max(0, player.statusTimer - dt);

  let moveX = 0;
  let moveY = 0;
  if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) moveY -= 1;
  if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) moveY += 1;
  if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) moveX -= 1;
  if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) moveX += 1;

  if (moveX !== 0 || moveY !== 0) {
    const len = Math.hypot(moveX, moveY);
    moveX /= len;
    moveY /= len;
  }

  // Face mouse pointer smoothly
  const worldMouseX = input.mouseX + camera.x;
  const worldMouseY = input.mouseY + camera.y;
  player.facing = Math.atan2(worldMouseY - player.y, worldMouseX - player.x);

  const activeSpeed = player.dashTimer > 0 ? 480 : player.speed * (player.hunger < 15 ? 0.8 : 1);
  const vx = player.dashTimer > 0 ? player.dashDirX * activeSpeed : moveX * activeSpeed;
  const vy = player.dashTimer > 0 ? player.dashDirY * activeSpeed : moveY * activeSpeed;

  player.vx = vx;
  player.vy = vy;

  const nextX = player.x + vx * dt;
  const nextY = player.y + vy * dt;

  if (!collidesWithSolid(nextX, player.y, player.radius, world, resources, structures)) {
    player.x = nextX;
  }
  if (!collidesWithSolid(player.x, nextY, player.radius, world, resources, structures)) {
    player.y = nextY;
  }

  if (Math.hypot(vx, vy) > 10) {
    player.walkCycle += dt * (player.dashTimer > 0 ? 18 : 10);
  }

  // Check warmth sources
  let nearFire = false;
  let inShelter = false;
  for (const st of structures) {
    const d = Math.hypot(st.x - player.x, st.y - player.y);
    if (st.type === 'campfire' && st.fuel > 0 && d < 185) {
      nearFire = true;
    }
    if (st.type === 'shelter' && d < 95) {
      inShelter = true;
    }
  }
  player.nearCampfire = nearFire;
  player.inShelter = inShelter;

  // Torch burn drain at night or when actively held
  if (isHoldingLitTorch(player)) {
    player.torchBurn -= dt * 1.1;
    if (player.torchBurn <= 0) {
      player.inventory.torch = Math.max(0, player.inventory.torch - 1);
      player.torchBurn = player.inventory.torch > 0 ? 100 : 0;
      setPlayerNotice(player, 'Pitch torch burned out!');
    }
  }

  // Hunger drain
  const hungerRate = Math.hypot(vx, vy) > 20 ? 0.72 : 0.42;
  player.hunger = Math.max(0, player.hunger - hungerRate * dt);

  // Warmth calculation
  const torchWarmth = isHoldingLitTorch(player) ? 14 : 0;
  const fireWarmth = nearFire ? 26 : 0;
  const shelterWarmth = inShelter ? 16 : 0;
  const effectiveTemp = world.ambientTemp + torchWarmth + fireWarmth + shelterWarmth;

  if (effectiveTemp >= 14) {
    player.warmth = Math.min(player.maxWarmth, player.warmth + (effectiveTemp - 10) * 0.42 * dt);
  } else {
    player.warmth = Math.max(0, player.warmth - (14 - effectiveTemp) * 0.34 * dt);
  }

  // Starvation / Freezing / Shelter Healing
  if (player.hunger <= 0) {
    player.health = Math.max(0, player.health - 2.4 * dt);
  }
  if (player.warmth <= 0) {
    player.health = Math.max(0, player.health - 2.2 * dt);
  }
  if (player.hunger > 60 && player.warmth > 45 && (nearFire || inShelter)) {
    player.health = Math.min(player.maxHealth, player.health + (inShelter ? 2.4 : 1.0) * dt);
  }

  if (player.health <= 0 && player.alive) {
    player.alive = false;
    if (addFloatingText) addFloatingText(player.x, player.y - 26, 'FALLEN IN THE WILD', '#ff5b5b');
    if (audio) audio.playHurt();
  }
}

export function collidesWithSolid(x, y, radius, world, resources, structures) {
  if (isBlockedTerrain(world, x, y, radius)) return true;

  for (const node of resources) {
    if (node.depleted) continue;
    const solidR = node.type === 'berry' ? 0 : node.solidRadius;
    if (solidR <= 0) continue;
    const dist = Math.hypot(x - node.x, y - node.y);
    if (dist < radius + solidR) return true;
  }

  for (const st of structures) {
    if (st.type === 'campfire' && Math.hypot(x - st.x, y - st.y) < radius + 16) return true;
    if (st.type === 'palisade' && Math.hypot(x - st.x, y - st.y) < radius + 18) return true;
  }

  return false;
}
