// EMBERWILD — Gatherable woodland resources: pine trees, boulders, berry bushes & ground drops.

import { WORLD_W, WORLD_H, isPointInLake, isPointOnCliff } from './world.js';
import { addItem } from './player.js';

export function spawnResources(world) {
  const rng = world.rng;
  const nodes = [];
  const tryAdd = (kind, count, minD) => {
    let added = 0, tries = 0;
    while (added < count && tries++ < count * 14) {
      const x = 130 + rng() * (WORLD_W - 260);
      const y = 130 + rng() * (WORLD_H - 260);
      if (Math.hypot(x - 1420, y - 1020) < 120) continue;
      if (isPointInLake(world, x, y, 42) || isPointOnCliff(world, x, y, 36)) continue;
      let close = false;
      for (const n of nodes) {
        if (Math.hypot(x - n.x, y - n.y) < minD) { close = true; break; }
      }
      if (close) continue;
      const maxHp = kind === 'tree' ? 60 : kind === 'rock' ? 75 : 30;
      nodes.push({
        id: nodes.length + 1, kind, x, y,
        r: kind === 'tree' ? 24 : kind === 'rock' ? 22 : 18,
        hp: maxHp, maxHp, depleted: false, regrow: 0,
        shake: 0, variant: Math.floor(rng() * 3),
        scale: 0.88 + rng() * 0.32,
      });
      added++;
    }
  };
  tryAdd('tree', 95, 68);
  tryAdd('rock', 34, 90);
  tryAdd('berry', 28, 80);
  return nodes;
}

export function hitResource(state, reach = 74) {
  const p = state.player;
  const axeBonus = p.inv.axe > 0 ? 1.85 : 1;
  const aimX = p.x + Math.cos(p.facing) * 44;
  const aimY = p.y + Math.sin(p.facing) * 44;
  let best = null, bestD = reach;
  for (const n of state.nodes) {
    if (n.depleted) continue;
    const d = Math.hypot(n.x - aimX, n.y - aimY);
    if (d < bestD + n.r) { bestD = d; best = n; }
  }
  if (!best) return false;
  const dmg = best.kind === 'tree' ? 20 * axeBonus : best.kind === 'rock' ? 16 * axeBonus : 30;
  best.hp -= dmg;
  best.shake = 0.25;
  const col = best.kind === 'tree' ? '#c68b4b' : best.kind === 'rock' ? '#9aa6b2' : '#d8436b';
  state.spawnParticles(best.x, best.y - 10, col, 8);
  state.audio.playChop(best.kind);

  if (best.hp <= 0) {
    best.depleted = true;
    best.regrow = best.kind === 'berry' ? 42 : 90;
    const item = best.kind === 'tree' ? 'wood' : best.kind === 'rock' ? 'stone' : 'berry';
    const qty = best.kind === 'tree' ? 3 : best.kind === 'rock' ? 2 : 2;
    spawnDrop(state, best.x, best.y, item, qty);
    addItem(p, item, qty);
    const label = item === 'wood' ? `+${qty} Wood` : item === 'stone' ? `+${qty} Stone` : `+${qty} Berry`;
    state.addPopup(best.x, best.y - 26, label, item === 'berry' ? '#ff80ab' : '#ffe082');
    state.audio.playPickup();
  }
  return true;
}

export function spawnDrop(state, x, y, item, qty) {
  state.drops.push({ x: x + (Math.random() - 0.5) * 26, y: y + 10 + (Math.random() - 0.5) * 14, item, qty, bob: Math.random() * 6, life: 30 });
}

export function updateResources(state, dt) {
  for (const n of state.nodes) {
    if (n.shake > 0) n.shake = Math.max(0, n.shake - dt);
    if (n.depleted) {
      n.regrow -= dt;
      if (n.regrow <= 0) { n.depleted = false; n.hp = n.maxHp; }
    }
  }
  const p = state.player;
  for (let i = state.drops.length - 1; i >= 0; i--) {
    const d = state.drops[i];
    d.bob += dt * 4;
    d.life -= dt;
    if (Math.hypot(d.x - p.x, d.y - p.y) < 38) {
      addItem(p, d.item, d.qty);
      state.addPopup(d.x, d.y - 20, `+${d.qty} ${d.item[0].toUpperCase() + d.item.slice(1)}`, '#fff176');
      state.audio.playPickup();
      state.drops.splice(i, 1);
    } else if (d.life <= 0) {
      state.drops.splice(i, 1);
    }
  }
}

