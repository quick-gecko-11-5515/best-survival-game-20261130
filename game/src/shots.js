// shots.js — Deterministic seeded screenshot staging (?shot=cover|night|craft|threat&seed=1)

import { CAMP_ORIGIN, updateWorld } from './world.js';
import { createStructure } from './craft.js';
import { makeCreature } from './creatures.js';
import { addFloatingText, spawnDrop, spawnParticles } from './gather.js';

export function getShotParams() {
  if (typeof window === 'undefined') return { shot: null, seed: 1 };
  const params = new URLSearchParams(window.location.search);
  const rawShot = params.get('shot');
  const rawSeed = Number(params.get('seed'));
  return {
    shot: rawShot ? rawShot.toLowerCase() : null,
    seed: Number.isFinite(rawSeed) && rawSeed > 0 ? Math.floor(rawSeed) : 1,
  };
}

function clearAreaResources(resources, cx, cy, radius) {
  for (let i = resources.length - 1; i >= 0; i--) {
    const node = resources[i];
    if (Math.hypot(node.x - cx, node.y - cy) < radius) {
      resources.splice(i, 1);
    }
  }
}

function findOrPlaceNode(resources, type, x, y, hp = 4, depleted = false) {
  const node = {
    type,
    x,
    y,
    scale: type === 'oak' ? 1.12 : type === 'pine' ? 1.06 : 1.0,
    hp,
    maxHp: type === 'berry' ? 1 : 4,
    solidRadius: type === 'berry' ? 0 : type === 'flint' ? 18 : 15,
    hitRadius: type === 'berry' ? 24 : 34,
    wobble: hp < 4 && !depleted ? 0.65 : 0,
    depleted,
    regrowTimer: depleted ? 80 : 0,
    berriesLeft: 3,
    tint: 0.42,
  };
  resources.push(node);
  return node;
}

function addEmberSparks(particles, x, y, count = 14) {
  for (let i = 0; i < count; i++) {
    const t = i / count;
    const angle = (i * 2.399) % (Math.PI * 2);
    const r = 6 + (i % 5) * 6;
    particles.push({
      x: x + Math.cos(angle) * r,
      y: y - 10 - t * 38,
      vx: Math.cos(angle) * 8,
      vy: -24,
      size: 2.2 + (i % 3) * 1.1,
      color: i % 2 === 0 ? '#ffab3d' : '#fff08c',
      life: 0.4 + t * 0.25,
      maxLife: 0.65,
    });
  }
}

