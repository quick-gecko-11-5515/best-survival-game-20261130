// creatures.js — Timber wolves (day/night pack AI, lunge telegraph, torch/campfire fear), rabbits, stags, and threat tracker

import { CAMP_ORIGIN, isBlockedTerrain, isNightTime } from './world.js';
import { addFloatingText, spawnDrop, spawnParticles } from './gather.js';
import { damagePlayer, isHoldingAxe, isHoldingLitTorch } from './player.js';

export function createInitialCreatures(world) {
  const rng = world.rng;
  const creatures = [];

  // Starting timber wolves near outer forest perimeter
  const wolfSpots = [
    { x: CAMP_ORIGIN.x + 390, y: CAMP_ORIGIN.y - 120 },
    { x: CAMP_ORIGIN.x - 420, y: CAMP_ORIGIN.y - 260 },
    { x: CAMP_ORIGIN.x + 480, y: CAMP_ORIGIN.y + 340 },
    { x: CAMP_ORIGIN.x - 360, y: CAMP_ORIGIN.y + 380 },
  ];
  for (const pt of wolfSpots) {
    creatures.push(makeCreature('wolf', pt.x, pt.y, rng));
  }

  // Meadow rabbits
  for (let i = 0; i < 8; i++) {
    const x = 320 + rng() * (world.width - 640);
    const y = 320 + rng() * (world.height - 640);
    if (!isBlockedTerrain(world, x, y, 16)) {
      creatures.push(makeCreature('rabbit', x, y, rng));
    }
  }

  // Grazing antlered stags near meadow & lake shore
  const stagSpots = [
    { x: CAMP_ORIGIN.x - 210, y: CAMP_ORIGIN.y - 160 },
    { x: CAMP_ORIGIN.x + 310, y: CAMP_ORIGIN.y + 230 },
    { x: 1080, y: 1220 },
  ];
  for (const pt of stagSpots) {
    if (!isBlockedTerrain(world, pt.x, pt.y, 20)) {
      creatures.push(makeCreature('stag', pt.x, pt.y, rng));
    }
  }

  return creatures;
}

export function makeCreature(kind, x, y, rng) {
  if (kind === 'wolf') {
    return {
      kind: 'wolf',
      x,
      y,
      vx: 0,
      vy: 0,
      radius: 17,
      hp: 52,
      maxHp: 52,
      facing: rng() * Math.PI * 2,
      stride: rng() * 6,
      aiState: 'prowl',
      stateTimer: 1.5 + rng() * 2,
      attackCooldown: 0,
      telegraph: 0,
      hurtFlash: 0,
      wanderAngle: rng() * Math.PI * 2,
    };
  }
  if (kind === 'stag') {
    return {
      kind: 'stag',
      x,
      y,
      vx: 0,
      vy: 0,
      radius: 19,
      hp: 40,
      maxHp: 40,
      facing: rng() * Math.PI * 2,
      stride: rng() * 6,
      aiState: 'graze',
      stateTimer: 2 + rng() * 3,
      hurtFlash: 0,
      wanderAngle: rng() * Math.PI * 2,
    };
  }
  return {
    kind: 'rabbit',
    x,
    y,
    vx: 0,
    vy: 0,
    radius: 10,
    hp: 16,
    maxHp: 16,
    facing: rng() * Math.PI * 2,
    stride: rng() * 6,
    aiState: 'hop',
    stateTimer: 1 + rng() * 2,
    hurtFlash: 0,
    wanderAngle: rng() * Math.PI * 2,
  };
}

export function attemptCombatSwing(player, creatures, drops, particles, floatingTexts, audio) {
  const reach = isHoldingAxe(player) ? 86 : 68;
  const dmg = isHoldingAxe(player) ? 28 : 14;
  const strikeX = player.x + Math.cos(player.facing) * 44;
  const strikeY = player.y + Math.sin(player.facing) * 44;

  let hitAny = false;
  for (let i = creatures.length - 1; i >= 0; i--) {
    const c = creatures[i];
    const d = Math.hypot(c.x - strikeX, c.y - strikeY);
    if (d < c.radius + 36 && Math.hypot(c.x - player.x, c.y - player.y) < reach + c.radius) {
      c.hp -= dmg;
      c.hurtFlash = 1;
      const pushAngle = Math.atan2(c.y - player.y, c.x - player.x);
      c.x += Math.cos(pushAngle) * 20;
      c.y += Math.sin(pushAngle) * 20;
      if (c.kind === 'wolf') {
        c.aiState = 'flee';
        c.stateTimer = 0.85;
      }
      spawnParticles(particles, c.x, c.y - 6, '#e0584d', 8, 120, 3.5);
      addFloatingText(floatingTexts, c.x, c.y - 24, `-${dmg}`, '#ffd27d');
      if (audio) audio.playHit();
      hitAny = true;

      if (c.hp <= 0) {
        if (c.kind === 'wolf') {
          player.wolvesDefeated += 1;
          spawnDrop(drops, 'rawMeat', c.x, c.y, 1, pushAngle);
          addFloatingText(floatingTexts, c.x, c.y - 34, 'WOLF SLAIN!', '#ffe082');
        } else if (c.kind === 'stag') {
          spawnDrop(drops, 'rawMeat', c.x - 8, c.y, 2, pushAngle);
        } else {
          spawnDrop(drops, 'rawMeat', c.x, c.y, 1, pushAngle);
        }
        creatures.splice(i, 1);
      }
    }
  }
  return hitAny;
}

