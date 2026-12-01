// EMBERWILD — Woodland creatures: dire wolves (pack hunters), forest deer & rabbits.

import { WORLD_W, WORLD_H, isPointInLake, isPointOnCliff, getDayPhase } from './world.js';
import { damagePlayer, hasTorchActive } from './player.js';
import { spawnDrop } from './gather.js';

export function spawnCreatures(world) {
  const rng = world.rng;
  const list = [];
  const addKind = (kind, count) => {
    let added = 0, tries = 0;
    while (added < count && tries++ < count * 15) {
      const x = 160 + rng() * (WORLD_W - 320);
      const y = 160 + rng() * (WORLD_H - 320);
      const d = Math.hypot(x - 1420, y - 1020);
      if (kind === 'wolf' && d < 320) continue;
      if (isPointInLake(world, x, y, 36) || isPointOnCliff(world, x, y, 28)) continue;
      const maxHp = kind === 'wolf' ? 58 : kind === 'deer' ? 40 : 18;
      list.push({
        id: list.length + 1, kind, x, y, vx: 0, vy: 0,
        r: kind === 'wolf' ? 17 : kind === 'deer' ? 18 : 11,
        hp: maxHp, maxHp, facing: rng() * 6.28,
        state: 'wander', timer: 1 + rng() * 3,
        biteCd: 0, hurtFlash: 0, hop: rng() * 6,
      });
      added++;
    }
  };
  addKind('wolf', 7);
  addKind('deer', 6);
  addKind('rabbit', 9);
  return list;
}

export function hitCreature(state, reach = 74) {
  const p = state.player;
  const dmg = p.inv.axe > 0 ? 28 : 14;
  const aimX = p.x + Math.cos(p.facing) * 44;
  const aimY = p.y + Math.sin(p.facing) * 44;
  for (let i = state.creatures.length - 1; i >= 0; i--) {
    const c = state.creatures[i];
    if (Math.hypot(c.x - aimX, c.y - aimY) < reach * 0.75 + c.r) {
      c.hp -= dmg;
      c.hurtFlash = 0.25;
      const push = Math.atan2(c.y - p.y, c.x - p.x);
      c.x += Math.cos(push) * 18;
      c.y += Math.sin(push) * 18;
      state.spawnParticles(c.x, c.y, '#ef5350', 9);
      state.addPopup(c.x, c.y - 22, `-${dmg}`, '#ffab91');
      state.audio.playChop('hit');
      if (c.hp <= 0) {
        const qty = c.kind === 'rabbit' ? 1 : 2;
        spawnDrop(state, c.x, c.y, 'meat', qty);
        if (c.kind === 'wolf') p.stats.wolvesSlain += 1;
        state.addPopup(c.x, c.y - 34, `+${qty} Raw Meat`, '#ff8a65');
        state.creatures.splice(i, 1);
      }
      return true;
    }
  }
  return false;
}

export function updateCreatures(state, dt) {
  const p = state.player;
  const phase = getDayPhase(state.world.timeOfDay);
  const torchOn = hasTorchActive(p);
  const aggroRange = phase.isNight ? 520 : 280;

  for (const c of state.creatures) {
    if (c.hurtFlash > 0) c.hurtFlash = Math.max(0, c.hurtFlash - dt);
    if (c.biteCd > 0) c.biteCd = Math.max(0, c.biteCd - dt);
    c.hop += dt * (c.state === 'chase' || c.state === 'flee' ? 11 : 4.5);

    const dx = p.x - c.x, dy = p.y - c.y;
    const dist = Math.hypot(dx, dy);
    let spd = c.kind === 'wolf' ? (phase.isNight ? 150 : 122) : c.kind === 'deer' ? 128 : 112;

    if (c.kind === 'wolf') {
      const fireRepel = nearestCampfire(state, c.x, c.y);
      if (fireRepel && fireRepel.dist < 145) {
        c.state = 'flee';
        c.facing = Math.atan2(c.y - fireRepel.y, c.x - fireRepel.x);
      } else if (torchOn && dist < 135) {
        c.state = 'flee';
        c.facing = Math.atan2(c.y - p.y, c.x - p.x);
        spd *= 0.85;
      } else if (dist < aggroRange && p.alive) {
        if (c.state !== 'chase' && dist < 340) state.audio.playGrowl();
        c.state = 'chase';
        c.facing = Math.atan2(dy, dx);
        if (dist < c.r + p.r + 12 && c.biteCd <= 0) {
          c.biteCd = 1.15;
          damagePlayer(p, phase.isNight ? 18 : 13, state, 'Wolf Pack');
        }
      } else {
        wanderStep(c, dt);
        spd = 58;
      }
    } else {
      if (dist < 190) {
        c.state = 'flee';
        c.facing = Math.atan2(c.y - p.y, c.x - p.x);
      } else {
        wanderStep(c, dt);
        spd = 42;
      }
    }

    const nx = Math.max(60, Math.min(WORLD_W - 60, c.x + Math.cos(c.facing) * spd * dt));
    const ny = Math.max(60, Math.min(WORLD_H - 60, c.y + Math.sin(c.facing) * spd * dt));
    if (!creatureBlocked(state, nx, ny, c.r)) { c.x = nx; c.y = ny; }
    else c.facing += 1.2;
  }
}

function wanderStep(c, dt) {
  c.state = 'wander';
  c.timer -= dt;
  if (c.timer <= 0) {
    c.timer = 1.5 + Math.random() * 2.5;
    c.facing += (Math.random() - 0.5) * 2.4;
  }
}

function nearestCampfire(state, x, y) {
  let best = null;
  for (const s of state.structures) {
    if (s.kind !== 'campfire' || s.fuel <= 0) continue;
    const d = Math.hypot(x - s.x, y - s.y);
    if (!best || d < best.dist) best = { x: s.x, y: s.y, dist: d };
  }
  return best;
}

function creatureBlocked(state, x, y, r) {
  if (isPointInLake(state.world, x, y, r - 4)) return true;
  if (isPointOnCliff(state.world, x, y, r - 6)) return true;
  for (const s of state.structures) {
    if (s.kind === 'fence' || s.kind === 'shelter') {
      if (Math.hypot(x - s.x, y - s.y) < r + s.r * 0.8) return true;
    }
  }
  return false;
}


