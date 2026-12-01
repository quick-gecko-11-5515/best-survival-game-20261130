// EMBERWILD — Deterministic screenshot staging (?shot=cover|night|craft|threat&seed=1).

export function parseShotParams() {
  if (typeof window === 'undefined') return { shot: null, seed: 1 };
  const q = new URLSearchParams(window.location.search);
  const shot = q.get('shot');
  const seed = Math.max(1, parseInt(q.get('seed') || '1', 10) || 1);
  return { shot, seed };
}

export function applyShotPreset(state, shot) {
  if (!shot) return;
  const p = state.player;
  const w = state.world;
  state.showTitle = false;
  state.craftOpen = false;
  w.day = 2;
  w.weather = 'clear';
  w.rainIntensity = 0;

  // Clear random nodes inside the camp clearing so staging is crisp.
  state.nodes = state.nodes.filter(n => Math.hypot(n.x - 1440, n.y - 1020) > 290);
  state.creatures = state.creatures.filter(c => Math.hypot(c.x - 1440, c.y - 1020) > 420);

  // Place deterministic camp resources: trees, stumps, rock, berry bush.
  state.nodes.push(
    { id: 901, kind: 'tree', x: 1495, y: 992, r: 24, hp: 22, maxHp: 60, depleted: false, regrow: 0, shake: 0.18, variant: 0, scale: 1.12 },
    { id: 902, kind: 'tree', x: 1555, y: 915, r: 24, hp: 60, maxHp: 60, depleted: false, regrow: 0, shake: 0, variant: 1, scale: 1.05 },
    { id: 903, kind: 'tree', x: 1425, y: 1155, r: 24, hp: 0, maxHp: 60, depleted: true, regrow: 60, shake: 0, variant: 2, scale: 1.0 },
    { id: 904, kind: 'rock', x: 1555, y: 1135, r: 22, hp: 45, maxHp: 75, depleted: false, regrow: 0, shake: 0, variant: 1, scale: 1.05 },
    { id: 905, kind: 'berry', x: 1385, y: 900, r: 18, hp: 30, maxHp: 30, depleted: false, regrow: 0, shake: 0, variant: 0, scale: 1.05 },
    { id: 906, kind: 'tree', x: 1710, y: 905, r: 24, hp: 60, maxHp: 60, depleted: false, regrow: 0, shake: 0, variant: 0, scale: 1.15 }
  );

  // Build camp structures on dry ground beside the lake shore.
  state.structures = [
    { id: 1, kind: 'campfire', x: 1335, y: 1045, r: 20, angle: 0, hp: 90, fuel: 92 },
    { id: 2, kind: 'shelter', x: 1280, y: 950, r: 32, angle: 0.12, hp: 140, fuel: 0 },
    { id: 3, kind: 'fence', x: 1245, y: 1018, r: 18, angle: 1.48, hp: 85, fuel: 0 },
    { id: 4, kind: 'fence', x: 1265, y: 1085, r: 18, angle: 0.65, hp: 85, fuel: 0 },
    { id: 5, kind: 'fence', x: 1325, y: 1118, r: 18, angle: 0.1, hp: 85, fuel: 0 },
    { id: 6, kind: 'fence', x: 1384, y: 1114, r: 18, angle: -0.18, hp: 85, fuel: 0 },
  ];

  p.inv = { wood: 9, stone: 5, berry: 6, meat: 2, cooked: 2, torch: 2, axe: 1 };
  p.x = 1442; p.y = 1008; p.facing = -0.25; p.nearFire = true;
  state.drops = [
    { x: 1455, y: 1142, item: 'wood', qty: 2, bob: 1.2, life: 30 },
    { x: 1528, y: 1118, item: 'stone', qty: 1, bob: 2.5, life: 30 },
  ];
  state.embers = [];
  for (let i = 0; i < 16; i++) {
    state.embers.push({
      x: 1335 + Math.sin(i * 1.9) * 14,
      y: 1036 - i * 3.8, vx: 0, vy: -20,
      life: 0.4 + (i % 5) * 0.16, maxLife: 1.2,
    });
  }

  if (shot === 'cover' || shot === 'day') {
    w.timeOfDay = 0.44; w.ambientTemp = 21;
    p.health = 92; p.hunger = 78; p.warmth = 96; p.selectedSlot = 5;
    p.swingTimer = 0.14; p.swingAngle = -0.22;
    state.creatures.push(
      { id: 801, kind: 'wolf', x: 1715, y: 1055, vx: 0, vy: 0, r: 17, hp: 58, maxHp: 58, facing: Math.PI - 0.18, state: 'chase', timer: 2, biteCd: 0, hurtFlash: 0, hop: 1.1 },
      { id: 802, kind: 'deer', x: 1175, y: 955, vx: 0, vy: 0, r: 18, hp: 40, maxHp: 40, facing: 0.4, state: 'wander', timer: 2, biteCd: 0, hurtFlash: 0, hop: 0.5 },
      { id: 803, kind: 'rabbit', x: 1360, y: 865, vx: 0, vy: 0, r: 11, hp: 18, maxHp: 18, facing: 2.1, state: 'wander', timer: 2, biteCd: 0, hurtFlash: 0, hop: 2.0 }
    );
    state.spawnParticles(1492, 986, '#d99b52', 11);
    state.addPopup(1495, 940, '+3 Wood', '#ffe082');
    state.camera.x = 1445; state.camera.y = 1025;
  } else if (shot === 'night') {
    w.timeOfDay = 0.94; w.ambientTemp = 2;
    p.x = 1396; p.y = 1035; p.facing = 0.12; p.selectedSlot = 4;
    p.health = 84; p.hunger = 66; p.warmth = 88;
    state.creatures.push(
      { id: 811, kind: 'wolf', x: 1620, y: 978, vx: 0, vy: 0, r: 17, hp: 58, maxHp: 58, facing: 2.85, state: 'chase', timer: 2, biteCd: 0, hurtFlash: 0, hop: 0.7 },
      { id: 812, kind: 'wolf', x: 1590, y: 1118, vx: 0, vy: 0, r: 17, hp: 58, maxHp: 58, facing: -2.65, state: 'chase', timer: 2, biteCd: 0, hurtFlash: 0, hop: 2.3 }
    );
    state.addPopup(1335, 995, 'Warm Campfire', '#ffab40');
    state.camera.x = 1435; state.camera.y = 1030;
  }

  if (shot === 'craft') {
    w.timeOfDay = 0.72; w.ambientTemp = 13;
    p.x = 1390; p.y = 1020; p.facing = -0.5; p.selectedSlot = 0;
    p.health = 88; p.hunger = 74; p.warmth = 84;
    p.inv = { wood: 11, stone: 6, berry: 5, meat: 3, cooked: 1, torch: 1, axe: 1 };
    state.craftOpen = true;
    state.creatures.push(
      { id: 821, kind: 'wolf', x: 1140, y: 895, vx: 0, vy: 0, r: 17, hp: 58, maxHp: 58, facing: 0.45, state: 'chase', timer: 2, biteCd: 0, hurtFlash: 0, hop: 1.5 },
      { id: 822, kind: 'deer', x: 1155, y: 970, vx: 0, vy: 0, r: 18, hp: 40, maxHp: 40, facing: -0.2, state: 'wander', timer: 2, biteCd: 0, hurtFlash: 0, hop: 0.2 }
    );
    state.addPopup(1335, 995, 'Built Campfire!', '#a5d6a7');
    state.camera.x = 1495; state.camera.y = 1025;
  } else if (shot === 'threat') {
    w.timeOfDay = 0.77; w.ambientTemp = 6;
    w.weather = 'rain'; w.rainIntensity = 0.95;
    p.x = 1435; p.y = 1028; p.facing = 0.05; p.selectedSlot = 5;
    p.health = 46; p.hunger = 34; p.warmth = 42;
    p.hurtFlash = 0.36; p.swingTimer = 0.16; p.swingAngle = 0.08;
    state.creatures.push(
      { id: 831, kind: 'wolf', x: 1525, y: 1022, vx: 0, vy: 0, r: 17, hp: 32, maxHp: 58, facing: Math.PI, state: 'chase', timer: 2, biteCd: 0.4, hurtFlash: 0.2, hop: 1.8 },
      { id: 832, kind: 'wolf', x: 1650, y: 1092, vx: 0, vy: 0, r: 17, hp: 58, maxHp: 58, facing: Math.PI + 0.35, state: 'chase', timer: 2, biteCd: 0, hurtFlash: 0, hop: 0.4 }
    );
    state.spawnParticles(1485, 1024, '#ff5252', 12);
    state.addPopup(1418, 976, '-18 HP!', '#ff5252');
    state.addPopup(1545, 966, '-28 DMG', '#ffd180');
    state.camera.x = 1445; state.camera.y = 1030;
  }
  state.shotFrozen = true;


}