export function updateCreatures(creatures, player, world, structures, particles, floatingTexts, dt, audio) {
  const night = isNightTime(world.timeOfDay);
  const torchLit = isHoldingLitTorch(player);

  // Maintain healthy wilderness population (extra wolves prowl at night)
  const desiredWolves = night ? 5 : 2;
  const currentWolves = creatures.filter((c) => c.kind === 'wolf').length;
  if (currentWolves < desiredWolves && Math.random() < dt * 0.25) {
    const angle = world.rng() * Math.PI * 2;
    const dist = 560 + world.rng() * 240;
    const sx = Math.max(100, Math.min(world.width - 100, player.x + Math.cos(angle) * dist));
    const sy = Math.max(100, Math.min(world.height - 100, player.y + Math.sin(angle) * dist));
    if (!isBlockedTerrain(world, sx, sy, 20)) {
      creatures.push(makeCreature('wolf', sx, sy, world.rng));
      if (night && audio) audio.playWolfGrowl();
    }
  }

  for (const c of creatures) {
    c.hurtFlash = Math.max(0, c.hurtFlash - dt * 3.5);
    c.stateTimer -= dt;
    if (c.attackCooldown > 0) c.attackCooldown -= dt;

    if (c.kind === 'wolf') {
      updateWolf(c, player, world, structures, night, torchLit, particles, floatingTexts, dt, audio);
    } else if (c.kind === 'rabbit') {
      updatePrey(c, player, world, dt, 155, 72, 200);
    } else if (c.kind === 'stag') {
      updatePrey(c, player, world, dt, 185, 58, 250);
    }
  }
}

