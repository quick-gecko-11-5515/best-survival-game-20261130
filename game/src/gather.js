// gather.js — Forest trees, flint boulders, wildberry shrubs, ground drops, particles, and floating pickup popups

import { CAMP_ORIGIN, isPointInCliff, isPointInLake } from './world.js';
import { isHoldingAxe } from './player.js';

export function createResourceField(world) {
  const rng = world.rng;
  const nodes = [];

  const canPlace = (x, y, minDist) => {
    if (x < 95 || y < 95 || x > world.width - 95 || y > world.height - 95) return false;
    if (isPointInLake(world, x, y, 42)) return false;
    if (isPointInCliff(world, x, y, 28)) return false;
    if (Math.hypot(x - CAMP_ORIGIN.x, y - CAMP_ORIGIN.y) < 125) return false;
    for (const n of nodes) {
      if (Math.hypot(x - n.x, y - n.y) < minDist) return false;
    }
    return true;
  };

  // Guaranteed scenic resources right around the central meadow clearing for immediate gathering
  const curated = [
    { type: 'oak', x: CAMP_ORIGIN.x + 148, y: CAMP_ORIGIN.y - 62 },
    { type: 'pine', x: CAMP_ORIGIN.x + 215, y: CAMP_ORIGIN.y + 84 },
    { type: 'pine', x: CAMP_ORIGIN.x - 190, y: CAMP_ORIGIN.y - 110 },
    { type: 'oak', x: CAMP_ORIGIN.x - 140, y: CAMP_ORIGIN.y + 150 },
    { type: 'flint', x: CAMP_ORIGIN.x + 90, y: CAMP_ORIGIN.y - 165 },
    { type: 'flint', x: CAMP_ORIGIN.x - 75, y: CAMP_ORIGIN.y - 185 },
    { type: 'berry', x: CAMP_ORIGIN.x - 135, y: CAMP_ORIGIN.y + 38 },
    { type: 'berry', x: CAMP_ORIGIN.x + 175, y: CAMP_ORIGIN.y + 14 },
  ];

  for (const item of curated) {
    nodes.push(makeResourceNode(item.type, item.x, item.y, rng));
  }

  // Procedural forest trees (pines & oaks)
  for (let i = 0; i < 165; i++) {
    const x = 110 + rng() * (world.width - 220);
    const y = 110 + rng() * (world.height - 220);
    if (!canPlace(x, y, 74)) continue;
    const type = rng() > 0.44 ? 'pine' : 'oak';
    nodes.push(makeResourceNode(type, x, y, rng));
  }

  // Flint boulders near cliffs and scattered valleys
  for (let i = 0; i < 48; i++) {
    let x;
    let y;
    if (i < 22) {
      const cliff = world.cliffs[i % world.cliffs.length];
      const angle = rng() * Math.PI * 2;
      x = cliff.x + Math.cos(angle) * (cliff.rx + 42 + rng() * 68);
      y = cliff.y + Math.sin(angle) * (cliff.ry + 38 + rng() * 55);
    } else {
      x = 120 + rng() * (world.width - 240);
      y = 120 + rng() * (world.height - 240);
    }
    if (!canPlace(x, y, 60)) continue;
    nodes.push(makeResourceNode('flint', x, y, rng));
  }

  // Wildberry shrubs
  for (let i = 0; i < 42; i++) {
    const x = 120 + rng() * (world.width - 240);
    const y = 120 + rng() * (world.height - 240);
    if (!canPlace(x, y, 56)) continue;
    nodes.push(makeResourceNode('berry', x, y, rng));
  }

  return nodes;
}

export function makeResourceNode(type, x, y, rng) {
  const scale = 0.88 + rng() * 0.28;
  if (type === 'pine' || type === 'oak') {
    return {
      type,
      x,
      y,
      scale,
      hp: 4,
      maxHp: 4,
      solidRadius: 15 * scale,
      hitRadius: 34 * scale,
      wobble: 0,
      depleted: false,
      regrowTimer: 0,
      tint: rng(),
    };
  }
  if (type === 'flint') {
    return {
      type,
      x,
      y,
      scale,
      hp: 4,
      maxHp: 4,
      solidRadius: 18 * scale,
      hitRadius: 30 * scale,
      wobble: 0,
      depleted: false,
      regrowTimer: 0,
      tint: rng(),
    };
  }
  return {
    type: 'berry',
    x,
    y,
    scale,
    hp: 1,
    maxHp: 1,
    solidRadius: 0,
    hitRadius: 24 * scale,
    wobble: 0,
    depleted: false,
    regrowTimer: 0,
    berriesLeft: 3,
    tint: rng(),
  };
}

export function spawnDrop(drops, kind, x, y, amount = 1, angle = 0) {
  drops.push({
    kind,
    x,
    y,
    vx: Math.cos(angle) * 58,
    vy: Math.sin(angle) * 58,
    amount,
    age: 0,
  });
}

export function spawnParticles(particles, x, y, color, count, speed = 85, size = 3.5) {
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count + (Math.sin(i * 19.3) * 0.4);
    const spd = speed * (0.45 + ((i * 37) % 10) / 14);
    particles.push({
      x,
      y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd - 16,
      size: size * (0.7 + ((i * 13) % 7) / 10),
      color,
      life: 0.42 + ((i * 17) % 10) * 0.03,
      maxLife: 0.65,
    });
  }
}

export function addFloatingText(floatingTexts, x, y, text, color = '#fff2c2') {
  floatingTexts.push({
    x,
    y,
    text,
    color,
    life: 1.45,
    maxLife: 1.45,
  });
}

