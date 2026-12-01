// EMBERWILD — Seeded woodland terrain, day-night cycle, weather & temperature.

export const WORLD_W = 2800;
export const WORLD_H = 2000;
export const DAY_DURATION = 110;

export function createRng(seed = 1) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createWorld(seed = 1) {
  const rng = createRng(seed);
  const lakes = [
    { x: 1005, y: 1175, rx: 195, ry: 115, rot: -0.16 },
    { x: 2050, y: 620, rx: 190, ry: 120, rot: 0.25 },
  ];
  const cliffs = [
    { x: 1630, y: 745, rx: 145, ry: 58, h: 28 },
    { x: 860, y: 690, rx: 120, ry: 48, h: 24 },
    { x: 2240, y: 1420, rx: 160, ry: 62, h: 30 },
  ];
  const tufts = [];
  const tempWorld = { lakes, cliffs };
  for (let i = 0; i < 340; i++) {
    const x = 90 + rng() * (WORLD_W - 180);
    const y = 90 + rng() * (WORLD_H - 180);
    if (isPointInLake(tempWorld, x, y, 22)) continue;
    tufts.push({
      x, y,
      kind: rng() < 0.22 ? 'flower' : (rng() < 0.55 ? 'fern' : 'grass'),
      hue: rng() < 0.5 ? '#f5d76e' : '#e68aa8',
      s: 0.75 + rng() * 0.65,
    });
  }
  const raindrops = [];
  for (let i = 0; i < 140; i++) {
    raindrops.push({ x: rng() * 1280, y: rng() * 720, len: 14 + rng() * 14, spd: 520 + rng() * 240 });
  }
  const fireflies = [];
  for (let i = 0; i < 42; i++) {
    fireflies.push({ x: 750 + rng() * 1200, y: 550 + rng() * 900, ph: rng() * 6.28, r: 2 + rng() * 2 });
  }
  return {
    seed, rng, lakes, cliffs, tufts, raindrops, fireflies,
    day: 1, timeOfDay: 0.34, // 0=midnight, 0.25=dawn, 0.5=noon, 0.75=dusk
    weather: 'clear', rainIntensity: 0, weatherTimer: 45,
    windX: 0.28, elapsed: 0, ambientTemp: 20,
  };
}

export function isPointInLake(world, x, y, pad = 0) {
  for (const l of world.lakes) {
    const dx = x - l.x, dy = y - l.y;
    const c = Math.cos(-l.rot), s = Math.sin(-l.rot);
    const lx = (dx * c - dy * s) / (l.rx + pad);
    const ly = (dx * s + dy * c) / (l.ry + pad);
    if (lx * lx + ly * ly <= 1) return true;
  }
  return false;
}

export function isPointOnCliff(world, x, y, pad = 0) {
  for (const cl of world.cliffs) {
    const dx = (x - cl.x) / (cl.rx + pad);
    const dy = (y - cl.y) / (cl.ry + pad);
    if (dx * dx + dy * dy <= 1) return true;
  }
  return false;
}

export function getDayPhase(timeOfDay) {
  const t = ((timeOfDay % 1) + 1) % 1;
  if (t >= 0.22 && t < 0.32) return { name: 'Dawn', isNight: false, darkness: (0.32 - t) / 0.1 * 0.55, dusk: 0.7 };
  if (t >= 0.32 && t < 0.68) return { name: 'Day', isNight: false, darkness: 0, dusk: 0 };
  if (t >= 0.68 && t < 0.80) return { name: 'Dusk', isNight: false, darkness: (t - 0.68) / 0.12 * 0.68, dusk: 0.9 };
  const deep = t >= 0.80 ? Math.min(1, (t - 0.80) / 0.08) : Math.min(1, (0.22 - t) / 0.08);
  return { name: 'Night', isNight: true, darkness: 0.68 + deep * 0.17, dusk: 0 };
}

export function updateWorld(world, dt) {
  world.elapsed += dt;
  world.timeOfDay += dt / DAY_DURATION;
  if (world.timeOfDay >= 1) {
    world.timeOfDay -= 1;
    world.day += 1;
  }
  const phase = getDayPhase(world.timeOfDay);
  const rainPenalty = world.rainIntensity * 5;
  world.ambientTemp = Math.round((phase.isNight ? 3 : 21 - phase.dusk * 6) - rainPenalty);
  world.weatherTimer -= dt;
  if (world.weatherTimer <= 0) {
    world.weather = world.weather === 'rain' ? 'clear' : (world.rng() < 0.42 ? 'rain' : 'clear');
    world.weatherTimer = 28 + world.rng() * 35;
  }
  const targetRain = world.weather === 'rain' ? 1 : 0;
  world.rainIntensity += (targetRain - world.rainIntensity) * Math.min(1, dt * 1.4);
  if (world.rainIntensity > 0.02) {
    for (const d of world.raindrops) {
      d.x -= d.spd * 0.24 * dt;
      d.y += d.spd * dt;
      if (d.y > 730) { d.y = -15; d.x = Math.random() * 1450; }
      if (d.x < -20) d.x += 1340;
    }
  }
}

