// EMBERWILD — Crafting recipes, camp building (campfire, timber fence, lean-to) & cooking.

import { isPointInLake, isPointOnCliff } from './world.js';

export const RECIPES = [
  {
    id: 'campfire', name: 'Campfire', kind: 'build',
    cost: { wood: 3, stone: 2 },
    desc: 'Warmth, wolf ward & cooking',
  },
  {
    id: 'fence', name: 'Timber Fence', kind: 'build',
    cost: { wood: 2 },
    desc: 'Blocks lunging wolves',
  },
  {
    id: 'shelter', name: 'Wood Shelter', kind: 'build',
    cost: { wood: 5, stone: 2 },
    desc: 'Shields rain & cold wind',
  },
  {
    id: 'torch', name: 'Fire Torch', kind: 'item',
    cost: { wood: 2 },
    desc: 'Mobile light, repels wolves',
  },
  {
    id: 'axe', name: 'Stone Axe', kind: 'item',
    cost: { wood: 2, stone: 2 },
    desc: '2x chop speed & attack dmg',
  },
  {
    id: 'roast', name: 'Roast Meat', kind: 'cook',
    cost: { meat: 1, wood: 1 },
    desc: '+44 Hunger (needs Campfire)',
  },
];

export function canCraft(player, recipe) {
  if (recipe.kind === 'cook' && !player.nearFire) return false;
  for (const [k, v] of Object.entries(recipe.cost)) {
    if ((player.inv[k] || 0) < v) return false;
  }
  return true;
}

export function craftRecipe(state, recipeId) {
  const recipe = RECIPES.find(r => r.id === recipeId);
  if (!recipe || !canCraft(state.player, recipe)) return false;
  const p = state.player;
  if (recipe.kind === 'build') {
    const px = p.x + Math.cos(p.facing) * 62;
    const py = p.y + Math.sin(p.facing) * 62;
    if (isPointInLake(state.world, px, py, 20) || isPointOnCliff(state.world, px, py, 16)) {
      state.addPopup(p.x, p.y - 30, 'Cannot build here', '#ff8a80');
      return false;
    }
    spend(p, recipe.cost);
    const r = recipe.id === 'shelter' ? 32 : recipe.id === 'campfire' ? 20 : 18;
    state.structures.push({
      id: state.structures.length + 1, kind: recipe.id,
      x: px, y: py, r, angle: p.facing + Math.PI * 0.5,
      hp: recipe.id === 'shelter' ? 140 : 85, fuel: recipe.id === 'campfire' ? 100 : 0,
    });
    p.stats.built += 1;
    state.spawnParticles(px, py, '#e0a96d', 12);
    state.addPopup(px, py - 24, `Built ${recipe.name}!`, '#a5d6a7');
    state.audio.playCraft();
    return true;
  }
  spend(p, recipe.cost);
  if (recipe.id === 'torch') { p.inv.torch += 1; p.selectedSlot = 4; }
  else if (recipe.id === 'axe') { p.inv.axe += 1; p.selectedSlot = 5; }
  else if (recipe.id === 'roast') { p.inv.cooked += 1; }
  state.addPopup(p.x, p.y - 28, `Crafted ${recipe.name}!`, '#ffd54f');
  state.audio.playCraft();
  return true;
}

function spend(player, cost) {
  for (const [k, v] of Object.entries(cost)) player.inv[k] -= v;
}

export function updateStructures(state, dt) {
  for (const s of state.structures) {
    if (s.kind === 'campfire' && s.fuel > 0) {
      s.fuel = Math.max(0, s.fuel - 0.85 * dt);
      if (Math.random() < dt * 7) {
        state.embers.push({
          x: s.x + (Math.random() - 0.5) * 14,
          y: s.y - 4, vx: (Math.random() - 0.5) * 18, vy: -28 - Math.random() * 28,
          life: 0.7 + Math.random() * 0.6, maxLife: 1.3,
        });
      }
    }
  }
}

export function refuelNearestCampfire(state) {
  const p = state.player;
  if (p.inv.wood < 1) return false;
  for (const s of state.structures) {
    if (s.kind === 'campfire' && Math.hypot(p.x - s.x, p.y - s.y) < 85 && s.fuel < 95) {
      p.inv.wood -= 1;
      s.fuel = Math.min(100, s.fuel + 45);
      state.addPopup(s.x, s.y - 24, '+Fuel Campfire', '#ffab40');
      state.audio.playCraft();
      return true;
    }
  }
  return false;
}