export function applyShotPreset(state, shotName) {
  const { world, player, resources, structures, creatures, drops, particles, floatingTexts } = state;

  state.shotMode = shotName;
  state.frozen = true;
  state.craftMenuOpen = false;
  state.placingType = null;

  structures.length = 0;
  creatures.length = 0;
  drops.length = 0;
  particles.length = 0;
  floatingTexts.length = 0;

  // Keep the central clearing tidy around camp so every element reads crisply
  clearAreaResources(resources, CAMP_ORIGIN.x + 40, CAMP_ORIGIN.y, 330);

  // Scenic edge trees, flint outcrops, and berry shrubs framing the camp clearing (kept strictly off the lake!)
  findOrPlaceNode(resources, 'pine', CAMP_ORIGIN.x - 285, CAMP_ORIGIN.y - 165, 4, false);
  findOrPlaceNode(resources, 'pine', CAMP_ORIGIN.x - 195, CAMP_ORIGIN.y - 220, 4, false);
  findOrPlaceNode(resources, 'oak', CAMP_ORIGIN.x + 275, CAMP_ORIGIN.y - 205, 4, false);
  findOrPlaceNode(resources, 'pine', CAMP_ORIGIN.x + 385, CAMP_ORIGIN.y + 155, 4, false);
  findOrPlaceNode(resources, 'oak', CAMP_ORIGIN.x - 105, CAMP_ORIGIN.y + 215, 4, false);
  findOrPlaceNode(resources, 'flint', CAMP_ORIGIN.x + 125, CAMP_ORIGIN.y - 185, 3, false);
  findOrPlaceNode(resources, 'flint', CAMP_ORIGIN.x - 105, CAMP_ORIGIN.y - 195, 4, false);
  findOrPlaceNode(resources, 'berry', CAMP_ORIGIN.x - 155, CAMP_ORIGIN.y + 48, 1, false);
  findOrPlaceNode(resources, 'berry', CAMP_ORIGIN.x + 150, CAMP_ORIGIN.y + 178, 1, false);

  // Built camp core: Campfire + Timber Shelter + Palisade Wall arc
  const campfire = createStructure('campfire', CAMP_ORIGIN.x - 42, CAMP_ORIGIN.y + 8, 0);
  campfire.fuel = 94;
  campfire.lightRadius = 295;
  structures.push(campfire);

  const shelter = createStructure('shelter', CAMP_ORIGIN.x - 168, CAMP_ORIGIN.y - 84, 0);
  structures.push(shelter);

  const palisadePositions = [
    { x: CAMP_ORIGIN.x - 22, y: CAMP_ORIGIN.y - 118, angle: 0.08 },
    { x: CAMP_ORIGIN.x + 28, y: CAMP_ORIGIN.y - 115, angle: 0.14 },
    { x: CAMP_ORIGIN.x + 76, y: CAMP_ORIGIN.y - 104, angle: 0.34 },
  ];
  for (const p of palisadePositions) {
    structures.push(createStructure('palisade', p.x, p.y, p.angle));
  }

  addEmberSparks(particles, campfire.x, campfire.y, 14);

  if (shotName === 'cover' || shotName === 'day') {
    // 1-cover.jpg: Crisp sunlit afternoon — ranger chopping oak beside camp, campfire burning, palisade + shelter,
    // felled stump + logs + floating "+3 Wood", grazing stag & rabbit on lakeside shore, and a prowling timber wolf!
    world.timeOfDay = 0.27;
    world.dayCount = 2;
    world.elapsed = 14.4;
    world.weather = 'clear';
    world.rainIntensity = 0;

    // Deliberate freshly-felled stump + active oak being struck right in front of ranger
    findOrPlaceNode(resources, 'pine', CAMP_ORIGIN.x + 48, CAMP_ORIGIN.y + 104, 0, true);
    const targetOak = findOrPlaceNode(resources, 'oak', CAMP_ORIGIN.x + 162, CAMP_ORIGIN.y + 12, 2, false);
    targetOak.wobble = 0.72;

    player.x = CAMP_ORIGIN.x + 98;
    player.y = CAMP_ORIGIN.y + 22;
    player.facing = -0.14;
    player.swingAngle = -0.14;
    player.swingTimer = 0.16;
    player.swingDuration = 0.24;
    player.selectedSlot = 5; // Flint Axe
    player.health = 88;
    player.hunger = 76;
    player.warmth = 94;
    player.nearCampfire = true;
    player.statusNote = '';
    player.statusTimer = 0;
    player.inventory = {
      wood: 11,
      flint: 6,
      berries: 5,
      rawMeat: 1,
      cookedMeat: 2,
      torch: 2,
      axe: 1,
    };

    // Gathered drops on ground + woodchip burst + floating pickup readout
    spawnDrop(drops, 'wood', CAMP_ORIGIN.x + 74, CAMP_ORIGIN.y + 92, 2, 0.4);
    spawnDrop(drops, 'wood', CAMP_ORIGIN.x + 128, CAMP_ORIGIN.y + 62, 1, -0.5);
    spawnDrop(drops, 'flint', CAMP_ORIGIN.x + 96, CAMP_ORIGIN.y - 144, 1, 0.2);
    spawnParticles(particles, targetOak.x - 14, targetOak.y - 8, '#d49a56', 11, 95, 4.2);
    spawnParticles(particles, targetOak.x - 6, targetOak.y - 24, '#569c42', 8, 72, 3.8);
    addFloatingText(floatingTexts, targetOak.x + 6, targetOak.y - 54, '+3 Wood', '#ffe08a');
    addFloatingText(floatingTexts, CAMP_ORIGIN.x + 48, CAMP_ORIGIN.y + 68, 'GATHERED!', '#b7f58c');

    // Distinct creatures in clear unobstructed view: Timber wolf stalking from eastern clearing, stag on shore, rabbit
    const wolf1 = makeCreature('wolf', CAMP_ORIGIN.x + 296, CAMP_ORIGIN.y - 48, world.rng);
    wolf1.facing = Math.PI - 0.18;
    wolf1.aiState = 'stalk';
    wolf1.telegraph = 0.35;
    creatures.push(wolf1);

    const wolfOffscreen = makeCreature('wolf', CAMP_ORIGIN.x + 760, CAMP_ORIGIN.y + 185, world.rng);
    wolfOffscreen.aiState = 'stalk';
    creatures.push(wolfOffscreen);

    const stag = makeCreature('stag', CAMP_ORIGIN.x - 240, CAMP_ORIGIN.y - 16, world.rng);
    stag.facing = 0.25;
    stag.aiState = 'graze';
    creatures.push(stag);

    const rabbit = makeCreature('rabbit', CAMP_ORIGIN.x - 95, CAMP_ORIGIN.y + 148, world.rng);
    rabbit.facing = -0.4;
    creatures.push(rabbit);
  } else if (shotName === 'night') {
    // 2-night.jpg: Starlit deep night — blazing campfire + ranger holding lit Pitch Torch,
    // 2 timber wolves with glowing amber/red eyes prowling right at the illuminated ring, palisade & shelter glowing warm!
    world.timeOfDay = 0.84;
    world.dayCount = 2;
    world.elapsed = 26.8;
    world.weather = 'clear';
    world.rainIntensity = 0;

    findOrPlaceNode(resources, 'oak', CAMP_ORIGIN.x + 305, CAMP_ORIGIN.y + 150, 4, false);
    findOrPlaceNode(resources, 'pine', CAMP_ORIGIN.x + 56, CAMP_ORIGIN.y + 116, 0, true);

    player.x = CAMP_ORIGIN.x + 36;
    player.y = CAMP_ORIGIN.y + 18;
    player.facing = -0.18;
    player.selectedSlot = 4; // Lit Pitch Torch!
    player.torchBurn = 84;
    player.health = 82;
    player.hunger = 64;
    player.warmth = 78;
    player.nearCampfire = true;
    player.statusNote = 'Nightfall — Torchlight holds wolves at bay';
    player.statusTimer = 3;
    player.inventory = {
      wood: 8,
      flint: 5,
      berries: 4,
      rawMeat: 2,
      cookedMeat: 2,
      torch: 2,
      axe: 1,
    };

    spawnDrop(drops, 'wood', CAMP_ORIGIN.x + 86, CAMP_ORIGIN.y + 96, 2, 0.3);
    addEmberSparks(particles, player.x + 20, player.y - 10, 8);
    addFloatingText(floatingTexts, campfire.x, campfire.y - 40, 'WARMTH +FIRE', '#ffb85c');

    // Two night-pack wolves cleanly framed on the illuminated edge of the firelight ring
    const wolfA = makeCreature('wolf', CAMP_ORIGIN.x + 205, CAMP_ORIGIN.y - 54, world.rng);
    wolfA.facing = Math.PI - 0.3;
    wolfA.aiState = 'lunge';
    wolfA.telegraph = 0.72;
    creatures.push(wolfA);

    const wolfB = makeCreature('wolf', CAMP_ORIGIN.x + 215, CAMP_ORIGIN.y + 92, world.rng);
    wolfB.facing = Math.PI + 0.42;
    wolfB.aiState = 'stalk';
    wolfB.telegraph = 0.45;
    creatures.push(wolfB);

    const wolfFar = makeCreature('wolf', CAMP_ORIGIN.x - 740, CAMP_ORIGIN.y - 120, world.rng);
    wolfFar.aiState = 'stalk';
    creatures.push(wolfFar);
  } else if (shotName === 'craft') {
    // 3-craft.jpg: Golden dusk — Craft & Build panel open showing recipes (Campfire, Palisade, Shelter, Torch, Axe, Roast),
    // placement preview ghost of a new Palisade segment, abundant gathered resources & active camp, wolf prowling at edge!
    world.timeOfDay = 0.62; // Warm amber dusk
    world.dayCount = 3;
    world.elapsed = 19.2;
    world.weather = 'clear';
    world.rainIntensity = 0;

    findOrPlaceNode(resources, 'oak', CAMP_ORIGIN.x + 215, CAMP_ORIGIN.y + 115, 4, false);
    findOrPlaceNode(resources, 'pine', CAMP_ORIGIN.x - 68, CAMP_ORIGIN.y + 124, 0, true);

    player.x = CAMP_ORIGIN.x + 22;
    player.y = CAMP_ORIGIN.y + 24;
    player.facing = -0.7;
    player.selectedSlot = 0; // Wood
    player.health = 94;
    player.hunger = 68;
    player.warmth = 86;
    player.nearCampfire = true;
    player.statusNote = 'Dusk — Build Palisades & Craft Tools before nightfall';
    player.statusTimer = 3.5;
    player.inventory = {
      wood: 14,
      flint: 8,
      berries: 6,
      rawMeat: 2,
      cookedMeat: 1,
      torch: 2,
      axe: 1,
    };

    state.craftMenuOpen = true;
    state.placingType = 'palisade';
    state.input.mouseX = 762;
    state.input.mouseY = 278;

    spawnDrop(drops, 'wood', CAMP_ORIGIN.x - 42, CAMP_ORIGIN.y + 104, 2, 0.2);
    spawnDrop(drops, 'flint', CAMP_ORIGIN.x + 88, CAMP_ORIGIN.y - 135, 2, -0.4);
    addFloatingText(floatingTexts, CAMP_ORIGIN.x + 28, CAMP_ORIGIN.y - 142, 'BUILT PALISADE!', '#ffe28a');

    const wolf = makeCreature('wolf', CAMP_ORIGIN.x - 295, CAMP_ORIGIN.y - 44, world.rng);
    wolf.facing = 0.16;
    wolf.aiState = 'stalk';
    wolf.telegraph = 0.35;
    creatures.push(wolf);

    const stag = makeCreature('stag', CAMP_ORIGIN.x - 180, CAMP_ORIGIN.y + 175, world.rng);
    stag.facing = 0.3;
    creatures.push(stag);
  } else if (shotName === 'threat') {
    // 4-threat.jpg: Rainstorm nightfall — Timber wolf pack lunging in open clearing,
    // ranger injured fighting back with Flint Axe, rain streaks & puddles, camp glowing behind!
    world.timeOfDay = 0.72; // Stormy dusk-night transition
    world.dayCount = 3;
    world.elapsed = 31.5;
    world.weather = 'rain';
    world.rainIntensity = 0.95;

    findOrPlaceNode(resources, 'oak', CAMP_ORIGIN.x + 315, CAMP_ORIGIN.y + 150, 4, false);
    findOrPlaceNode(resources, 'pine', CAMP_ORIGIN.x + 44, CAMP_ORIGIN.y + 128, 0, true);

    player.x = CAMP_ORIGIN.x + 102;
    player.y = CAMP_ORIGIN.y + 14;
    player.facing = 0.08;
    player.swingAngle = 0.08;
    player.swingTimer = 0.18;
    player.swingDuration = 0.24;
    player.selectedSlot = 5; // Flint Axe fighting back
    player.health = 46;
    player.hunger = 42;
    player.warmth = 51;
    player.hurtFlash = 0.62;
    player.nearCampfire = true;
    player.statusNote = 'WOLF PACK ATTACK — Retreat to Campfire or Torch!';
    player.statusTimer = 3.5;
    player.inventory = {
      wood: 7,
      flint: 4,
      berries: 3,
      rawMeat: 1,
      cookedMeat: 1,
      torch: 1,
      axe: 1,
    };

    spawnDrop(drops, 'wood', CAMP_ORIGIN.x + 56, CAMP_ORIGIN.y + 106, 2, 0.4);
    spawnDrop(drops, 'rawMeat', CAMP_ORIGIN.x + 152, CAMP_ORIGIN.y + 84, 1, 0.8);

    // Lunging lead wolf cleanly visible in open clearing + second wolf flanking south-east + offscreen pack warning
    const wolfLead = makeCreature('wolf', CAMP_ORIGIN.x + 194, CAMP_ORIGIN.y - 4, world.rng);
    wolfLead.facing = Math.PI + 0.16;
    wolfLead.aiState = 'lunge';
    wolfLead.telegraph = 0.92;
    wolfLead.hp = 24;
    wolfLead.hurtFlash = 0.65;
    creatures.push(wolfLead);

    const wolfFlank = makeCreature('wolf', CAMP_ORIGIN.x + 240, CAMP_ORIGIN.y + 102, world.rng);
    wolfFlank.facing = Math.PI + 0.56;
    wolfFlank.aiState = 'stalk';
    wolfFlank.telegraph = 0.55;
    creatures.push(wolfFlank);

    const wolfEdge = makeCreature('wolf', CAMP_ORIGIN.x + 760, CAMP_ORIGIN.y - 260, world.rng);
    wolfEdge.aiState = 'stalk';
    creatures.push(wolfEdge);

    spawnParticles(particles, player.x + 38, player.y + 2, '#f2574d', 11, 125, 4.2);
    spawnParticles(particles, wolfLead.x - 16, wolfLead.y - 4, '#ffd77a', 8, 100, 3.6);
    addFloatingText(floatingTexts, player.x, player.y - 40, '-16 HP', '#ff635c');
    addFloatingText(floatingTexts, wolfLead.x, wolfLead.y - 38, '-28', '#ffe082');
  }

  updateWorld(world, 0, true);

  // Center camera smoothly on camp + action so all structures, character, resources, and threats frame together
  const focusX = shotName === 'craft' ? CAMP_ORIGIN.x + 55 : CAMP_ORIGIN.x + 20;
  const focusY = CAMP_ORIGIN.y - 8;
  state.camera.x = Math.max(0, Math.min(world.width - 1280, focusX - 640));
  state.camera.y = Math.max(0, Math.min(world.height - 720, focusY - 360));
}