export function attemptHarvestSwing(player, resources, drops, particles, floatingTexts, audio) {
  const reach = 74;
  const strikeX = player.x + Math.cos(player.facing) * 42;
  const strikeY = player.y + Math.sin(player.facing) * 42;
  const power = isHoldingAxe(player) ? 2 : 1;

  let bestNode = null;
  let bestDist = Infinity;

  for (const node of resources) {
    if (node.depleted) continue;
    const d = Math.hypot(node.x - strikeX, node.y - strikeY);
    if (d < node.hitRadius + 28 && Math.hypot(node.x - player.x, node.y - player.y) < reach + node.hitRadius) {
      if (d < bestDist) {
        bestDist = d;
        bestNode = node;
      }
    }
  }

  if (!bestNode) return false;

  bestNode.hp -= power;
  bestNode.wobble = 1;

  if (bestNode.type === 'pine' || bestNode.type === 'oak') {
    spawnParticles(particles, bestNode.x, bestNode.y - 10, '#c48f52', 7, 105, 4);
    spawnParticles(particles, bestNode.x, bestNode.y - 22, '#4d8a3f', 5, 80, 3.5);
    if (audio) audio.playChop();
    if (bestNode.hp <= 0) {
      bestNode.depleted = true;
      bestNode.regrowTimer = 95;
      player.treesChopped += 1;
      spawnDrop(drops, 'wood', bestNode.x + 12, bestNode.y + 8, 2, player.facing + 0.5);
      spawnDrop(drops, 'wood', bestNode.x - 10, bestNode.y + 12, 1, player.facing - 0.6);
      addFloatingText(floatingTexts, bestNode.x, bestNode.y - 26, '+3 Wood', '#f7cf86');
    } else {
      addFloatingText(floatingTexts, bestNode.x, bestNode.y - 24, 'CHOP!', '#f0d8a8');
    }
    return true;
  }

  if (bestNode.type === 'flint') {
    spawnParticles(particles, bestNode.x, bestNode.y - 6, '#e8d89c', 7, 115, 3.2);
    spawnParticles(particles, bestNode.x, bestNode.y - 6, '#8f98a1', 6, 90, 4);
    if (audio) audio.playMine();
    if (bestNode.hp <= 0) {
      bestNode.depleted = true;
      bestNode.regrowTimer = 110;
      spawnDrop(drops, 'flint', bestNode.x + 10, bestNode.y + 6, 2, player.facing + 0.4);
      addFloatingText(floatingTexts, bestNode.x, bestNode.y - 24, '+2 Flint', '#cfdbe6');
    }
    return true;
  }

  if (bestNode.type === 'berry') {
    spawnParticles(particles, bestNode.x, bestNode.y - 4, '#b83c72', 7, 72, 3.4);
    bestNode.depleted = true;
    bestNode.regrowTimer = 75;
    player.inventory.berries += 2;
    addFloatingText(floatingTexts, bestNode.x, bestNode.y - 22, '+2 Berries', '#f28ae0');
    if (audio) audio.playPickup();
    return true;
  }

  return false;
}

export function updateGatherSystem(resources, drops, particles, floatingTexts, player, dt, audio) {
  for (const node of resources) {
    if (node.wobble > 0) {
      node.wobble = Math.max(0, node.wobble - dt * 4.5);
    }
    if (node.depleted && node.regrowTimer > 0) {
      node.regrowTimer -= dt;
      if (node.regrowTimer <= 0) {
        node.depleted = false;
        node.hp = node.maxHp;
      }
    }
  }

  for (let i = drops.length - 1; i >= 0; i--) {
    const drop = drops[i];
    drop.age += dt;
    drop.x += drop.vx * dt;
    drop.y += drop.vy * dt;
    drop.vx *= Math.pow(0.05, dt);
    drop.vy *= Math.pow(0.05, dt);

    const dist = Math.hypot(player.x - drop.x, player.y - drop.y);
    if (dist < 110 && drop.age > 0.22) {
      const pull = (1 - dist / 110) * 340;
      drop.x += ((player.x - drop.x) / Math.max(1, dist)) * pull * dt;
      drop.y += ((player.y - drop.y) / Math.max(1, dist)) * pull * dt;
    }

    if (dist < 28 && drop.age > 0.18) {
      if (drop.kind === 'wood') {
        player.inventory.wood += drop.amount;
        addFloatingText(floatingTexts, player.x, player.y - 28, `+${drop.amount} Wood`, '#f7cf86');
      } else if (drop.kind === 'flint') {
        player.inventory.flint += drop.amount;
        addFloatingText(floatingTexts, player.x, player.y - 28, `+${drop.amount} Flint`, '#cfdbe6');
      } else if (drop.kind === 'berries') {
        player.inventory.berries += drop.amount;
        addFloatingText(floatingTexts, player.x, player.y - 28, `+${drop.amount} Berries`, '#f28ae0');
      } else if (drop.kind === 'rawMeat') {
        player.inventory.rawMeat += drop.amount;
        addFloatingText(floatingTexts, player.x, player.y - 28, `+${drop.amount} Raw Meat`, '#ff9c8a');
      }
      if (audio) audio.playPickup();
      drops.splice(i, 1);
    }
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.pow(0.2, dt);
    p.vy += 90 * dt;
    if (p.life <= 0) particles.splice(i, 1);
  }

  for (let i = floatingTexts.length - 1; i >= 0; i--) {
    const ft = floatingTexts[i];
    ft.life -= dt;
    ft.y -= 28 * dt;
    if (ft.life <= 0) floatingTexts.splice(i, 1);
  }
}
