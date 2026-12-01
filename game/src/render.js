// EMBERWILD — Top-down woodland renderer: terrain, lighting, weather, entities & timber HUD.

import { WORLD_W, WORLD_H, getDayPhase } from './world.js';
import { RECIPES, canCraft } from './craft.js';
import { hasTorchActive, SLOT_KEYS } from './player.js';

export function renderGame(ctx, state) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const cam = state.camera;
  const phase = getDayPhase(state.world.timeOfDay);
  const sx = state.shake > 0 ? (Math.sin(state.world.elapsed * 55) * state.shake) : 0;
  const sy = state.shake > 0 ? (Math.cos(state.world.elapsed * 48) * state.shake) : 0;

  ctx.save();
  ctx.fillStyle = '#2d4a2b';
  ctx.fillRect(0, 0, W, H);
  ctx.translate(Math.round(W / 2 - cam.x + sx), Math.round(H / 2 - cam.y + sy));

  drawTerrain(ctx, state, cam, W, H);
  drawDrops(ctx, state);
  drawSortedEntities(ctx, state);
  drawParticlesAndEmbers(ctx, state);
  drawPopups(ctx, state);
  ctx.restore();

  drawAtmosphereAndLighting(ctx, state, cam, W, H, phase);
  drawWeather(ctx, state, W, H);
  drawThreatIndicators(ctx, state, cam, W, H);
  drawHud(ctx, state, W, H, phase);
  if (state.craftOpen) drawCraftPanel(ctx, state, W, H);
  if (state.showTitle) drawTitleOverlay(ctx, W, H);
  if (!state.player.alive) drawGameOverOverlay(ctx, state, W, H);
}

