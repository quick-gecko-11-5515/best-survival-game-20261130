// world.js — Procedural wilderness terrain, lake, cliffs, day-night clock, temperature, and rain weather

export const WORLD_WIDTH = 2400;
export const WORLD_HEIGHT = 1800;
export const CAMP_ORIGIN = { x: 1200, y: 920 };
export const DAY_DURATION_SECONDS = 120;

export function createRng(seed = 1) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createWorld(seed = 1) {
  const rng = createRng(seed);

  const lake = {
    x: 820,
    y: 1050,
    rx: 215,
    ry: 145,
    lilies: [],
  };

  for (let i = 0; i < 14; i++) {
    const angle = rng() * Math.PI * 2;
    const dist = 0.25 + rng() * 0.52;
    lake.lilies.push({
      x: lake.x + Math.cos(angle) * lake.rx * dist,
      y: lake.y + Math.sin(angle) * lake.ry * dist,
      r: 7 + rng() * 6,
      notch: rng() * Math.PI * 2,
      flower: rng() > 0.62,
    });
  }

  const cliffs = [
    { x: 1210, y: 500, rx: 195, ry: 82, shade: '#4c5258' },
    { x: 1465, y: 545, rx: 145, ry: 72, shade: '#434a50' },
    { x: 1690, y: 690, rx: 118, ry: 78, shade: '#495057' },
    { x: 640, y: 640, rx: 130, ry: 70, shade: '#4a5157' },
  ];

  const grassBlades = [];
  for (let i = 0; i < 360; i++) {
    const x = 60 + rng() * (WORLD_WIDTH - 120);
    const y = 60 + rng() * (WORLD_HEIGHT - 120);
    if (pointInEllipse(x, y, lake.x, lake.y, lake.rx + 28, lake.ry + 28)) continue;
    if (cliffs.some((c) => pointInEllipse(x, y, c.x, c.y, c.rx + 12, c.ry + 12))) continue;
    grassBlades.push({
      x,
      y,
      h: 7 + rng() * 8,
      tone: rng() > 0.5 ? '#3b6b33' : '#4d7f3e',
      phase: rng() * Math.PI * 2,
    });
  }

  const wildflowers = [];
  const petalPalette = ['#f2d265', '#e9eef5', '#e78769', '#a6c4e8'];
  for (let i = 0; i < 120; i++) {
    const x = 80 + rng() * (WORLD_WIDTH - 160);
    const y = 80 + rng() * (WORLD_HEIGHT - 160);
    if (pointInEllipse(x, y, lake.x, lake.y, lake.rx + 36, lake.ry + 36)) continue;
    if (cliffs.some((c) => pointInEllipse(x, y, c.x, c.y, c.rx + 18, c.ry + 18))) continue;
    wildflowers.push({
      x,
      y,
      color: petalPalette[Math.floor(rng() * petalPalette.length)],
      size: 2.2 + rng() * 2.1,
    });
  }

  const dirtPatches = [
    { x: CAMP_ORIGIN.x, y: CAMP_ORIGIN.y, rx: 150, ry: 108 },
    { x: CAMP_ORIGIN.x - 130, y: CAMP_ORIGIN.y + 70, rx: 78, ry: 52 },
    { x: CAMP_ORIGIN.x + 155, y: CAMP_ORIGIN.y - 40, rx: 72, ry: 48 },
  ];

  const pebbles = [];
  for (let i = 0; i < 95; i++) {
    const x = 70 + rng() * (WORLD_WIDTH - 140);
    const y = 70 + rng() * (WORLD_HEIGHT - 140);
    pebbles.push({
      x,
      y,
      rx: 2.5 + rng() * 4,
      ry: 1.8 + rng() * 2.5,
      rot: rng() * Math.PI,
      tone: rng() > 0.5 ? '#6d736f' : '#858a82',
    });
  }

  const stars = [];
  for (let i = 0; i < 65; i++) {
    stars.push({
      x: rng(),
      y: rng(),
      r: 0.9 + rng() * 1.6,
      phase: rng() * Math.PI * 2,
    });
  }

  const rainDrops = [];
  for (let i = 0; i < 190; i++) {
    rainDrops.push({
      x: rng() * 1280,
      y: rng() * 720,
      len: 14 + rng() * 16,
      speed: 520 + rng() * 220,
    });
  }

  return {
    seed,
    width: WORLD_WIDTH,
    height: WORLD_HEIGHT,
    lake,
    cliffs,
    dirtPatches,
    grassBlades,
    wildflowers,
    pebbles,
    stars,
    rainDrops,
    timeOfDay: 0.28, // Morning-afternoon start
    dayCount: 1,
    elapsed: 0,
    weather: 'clear',
    rainIntensity: 0,
    weatherTimer: 38,
    ambientTemp: 18,
    rng,
  };
}