function updateWolf(wolf, player, world, structures, night, torchLit, particles, floatingTexts, dt, audio) {
  const dx = player.x - wolf.x;
  const dy = player.y - wolf.y;
  const distToPlayer = Math.hypot(dx, dy);
  const aggroRange = night ? 620 : 340;

  // Check nearest burning campfire fear radius
  let repelX = 0;
  let repelY = 0;
  let repelled = false;

  for (const st of structures) {
    if (st.type === 'campfire' && st.fuel > 10) {
      const fd = Math.hypot(wolf.x - st.x, wolf.y - st.y);
      if (fd < 145) {
        repelX += (wolf.x - st.x) / Math.max(1, fd);
        repelY += (wolf.y - st.y) / Math.max(1, fd);
        repelled = true;
      }
    }
  }

  // Torchlight frightens wolves at close quarters
  if (torchLit && distToPlayer < 165) {
    repelX += (wolf.x - player.x) / Math.max(1, distToPlayer);
    repelY += (wolf.y - player.y) / Math.max(1, distToPlayer);
    repelled = true;
  }

  let speed = 82;
  let moveX = 0;
  let moveY = 0;

  if (repelled || wolf.aiState === 'flee') {
    wolf.aiState = 'flee';
    wolf.telegraph = 0;
    speed = 158;
    const len = Math.hypot(repelX, repelY);
    if (len > 0.05) {
      moveX = repelX / len;
      moveY = repelY / len;
    } else {
      moveX = -dx / Math.max(1, distToPlayer);
      moveY = -dy / Math.max(1, distToPlayer);
    }
    if (wolf.stateTimer <= 0 && !repelled) {
      wolf.aiState = 'prowl';
      wolf.stateTimer = 1.4;
    }
  } else if (distToPlayer < aggroRange && player.alive) {
    if (distToPlayer < 120 && wolf.attackCooldown <= 0) {
      wolf.aiState = 'lunge';
      wolf.telegraph = Math.min(1, wolf.telegraph + dt * 2.4);
      speed = wolf.telegraph > 0.55 ? 245 : 75;
      moveX = dx / Math.max(1, distToPlayer);
      moveY = dy / Math.max(1, distToPlayer);

      if (distToPlayer < wolf.radius + player.radius + 10 && wolf.telegraph > 0.5) {
        damagePlayer(player, night ? 16 : 12, 'Wolf pack bite!', (x, y, t, col) => addFloatingText(floatingTexts, x, y, t, col), audio);
        spawnParticles(particles, player.x, player.y, '#e84c45', 9, 130, 3.8);
        wolf.attackCooldown = 1.55;
        wolf.telegraph = 0;
        wolf.aiState = 'stalk';
      }
    } else {
      wolf.aiState = 'stalk';
      wolf.telegraph = Math.max(0, wolf.telegraph - dt * 2);
      speed = night ? 152 : 128;
      moveX = dx / Math.max(1, distToPlayer);
      moveY = dy / Math.max(1, distToPlayer);
    }
  } else {
    wolf.aiState = 'prowl';
    wolf.telegraph = 0;
    if (wolf.stateTimer <= 0) {
      wolf.wanderAngle += (world.rng() - 0.5) * 1.8;
      wolf.stateTimer = 2 + world.rng() * 2.5;
    }
    moveX = Math.cos(wolf.wanderAngle);
    moveY = Math.sin(wolf.wanderAngle);
  }

  const nextX = wolf.x + moveX * speed * dt;
  const nextY = wolf.y + moveY * speed * dt;

  // Palisade wall collision — wolves gnaw at walls blocking them
  let blockedByWall = false;
  for (const st of structures) {
    if (st.type === 'palisade' && Math.hypot(nextX - st.x, nextY - st.y) < wolf.radius + 24) {
      blockedByWall = true;
      if (wolf.attackCooldown <= 0 && (wolf.aiState === 'stalk' || wolf.aiState === 'lunge')) {
        st.hp -= 8;
        wolf.attackCooldown = 1.2;
        spawnParticles(particles, st.x, st.y, '#c49257', 6, 85, 3.5);
        if (audio) audio.playChop();
      }
      break;
    }
  }

  if (!blockedByWall && !isBlockedTerrain(world, nextX, nextY, wolf.radius)) {
    wolf.x = nextX;
    wolf.y = nextY;
  } else {
    wolf.wanderAngle += 1.4;
  }

  wolf.vx = moveX * speed;
  wolf.vy = moveY * speed;
  if (Math.hypot(moveX, moveY) > 0.1) {
    wolf.facing = Math.atan2(moveY, moveX);
    wolf.stride += dt * (speed / 16);
  }
}

function updatePrey(prey, player, world, dt, fleeSpeed, wanderSpeed, scareDist) {
  const dx = prey.x - player.x;
  const dy = prey.y - player.y;
  const dist = Math.hypot(dx, dy);

  let speed = wanderSpeed;
  let moveX = 0;
  let moveY = 0;

  if (dist < scareDist) {
    prey.aiState = 'flee';
    speed = fleeSpeed;
    moveX = dx / Math.max(1, dist);
    moveY = dy / Math.max(1, dist);
  } else {
    if (prey.stateTimer <= 0) {
      prey.aiState = prey.aiState === 'graze' ? 'wander' : 'graze';
      prey.wanderAngle = world.rng() * Math.PI * 2;
      prey.stateTimer = 1.6 + world.rng() * 2.4;
    }
    if (prey.aiState === 'wander' || prey.aiState === 'hop') {
      moveX = Math.cos(prey.wanderAngle);
      moveY = Math.sin(prey.wanderAngle);
    } else {
      speed = 0;
    }
  }

  const nextX = prey.x + moveX * speed * dt;
  const nextY = prey.y + moveY * speed * dt;
  if (!isBlockedTerrain(world, nextX, nextY, prey.radius)) {
    prey.x = nextX;
    prey.y = nextY;
  } else {
    prey.wanderAngle += Math.PI * 0.7;
  }

  if (speed > 5) {
    prey.facing = Math.atan2(moveY, moveX);
    prey.stride += dt * (speed / 14);
  }
}

export function getOffscreenThreats(creatures, camera, viewW, viewH) {
  const alerts = [];
  const cx = camera.x + viewW * 0.5;
  const cy = camera.y + viewH * 0.5;

  for (const c of creatures) {
    if (c.kind !== 'wolf') continue;
    const sx = c.x - camera.x;
    const sy = c.y - camera.y;
    const offscreen = sx < 24 || sx > viewW - 24 || sy < 24 || sy > viewH - 24;
    const dist = Math.hypot(c.x - cx, c.y - cy);
    if (offscreen && dist < 920) {
      alerts.push({
        angle: Math.atan2(c.y - cy, c.x - cx),
        dist,
        urgency: Math.max(0.25, 1 - dist / 920),
      });
    }
  }
  return alerts;
}