function drawTerrain(ctx, state, cam, W, H) {
  const { world } = state;
  // Subtle organic ground meadow patches
  const gx0 = Math.max(0, Math.floor((cam.x - W / 2) / 160) * 160);
  const gy0 = Math.max(0, Math.floor((cam.y - H / 2) / 160) * 160);
  for (let gx = gx0; gx < cam.x + W / 2 + 160; gx += 160) {
    for (let gy = gy0; gy < cam.y + H / 2 + 160; gy += 160) {
      const h = ((gx * 73 + gy * 151) & 255) / 255;
      ctx.fillStyle = h > 0.55 ? 'rgba(66,104,54,0.34)' : 'rgba(34,62,36,0.28)';
      ctx.beginPath();
      ctx.ellipse(gx + 80, gy + 80, 96, 62, h * 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Camp dirt clearing around base camp
  ctx.fillStyle = 'rgba(118,92,62,0.34)';
  ctx.beginPath();
  ctx.ellipse(1345, 1030, 145, 110, -0.15, 0, Math.PI * 2);
  ctx.fill();

  // Forest lakes with sandy shoreline & animated ripples
  for (const l of world.lakes) {
    ctx.save();
    ctx.translate(l.x, l.y);
    ctx.rotate(l.rot);
    ctx.fillStyle = '#9c8b63';
    ctx.beginPath(); ctx.ellipse(0, 0, l.rx + 18, l.ry + 14, 0, 0, Math.PI * 2); ctx.fill();
    const g = ctx.createRadialGradient(-25, -20, 12, 0, 0, l.rx);
    g.addColorStop(0, '#3a8fa3');
    g.addColorStop(0.65, '#25677b');
    g.addColorStop(1, '#194959');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(0, 0, l.rx, l.ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(205,244,255,0.28)';
    ctx.lineWidth = 2;
    for (let i = -2; i <= 2; i++) {
      const ox = Math.sin(world.elapsed * 1.4 + i) * 10;
      ctx.beginPath();
      ctx.moveTo(-55 + ox + i * 24, i * 24);
      ctx.quadraticCurveTo(ox + i * 24, i * 24 - 5, 45 + ox + i * 24, i * 24);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Rugged mossy cliff ridges with layered stone facets
  for (const cl of world.cliffs) {
    ctx.save(); ctx.translate(cl.x, cl.y);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath(); ctx.ellipse(6, cl.h * 0.7, cl.rx * 1.04, cl.ry * 0.96, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#384045';
    ctx.beginPath();
    ctx.moveTo(-cl.rx, 6); ctx.lineTo(-cl.rx * 0.72, -cl.ry * 0.7); ctx.lineTo(0, -cl.ry * 0.92);
    ctx.lineTo(cl.rx * 0.78, -cl.ry * 0.65); ctx.lineTo(cl.rx, 10); ctx.lineTo(cl.rx * 0.65, cl.ry * 0.95);
    ctx.lineTo(-cl.rx * 0.68, cl.ry * 0.92); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5c676e';
    ctx.beginPath();
    ctx.moveTo(-cl.rx * 0.92, -6); ctx.lineTo(-cl.rx * 0.64, -cl.ry * 0.85); ctx.lineTo(cl.rx * 0.05, -cl.ry);
    ctx.lineTo(cl.rx * 0.72, -cl.ry * 0.76); ctx.lineTo(cl.rx * 0.92, -4); ctx.lineTo(cl.rx * 0.56, cl.ry * 0.55);
    ctx.lineTo(-cl.rx * 0.58, cl.ry * 0.58); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#456b3f';
    ctx.beginPath(); ctx.ellipse(-12, -12, cl.rx * 0.62, cl.ry * 0.46, -0.08, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // Grass tufts, ferns & wildflowers
  for (const t of world.tufts) {
    if (Math.abs(t.x - cam.x) > W * 0.56 || Math.abs(t.y - cam.y) > H * 0.56) continue;
    ctx.fillStyle = t.kind === 'fern' ? '#3d6e35' : '#4a7c3f';
    ctx.beginPath();
    ctx.moveTo(t.x, t.y);
    ctx.lineTo(t.x - 5 * t.s, t.y - 9 * t.s);
    ctx.lineTo(t.x + 2 * t.s, t.y - 4 * t.s);
    ctx.lineTo(t.x + 6 * t.s, t.y - 10 * t.s);
    ctx.lineTo(t.x + 4 * t.s, t.y);
    ctx.fill();
    if (t.kind === 'flower') {
      ctx.fillStyle = t.hue;
      ctx.beginPath(); ctx.arc(t.x + 1, t.y - 9 * t.s, 2.5 * t.s, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawDrops(ctx, state) {
  for (const d of state.drops) {
    const by = Math.sin(d.bob) * 3;
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath(); ctx.ellipse(d.x, d.y + 6, 10, 5, 0, 0, Math.PI * 2); ctx.fill();
    drawItemIcon(ctx, d.item, d.x, d.y - 4 + by, 14);
  }
}

function drawSortedEntities(ctx, state) {
  const list = [];
  for (const n of state.nodes) list.push({ y: n.y, fn: () => drawNode(ctx, n) });
  for (const s of state.structures) list.push({ y: s.y, fn: () => drawStructure(ctx, s, state.world.elapsed) });
  for (const c of state.creatures) list.push({ y: c.y, fn: () => drawCreature(ctx, c) });
  list.push({ y: state.player.y, fn: () => drawPlayer(ctx, state.player, state.world.elapsed) });
  list.sort((a, b) => a.y - b.y);
  for (const item of list) item.fn();
}

function drawNode(ctx, n) {
  const sx = n.shake > 0 ? Math.sin(n.shake * 70) * 4 : 0;
  ctx.save();
  ctx.translate(n.x + sx, n.y);
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(4, 8, n.r * 1.05, n.r * 0.5, 0, 0, Math.PI * 2); ctx.fill();

  if (n.kind === 'tree') {
    ctx.fillStyle = '#6d4528';
    ctx.fillRect(-7, -8, 14, 18);
    ctx.fillStyle = '#b98958';
    ctx.beginPath(); ctx.ellipse(0, -8, 7, 4, 0, 0, Math.PI * 2); ctx.fill();
    if (!n.depleted) {
      const s = n.scale;
      const cols = ['#1e4d2b', '#2a6636', '#387d43'];
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = cols[i];
        const y0 = -16 - i * 18 * s;
        const w = (32 - i * 7) * s;
        ctx.beginPath();
        ctx.moveTo(0, y0 - 26 * s);
        ctx.lineTo(-w, y0 + 8 * s);
        ctx.lineTo(w, y0 + 8 * s);
        ctx.closePath(); ctx.fill();
      }
    }
  } else if (n.kind === 'rock') {
    ctx.fillStyle = n.depleted ? '#525b60' : '#7b878e';
    ctx.beginPath(); ctx.ellipse(0, 0, 22, 16, -0.2, 0, Math.PI * 2); ctx.fill();
    if (!n.depleted) {
      ctx.fillStyle = '#9aa7ae';
      ctx.beginPath(); ctx.ellipse(-5, -5, 13, 8, -0.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#cfd8dc';
      ctx.fillRect(4, -6, 5, 4);
    }
  } else {
    ctx.fillStyle = '#2c6834';
    ctx.beginPath(); ctx.arc(0, -4, 17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3b8244';
    ctx.beginPath(); ctx.arc(-6, -8, 11, 0, Math.PI * 2); ctx.fill();
    if (!n.depleted) {
      ctx.fillStyle = '#e53958';
      for (const [bx, by] of [[-7, -9], [5, -10], [0, -2], [8, -2], [-9, 1]]) {
        ctx.beginPath(); ctx.arc(bx, by, 3.3, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  ctx.restore();
}

function drawStructure(ctx, s, elapsed) {
  ctx.save();
  ctx.translate(s.x, s.y);
  if (s.kind === 'campfire') {
    if (s.fuel > 0) {
      const glow = ctx.createRadialGradient(0, -4, 4, 0, -4, 86);
      glow.addColorStop(0, 'rgba(255,175,65,0.48)');
      glow.addColorStop(1, 'rgba(255,120,30,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(0, -4, 86, 0, Math.PI * 2); ctx.fill();
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.fillStyle = i % 2 ? '#78848c' : '#636e75';
      ctx.beginPath(); ctx.arc(Math.cos(a) * 16, Math.sin(a) * 12, 5.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = '#5c381d'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(-11, 4); ctx.lineTo(11, -5); ctx.moveTo(-10, -5); ctx.lineTo(10, 4); ctx.stroke();
    if (s.fuel > 0) {
      const fl = Math.sin(elapsed * 14) * 3;
      ctx.fillStyle = '#ff6d00';
      ctx.beginPath(); ctx.moveTo(-10, 2); ctx.quadraticCurveTo(0, -28 + fl, 10, 2); ctx.fill();
      ctx.fillStyle = '#ffd54f';
      ctx.beginPath(); ctx.moveTo(-5, 2); ctx.quadraticCurveTo(0, -17 - fl * 0.5, 5, 2); ctx.fill();
    }
  } else if (s.kind === 'fence') {
    ctx.rotate(s.angle);
    ctx.fillStyle = 'rgba(0,0,0,0.26)';
    ctx.fillRect(-24, 4, 48, 8);
    ctx.fillStyle = '#7c4d2b';
    ctx.fillRect(-24, -10, 48, 12);
    for (const px of [-18, -6, 6, 18]) {
      ctx.fillStyle = '#9c663b';
      ctx.beginPath();
      ctx.moveTo(px - 4, 4); ctx.lineTo(px - 4, -16); ctx.lineTo(px, -21); ctx.lineTo(px + 4, -16); ctx.lineTo(px + 4, 4);
      ctx.fill();
    }
  } else if (s.kind === 'shelter') {
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.beginPath(); ctx.ellipse(4, 16, 44, 24, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5a351b';
    ctx.fillRect(-34, -18, 68, 36);
    ctx.fillStyle = '#2d1a0e';
    ctx.beginPath(); ctx.roundRect(-10, -2, 20, 20, [8, 8, 0, 0]); ctx.fill();
    ctx.fillStyle = '#9c6234';
    ctx.beginPath(); ctx.moveTo(-42, 4); ctx.lineTo(0, -36); ctx.lineTo(42, 4); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#4e2d16'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.strokeStyle = '#6d411f'; ctx.lineWidth = 2;
    for (const lx of [-20, -10, 10, 20]) {
      ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(lx * 1.7, 3); ctx.stroke();
    }
  }
  ctx.restore();
}

function drawPlayer(ctx, p, elapsed) {
  ctx.save();
  ctx.translate(p.x, p.y);
  const bob = Math.sin(p.walkPhase) * 2.5;
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath(); ctx.ellipse(0, 14, 15, 7, 0, 0, Math.PI * 2); ctx.fill();

  // Swing arc visual when chopping/attacking
  if (p.swingTimer > 0) {
    const prog = 1 - p.swingTimer / p.swingDur;
    ctx.strokeStyle = 'rgba(255,240,190,0.72)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 38, p.swingAngle - 0.85, p.swingAngle - 0.85 + prog * 1.7);
    ctx.stroke();
  }

  // Cloak, tunic & ranger hood
  ctx.fillStyle = p.hurtFlash > 0 ? '#ef5350' : '#2f5d42';
  ctx.beginPath(); ctx.ellipse(0, 2 + bob, 14, 16, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8b5a2b';
  ctx.fillRect(-11, 2 + bob, 22, 5);
  ctx.fillStyle = '#f2cfa8';
  ctx.beginPath(); ctx.arc(0, -10 + bob, 9.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1f422e';
  ctx.beginPath(); ctx.arc(0, -12 + bob, 10, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  // Eyes facing aim direction
  const ex = Math.cos(p.facing) * 3.5, ey = Math.sin(p.facing) * 2.5;
  ctx.fillStyle = '#1d1d1d';
  ctx.fillRect(ex - 3, -10 + bob + ey, 2.2, 2.2);
  ctx.fillRect(ex + 1.5, -10 + bob + ey, 2.2, 2.2);

  // Held tool: glowing torch or stone axe
  const swingOff = p.swingTimer > 0 ? Math.sin((p.swingTimer / p.swingDur) * Math.PI) * 1.3 - 0.5 : 0;
  ctx.rotate(p.facing + swingOff);
  if (hasTorchActive(p)) {
    ctx.fillStyle = '#6d4528'; ctx.fillRect(10, -2, 16, 4);
    const fl = Math.sin(elapsed * 18) * 2;
    ctx.fillStyle = '#ff6d00'; ctx.beginPath(); ctx.arc(28, 0, 7 + fl * 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffee58'; ctx.beginPath(); ctx.arc(28, 0, 3.8, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = '#7c4e2a'; ctx.fillRect(10, -2, 20, 4);
    ctx.fillStyle = '#cfd8dc';
    ctx.beginPath(); ctx.moveTo(24, -10); ctx.lineTo(32, -2); ctx.lineTo(24, 6); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawCreature(ctx, c) {
  ctx.save();
  ctx.translate(c.x, c.y);
  const stride = Math.sin(c.hop) * 3;
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(0, 12, c.r * 1.15, c.r * 0.48, 0, 0, Math.PI * 2); ctx.fill();

  const flip = Math.cos(c.facing) < 0 ? -1 : 1;
  ctx.scale(flip, 1);

  if (c.kind === 'wolf') {
    const bodyCol = c.hurtFlash > 0 ? '#ff6e6e' : '#636e78';
    ctx.strokeStyle = '#475159'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(-28, -8 + stride * 0.5); ctx.stroke();
    ctx.fillStyle = bodyCol; ctx.strokeStyle = '#252b30'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, 0, 21, 11.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#8b99a6';
    ctx.beginPath(); ctx.ellipse(-2, -4, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#363d44';
    ctx.fillRect(-13 + stride, 7, 4.5, 9); ctx.fillRect(7 - stride, 7, 4.5, 9);
    ctx.fillStyle = '#75828e';
    ctx.beginPath(); ctx.ellipse(17, -6, 11.5, 9, 0.15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#343b42';
    ctx.beginPath(); ctx.moveTo(11, -13); ctx.lineTo(14, -22); ctx.lineTo(19, -13); ctx.fill();
    ctx.fillStyle = '#ff3d00';
    ctx.beginPath(); ctx.arc(21, -8, 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff59d';
    ctx.beginPath(); ctx.arc(21.5, -8.2, 1.3, 0, Math.PI * 2); ctx.fill();
  } else if (c.kind === 'deer') {
    ctx.fillStyle = c.hurtFlash > 0 ? '#ff8a80' : '#a96e3c';
    ctx.beginPath(); ctx.ellipse(0, 0, 17, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f5f0e6'; ctx.beginPath(); ctx.arc(-16, -2, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8b572d';
    ctx.fillRect(-10 + stride, 6, 3, 10); ctx.fillRect(7 - stride, 6, 3, 10);
    ctx.beginPath(); ctx.ellipse(15, -10, 8, 6, -0.2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#d7c4a5'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(13, -15); ctx.lineTo(11, -24); ctx.moveTo(11, -20); ctx.lineTo(16, -24); ctx.stroke();
  } else {
    ctx.fillStyle = c.hurtFlash > 0 ? '#ff8a80' : '#d8cfc0';
    ctx.beginPath(); ctx.ellipse(0, -Math.abs(stride), 10, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(5, -9 - Math.abs(stride), 2.5, 6, 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(7, -2 - Math.abs(stride), 1.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

let lightCanvas = null;

function drawParticlesAndEmbers(ctx, state) {
  for (const pt of state.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - 3, pt.y - 3, 6, 6);
  }
  for (const em of state.embers) {
    ctx.globalAlpha = Math.max(0, em.life / em.maxLife);
    ctx.fillStyle = '#ffca28';
    ctx.beginPath(); ctx.arc(em.x, em.y, 2.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawPopups(ctx, state) {
  ctx.font = 'bold 16px system-ui,sans-serif';
  ctx.textAlign = 'center';
  for (const pp of state.popups) {
    ctx.globalAlpha = Math.min(1, pp.life / (pp.maxLife * 0.5));
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(18,14,10,0.85)';
    ctx.strokeText(pp.text, pp.x, pp.y);
    ctx.fillStyle = pp.color;
    ctx.fillText(pp.text, pp.x, pp.y);
  }
  ctx.globalAlpha = 1;
}

function drawAtmosphereAndLighting(ctx, state, cam, W, H, phase) {
  if (phase.dusk > 0.05) {
    ctx.fillStyle = `rgba(215,105,35,${(phase.dusk * 0.18).toFixed(3)})`;
    ctx.fillRect(0, 0, W, H);
  }
  if (phase.darkness > 0.02) {
    if (!lightCanvas) {
      lightCanvas = document.createElement('canvas');
      lightCanvas.width = W; lightCanvas.height = H;
    }
    const lctx = lightCanvas.getContext('2d');
    lctx.globalCompositeOperation = 'source-over';
    lctx.clearRect(0, 0, W, H);
    lctx.fillStyle = `rgba(8,14,32,${phase.darkness.toFixed(3)})`;
    lctx.fillRect(0, 0, W, H);
    lctx.globalCompositeOperation = 'destination-out';
    const punch = (wx, wy, rad) => {
      const sx = wx - cam.x + W / 2, sy = wy - cam.y + H / 2;
      const g = lctx.createRadialGradient(sx, sy, rad * 0.12, sx, sy, rad);
      g.addColorStop(0, 'rgba(0,0,0,0.96)');
      g.addColorStop(0.55, 'rgba(0,0,0,0.58)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath(); lctx.arc(sx, sy, rad, 0, Math.PI * 2); lctx.fill();
    };
    for (const s of state.structures) {
      if (s.kind === 'campfire' && s.fuel > 0) punch(s.x, s.y, 285);
    }
    if (hasTorchActive(state.player)) punch(state.player.x, state.player.y, 225);
    else punch(state.player.x, state.player.y, 105);
    // Faint moonlit outline on nearby wolves so silhouettes stay readable
    for (const c of state.creatures) {
      if (c.kind === 'wolf' && Math.hypot(c.x - state.player.x, c.y - state.player.y) < 380) {
        punch(c.x, c.y, 58);
      }
    }
    ctx.drawImage(lightCanvas, 0, 0);
  }

  if (phase.isNight) {
    // Twinkling stars & crescent moon sky strip + fireflies
    for (let i = 0; i < 28; i++) {
      const sx = ((i * 197 + 53) % (W - 40)) + 20;
      const sy = ((i * 89 + 19) % 130) + 12;
      ctx.fillStyle = `rgba(225,238,255,${0.35 + (i % 3) * 0.22})`;
      ctx.beginPath(); ctx.arc(sx, sy, i % 4 === 0 ? 2 : 1.2, 0, Math.PI * 2); ctx.fill();
    }
    for (const f of state.world.fireflies) {
      const fx = f.x - cam.x + W / 2, fy = f.y - cam.y + H / 2;
      if (fx < 0 || fx > W || fy < 0 || fy > H) continue;
      ctx.fillStyle = 'rgba(210,255,140,0.72)';
      ctx.beginPath(); ctx.arc(fx, fy, f.r, 0, Math.PI * 2); ctx.fill();
    }
    // Glowing wolf eyes visible even in darkness
    for (const c of state.creatures) {
      if (c.kind !== 'wolf') continue;
      const wx = c.x - cam.x + W / 2, wy = c.y - cam.y + H / 2;
      const flip = Math.cos(c.facing) < 0 ? -1 : 1;
      ctx.fillStyle = '#ff3d00';
      ctx.beginPath(); ctx.arc(wx + flip * 17, wy - 7, 3.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff59d';
      ctx.beginPath(); ctx.arc(wx + flip * 17, wy - 7, 1.6, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawWeather(ctx, state, W, H) {
  const r = state.world.rainIntensity;
  if (r <= 0.03) return;
  ctx.fillStyle = `rgba(18,32,52,${(r * 0.2).toFixed(3)})`;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = `rgba(185,220,255,${(r * 0.55).toFixed(3)})`;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (const d of state.world.raindrops) {
    ctx.moveTo(d.x, d.y);
    ctx.lineTo(d.x - d.len * 0.28, d.y + d.len);
  }
  ctx.stroke();
}

function drawThreatIndicators(ctx, state, cam, W, H) {
  for (const c of state.creatures) {
    if (c.kind !== 'wolf') continue;
    const sx = c.x - cam.x + W / 2, sy = c.y - cam.y + H / 2;
    const d = Math.hypot(c.x - state.player.x, c.y - state.player.y);
    if (d > 560) continue;
    if (sx > 28 && sx < W - 28 && sy > 28 && sy < H - 28) {
      // Crisp overhead red wolf threat marker on-screen
      ctx.fillStyle = '#ff3d00';
      ctx.beginPath(); ctx.moveTo(sx, sy - 24); ctx.lineTo(sx - 7, sy - 35); ctx.lineTo(sx + 7, sy - 35); ctx.closePath(); ctx.fill();
    } else {
      const ang = Math.atan2(sy - H / 2, sx - W / 2);
      const ex = Math.max(36, Math.min(W - 36, W / 2 + Math.cos(ang) * (W / 2 - 42)));
      const ey = Math.max(36, Math.min(H - 36, H / 2 + Math.sin(ang) * (H / 2 - 42)));
      ctx.save(); ctx.translate(ex, ey); ctx.rotate(ang);
      ctx.fillStyle = '#ff3d00';
      ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-10, -10); ctx.lineTo(-10, 10); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
}

function drawPanel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(34,24,16,0.88)';
  ctx.strokeStyle = '#8b5e34';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#3d6b35';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect(x + 4, y + 4, w - 8, h - 8, 7); ctx.stroke();
}

function drawBar(ctx, x, y, w, h, val, max, fill, label) {
  ctx.fillStyle = '#1b140e';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 6); ctx.fill();
  const pct = Math.max(0, Math.min(1, val / max));
  ctx.fillStyle = fill;
  ctx.beginPath(); ctx.roundRect(x + 2, y + 2, (w - 4) * pct, h - 4, 4); ctx.fill();
  ctx.fillStyle = '#fff8e7';
  ctx.font = 'bold 14px system-ui,sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 8, y + h - 6);
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.round(val)}/${max}`, x + w - 8, y + h - 6);
}

function drawHud(ctx, state, W, H, phase) {
  const p = state.player, w = state.world;
  // Top-left vitals: Health, Hunger & Warmth
  drawPanel(ctx, 16, 16, 272, 108);
  drawBar(ctx, 28, 28, 248, 24, p.health, p.maxHealth, p.health < 50 ? '#e53935' : '#d84343', '♥ HEALTH');
  drawBar(ctx, 28, 58, 248, 24, p.hunger, p.maxHunger, p.hunger < 40 ? '#fb8c00' : '#d99326', '● HUNGER');
  drawBar(ctx, 28, 88, 248, 24, p.warmth, p.maxWarmth, p.nearFire ? '#ff8f00' : '#29b6f6', p.nearFire ? '▲ WARMTH (FIRE)' : '❄ WARMTH');

  // Top-right Day/Night celestial dial + weather (wider to prevent any clip)
  drawPanel(ctx, W - 274, 16, 258, 88);
  ctx.save();
  ctx.translate(W - 234, 60);
  ctx.fillStyle = phase.isNight ? '#172544' : '#3a7ca5';
  ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#c89b52'; ctx.lineWidth = 2.5; ctx.stroke();
  if (phase.isNight) {
    ctx.fillStyle = '#e8f1ff';
    ctx.beginPath(); ctx.arc(-2, -1, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#172544';
    ctx.beginPath(); ctx.arc(4, -4, 9, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = '#ffd54f';
    ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();

  ctx.textAlign = 'left'; ctx.fillStyle = '#fff5dc';
  ctx.font = 'bold 18px system-ui,sans-serif';
  ctx.fillText(`DAY ${w.day} · ${phase.name.toUpperCase()}`, W - 196, 46);
  ctx.font = 'bold 13px system-ui,sans-serif';
  ctx.fillStyle = w.rainIntensity > 0.3 ? '#81d4fa' : '#c5e1a5';
  ctx.fillText(`${w.rainIntensity > 0.3 ? 'RAINSTORM' : 'CLEAR SKIES'} · ${w.ambientTemp}°C`, W - 196, 68);
  ctx.fillStyle = '#d7ccc8'; ctx.font = '12px system-ui,sans-serif';
  ctx.fillText('[C] Craft · [E] Eat · [Click] Act', W - 196, 89);

  // Bottom 6-slot timber inventory hotbar
  const x0 = Math.round(W / 2 - 216), y0 = H - 84;
  drawPanel(ctx, x0 - 10, y0 - 8, 452, 82);
  const labels = ['Wood', 'Stone', 'Berry', 'Meat', 'Torch', 'Axe'];
  for (let i = 0; i < 6; i++) {
    const sx = x0 + i * 72;
    const key = SLOT_KEYS[i];
    const count = key === 'meat' ? (p.inv.meat + p.inv.cooked) : (p.inv[key] || 0);
    ctx.fillStyle = p.selectedSlot === i ? 'rgba(218,165,78,0.34)' : 'rgba(18,13,9,0.72)';
    ctx.strokeStyle = p.selectedSlot === i ? '#ffd54f' : '#6d4c2e';
    ctx.lineWidth = p.selectedSlot === i ? 3 : 2;
    ctx.beginPath(); ctx.roundRect(sx + 4, y0, 64, 66, 8); ctx.fill(); ctx.stroke();
    drawItemIcon(ctx, key === 'meat' && p.inv.cooked > 0 ? 'cooked' : key, sx + 36, y0 + 28, 17);
    ctx.font = 'bold 11px system-ui,sans-serif'; ctx.fillStyle = '#cbb89d'; ctx.textAlign = 'left';
    ctx.fillText(String(i + 1), sx + 10, y0 + 15);
    ctx.textAlign = 'right'; ctx.fillStyle = '#fff8e1'; ctx.font = 'bold 14px system-ui,sans-serif';
    ctx.fillText(`x${count}`, sx + 63, y0 + 48);
    ctx.textAlign = 'center'; ctx.fillStyle = '#e0d3bd'; ctx.font = '11px system-ui,sans-serif';
    ctx.fillText(labels[i], sx + 36, y0 + 61);
  }
}

function drawItemIcon(ctx, key, x, y, r) {
  ctx.save(); ctx.translate(x, y);
  if (key === 'wood') {
    ctx.fillStyle = '#8b572a'; ctx.fillRect(-r * 0.7, -r * 0.3, r * 1.4, r * 0.6);
    ctx.fillStyle = '#d4a373'; ctx.beginPath(); ctx.ellipse(r * 0.7, 0, r * 0.25, r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
  } else if (key === 'stone') {
    ctx.fillStyle = '#90a4ae'; ctx.beginPath(); ctx.ellipse(0, 1, r * 0.7, r * 0.52, -0.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#cfd8dc'; ctx.beginPath(); ctx.ellipse(-3, -3, r * 0.35, r * 0.22, 0, 0, Math.PI * 2); ctx.fill();
  } else if (key === 'berry') {
    ctx.fillStyle = '#e53958';
    for (const [bx, by] of [[-4, 2], [4, 2], [0, -4]]) {
      ctx.beginPath(); ctx.arc(bx, by, r * 0.3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#66bb6a'; ctx.fillRect(-2, -r * 0.6, 5, 3);
  } else if (key === 'meat' || key === 'cooked') {
    ctx.fillStyle = key === 'cooked' ? '#b85c2b' : '#d65a5a';
    ctx.beginPath(); ctx.ellipse(-1, 0, r * 0.68, r * 0.48, -0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3e0'; ctx.beginPath(); ctx.arc(r * 0.45, -2, r * 0.22, 0, Math.PI * 2); ctx.fill();
  } else if (key === 'torch') {
    ctx.fillStyle = '#7c4d2b'; ctx.fillRect(-3, -2, 6, r * 0.9);
    ctx.fillStyle = '#ff6d00'; ctx.beginPath(); ctx.arc(0, -r * 0.3, r * 0.42, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffee58'; ctx.beginPath(); ctx.arc(0, -r * 0.3, r * 0.22, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.strokeStyle = '#8b572a'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-r * 0.5, r * 0.55); ctx.lineTo(r * 0.45, -r * 0.45); ctx.stroke();
    ctx.fillStyle = '#cfd8dc';
    ctx.beginPath(); ctx.moveTo(0, -r * 0.65); ctx.lineTo(r * 0.68, -r * 0.15); ctx.lineTo(r * 0.2, r * 0.2); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawCraftPanel(ctx, state, W, H) {
  const px = W - 332, py = 122, pw = 312, ph = 432;
  drawPanel(ctx, px, py, pw, ph);
  ctx.textAlign = 'left'; ctx.fillStyle = '#ffe082';
  ctx.font = 'bold 18px system-ui,sans-serif';
  ctx.fillText('CRAFT & BUILD  [C]', px + 16, py + 34);
  ctx.fillStyle = '#c5e1a5'; ctx.font = '12px system-ui,sans-serif';
  ctx.fillText('Click a recipe to build or craft', px + 16, py + 50);

  RECIPES.forEach((rec, i) => {
    const ry = py + 60 + i * 60;
    const ok = canCraft(state.player, rec);
    ctx.fillStyle = ok ? 'rgba(65,105,52,0.45)' : 'rgba(24,18,14,0.7)';
    ctx.strokeStyle = ok ? '#8bc34a' : '#5d4736';
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.roundRect(px + 12, ry, pw - 24, 52, 7); ctx.fill(); ctx.stroke();

    ctx.textAlign = 'left'; ctx.fillStyle = ok ? '#fff8e1' : '#9e8e7e';
    ctx.font = 'bold 14px system-ui,sans-serif';
    ctx.fillText(rec.name, px + 22, ry + 21);
    ctx.fillStyle = '#d7ccc8'; ctx.font = '11px system-ui,sans-serif';
    ctx.fillText(rec.desc, px + 22, ry + 40);

    const costText = Object.entries(rec.cost).map(([k, v]) => `${v} ${k}`).join(' + ');
    ctx.textAlign = 'right'; ctx.fillStyle = ok ? '#ffe082' : '#ef9a9a';
    ctx.font = 'bold 12px system-ui,sans-serif';
    ctx.fillText(costText, px + pw - 22, ry + 21);
    ctx.fillStyle = ok ? '#a5d6a7' : '#8d6e63';
    ctx.fillText(ok ? 'READY' : 'NEED', px + pw - 22, ry + 40);
  });
}

function drawTitleOverlay(ctx, W, H) {
  ctx.fillStyle = 'rgba(10,16,12,0.62)';
  ctx.fillRect(0, 0, W, H);
  drawPanel(ctx, W / 2 - 260, H / 2 - 125, 520, 250);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe082';
  ctx.font = 'bold 46px system-ui,sans-serif';
  ctx.fillText('EMBERWILD', W / 2, H / 2 - 52);
  ctx.fillStyle = '#c5e1a5';
  ctx.font = 'bold 17px system-ui,sans-serif';
  ctx.fillText('SURVIVE THE LONG NIGHT', W / 2, H / 2 - 20);
  ctx.fillStyle = '#ede0cc';
  ctx.font = '15px system-ui,sans-serif';
  ctx.fillText('WASD Move · Click Gather/Fight · C Craft · E Eat/Fuel', W / 2, H / 2 + 24);
  ctx.fillStyle = '#ffab40';
  ctx.font = 'bold 20px system-ui,sans-serif';
  ctx.fillText('Click anywhere to begin surviving', W / 2, H / 2 + 80);
}

function drawGameOverOverlay(ctx, state, W, H) {
  ctx.fillStyle = 'rgba(20,8,8,0.72)';
  ctx.fillRect(0, 0, W, H);
  drawPanel(ctx, W / 2 - 240, H / 2 - 110, 480, 220);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff5252';
  ctx.font = 'bold 40px system-ui,sans-serif';
  ctx.fillText('YOU PERISHED', W / 2, H / 2 - 42);
  ctx.fillStyle = '#ffe0b2';
  ctx.font = '18px system-ui,sans-serif';
  ctx.fillText(`Cause: ${state.gameOverReason} · Survived ${state.world.day} Days`, W / 2, H / 2 + 4);
  ctx.fillStyle = '#c5e1a5';
  ctx.font = 'bold 17px system-ui,sans-serif';
  ctx.fillText('Click or press R to start a new run', W / 2, H / 2 + 64);
}