export function pointInEllipse(px, py, cx, cy, rx, ry) {
  const dx = (px - cx) / rx;
  const dy = (py - cy) / ry;
  return dx * dx + dy * dy <= 1;
}

export function isPointInLake(world, x, y, pad = 0) {
  return pointInEllipse(x, y, world.lake.x, world.lake.y, world.lake.rx + pad, world.lake.ry + pad);
}

export function isPointInCliff(world, x, y, pad = 0) {
  for (const cliff of world.cliffs) {
    if (pointInEllipse(x, y, cliff.x, cliff.y, cliff.rx + pad, cliff.ry + pad)) {
      return true;
    }
  }
  return false;
}

export function isBlockedTerrain(world, x, y, radius = 14) {
  if (x < 40 || y < 40 || x > world.width - 40 || y > world.height - 40) return true;
  if (isPointInLake(world, x, y, radius - 8)) return true;
  if (isPointInCliff(world, x, y, radius - 6)) return true;
  return false;
}

export function getDayPhase(timeOfDay) {
  const t = ((timeOfDay % 1) + 1) % 1;
  if (t < 0.14) return 'DAWN';
  if (t < 0.56) return 'DAY';
  if (t < 0.72) return 'DUSK';
  return 'NIGHT';
}

export function isNightTime(timeOfDay) {
  const t = ((timeOfDay % 1) + 1) % 1;
  return t >= 0.70 || t < 0.08;
}

export function getDarknessLevel(timeOfDay) {
  const t = ((timeOfDay % 1) + 1) % 1;
  if (t >= 0.16 && t <= 0.56) return 0;
  if (t > 0.56 && t < 0.75) {
    return ((t - 0.56) / 0.19) * 0.76;
  }
  if (t >= 0.75 && t <= 0.96) return 0.76;
  if (t > 0.96) {
    return 0.76 - ((t - 0.96) / 0.04) * 0.24;
  }
  return 0.52 * (1 - t / 0.16);
}

export function getDuskWarmth(timeOfDay) {
  const t = ((timeOfDay % 1) + 1) % 1;
  if (t > 0.54 && t < 0.74) {
    const mid = 0.64;
    return Math.max(0, 1 - Math.abs(t - mid) / 0.1);
  }
  if (t >= 0.02 && t < 0.16) {
    const mid = 0.09;
    return Math.max(0, 1 - Math.abs(t - mid) / 0.07) * 0.75;
  }
  return 0;
}

export function getClockLabel(timeOfDay) {
  const t = ((timeOfDay % 1) + 1) % 1;
  // Map 0.0 = 06:00, 0.25 = 12:00, 0.5 = 18:00, 0.75 = 00:00
  const totalMinutes = Math.floor(((t * 24 + 6) % 24) * 60);
  const hh = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
  const mm = String(Math.floor((totalMinutes % 60) / 5) * 5).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function updateWorld(world, dt, frozen = false) {
  world.elapsed += dt;

  // Raindrop streaks animate even subtly; in frozen shot mode keep deterministic positions
  if (!frozen) {
    const prevTime = world.timeOfDay;
    world.timeOfDay = (world.timeOfDay + dt / DAY_DURATION_SECONDS) % 1;
    if (world.timeOfDay < prevTime) {
      world.dayCount += 1;
    }

    world.weatherTimer -= dt;
    if (world.weatherTimer <= 0) {
      if (world.weather === 'clear') {
        world.weather = world.rng() < 0.42 ? 'rain' : 'clear';
        world.weatherTimer = world.weather === 'rain' ? 24 + world.rng() * 16 : 30 + world.rng() * 25;
      } else {
        world.weather = 'clear';
        world.weatherTimer = 36 + world.rng() * 28;
      }
    }

    const targetRain = world.weather === 'rain' ? 1 : 0;
    world.rainIntensity += (targetRain - world.rainIntensity) * Math.min(1, dt * 1.4);

    if (world.rainIntensity > 0.02) {
      for (const drop of world.rainDrops) {
        drop.x -= drop.speed * 0.26 * dt;
        drop.y += drop.speed * dt;
        if (drop.y > 740) {
          drop.y = -20;
          drop.x = world.rng() * 1420;
        }
        if (drop.x < -40) {
          drop.x += 1360;
        }
      }
    }
  }

  const darkness = getDarknessLevel(world.timeOfDay);
  const baseTemp = 20 - darkness * 17 - world.rainIntensity * 7;
  world.ambientTemp = Math.round(baseTemp);
}
