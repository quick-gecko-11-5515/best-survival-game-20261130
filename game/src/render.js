// render.js — Layered 2D wilderness renderer, dynamic day-night/firelight canvas, weather, and wood-and-leaf HUD

import {
  getClockLabel,
  getDarknessLevel,
  getDayPhase,
  getDuskWarmth,
  isNightTime,
} from './world.js';
import { HOTBAR_SLOTS, isHoldingAxe, isHoldingLitTorch } from './player.js';
import { CRAFT_RECIPES, canAffordRecipe, canPlaceStructureAt } from './craft.js';
import { getOffscreenThreats } from './creatures.js';

export function createRenderer(width = 1280, height = 720) {
  const lightCanvas = document.createElement('canvas');
  lightCanvas.width = width;
  lightCanvas.height = height;
  const lightCtx = lightCanvas.getContext('2d');

  return {
    width,
    height,
    lightCanvas,
    lightCtx,
    uiRects: {
      hotbarSlots: [],
      craftButton: null,
      recipeRows: [],
      restartButton: null,
    },
  };
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawWoodPanel(ctx, x, y, w, h, radius = 12, leafCorners = true) {
  ctx.save();
  // Drop shadow
  ctx.fillStyle = 'rgba(7, 11, 8, 0.55)';
  roundRectPath(ctx, x + 3, y + 4, w, h, radius);
  ctx.fill();

  // Carved timber body
  const bg = ctx.createLinearGradient(x, y, x, y + h);
  bg.addColorStop(0, 'rgba(48, 34, 24, 0.94)');
  bg.addColorStop(0.5, 'rgba(36, 25, 18, 0.95)');
  bg.addColorStop(1, 'rgba(26, 18, 13, 0.96)');
  ctx.fillStyle = bg;
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.fill();

  // Subtle horizontal wood-grain bands
  ctx.save();
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.clip();
  ctx.strokeStyle = 'rgba(255, 224, 178, 0.045)';
  ctx.lineWidth = 2;
  for (let gy = y + 9; gy < y + h; gy += 13) {
    ctx.beginPath();
    ctx.moveTo(x, gy);
    ctx.bezierCurveTo(x + w * 0.35, gy - 2, x + w * 0.65, gy + 2, x + w, gy);
    ctx.stroke();
  }
  ctx.restore();

  // Outer bark rim + warm inner highlight bevel
  ctx.strokeStyle = '#18100a';
  ctx.lineWidth = 3;
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.stroke();

  ctx.strokeStyle = '#9a7148';
  ctx.lineWidth = 1.6;
  roundRectPath(ctx, x + 2, y + 2, w - 4, h - 4, Math.max(4, radius - 2));
  ctx.stroke();

  // Small brass corner pins
  const pins = [
    [x + 8, y + 8],
    [x + w - 8, y + 8],
    [x + 8, y + h - 8],
    [x + w - 8, y + h - 8],
  ];
  ctx.fillStyle = '#c59858';
  for (const [px, py] of pins) {
    ctx.beginPath();
    ctx.arc(px, py, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Forest leaf flourishes tucked on corners
  if (leafCorners) {
    drawLeafAccent(ctx, x + w - 6, y + 4, -0.55, 1.0);
    drawLeafAccent(ctx, x + 6, y + h - 4, 2.55, 0.85);
  }
  ctx.restore();
}

function drawLeafAccent(ctx, x, y, angle, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#4c8e3c';
  ctx.beginPath();
  ctx.moveTo(-2, 0);
  ctx.quadraticCurveTo(6, -8, 15, -2);
  ctx.quadraticCurveTo(7, 6, -2, 0);
  ctx.fill();
  ctx.strokeStyle = '#8ad06c';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(11, -1.5);
  ctx.stroke();
  ctx.restore();
}

function drawGroundLayer(ctx, world, camera, viewW, viewH) {
  // Base sunlit alpine meadow
  const meadowGrad = ctx.createLinearGradient(0, 0, 0, viewH);
  meadowGrad.addColorStop(0, '#365c2e');
  meadowGrad.addColorStop(1, '#2f5228');
  ctx.fillStyle = meadowGrad;
  ctx.fillRect(0, 0, viewW, viewH);

  ctx.save();
  ctx.translate(-camera.x, -camera.y);

  // Subtle dappled moss & sunlit clearing bands
  const patches = [
    { x: 1180, y: 920, rx: 340, ry: 230, color: 'rgba(104, 152, 66, 0.25)' },
    { x: 1520, y: 1080, rx: 280, ry: 210, color: 'rgba(42, 74, 34, 0.34)' },
    { x: 960, y: 690, rx: 250, ry: 170, color: 'rgba(88, 134, 58, 0.22)' },
    { x: 1460, y: 740, rx: 210, ry: 150, color: 'rgba(116, 156, 72, 0.18)' },
  ];
  for (const p of patches) {
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Trodden warm dirt clearing around camp
  for (const patch of world.dirtPatches) {
    const grad = ctx.createRadialGradient(
      patch.x,
      patch.y,
      patch.rx * 0.2,
      patch.x,
      patch.y,
      patch.rx
    );
    grad.addColorStop(0, 'rgba(128, 102, 66, 0.85)');
    grad.addColorStop(0.65, 'rgba(108, 86, 54, 0.56)');
    grad.addColorStop(1, 'rgba(108, 86, 54, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(patch.x, patch.y, patch.rx, patch.ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Alpine Lake with shoreline bank, ripples, lily pads, and night star reflections
  drawLake(ctx, world);

  // Granite Cliffs
  for (const cliff of world.cliffs) {
    drawCliff(ctx, cliff);
  }

  // Scattered ground pebbles
  for (const p of world.pebbles) {
    if (p.x < camera.x - 20 || p.x > camera.x + viewW + 20) continue;
    if (p.y < camera.y - 20 || p.y > camera.y + viewH + 20) continue;
    ctx.fillStyle = p.tone;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.rx, p.ry, p.rot, 0, Math.PI * 2);
    ctx.fill();
  }

  // Swaying grass blades
  const sway = Math.sin(world.elapsed * 2.1) * 2.4;
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  for (const g of world.grassBlades) {
    if (g.x < camera.x - 20 || g.x > camera.x + viewW + 20) continue;
    if (g.y < camera.y - 20 || g.y > camera.y + viewH + 20) continue;
    const dx = Math.sin(world.elapsed * 2.1 + g.phase) * 2 + sway * 0.3;
    ctx.strokeStyle = g.tone;
    ctx.beginPath();
    ctx.moveTo(g.x, g.y);
    ctx.lineTo(g.x + dx - 2.5, g.y - g.h);
    ctx.moveTo(g.x + 2, g.y);
    ctx.lineTo(g.x + dx + 3.5, g.y - g.h * 0.85);
    ctx.stroke();
  }

  // Wildflowers
  for (const f of world.wildflowers) {
    if (f.x < camera.x - 16 || f.x > camera.x + viewW + 16) continue;
    if (f.y < camera.y - 16 || f.y > camera.y + viewH + 16) continue;
    ctx.fillStyle = f.color;
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff8c8';
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.size * 0.38, 0, Math.PI * 2);
    ctx.fill();
  }

  // Rain puddle rings on meadow during storms
  if (world.rainIntensity > 0.15) {
    ctx.strokeStyle = `rgba(195, 224, 245, ${0.26 * world.rainIntensity})`;
    ctx.lineWidth = 1.3;
    for (let i = 0; i < 24; i++) {
      const rx = camera.x + ((i * 197 + 83) % (viewW - 80)) + 40;
      const ry = camera.y + ((i * 131 + 59) % (viewH - 80)) + 40;
      const pulse = ((world.elapsed * 1.8 + i * 0.37) % 1);
      ctx.beginPath();
      ctx.ellipse(rx, ry, 4 + pulse * 14, 2 + pulse * 6.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  ctx.restore();
}

function drawLake(ctx, world) {
  const { lake } = world;
  // Sandy pebble shoreline
  ctx.fillStyle = '#8b8368';
  ctx.beginPath();
  ctx.ellipse(lake.x, lake.y, lake.rx + 18, lake.ry + 15, 0, 0, Math.PI * 2);
  ctx.fill();

  // Shallow turquoise rim
  ctx.fillStyle = '#3c838b';
  ctx.beginPath();
  ctx.ellipse(lake.x, lake.y, lake.rx + 4, lake.ry + 3, 0, 0, Math.PI * 2);
  ctx.fill();

  // Deep alpine lake gradient
  const waterGrad = ctx.createRadialGradient(
    lake.x - 35,
    lake.y - 25,
    24,
    lake.x,
    lake.y,
    lake.rx
  );
  waterGrad.addColorStop(0, '#2a6f8f');
  waterGrad.addColorStop(0.62, '#1f5373');
  waterGrad.addColorStop(1, '#19415c');
  ctx.fillStyle = waterGrad;
  ctx.beginPath();
  ctx.ellipse(lake.x, lake.y, lake.rx - 10, lake.ry - 9, 0, 0, Math.PI * 2);
  ctx.fill();

  // Gentle animated surface shimmer lines
  ctx.strokeStyle = 'rgba(182, 232, 245, 0.25)';
  ctx.lineWidth = 1.8;
  for (let i = 0; i < 9; i++) {
    const sy = lake.y - lake.ry * 0.55 + i * 20;
    const sx = lake.x - 75 + Math.sin(world.elapsed * 1.4 + i * 1.3) * 28 + (i % 3) * 26;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + 34 + (i % 2) * 16, sy);
    ctx.stroke();
  }

  // Night moon & starlight reflections on water
  const dark = getDarknessLevel(world.timeOfDay);
  if (dark > 0.25) {
    ctx.fillStyle = `rgba(218, 235, 255, ${0.36 * dark})`;
    ctx.beginPath();
    ctx.ellipse(lake.x + 28, lake.y - 28, 26, 11, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(255, 248, 210, ${0.5 * dark})`;
    const shimmerPts = [[-55, -35], [64, -10], [-18, 42], [44, 34], [-72, 16]];
    for (const [rx, ry] of shimmerPts) {
      ctx.beginPath();
      ctx.arc(lake.x + rx, lake.y + ry, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Organic shoreline stones & lakeside reeds around rim
  for (let i = 0; i < 16; i++) {
    const ang = (i * Math.PI * 2) / 16 + 0.12;
    const bx = lake.x + Math.cos(ang) * (lake.rx + 10);
    const by = lake.y + Math.sin(ang) * (lake.ry + 9);
    ctx.fillStyle = i % 2 === 0 ? '#787564' : '#63655b';
    ctx.beginPath();
    ctx.ellipse(bx, by, 8 + (i % 3) * 3, 5 + (i % 2) * 2, ang, 0, Math.PI * 2);
    ctx.fill();
  }
  const reedSpots = [
    [lake.x + lake.rx * 0.86, lake.y - lake.ry * 0.45],
    [lake.x + lake.rx * 0.72, lake.y + lake.ry * 0.68],
    [lake.x - lake.rx * 0.78, lake.y - lake.ry * 0.56],
    [lake.x + lake.rx * 0.25, lake.y - lake.ry * 0.96],
  ];
  for (const [rx, ry] of reedSpots) {
    ctx.strokeStyle = '#3c7a38';
    ctx.lineWidth = 2;
    for (let k = -1; k <= 1; k++) {
      ctx.beginPath();
      ctx.moveTo(rx + k * 5, ry + 4);
      ctx.lineTo(rx + k * 7, ry - 14 - (k === 0 ? 4 : 0));
      ctx.stroke();
    }
    ctx.fillStyle = '#6c4527';
    ctx.beginPath();
    ctx.ellipse(rx, ry - 16, 2.5, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Lily pads & blossoms
  for (const pad of lake.lilies) {
    ctx.fillStyle = '#337544';
    ctx.beginPath();
    ctx.moveTo(pad.x, pad.y);
    ctx.arc(pad.x, pad.y, pad.r, pad.notch + 0.32, pad.notch + Math.PI * 2 - 0.32);
    ctx.closePath();
    ctx.fill();
    if (pad.flower) {
      ctx.fillStyle = '#f2b8cc';
      ctx.beginPath();
      ctx.arc(pad.x + 1, pad.y - 1, pad.r * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe585';
      ctx.beginPath();
      ctx.arc(pad.x + 1, pad.y - 1, pad.r * 0.14, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawCliff(ctx, cliff) {
  // Ground shadow
  ctx.fillStyle = 'rgba(12, 18, 14, 0.38)';
  ctx.beginPath();
  ctx.ellipse(cliff.x + 8, cliff.y + 18, cliff.rx + 10, cliff.ry + 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rock cliff face
  ctx.fillStyle = '#3c4349';
  ctx.beginPath();
  ctx.ellipse(cliff.x, cliff.y + 8, cliff.rx, cliff.ry, 0, 0, Math.PI * 2);
  ctx.fill();

  // Upper rocky ridge
  ctx.fillStyle = cliff.shade;
  ctx.beginPath();
  ctx.ellipse(cliff.x - 4, cliff.y - 8, cliff.rx * 0.92, cliff.ry * 0.84, 0, 0, Math.PI * 2);
  ctx.fill();

  // Mossy granite plateau top
  ctx.fillStyle = '#5c6b58';
  ctx.beginPath();
  ctx.ellipse(cliff.x - 8, cliff.y - 16, cliff.rx * 0.72, cliff.ry * 0.56, 0, 0, Math.PI * 2);
  ctx.fill();

  // Facet highlight lines
  ctx.strokeStyle = 'rgba(210, 224, 232, 0.2)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cliff.x - 6, cliff.y - 10, cliff.rx * 0.55, Math.PI * 1.15, Math.PI * 1.75);
  ctx.stroke();
}

function drawResourceNode(ctx, node, elapsed) {
  ctx.save();
  const shake = node.wobble > 0 ? Math.sin(elapsed * 45 + node.x) * node.wobble * 6 : 0;
  ctx.translate(node.x + shake, node.y);

  if (node.type === 'pine' || node.type === 'oak') {
    if (node.depleted) {
      // Chopped tree stump — unmistakable evidence of gathering
      ctx.fillStyle = 'rgba(10, 14, 10, 0.34)';
      ctx.beginPath();
      ctx.ellipse(3, 5, 19, 11, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#5a3a22';
      ctx.beginPath();
      ctx.ellipse(0, 2, 15, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#d4a66a';
      ctx.beginPath();
      ctx.ellipse(0, -3, 13, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#8f6336';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(0, -3, 8, 4.8, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, -3, 3.5, 2.2, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return;
    }

    const s = node.scale;
    // Soft shadow
    ctx.fillStyle = 'rgba(10, 17, 10, 0.36)';
    ctx.beginPath();
    ctx.ellipse(9 * s, 9 * s, 32 * s, 18 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Trunk
    ctx.fillStyle = '#5c3c24';
    ctx.fillRect(-7 * s, -16 * s, 14 * s, 26 * s);
    ctx.fillStyle = '#754e30';
    ctx.fillRect(-5 * s, -15 * s, 5 * s, 24 * s);

    if (node.type === 'pine') {
      // Multi-tiered evergreen boughs
      const tiers = [
        { y: -14, r: 34, color: '#1f4a2a', hi: '#2f6b3a' },
        { y: -32, r: 27, color: '#275c32', hi: '#3c8046' },
        { y: -48, r: 19, color: '#32703c', hi: '#529c54' },
      ];
      for (const t of tiers) {
        ctx.fillStyle = t.color;
        ctx.beginPath();
        const spikes = 9;
        for (let i = 0; i < spikes * 2; i++) {
          const ang = (i * Math.PI) / spikes;
          const rad = (i % 2 === 0 ? t.r : t.r * 0.72) * s;
          const px = Math.cos(ang) * rad;
          const py = t.y * s + Math.sin(ang) * rad * 0.78;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();

        // Sunlit top-left highlight crown
        ctx.fillStyle = t.hi;
        ctx.beginPath();
        ctx.ellipse(-4 * s, (t.y - 4) * s, t.r * 0.56 * s, t.r * 0.38 * s, -0.3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Lush oak leafy canopy
      const lobes = [
        [-18, -28, 21, '#295b2a'],
        [18, -26, 20, '#234f25'],
        [0, -40, 24, '#2f6b2e'],
        [-11, -38, 17, '#468a3d'],
        [10, -35, 16, '#397834'],
        [-6, -45, 12, '#68ad4d'],
      ];
      for (const [lx, ly, lr, col] of lobes) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(lx * s, ly * s, lr * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Show mini chop progress bar when damaged
    if (node.hp < node.maxHp && node.hp > 0) {
      drawMiniHealthBar(ctx, 0, -68 * s, 38, node.hp / node.maxHp, '#f2c15a');
    }
  } else if (node.type === 'flint') {
    if (node.depleted) {
      ctx.fillStyle = '#5f676e';
      ctx.beginPath();
      ctx.ellipse(-4, 2, 7, 4.5, 0.2, 0, Math.PI * 2);
      ctx.ellipse(7, 4, 5.5, 3.5, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }
    const s = node.scale;
    ctx.fillStyle = 'rgba(10, 14, 12, 0.34)';
    ctx.beginPath();
    ctx.ellipse(4 * s, 7 * s, 26 * s, 14 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Faceted dark flint outcrop
    ctx.fillStyle = '#4e5861';
    ctx.beginPath();
    ctx.moveTo(-22 * s, 6 * s);
    ctx.lineTo(-14 * s, -16 * s);
    ctx.lineTo(4 * s, -22 * s);
    ctx.lineTo(22 * s, -6 * s);
    ctx.lineTo(18 * s, 9 * s);
    ctx.lineTo(-8 * s, 12 * s);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#74828f';
    ctx.beginPath();
    ctx.moveTo(-14 * s, -16 * s);
    ctx.lineTo(4 * s, -22 * s);
    ctx.lineTo(10 * s, -6 * s);
    ctx.lineTo(-8 * s, -2 * s);
    ctx.closePath();
    ctx.fill();

    // Pale flint glint streaks
    ctx.strokeStyle = '#d4e2ee';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-8 * s, -13 * s);
    ctx.lineTo(2 * s, -17 * s);
    ctx.moveTo(5 * s, -7 * s);
    ctx.lineTo(13 * s, -4 * s);
    ctx.stroke();

    if (node.hp < node.maxHp) {
      drawMiniHealthBar(ctx, 0, -30 * s, 34, node.hp / node.maxHp, '#a8c6e0');
    }
  } else if (node.type === 'berry') {
    const s = node.scale;
    ctx.fillStyle = 'rgba(10, 16, 10, 0.28)';
    ctx.beginPath();
    ctx.ellipse(3 * s, 6 * s, 21 * s, 12 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    const bushLobes = [
      [-10, -2, 13, '#285e2b'],
      [10, -1, 12, '#224f25'],
      [0, -9, 14, '#357536'],
      [-5, -11, 9, '#4c9445'],
    ];
    for (const [bx, by, br, col] of bushLobes) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(bx * s, by * s, br * s, 0, Math.PI * 2);
      ctx.fill();
    }

    if (!node.depleted) {
      const berries = [
        [-9, -6],
        [-2, -13],
        [7, -8],
        [10, 0],
        [-3, 1],
        [4, -3],
      ];
      for (const [bx, by] of berries) {
        ctx.fillStyle = '#c82964';
        ctx.beginPath();
        ctx.arc(bx * s, by * s, 3.6 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ff8cb7';
        ctx.beginPath();
        ctx.arc((bx - 1) * s, (by - 1) * s, 1.3 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  ctx.restore();
}

function drawStructure(ctx, st, elapsed) {
  ctx.save();
  ctx.translate(st.x, st.y);

  if (st.type === 'campfire') {
    // Warm firelight ground halo
    if (st.fuel > 0) {
      const pulse = 0.94 + Math.sin(elapsed * 8.5) * 0.06;
      const glow = ctx.createRadialGradient(0, -2, 6, 0, -2, 72 * pulse);
      glow.addColorStop(0, 'rgba(255, 170, 58, 0.48)');
      glow.addColorStop(0.55, 'rgba(255, 118, 32, 0.18)');
      glow.addColorStop(1, 'rgba(255, 96, 16, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, -2, 72 * pulse, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ash pit
    ctx.fillStyle = '#25211e';
    ctx.beginPath();
    ctx.ellipse(0, 2, 23, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    // Stone ring
    for (let i = 0; i < 9; i++) {
      const a = (i * Math.PI * 2) / 9;
      const sx = Math.cos(a) * 21;
      const sy = Math.sin(a) * 14 + 2;
      ctx.fillStyle = i % 2 === 0 ? '#798188' : '#616970';
      ctx.beginPath();
      ctx.ellipse(sx, sy, 6.5, 4.8, a, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#9aa3aa';
      ctx.beginPath();
      ctx.ellipse(sx - 1.5, sy - 1.2, 2.5, 1.6, a, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crossed firewood logs
    ctx.strokeStyle = '#5c3820';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-14, 7);
    ctx.lineTo(14, -5);
    ctx.moveTo(-13, -5);
    ctx.lineTo(14, 7);
    ctx.stroke();

    // Wooden roasting spit over fire
    ctx.strokeStyle = '#7d5432';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-26, 6);
    ctx.lineTo(-22, -22);
    ctx.moveTo(26, 6);
    ctx.lineTo(22, -22);
    ctx.moveTo(-23, -19);
    ctx.lineTo(23, -19);
    ctx.stroke();

    // Sizzling venison roast hanging on spit
    if (st.spitMeat) {
      ctx.fillStyle = '#a8472a';
      ctx.beginPath();
      ctx.ellipse(0, -19, 9, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e08b4f';
      ctx.beginPath();
      ctx.ellipse(-2, -20.5, 4.5, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Layered crackling flames
    if (st.fuel > 0) {
      const fScale = 0.72 + (st.fuel / 100) * 0.42;
      const sway = Math.sin(elapsed * 12) * 3.5;

      // Outer crimson-orange flame
      ctx.fillStyle = '#ff6a1f';
      ctx.beginPath();
      ctx.moveTo(-13 * fScale, 2);
      ctx.quadraticCurveTo(-15 * fScale, -16 * fScale, sway, -34 * fScale);
      ctx.quadraticCurveTo(15 * fScale, -16 * fScale, 13 * fScale, 2);
      ctx.closePath();
      ctx.fill();

      // Mid golden flame
      ctx.fillStyle = '#ffb533';
      ctx.beginPath();
      ctx.moveTo(-8.5 * fScale, 2);
      ctx.quadraticCurveTo(-9 * fScale, -12 * fScale, -sway * 0.6, -24 * fScale);
      ctx.quadraticCurveTo(9 * fScale, -12 * fScale, 8.5 * fScale, 2);
      ctx.closePath();
      ctx.fill();

      // White-yellow core
      ctx.fillStyle = '#fff5b8';
      ctx.beginPath();
      ctx.ellipse(0, -4 * fScale, 4.6 * fScale, 7.2 * fScale, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (st.type === 'palisade') {
    ctx.rotate(st.angle || 0);
    // Shadow
    ctx.fillStyle = 'rgba(10, 15, 10, 0.36)';
    ctx.beginPath();
    ctx.ellipse(4, 10, 26, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Horizontal cross-beam
    ctx.fillStyle = '#6c4828';
    ctx.fillRect(-23, -10, 46, 7);

    // 4 sharpened timber stakes
    const xs = [-17, -6, 6, 17];
    for (const sx of xs) {
      ctx.fillStyle = '#8b5e34';
      ctx.fillRect(sx - 4.5, -24, 9, 30);
      ctx.fillStyle = '#a87544';
      ctx.fillRect(sx - 3.5, -24, 3.5, 29);

      // Sharpened point tip
      ctx.fillStyle = '#d4a66a';
      ctx.beginPath();
      ctx.moveTo(sx - 4.5, -24);
      ctx.lineTo(sx, -35);
      ctx.lineTo(sx + 4.5, -24);
      ctx.closePath();
      ctx.fill();

      // Lash rope
      ctx.strokeStyle = '#d9be8b';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(sx - 5, -7);
      ctx.lineTo(sx + 5, -7);
      ctx.stroke();
    }

    if (st.hp < st.maxHp) {
      drawMiniHealthBar(ctx, 0, -42, 36, st.hp / st.maxHp, '#f0a650');
    }
  } else if (st.type === 'shelter') {
    // Timber A-Frame Refuge Lodge
    ctx.fillStyle = 'rgba(10, 15, 10, 0.42)';
    ctx.beginPath();
    ctx.ellipse(8, 18, 56, 30, 0, 0, Math.PI * 2);
    ctx.fill();

    // Timber platform floor
    ctx.fillStyle = '#6b4a2b';
    roundRectPath(ctx, -46, -12, 92, 42, 6);
    ctx.fill();

    // Warm woven bedroll visible under eaves
    ctx.fillStyle = '#a64d36';
    roundRectPath(ctx, -32, 4, 34, 18, 4);
    ctx.fill();
    ctx.fillStyle = '#dec496';
    roundRectPath(ctx, -30, 6, 10, 14, 3);
    ctx.fill();

    // Corner support posts
    ctx.fillStyle = '#52341c';
    ctx.fillRect(-44, -22, 8, 48);
    ctx.fillRect(36, -22, 8, 48);

    // Sloped shingled timber roof
    ctx.fillStyle = '#7f522d';
    ctx.beginPath();
    ctx.moveTo(-54, 0);
    ctx.lineTo(-42, -48);
    ctx.lineTo(42, -48);
    ctx.lineTo(54, 0);
    ctx.closePath();
    ctx.fill();

    // Roof shingle ribs & sunlit ridge
    ctx.strokeStyle = '#543319';
    ctx.lineWidth = 2;
    for (let rx = -34; rx <= 34; rx += 14) {
      ctx.beginPath();
      ctx.moveTo(rx, -47);
      ctx.lineTo(rx * 1.18, -1);
      ctx.stroke();
    }
    ctx.strokeStyle = '#b9834c';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-43, -48);
    ctx.lineTo(43, -48);
    ctx.stroke();

    // Small leaf moss tuft on roof
    drawLeafAccent(ctx, -26, -34, -0.4, 0.9);
    drawLeafAccent(ctx, 18, -22, 0.3, 0.8);

    // Warm hanging lantern at shelter corner
    const lanternGlow = ctx.createRadialGradient(34, -4, 2, 34, -4, 26);
    lanternGlow.addColorStop(0, 'rgba(255, 224, 130, 0.9)');
    lanternGlow.addColorStop(1, 'rgba(255, 170, 52, 0)');
    ctx.fillStyle = lanternGlow;
    ctx.beginPath();
    ctx.arc(34, -4, 26, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffdf78';
    ctx.beginPath();
    ctx.arc(34, -4, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawDrop(ctx, drop, elapsed) {
  const bob = Math.sin(elapsed * 4.5 + drop.x * 0.1) * 2.5;
  ctx.save();
  ctx.translate(drop.x, drop.y + bob);

  // Bright pickup glow ring so gathered loot pops cleanly
  ctx.fillStyle = 'rgba(255, 232, 148, 0.28)';
  ctx.beginPath();
  ctx.arc(0, 0, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 232, 148, 0.65)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, 13, 0, Math.PI * 2);
  ctx.stroke();

  drawItemIcon(ctx, drop.kind === 'rawMeat' ? 'meat' : drop.kind, 0, 0, 0.72);
  ctx.restore();
}

function drawCreature(ctx, c, elapsed) {
  ctx.save();
  ctx.translate(c.x, c.y);

  const strideBob = Math.sin(c.stride * 2.4) * 2.2;
  const flip = Math.cos(c.facing) < 0 ? -1 : 1;

  if (c.kind === 'wolf') {
    ctx.scale(1.22, 1.22);

    // Lunge danger telegraph ring under aggressive wolf
    if (c.telegraph > 0.15) {
      ctx.strokeStyle = `rgba(255, 76, 66, ${0.5 + c.telegraph * 0.5})`;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.ellipse(0, 6, 27 + c.telegraph * 6, 15 + c.telegraph * 3.5, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Red claw slash arcs when mid-lunge
      if (c.telegraph > 0.6) {
        ctx.save();
        ctx.rotate(c.facing);
        ctx.strokeStyle = 'rgba(255, 118, 96, 0.92)';
        ctx.lineWidth = 3.2;
        for (let k = -1; k <= 1; k++) {
          ctx.beginPath();
          ctx.arc(15, k * 6, 18, -0.55, 0.55);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // Shadow
    ctx.fillStyle = 'rgba(8, 12, 10, 0.45)';
    ctx.beginPath();
    ctx.ellipse(0, 9, 23, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.scale(flip, 1);
    ctx.translate(0, strideBob);

    // Bushy wolf tail with pale tip
    ctx.fillStyle = '#38404a';
    ctx.beginPath();
    ctx.moveTo(-16, -2);
    ctx.quadraticCurveTo(-30, -11, -33, 2);
    ctx.quadraticCurveTo(-24, 6, -15, 3);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#9aa7b5';
    ctx.beginPath();
    ctx.arc(-29, 0, 3.6, 0, Math.PI * 2);
    ctx.fill();

    // Animated legs
    const legSwing = Math.sin(c.stride * 2.4) * 5;
    ctx.strokeStyle = '#252b33';
    ctx.lineWidth = 4.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-10, 4);
    ctx.lineTo(-12 - legSwing, 13);
    ctx.moveTo(-4, 4);
    ctx.lineTo(-3 + legSwing, 13);
    ctx.moveTo(8, 4);
    ctx.lineTo(10 + legSwing, 13);
    ctx.moveTo(13, 4);
    ctx.lineTo(12 - legSwing, 13);
    ctx.stroke();

    // Sleek timber wolf torso with crisp rim outline
    ctx.fillStyle = c.hurtFlash > 0.2 ? '#e67c73' : '#535e6b';
    ctx.strokeStyle = '#1b2026';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, -1, 20, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Silver-grey ridge & shoulder ruff / mane
    ctx.fillStyle = c.hurtFlash > 0.2 ? '#f4b0a8' : '#8b97a6';
    ctx.beginPath();
    ctx.ellipse(8, -4, 11, 9.5, 0.2, 0, Math.PI * 2);
    ctx.fill();

    // Wolf head & pointed snout
    ctx.fillStyle = c.hurtFlash > 0.2 ? '#e67c73' : '#454f5c';
    ctx.beginPath();
    ctx.ellipse(18, -6, 10, 8, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Snout
    ctx.beginPath();
    ctx.moveTo(22, -9);
    ctx.lineTo(33, -4);
    ctx.lineTo(24, 0);
    ctx.closePath();
    ctx.fill();

    // White fangs when lunging or stalking
    if (c.aiState === 'lunge' || c.telegraph > 0.25) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(26, -3);
      ctx.lineTo(28.5, 1.5);
      ctx.lineTo(30, -3);
      ctx.fill();
    }

    // Pointed triangular ears
    ctx.fillStyle = '#2d343d';
    ctx.beginPath();
    ctx.moveTo(12, -12);
    ctx.lineTo(15, -23);
    ctx.lineTo(19, -12);
    ctx.moveTo(18, -11);
    ctx.lineTo(22, -21);
    ctx.lineTo(24, -10);
    ctx.fill();

    // Piercing glowing predator eye
    ctx.fillStyle = c.aiState === 'lunge' ? '#ff4f3d' : '#ffcf48';
    ctx.beginPath();
    ctx.arc(21.5, -8, 2.7, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    if (c.hp < c.maxHp) {
      drawMiniHealthBar(ctx, 0, -28, 36, c.hp / c.maxHp, '#ff5f56');
    }
  } else if (c.kind === 'stag') {
    // Antlered Forest Stag
    ctx.fillStyle = 'rgba(10, 15, 10, 0.34)';
    ctx.beginPath();
    ctx.ellipse(0, 10, 22, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.scale(flip, 1);
    ctx.translate(0, strideBob * 0.7);

    // Slender legs
    ctx.strokeStyle = '#5a3a22';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-10, 4);
    ctx.lineTo(-11, 16);
    ctx.moveTo(-4, 4);
    ctx.lineTo(-3, 16);
    ctx.moveTo(9, 4);
    ctx.lineTo(10, 16);
    ctx.moveTo(14, 4);
    ctx.lineTo(13, 16);
    ctx.stroke();

    // White tail tuft
    ctx.fillStyle = '#f2ede2';
    ctx.beginPath();
    ctx.arc(-19, -2, 4, 0, Math.PI * 2);
    ctx.fill();

    // Chestnut body
    ctx.fillStyle = c.hurtFlash > 0.2 ? '#e68c7d' : '#9c6239';
    ctx.beginPath();
    ctx.ellipse(0, -1, 19, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Pale belly highlight
    ctx.fillStyle = '#cfa278';
    ctx.beginPath();
    ctx.ellipse(0, 3, 13, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Upright neck & head
    ctx.fillStyle = '#8b542e';
    ctx.beginPath();
    ctx.ellipse(15, -10, 6, 10, 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(20, -17, 7.5, 5, 0.1, 0, Math.PI * 2);
    ctx.fill();

    // Branching ivory antlers
    ctx.strokeStyle = '#e8dec6';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(17, -21);
    ctx.lineTo(13, -34);
    ctx.lineTo(8, -38);
    ctx.moveTo(13, -30);
    ctx.lineTo(18, -36);
    ctx.moveTo(20, -21);
    ctx.lineTo(25, -33);
    ctx.lineTo(30, -37);
    ctx.moveTo(24, -29);
    ctx.lineTo(21, -35);
    ctx.stroke();

    // Dark eye
    ctx.fillStyle = '#1b1410';
    ctx.beginPath();
    ctx.arc(22.5, -18, 1.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  } else {
    // Meadow Rabbit
    const hop = Math.abs(Math.sin(elapsed * 5 + c.stride)) * 3;
    ctx.fillStyle = 'rgba(10, 15, 10, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 6, 11, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.scale(flip, 1);
    ctx.translate(0, -hop);

    // Cotton tail
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-10, 0, 3.8, 0, Math.PI * 2);
    ctx.fill();

    // Plump taupe body
    ctx.fillStyle = '#c8b498';
    ctx.beginPath();
    ctx.ellipse(0, 0, 9.5, 6.8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Head
    ctx.fillStyle = '#d8c5a8';
    ctx.beginPath();
    ctx.arc(8, -4, 5.5, 0, Math.PI * 2);
    ctx.fill();

    // Long upright ears
    ctx.fillStyle = '#c8b498';
    ctx.beginPath();
    ctx.ellipse(6, -13, 2.3, 6.5, -0.18, 0, Math.PI * 2);
    ctx.ellipse(10, -13, 2.2, 6.2, 0.16, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#221c18';
    ctx.beginPath();
    ctx.arc(10.5, -5, 1.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

function drawPlayer(ctx, player, elapsed) {
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.scale(1.16, 1.16);

  // Soft ground shadow
  ctx.fillStyle = 'rgba(8, 13, 9, 0.44)';
  ctx.beginPath();
  ctx.ellipse(0, 13, 18, 9.5, 0, 0, Math.PI * 2);
  ctx.fill();

  const stride = Math.sin(player.walkCycle) * 4.5;
  const facingLeft = Math.cos(player.facing) < 0;

  // Boots
  ctx.fillStyle = '#3d281a';
  ctx.beginPath();
  ctx.ellipse(-6, 10 + stride * 0.4, 5, 3.5, 0, 0, Math.PI * 2);
  ctx.ellipse(6, 10 - stride * 0.4, 5, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Leather survival backpack behind torso
  ctx.fillStyle = '#754b27';
  ctx.strokeStyle = '#321e0f';
  ctx.lineWidth = 1.6;
  roundRectPath(ctx, facingLeft ? 4 : -16, -14, 12, 18, 4);
  ctx.fill();
  ctx.stroke();

  // Forest-emerald hooded ranger cloak & tunic with crisp dark outline
  ctx.fillStyle = player.hurtFlash > 0.25 ? '#e0635a' : '#2f7349';
  ctx.strokeStyle = '#14291b';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-14, 8);
  ctx.quadraticCurveTo(-16, -10, 0, -18);
  ctx.quadraticCurveTo(16, -10, 14, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Ochre cloak hem & leather belt buckle
  ctx.strokeStyle = '#e0af5e';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-12, 6);
  ctx.quadraticCurveTo(0, 10, 12, 6);
  ctx.stroke();
  ctx.fillStyle = '#4c301c';
  ctx.fillRect(-11, -2, 22, 3.5);
  ctx.fillStyle = '#f2c866';
  ctx.fillRect(-2.5, -2.5, 5, 4.5);

  // Ranger head & hood
  ctx.fillStyle = '#f2c89e';
  ctx.beginPath();
  ctx.arc(0, -17, 9.5, 0, Math.PI * 2);
  ctx.fill();

  // Hood arch
  ctx.fillStyle = player.hurtFlash > 0.25 ? '#c74c44' : '#255738';
  ctx.beginPath();
  ctx.arc(0, -19, 10.6, Math.PI * 0.92, Math.PI * 2.08);
  ctx.closePath();
  ctx.fill();

  // Eyes facing look direction
  const eyeOffX = Math.cos(player.facing) * 3.5;
  const eyeOffY = Math.sin(player.facing) * 1.5;
  ctx.fillStyle = '#1d1612';
  ctx.beginPath();
  ctx.arc(eyeOffX - 2.4, -15 + eyeOffY, 1.6, 0, Math.PI * 2);
  ctx.arc(eyeOffX + 2.4, -15 + eyeOffY, 1.6, 0, Math.PI * 2);
  ctx.fill();

  // Active held tool / torch + dynamic swing arc
  const swingProg = player.swingTimer > 0 ? 1 - player.swingTimer / Math.max(0.01, player.swingDuration) : 0;
  const swingSweep = player.swingTimer > 0 ? (-1.1 + swingProg * 2.2) : 0;
  const handAngle = player.facing + swingSweep;

  ctx.save();
  ctx.translate(0, -4);
  ctx.rotate(handAngle);

  if (isHoldingLitTorch(player)) {
    // Pitch Torch with flickering flame
    ctx.strokeStyle = '#734a28';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(8, 2);
    ctx.lineTo(27, -2);
    ctx.stroke();

    ctx.fillStyle = '#3d2c22';
    ctx.beginPath();
    ctx.arc(27, -2, 4.5, 0, Math.PI * 2);
    ctx.fill();

    const flick = 1 + Math.sin(elapsed * 18) * 0.14;
    ctx.fillStyle = '#ff7d24';
    ctx.beginPath();
    ctx.arc(31, -3, 7.5 * flick, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe47a';
    ctx.beginPath();
    ctx.arc(30, -3, 4.2 * flick, 0, Math.PI * 2);
    ctx.fill();
  } else if (isHoldingAxe(player)) {
    // Flint Axe
    ctx.strokeStyle = '#8b5e34';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(6, 4);
    ctx.lineTo(28, -4);
    ctx.stroke();

    // Chipped flint axe blade
    ctx.fillStyle = '#9aa8b5';
    ctx.beginPath();
    ctx.moveTo(22, -6);
    ctx.lineTo(31, -14);
    ctx.lineTo(35, -3);
    ctx.lineTo(25, 1);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#eef5fb';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(31, -13);
    ctx.lineTo(34, -3);
    ctx.stroke();
  } else {
    // Bare hand / tool grip
    ctx.fillStyle = '#e5b98e';
    ctx.beginPath();
    ctx.arc(16, 0, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Bright curved slash arc during chop/combat swing
  if (player.swingTimer > 0) {
    ctx.save();
    ctx.rotate(player.swingAngle);
    ctx.strokeStyle = 'rgba(255, 245, 200, 0.85)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(8, -2, 36, -0.95, 0.85);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 198, 92, 0.45)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(8, -2, 32, -0.75, 0.65);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

function drawMiniHealthBar(ctx, x, y, w, ratio, fillColor) {
  const clamped = Math.max(0, Math.min(1, ratio));
  ctx.fillStyle = 'rgba(15, 18, 15, 0.78)';
  roundRectPath(ctx, x - w * 0.5, y, w, 6, 3);
  ctx.fill();
  ctx.fillStyle = fillColor;
  roundRectPath(ctx, x - w * 0.5 + 1, y + 1, (w - 2) * clamped, 4, 2);
  ctx.fill();
}

function drawPlacementPreview(ctx, state) {
  if (!state.placingType) return;
  const worldX = state.input.mouseX + state.camera.x;
  const worldY = state.input.mouseY + state.camera.y;
  const valid = canPlaceStructureAt(
    state.placingType,
    worldX,
    worldY,
    state.world,
    state.player,
    state.structures
  );

  ctx.save();
  ctx.translate(worldX - state.camera.x, worldY - state.camera.y);
  ctx.globalAlpha = 0.65;
  ctx.fillStyle = valid ? 'rgba(116, 232, 134, 0.25)' : 'rgba(255, 92, 82, 0.28)';
  ctx.strokeStyle = valid ? '#8df59e' : '#ff7b73';
  ctx.lineWidth = 2.4;
  ctx.setLineDash([6, 4]);
  const r = state.placingType === 'shelter' ? 48 : 26;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);

  const angle = Math.atan2(worldY - state.player.y, worldX - state.player.x) + Math.PI / 2;
  drawStructure(ctx, { type: state.placingType, x: 0, y: 0, angle, fuel: 90, hp: 100, maxHp: 100, spitMeat: true }, state.world.elapsed);
  ctx.restore();
}

function drawLightingAndWeather(ctx, renderer, state) {
  const { world, player, structures, creatures, camera } = state;
  const { width, height, lightCanvas, lightCtx } = renderer;

  // Dusk warm golden amber wash
  const dusk = getDuskWarmth(world.timeOfDay);
  if (dusk > 0.02) {
    ctx.fillStyle = `rgba(232, 118, 42, ${dusk * 0.24})`;
    ctx.fillRect(0, 0, width, height);
  }

  // Night atmospheric darkness + carved warm firelight pools
  const darkness = getDarknessLevel(world.timeOfDay);
  if (darkness > 0.03) {
    lightCtx.clearRect(0, 0, width, height);
    lightCtx.globalCompositeOperation = 'source-over';
    lightCtx.fillStyle = `rgba(7, 14, 34, ${darkness * 0.92})`;
    lightCtx.fillRect(0, 0, width, height);

    // Punch warm holes in night darkness for Campfires, Shelters, and held Pitch Torch
    lightCtx.globalCompositeOperation = 'destination-out';

    const punchLight = (sx, sy, radius, strength = 1) => {
      const grad = lightCtx.createRadialGradient(sx, sy, radius * 0.12, sx, sy, radius);
      grad.addColorStop(0, `rgba(0, 0, 0, ${strength})`);
      grad.addColorStop(0.55, `rgba(0, 0, 0, ${strength * 0.72})`);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      lightCtx.fillStyle = grad;
      lightCtx.beginPath();
      lightCtx.arc(sx, sy, radius, 0, Math.PI * 2);
      lightCtx.fill();
    };

    // Subtle moonlit personal aura so ranger never vanishes
    punchLight(player.x - camera.x, player.y - camera.y, 125, 0.42);

    if (isHoldingLitTorch(player)) {
      const flicker = 1 + Math.sin(world.elapsed * 14) * 0.04;
      punchLight(player.x - camera.x, player.y - camera.y, 235 * flicker, 0.96);
    }

    for (const st of structures) {
      const sx = st.x - camera.x;
      const sy = st.y - camera.y;
      if (st.type === 'campfire' && st.fuel > 0) {
        const flicker = 1 + Math.sin(world.elapsed * 11 + st.x) * 0.045;
        punchLight(sx, sy, (st.lightRadius || 260) * flicker, 1.0);
      } else if (st.type === 'shelter') {
        punchLight(sx + 30, sy - 6, 130, 0.72);
      }
    }

    ctx.drawImage(lightCanvas, 0, 0);

    // Warm additive firelight tint over lit areas
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const st of structures) {
      if (st.type === 'campfire' && st.fuel > 0) {
        const sx = st.x - camera.x;
        const sy = st.y - camera.y;
        const r = (st.lightRadius || 250) * 0.78;
        const warm = ctx.createRadialGradient(sx, sy, 8, sx, sy, r);
        warm.addColorStop(0, `rgba(255, 165, 62, ${0.34 * darkness})`);
        warm.addColorStop(0.55, `rgba(255, 108, 30, ${0.14 * darkness})`);
        warm.addColorStop(1, 'rgba(255, 92, 16, 0)');
        ctx.fillStyle = warm;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (isHoldingLitTorch(player)) {
      const px = player.x - camera.x;
      const py = player.y - camera.y;
      const warm = ctx.createRadialGradient(px, py, 6, px, py, 165);
      warm.addColorStop(0, `rgba(255, 178, 72, ${0.3 * darkness})`);
      warm.addColorStop(1, 'rgba(255, 110, 28, 0)');
      ctx.fillStyle = warm;
      ctx.beginPath();
      ctx.arc(px, py, 165, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Glowing wolf eyes visible even through deep night shadows!
    for (const c of creatures) {
      if (c.kind !== 'wolf') continue;
      const sx = c.x - camera.x;
      const sy = c.y - camera.y;
      if (sx < -30 || sx > width + 30 || sy < -30 || sy > height + 30) continue;
      const flip = Math.cos(c.facing) < 0 ? -1 : 1;
      const ex = sx + flip * 26;
      const ey = sy - 10;
      ctx.fillStyle = c.aiState === 'lunge' ? '#ff4a3a' : '#ffd24d';
      ctx.beginPath();
      ctx.arc(ex, ey, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c.aiState === 'lunge' ? 'rgba(255, 74, 58, 0.42)' : 'rgba(255, 210, 77, 0.38)';
      ctx.beginPath();
      ctx.arc(ex, ey, 11, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle moonlit starlight glints in the darkest outer canopy corners at night
    if (darkness > 0.5 && world.rainIntensity < 0.2) {
      ctx.fillStyle = `rgba(240, 246, 255, ${0.42 * darkness})`;
      for (let i = 0; i < 18; i++) {
        const star = world.stars[i];
        const sx = star.x * width;
        const sy = star.y * 200;
        const distFromCenter = Math.hypot(sx - width * 0.5, sy - height * 0.5);
        if (distFromCenter < 340) continue;
        const twinkle = 0.65 + Math.sin(world.elapsed * 3 + star.phase) * 0.35;
        ctx.beginPath();
        ctx.arc(sx, sy, star.r * twinkle, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Storm rain streaks & cool slate mist
  if (world.rainIntensity > 0.04) {
    ctx.fillStyle = `rgba(24, 42, 62, ${world.rainIntensity * 0.22})`;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = `rgba(196, 226, 250, ${0.52 * world.rainIntensity})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (const drop of world.rainDrops) {
      ctx.moveTo(drop.x, drop.y);
      ctx.lineTo(drop.x - drop.len * 0.28, drop.y + drop.len);
    }
    ctx.stroke();
  }

  // Red danger vignette when hurt or critical HP
  const dangerAlpha = Math.max(
    player.hurtFlash * 0.42,
    player.health < 35 ? (1 - player.health / 35) * 0.32 : 0
  );
  if (dangerAlpha > 0.02) {
    const vig = ctx.createRadialGradient(
      width * 0.5,
      height * 0.5,
      height * 0.3,
      width * 0.5,
      height * 0.5,
      width * 0.62
    );
    vig.addColorStop(0, 'rgba(180, 22, 18, 0)');
    vig.addColorStop(1, `rgba(195, 26, 22, ${dangerAlpha})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
  }
}

function drawOffscreenThreatIndicators(ctx, state, viewW, viewH) {
  const alerts = getOffscreenThreats(state.creatures, state.camera, viewW, viewH);
  if (alerts.length === 0) return;

  const cx = viewW * 0.5;
  const cy = viewH * 0.5;
  const marginX = viewW * 0.5 - 46;
  const marginY = viewH * 0.5 - 52;

  for (const alert of alerts) {
    const dx = Math.cos(alert.angle);
    const dy = Math.sin(alert.angle);
    const scale = Math.min(
      Math.abs(marginX / (Math.abs(dx) < 0.001 ? 0.001 : dx)),
      Math.abs(marginY / (Math.abs(dy) < 0.001 ? 0.001 : dy))
    );
    const px = cx + dx * scale;
    const py = cy + dy * scale;

    ctx.save();
    ctx.translate(px, py);

    // Pulsing crimson threat badge
    ctx.fillStyle = 'rgba(196, 36, 32, 0.92)';
    ctx.strokeStyle = '#ffd5c2';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Directional chevron arrow
    ctx.save();
    ctx.rotate(alert.angle);
    ctx.fillStyle = '#fff2d6';
    ctx.beginPath();
    ctx.moveTo(26, 0);
    ctx.lineTo(13, -8);
    ctx.lineTo(13, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#fff5e0';
    ctx.font = 'bold 14px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 0, 1);

    ctx.restore();
  }
}

function drawItemIcon(ctx, key, cx, cy, scale = 1) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  if (key === 'wood') {
    // Bundled timber logs
    ctx.fillStyle = '#8b5a2f';
    roundRectPath(ctx, -16, -6, 30, 11, 4);
    ctx.fill();
    ctx.fillStyle = '#a9703c';
    roundRectPath(ctx, -12, -13, 28, 10, 4);
    ctx.fill();
    ctx.fillStyle = '#dfb57a';
    ctx.beginPath();
    ctx.ellipse(14, -1, 4, 5, 0, 0, Math.PI * 2);
    ctx.ellipse(16, -8, 3.6, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (key === 'flint') {
    // Faceted flint stone
    ctx.fillStyle = '#6c7a86';
    ctx.beginPath();
    ctx.moveTo(-14, 7);
    ctx.lineTo(-8, -11);
    ctx.lineTo(7, -14);
    ctx.lineTo(15, 2);
    ctx.lineTo(4, 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#b9c9d6';
    ctx.beginPath();
    ctx.moveTo(-7, -10);
    ctx.lineTo(6, -13);
    ctx.lineTo(5, 0);
    ctx.lineTo(-6, 1);
    ctx.closePath();
    ctx.fill();
  } else if (key === 'berries') {
    // Leafy berry cluster
    ctx.fillStyle = '#4e9642';
    ctx.beginPath();
    ctx.ellipse(-6, -10, 8, 4, -0.5, 0, Math.PI * 2);
    ctx.ellipse(6, -10, 8, 4, 0.5, 0, Math.PI * 2);
    ctx.fill();
    const pts = [[-7, -1], [7, -1], [0, -5], [-4, 7], [5, 7]];
    for (const [bx, by] of pts) {
      ctx.fillStyle = '#d12c6a';
      ctx.beginPath();
      ctx.arc(bx, by, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff9ec2';
      ctx.beginPath();
      ctx.arc(bx - 1.6, by - 1.6, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (key === 'meat' || key === 'roast') {
    // Roasted venison haunch / drumstick
    ctx.fillStyle = '#efe5d1';
    roundRectPath(ctx, 4, -2, 13, 5, 2.5);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(16, -2, 3.2, 0, Math.PI * 2);
    ctx.arc(16, 3, 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#b94c2c';
    ctx.beginPath();
    ctx.ellipse(-4, 0, 12, 9, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e88b54';
    ctx.beginPath();
    ctx.ellipse(-6, -2.5, 6, 3.2, -0.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (key === 'torch') {
    // Burning Pitch Torch
    ctx.strokeStyle = '#8b5a2f';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-10, 13);
    ctx.lineTo(5, -4);
    ctx.stroke();

    ctx.fillStyle = '#ff701f';
    ctx.beginPath();
    ctx.moveTo(0, -3);
    ctx.quadraticCurveTo(3, -17, 13, -16);
    ctx.quadraticCurveTo(15, -4, 6, 1);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffe67a';
    ctx.beginPath();
    ctx.arc(7, -8, 4.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (key === 'axe') {
    // Flint Axe
    ctx.strokeStyle = '#996638';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-11, 12);
    ctx.lineTo(9, -10);
    ctx.stroke();

    ctx.fillStyle = '#a3b3c2';
    ctx.beginPath();
    ctx.moveTo(2, -9);
    ctx.lineTo(14, -14);
    ctx.lineTo(15, -1);
    ctx.lineTo(4, -1);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#edf5fc';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(14, -13);
    ctx.lineTo(15, -2);
    ctx.stroke();
  } else if (key === 'campfire') {
    ctx.strokeStyle = '#734a26';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-12, 10);
    ctx.lineTo(12, 2);
    ctx.moveTo(-12, 2);
    ctx.lineTo(12, 10);
    ctx.stroke();
    ctx.fillStyle = '#ff6f1f';
    ctx.beginPath();
    ctx.moveTo(-9, 5);
    ctx.quadraticCurveTo(-8, -10, 0, -16);
    ctx.quadraticCurveTo(8, -10, 9, 5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffe57a';
    ctx.beginPath();
    ctx.arc(0, -1, 4.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (key === 'palisade') {
    for (const sx of [-9, 0, 9]) {
      ctx.fillStyle = '#9b6b3b';
      ctx.fillRect(sx - 3.2, -7, 6.4, 19);
      ctx.fillStyle = '#dbb175';
      ctx.beginPath();
      ctx.moveTo(sx - 3.2, -7);
      ctx.lineTo(sx, -15);
      ctx.lineTo(sx + 3.2, -7);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#6c4625';
    ctx.fillRect(-13, 0, 26, 4);
  } else if (key === 'shelter') {
    ctx.fillStyle = '#6c4828';
    ctx.fillRect(-11, -1, 22, 13);
    ctx.fillStyle = '#a86e3c';
    ctx.beginPath();
    ctx.moveTo(-16, 1);
    ctx.lineTo(0, -14);
    ctx.lineTo(16, 1);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

function drawVitalsHud(ctx, state) {
  const { player } = state;
  const x = 18;
  const y = 16;
  const w = 278;
  const h = 134;

  drawWoodPanel(ctx, x, y, w, h, 12, true);

  // Title banner
  ctx.fillStyle = '#f6d88e';
  ctx.font = 'bold 17px Georgia, "Trebuchet MS", serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('EMBERWILD', x + 16, y + 21);

  ctx.fillStyle = '#a7c993';
  ctx.font = 'bold 11px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(player.nearCampfire ? 'WARM BY FIRE' : player.inShelter ? 'SHELTERED' : 'IN THE WILD', x + w - 16, y + 21);

  // Health Bar (big, crisp, unmistakable)
  drawVitalRow(ctx, x + 16, y + 40, w - 32, 24, player.health / player.maxHealth, {
    icon: 'heart',
    label: 'HEALTH',
    valueText: `${Math.ceil(player.health)}/${player.maxHealth}`,
    fillStart: '#e03e3a',
    fillEnd: '#ff6e59',
    track: '#3b1817',
  });

  // Hunger Bar
  drawVitalRow(ctx, x + 16, y + 71, w - 32, 24, player.hunger / player.maxHunger, {
    icon: 'hunger',
    label: 'HUNGER',
    valueText: `${Math.ceil(player.hunger)}/${player.maxHunger}`,
    fillStart: '#d98223',
    fillEnd: '#f7bc4d',
    track: '#3a2713',
  });

  // Warmth Bar
  drawVitalRow(ctx, x + 16, y + 102, w - 32, 20, player.warmth / player.maxWarmth, {
    icon: 'warmth',
    label: 'WARMTH',
    valueText: `${Math.ceil(player.warmth)}%`,
    fillStart: player.warmth < 35 ? '#4895d9' : '#eb6a26',
    fillEnd: player.warmth < 35 ? '#87ccf5' : '#ffbb4a',
    track: '#2b1f1a',
  });
}

function drawVitalRow(ctx, x, y, w, h, ratio, opts) {
  const clamped = Math.max(0, Math.min(1, ratio));
  const iconSpace = 26;
  const bx = x + iconSpace;
  const bw = w - iconSpace;

  // Draw crisp vector icon on left
  ctx.save();
  ctx.translate(x + 10, y + h * 0.5);
  if (opts.icon === 'heart') {
    ctx.fillStyle = '#ff544f';
    ctx.beginPath();
    ctx.moveTo(0, 7);
    ctx.bezierCurveTo(-11, 0, -10, -10, -4, -9);
    ctx.bezierCurveTo(-1, -9, 0, -6, 0, -5);
    ctx.bezierCurveTo(0, -6, 1, -9, 4, -9);
    ctx.bezierCurveTo(10, -10, 11, 0, 0, 7);
    ctx.fill();
  } else if (opts.icon === 'hunger') {
    // Mini drumstick
    ctx.fillStyle = '#f2e6cf';
    ctx.fillRect(2, -2, 7, 4);
    ctx.fillStyle = '#e89038';
    ctx.beginPath();
    ctx.ellipse(-2, 0, 7.5, 5.5, -0.2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Mini flame
    ctx.fillStyle = '#ff9833';
    ctx.beginPath();
    ctx.moveTo(-5, 6);
    ctx.quadraticCurveTo(-7, -3, 0, -9);
    ctx.quadraticCurveTo(7, -3, 5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff099';
    ctx.beginPath();
    ctx.arc(0, 2, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Track
  ctx.fillStyle = opts.track;
  roundRectPath(ctx, bx, y, bw, h, 6);
  ctx.fill();

  // Fill bar
  if (clamped > 0.01) {
    const grad = ctx.createLinearGradient(bx, y, bx + bw, y);
    grad.addColorStop(0, opts.fillStart);
    grad.addColorStop(1, opts.fillEnd);
    ctx.fillStyle = grad;
    roundRectPath(ctx, bx + 1.5, y + 1.5, Math.max(6, (bw - 3) * clamped), h - 3, 5);
    ctx.fill();

    // Top sheen
    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    roundRectPath(ctx, bx + 3, y + 2.5, Math.max(4, (bw - 6) * clamped), (h - 5) * 0.4, 3);
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(220, 185, 132, 0.45)';
  ctx.lineWidth = 1.2;
  roundRectPath(ctx, bx, y, bw, h, 6);
  ctx.stroke();

  // High-contrast stroked label & number for effortless readability even when shrunk
  ctx.font = `bold ${h >= 24 ? 13 : 12}px "Trebuchet MS", sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = 'rgba(12, 8, 6, 0.85)';
  ctx.fillStyle = '#fff9eb';

  ctx.textAlign = 'left';
  ctx.strokeText(opts.label, bx + 8, y + h * 0.5);
  ctx.fillText(opts.label, bx + 8, y + h * 0.5);

  ctx.textAlign = 'right';
  ctx.strokeText(opts.valueText, bx + bw - 9, y + h * 0.5);
  ctx.fillText(opts.valueText, bx + bw - 9, y + h * 0.5);
}

function drawDayNightDialHud(ctx, state, viewW) {
  const { world } = state;
  const w = 236;
  const h = 92;
  const x = viewW - w - 18;
  const y = 16;

  drawWoodPanel(ctx, x, y, w, h, 12, true);

  const phase = getDayPhase(world.timeOfDay);
  const night = isNightTime(world.timeOfDay);
  const dusk = getDuskWarmth(world.timeOfDay);

  // Miniature Sky Window on the left of the plaque (unmistakable Sun vs Crescent Moon + Stars!)
  const sx = x + 12;
  const sy = y + 12;
  const sw = 74;
  const sh = 68;

  ctx.save();
  roundRectPath(ctx, sx, sy, sw, sh, 8);
  ctx.clip();

  const skyGrad = ctx.createLinearGradient(sx, sy, sx, sy + sh);
  if (night) {
    skyGrad.addColorStop(0, '#0a1430');
    skyGrad.addColorStop(1, '#1c2f59');
  } else if (dusk > 0.25) {
    skyGrad.addColorStop(0, '#443266');
    skyGrad.addColorStop(0.55, '#c95c34');
    skyGrad.addColorStop(1, '#f2ab46');
  } else if (world.rainIntensity > 0.35) {
    skyGrad.addColorStop(0, '#364d63');
    skyGrad.addColorStop(1, '#58748a');
  } else {
    skyGrad.addColorStop(0, '#2c84d6');
    skyGrad.addColorStop(1, '#8ad2f5');
  }
  ctx.fillStyle = skyGrad;
  ctx.fillRect(sx, sy, sw, sh);

  if (night) {
    // Twinkling stars
    ctx.fillStyle = '#fff8cf';
    const miniStars = [
      [14, 14, 1.5], [26, 22, 1.2], [58, 13, 1.6], [64, 29, 1.1], [19, 36, 1.2], [46, 38, 1.4],
    ];
    for (const [mx, my, mr] of miniStars) {
      ctx.beginPath();
      ctx.arc(sx + mx, sy + my, mr, 0, Math.PI * 2);
      ctx.fill();
    }
    // Glowing Crescent Moon
    ctx.fillStyle = '#f5f0c8';
    ctx.beginPath();
    ctx.arc(sx + 40, sy + 24, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#122146';
    ctx.beginPath();
    ctx.arc(sx + 46, sy + 20, 11, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Golden Sun with rays
    const sunY = dusk > 0.25 ? sy + 42 : sy + 26;
    const sunGlow = ctx.createRadialGradient(sx + 37, sunY, 4, sx + 37, sunY, 24);
    sunGlow.addColorStop(0, 'rgba(255, 242, 156, 0.95)');
    sunGlow.addColorStop(1, 'rgba(255, 210, 82, 0)');
    ctx.fillStyle = sunGlow;
    ctx.beginPath();
    ctx.arc(sx + 37, sunY, 24, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = dusk > 0.25 ? '#ffae42' : '#ffe45e';
    ctx.beginPath();
    ctx.arc(sx + 37, sunY, 12, 0, Math.PI * 2);
    ctx.fill();
  }

  // Silhouette pine horizon at bottom of sky window
  ctx.fillStyle = night ? '#0a1612' : '#1b3d22';
  ctx.beginPath();
  ctx.moveTo(sx, sy + sh);
  ctx.lineTo(sx, sy + sh - 12);
  ctx.lineTo(sx + 10, sy + sh - 22);
  ctx.lineTo(sx + 20, sy + sh - 13);
  ctx.lineTo(sx + 33, sy + sh - 25);
  ctx.lineTo(sx + 46, sy + sh - 14);
  ctx.lineTo(sx + 60, sy + sh - 23);
  ctx.lineTo(sx + sw, sy + sh - 12);
  ctx.lineTo(sx + sw, sy + sh);
  ctx.closePath();
  ctx.fill();

  // Rain streaks inside sky icon if raining
  if (world.rainIntensity > 0.3) {
    ctx.strokeStyle = 'rgba(210, 236, 255, 0.75)';
    ctx.lineWidth = 1.4;
    for (let rx = sx + 10; rx < sx + sw - 6; rx += 12) {
      ctx.beginPath();
      ctx.moveTo(rx, sy + 14);
      ctx.lineTo(rx - 4, sy + 32);
      ctx.stroke();
    }
  }
  ctx.restore();

  ctx.strokeStyle = '#a87d4e';
  ctx.lineWidth = 1.5;
  roundRectPath(ctx, sx, sy, sw, sh, 8);
  ctx.stroke();

  // Text readouts on right side of plaque
  const tx = sx + sw + 12;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = night ? '#9ec5ff' : dusk > 0.25 ? '#ffb96b' : '#ffe88a';
  ctx.font = 'bold 16px "Trebuchet MS", sans-serif';
  ctx.fillText(`DAY ${world.dayCount} · ${phase}`, tx, y + 26);

  ctx.fillStyle = '#f5ebd6';
  ctx.font = 'bold 15px "Trebuchet MS", sans-serif';
  ctx.fillText(`${getClockLabel(world.timeOfDay)}   ${world.ambientTemp}°C`, tx, y + 50);

  const weatherText = world.rainIntensity > 0.3 ? 'STORM RAIN' : night ? 'WOLVES HUNT' : 'CLEAR SKIES';
  ctx.fillStyle = world.rainIntensity > 0.3 ? '#8fd0ff' : night ? '#ff8b7d' : '#a9de87';
  ctx.font = 'bold 12px "Trebuchet MS", sans-serif';
  ctx.fillText(weatherText, tx, y + 72);
}

function drawHotbarHud(ctx, renderer, state, viewW, viewH) {
  const { player } = state;
  const slotSize = 68;
  const gap = 8;
  const craftBtnW = 104;
  const totalSlotsW = HOTBAR_SLOTS.length * slotSize + (HOTBAR_SLOTS.length - 1) * gap;
  const panelW = totalSlotsW + craftBtnW + 34;
  const panelH = 88;
  const px = Math.round((viewW - panelW) * 0.5);
  const py = viewH - panelH - 14;

  drawWoodPanel(ctx, px, py, panelW, panelH, 14, true);

  renderer.uiRects.hotbarSlots = [];

  for (let i = 0; i < HOTBAR_SLOTS.length; i++) {
    const slot = HOTBAR_SLOTS[i];
    const sx = px + 14 + i * (slotSize + gap);
    const sy = py + 10;
    const selected = player.selectedSlot === i;

    renderer.uiRects.hotbarSlots.push({ x: sx, y: sy, w: slotSize, h: slotSize, index: i });

    ctx.fillStyle = selected ? 'rgba(128, 88, 40, 0.88)' : 'rgba(22, 16, 12, 0.84)';
    roundRectPath(ctx, sx, sy, slotSize, slotSize, 9);
    ctx.fill();

    ctx.strokeStyle = selected ? '#ffd76b' : '#6c4f33';
    ctx.lineWidth = selected ? 2.8 : 1.4;
    roundRectPath(ctx, sx, sy, slotSize, slotSize, 9);
    ctx.stroke();

    // Hotkey number top-left
    ctx.fillStyle = selected ? '#ffe89c' : '#b89f7d';
    ctx.font = 'bold 11px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(String(i + 1), sx + 6, sy + 4);

    // Item icon centered
    drawItemIcon(ctx, slot.key, sx + slotSize * 0.5, sy + 30, 0.96);

    // Count value
    let countText = '0';
    if (slot.key === 'wood') countText = String(player.inventory.wood);
    else if (slot.key === 'flint') countText = String(player.inventory.flint);
    else if (slot.key === 'berries') countText = String(player.inventory.berries);
    else if (slot.key === 'meat') countText = String(player.inventory.cookedMeat + player.inventory.rawMeat);
    else if (slot.key === 'torch') countText = String(player.inventory.torch);
    else if (slot.key === 'axe') countText = `x${player.inventory.axe}`;

    // Quantity badge top-right
    ctx.fillStyle = '#fff8e2';
    ctx.font = 'bold 14px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText(countText, sx + slotSize - 6, sy + 4);

    // Short label bottom-center
    ctx.fillStyle = selected ? '#fff6d6' : '#d6c4a5';
    ctx.font = 'bold 11px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(slot.short, sx + slotSize * 0.5, sy + slotSize - 4);
  }

  // Craft & Build toggle button on right side of hotbar
  const bx = px + 14 + totalSlotsW + 10;
  const by = py + 10;
  const bw = craftBtnW - 4;
  const bh = slotSize;
  renderer.uiRects.craftButton = { x: bx, y: by, w: bw, h: bh };

  const btnGrad = ctx.createLinearGradient(bx, by, bx, by + bh);
  if (state.craftMenuOpen) {
    btnGrad.addColorStop(0, '#c8802b');
    btnGrad.addColorStop(1, '#8c5218');
  } else {
    btnGrad.addColorStop(0, '#447a38');
    btnGrad.addColorStop(1, '#2b5224');
  }
  ctx.fillStyle = btnGrad;
  roundRectPath(ctx, bx, by, bw, bh, 9);
  ctx.fill();
  ctx.strokeStyle = state.craftMenuOpen ? '#ffe085' : '#96d97e';
  ctx.lineWidth = 2;
  roundRectPath(ctx, bx, by, bw, bh, 9);
  ctx.stroke();

  ctx.fillStyle = '#fff9e8';
  ctx.font = 'bold 14px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CRAFT', bx + bw * 0.5, by + 24);
  ctx.fillStyle = '#e5f2d0';
  ctx.font = 'bold 11px "Trebuchet MS", sans-serif';
  ctx.fillText('[C] BUILD', bx + bw * 0.5, by + 46);

  // Compact controls hint strip above hotbar
  const hintText = player.nearCampfire && player.inventory.rawMeat > 0
    ? 'WASD Move · L-Click Chop/Strike · [E] Roast Venison · [C] Craft · [Space] Dash'
    : 'WASD Move · L-Click Gather/Fight · [E] Eat · [C] Craft/Build · [Space] Dash';
  ctx.font = 'bold 12px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = 'rgba(10, 14, 11, 0.72)';
  roundRectPath(ctx, viewW * 0.5 - 270, py - 24, 540, 20, 8);
  ctx.fill();
  ctx.fillStyle = '#efe2c2';
  ctx.fillText(hintText, viewW * 0.5, py - 8);
}

function drawCraftMenuHud(ctx, renderer, state, viewW) {
  renderer.uiRects.recipeRows = [];
  if (!state.craftMenuOpen) return;

  const w = 318;
  const h = 424;
  const x = viewW - w - 18;
  const y = 122;

  drawWoodPanel(ctx, x, y, w, h, 14, true);

  ctx.fillStyle = '#f8da8c';
  ctx.font = 'bold 17px Georgia, "Trebuchet MS", serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('CRAFT & BUILD', x + 16, y + 24);

  ctx.fillStyle = '#d4be96';
  ctx.font = 'bold 11px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('[C] CLOSE', x + w - 18, y + 24);

  let ry = y + 44;
  const rowH = 58;
  for (const recipe of CRAFT_RECIPES) {
    const affordable = canAffordRecipe(state.player, recipe);
    const rx = x + 12;
    const rw = w - 24;
    renderer.uiRects.recipeRows.push({ x: rx, y: ry, w: rw, h: rowH - 5, id: recipe.id });

    ctx.fillStyle = affordable ? 'rgba(62, 49, 32, 0.92)' : 'rgba(28, 22, 18, 0.85)';
    roundRectPath(ctx, rx, ry, rw, rowH - 5, 9);
    ctx.fill();

    ctx.strokeStyle = state.placingType === recipe.id
      ? '#ffe078'
      : affordable
        ? '#9ac476'
        : '#544234';
    ctx.lineWidth = state.placingType === recipe.id ? 2.4 : 1.4;
    roundRectPath(ctx, rx, ry, rw, rowH - 5, 9);
    ctx.stroke();

    // Recipe icon
    drawItemIcon(ctx, recipe.id, rx + 26, ry + 26, 0.82);

    // Name & description
    ctx.textAlign = 'left';
    ctx.fillStyle = affordable ? '#fff7e0' : '#a1907b';
    ctx.font = 'bold 14px "Trebuchet MS", sans-serif';
    ctx.fillText(recipe.name, rx + 50, ry + 15);

    ctx.fillStyle = '#cbb99a';
    ctx.font = '11px "Trebuchet MS", sans-serif';
    ctx.fillText(recipe.desc, rx + 50, ry + 30);

    // Cost string
    const costParts = Object.entries(recipe.cost).map(([k, q]) => {
      const label = k === 'rawMeat' ? 'Meat' : k.charAt(0).toUpperCase() + k.slice(1);
      return `${q} ${label}`;
    });
    if (recipe.needsFire) costParts.push('Campfire');
    ctx.fillStyle = affordable ? '#b8f092' : '#e0897c';
    ctx.font = 'bold 11px "Trebuchet MS", sans-serif';
    ctx.fillText(`Cost: ${costParts.join(' · ')}`, rx + 50, ry + 44);

    // Action pill on right
    const pillW = 60;
    const pillH = 26;
    const pillX = rx + rw - pillW - 8;
    const pillY = ry + 13;
    ctx.fillStyle = affordable ? '#437c36' : '#4a3d34';
    roundRectPath(ctx, pillX, pillY, pillW, pillH, 6);
    ctx.fill();
    ctx.fillStyle = affordable ? '#ffffff' : '#9c8b7d';
    ctx.font = 'bold 11px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    const actionLabel = recipe.kind === 'build' ? 'BUILD' : recipe.kind === 'cook' ? 'COOK' : 'CRAFT';
    ctx.fillText(actionLabel, pillX + pillW * 0.5, pillY + pillH * 0.5);

    ry += rowH;
  }
}

function drawStatusNotice(ctx, state, viewW) {
  const { player } = state;
  if (!player.statusNote || player.statusTimer <= 0) return;

  ctx.save();
  ctx.font = 'bold 14px "Trebuchet MS", sans-serif';
  const tw = Math.min(540, ctx.measureText(player.statusNote).width + 38);
  const bx = Math.round((viewW - tw) * 0.5);
  const by = 18;
  drawWoodPanel(ctx, bx, by, tw, 36, 10, false);
  ctx.fillStyle = '#ffe59c';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(player.statusNote, viewW * 0.5, by + 18);
  ctx.restore();
}

function drawGameOverOverlay(ctx, renderer, state, viewW, viewH) {
  renderer.uiRects.restartButton = null;
  if (state.player.alive) return;

  ctx.fillStyle = 'rgba(8, 10, 12, 0.72)';
  ctx.fillRect(0, 0, viewW, viewH);

  const w = 420;
  const h = 230;
  const x = (viewW - w) * 0.5;
  const y = (viewH - h) * 0.5;
  drawWoodPanel(ctx, x, y, w, h, 16, true);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ff7b6b';
  ctx.font = 'bold 30px Georgia, serif';
  ctx.fillText('LOST TO THE WILD', viewW * 0.5, y + 54);

  ctx.fillStyle = '#efe2c6';
  ctx.font = '16px "Trebuchet MS", sans-serif';
  ctx.fillText(
    `Survived ${state.world.dayCount} Days · Trees ${state.player.treesChopped} · Wolves ${state.player.wolvesDefeated}`,
    viewW * 0.5,
    y + 104
  );

  const bx = viewW * 0.5 - 96;
  const by = y + 144;
  const bw = 192;
  const bh = 46;
  renderer.uiRects.restartButton = { x: bx, y: by, w: bw, h: bh };

  ctx.fillStyle = '#47823a';
  roundRectPath(ctx, bx, by, bw, bh, 10);
  ctx.fill();
  ctx.strokeStyle = '#a8e88d';
  ctx.lineWidth = 2;
  roundRectPath(ctx, bx, by, bw, bh, 10);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 16px "Trebuchet MS", sans-serif';
  ctx.fillText('PLAY AGAIN [R]', viewW * 0.5, by + bh * 0.5);
}

export function renderFrame(ctx, renderer, state) {
  const { width, height } = renderer;
  const { world, player, resources, structures, creatures, drops, particles, floatingTexts, camera } = state;

  // 1. Ground, lake, cliffs, grass, wildflowers
  drawGroundLayer(ctx, world, camera, width, height);

  // 2. World-space entities sorted by Y for crisp 2.5D depth
  ctx.save();
  ctx.translate(-camera.x, -camera.y);

  // Ground drops draw underneath characters and canopies
  for (const drop of drops) {
    drawDrop(ctx, drop, world.elapsed);
  }

  const drawables = [];
  for (const node of resources) {
    if (node.x < camera.x - 100 || node.x > camera.x + width + 100) continue;
    if (node.y < camera.y - 100 || node.y > camera.y + height + 100) continue;
    drawables.push({ y: node.y, kind: 'node', ref: node });
  }
  for (const st of structures) {
    drawables.push({ y: st.y, kind: 'structure', ref: st });
  }
  for (const c of creatures) {
    if (c.x < camera.x - 80 || c.x > camera.x + width + 80) continue;
    if (c.y < camera.y - 80 || c.y > camera.y + height + 80) continue;
    drawables.push({ y: c.y, kind: 'creature', ref: c });
  }
  drawables.push({ y: player.y, kind: 'player', ref: player });

  drawables.sort((a, b) => a.y - b.y);

  for (const item of drawables) {
    if (item.kind === 'node') drawResourceNode(ctx, item.ref, world.elapsed);
    else if (item.kind === 'structure') drawStructure(ctx, item.ref, world.elapsed);
    else if (item.kind === 'creature') drawCreature(ctx, item.ref, world.elapsed);
    else if (item.kind === 'player') drawPlayer(ctx, item.ref, world.elapsed);
  }

  // Particles (woodchips, flint sparks, embers, hit splatters)
  for (const p of particles) {
    const alpha = Math.max(0, Math.min(1, p.life / Math.max(0.01, p.maxLife)));
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Floating pickup & damage popups with crisp dark halo
  ctx.font = 'bold 18px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(10, 12, 10, 0.9)';
  for (const ft of floatingTexts) {
    const alpha = Math.max(0, Math.min(1, ft.life / Math.max(0.01, ft.maxLife * 0.55)));
    ctx.globalAlpha = alpha;
    ctx.strokeText(ft.text, ft.x, ft.y);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
  }
  ctx.globalAlpha = 1;

  ctx.restore();

  // 3. Structure placement blueprint ghost
  drawPlacementPreview(ctx, state);

  // 4. Day-night dynamic lighting, firelight, rain weather, danger vignette
  drawLightingAndWeather(ctx, renderer, state);

  // 5. Offscreen wolf danger direction indicators
  drawOffscreenThreatIndicators(ctx, state, width, height);

  // 6. Cohesive wood-and-leaf HUD overlays
  drawVitalsHud(ctx, state);
  drawDayNightDialHud(ctx, state, width);
  drawStatusNotice(ctx, state, width);
  drawHotbarHud(ctx, renderer, state, width, height);
  drawCraftMenuHud(ctx, renderer, state, width);
  drawGameOverOverlay(ctx, renderer, state, width, height);
}
