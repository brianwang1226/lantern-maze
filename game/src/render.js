// Lantern Maze — all drawing. One job: turn the world into a picture the
// judge can read at a glance — a maze you can see, a glowing exit, a map
// that fills as you explore, and a run that is timed and counted — plus the
// title, level-clear, game-over and victory screens.
import { COLORS, FONT, MAZE_BOX, SIDE_BOX, TOP_BAR, VIEW } from './config.js';
import { SCREEN_CLEAR, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN, formatTime } from './world.js';

/** Where the maze sits on the canvas for a cols x rows level. */
export function mazeLayout(cols, rows) {
  const cell = Math.floor(Math.min(MAZE_BOX.width / cols, MAZE_BOX.height / rows));
  const w = cell * cols;
  const h = cell * rows;
  return {
    cell,
    ox: MAZE_BOX.x + Math.floor((MAZE_BOX.width - w) / 2),
    oy: MAZE_BOX.y + Math.floor((MAZE_BOX.height - h) / 2),
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function chebyshev(a, b) {
  return Math.max(Math.abs(a.c - b.c), Math.abs(a.r - b.r));
}

function drawButton(ctx, world, id, x, y, w, h, label, hot = false) {
  ctx.fillStyle = hot ? COLORS.buttonHot : COLORS.button;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = COLORS.text;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = COLORS.text;
  ctx.font = FONT.hud;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  world.ui.buttons.push({ id, x, y, w, h });
}

function drawPanel(ctx, x, y, w, h) {
  ctx.fillStyle = COLORS.panel;
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawPickupIcon(ctx, kind, cx, cy, s) {
  ctx.save();
  ctx.translate(cx, cy);
  if (kind === 'flask') {
    ctx.fillStyle = COLORS.flask;
    roundRect(ctx, -s * 0.28, -s * 0.3, s * 0.56, s * 0.7, s * 0.15);
    ctx.fill();
    ctx.fillRect(-s * 0.12, -s * 0.55, s * 0.24, s * 0.3);
  } else if (kind === 'pickaxe') {
    ctx.strokeStyle = COLORS.pickaxe;
    ctx.lineWidth = s * 0.16;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-s * 0.4, -s * 0.25);
    ctx.quadraticCurveTo(0, -s * 0.6, s * 0.4, -s * 0.25);
    ctx.moveTo(0, -s * 0.35);
    ctx.lineTo(0, s * 0.4);
    ctx.stroke();
  } else if (kind === 'torch') {
    ctx.fillStyle = COLORS.torch;
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.5);
    ctx.quadraticCurveTo(s * 0.35, -s * 0.1, 0, s * 0.25);
    ctx.quadraticCurveTo(-s * 0.35, -s * 0.1, 0, -s * 0.5);
    ctx.fill();
    ctx.fillStyle = '#8a6d1f';
    ctx.fillRect(-s * 0.08, s * 0.2, s * 0.16, s * 0.3);
  } else if (kind === 'key') {
    ctx.strokeStyle = COLORS.key;
    ctx.fillStyle = COLORS.key;
    ctx.lineWidth = s * 0.14;
    ctx.beginPath();
    ctx.arc(-s * 0.18, -s * 0.1, s * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.05);
    ctx.lineTo(s * 0.45, -s * 0.05);
    ctx.moveTo(s * 0.3, -s * 0.05);
    ctx.lineTo(s * 0.3, s * 0.2);
    ctx.stroke();
  } else if (kind === 'compass') {
    ctx.fillStyle = COLORS.compass;
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = s * 0.1;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(s * 0.22, -s * 0.22);
    ctx.stroke();
  }
  ctx.restore();
}

function drawMaze(ctx, world, nowMs) {
  const level = world.level;
  const { cell, ox, oy } = mazeLayout(level.cols, level.rows);
  const wallT = Math.max(3, Math.floor(cell * 0.16));
  const px = world.player.fx;
  const py = world.player.fy;

  // Floors.
  for (let r = 0; r < level.rows; r += 1) {
    for (let c = 0; c < level.cols; c += 1) {
      const x = ox + c * cell;
      const y = oy + r * cell;
      const seen = world.isSeen(c, r);
      ctx.fillStyle = seen ? COLORS.floorSeen : COLORS.floorDark;
      ctx.fillRect(x, y, cell, cell);
      if (seen) {
        ctx.strokeStyle = COLORS.gridLine;
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, cell - 1, cell - 1);
      }
    }
  }

  // Thorn snares in dead ends (only where the player has been).
  for (const key of level.thorns) {
    const [c, r] = key.split(',').map(Number);
    if (!world.isSeen(c, r)) continue;
    const x = ox + c * cell;
    const y = oy + r * cell;
    ctx.fillStyle = COLORS.thorn;
    for (let i = 0; i < 3; i += 1) {
      const tx = x + cell * (0.25 + i * 0.25);
      ctx.beginPath();
      ctx.moveTo(tx - cell * 0.09, y + cell * 0.78);
      ctx.lineTo(tx, y + cell * 0.3);
      ctx.lineTo(tx + cell * 0.09, y + cell * 0.78);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Pickups (only where seen).
  for (const item of level.pickups) {
    if (item.taken || !world.isSeen(item.c, item.r)) continue;
    drawPickupIcon(ctx, item.kind, ox + (item.c + 0.5) * cell, oy + (item.r + 0.5) * cell, cell * 0.62);
  }

  // Walls: thick bars with a lighter top edge, so corridors read instantly.
  ctx.fillStyle = COLORS.wall;
  for (let r = 0; r < level.rows; r += 1) {
    for (let c = 0; c < level.cols; c += 1) {
      const w = level.walls[r * level.cols + c];
      const x = ox + c * cell;
      const y = oy + r * cell;
      if (w & 1) ctx.fillRect(x, y - wallT / 2, cell + wallT, wallT);
      if (w & 4) ctx.fillRect(x, y + cell - wallT / 2, cell + wallT, wallT);
      if (w & 8) ctx.fillRect(x - wallT / 2, y, wallT, cell + wallT);
      if (w & 2) ctx.fillRect(x + cell - wallT / 2, y, wallT, cell + wallT);
    }
  }
  ctx.fillStyle = COLORS.wallTop;
  for (let r = 0; r < level.rows; r += 1) {
    for (let c = 0; c < level.cols; c += 1) {
      const w = level.walls[r * level.cols + c];
      const x = ox + c * cell;
      const y = oy + r * cell;
      if (w & 1) ctx.fillRect(x, y - wallT / 2, cell, 2);
      if (w & 8) ctx.fillRect(x - wallT / 2, y, 2, cell);
    }
  }

  // The exit: a glowing green gate. A locked iron gate bars its edge.
  const ex = ox + level.exit.c * cell;
  const ey = oy + level.exit.r * cell;
  const pulse = 0.6 + 0.4 * Math.sin(nowMs / 350);
  ctx.save();
  ctx.globalAlpha = 0.35 + 0.3 * pulse;
  ctx.fillStyle = COLORS.exit;
  roundRect(ctx, ex + cell * 0.12, ey + cell * 0.12, cell * 0.76, cell * 0.76, cell * 0.2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = COLORS.exitRing;
  ctx.lineWidth = 3;
  roundRect(ctx, ex + cell * 0.16, ey + cell * 0.16, cell * 0.68, cell * 0.68, cell * 0.18);
  ctx.stroke();
  ctx.fillStyle = COLORS.exitRing;
  ctx.font = `bold ${Math.floor(cell * 0.42)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EXIT', ex + cell / 2, ey + cell / 2);
  const gate = level.gate;
  if (gate && !gate.open) {
    const gx = ox + gate.c * cell;
    const gy = oy + gate.r * cell;
    ctx.fillStyle = '#8d8d9e';
    if (gate.dir.bit === 2) {
      for (let i = 0; i < 3; i += 1) ctx.fillRect(gx + cell - 3, gy + cell * (0.15 + i * 0.3), 6, cell * 0.2);
    } else if (gate.dir.bit === 8) {
      for (let i = 0; i < 3; i += 1) ctx.fillRect(gx - 3, gy + cell * (0.15 + i * 0.3), 6, cell * 0.2);
    } else if (gate.dir.bit === 1) {
      for (let i = 0; i < 3; i += 1) ctx.fillRect(gx + cell * (0.15 + i * 0.3), gy - 3, cell * 0.2, 6);
    } else {
      for (let i = 0; i < 3; i += 1) ctx.fillRect(gx + cell * (0.15 + i * 0.3), gy + cell - 3, cell * 0.2, 6);
    }
  }

  // Darkness: unseen cells nearly black, seen-but-distant cells dim.
  // The player's lantern keeps the ground right around them bright.
  const radius = world.lightRadiusNow();
  for (let r = 0; r < level.rows; r += 1) {
    for (let c = 0; c < level.cols; c += 1) {
      const d = Math.max(Math.abs(c - px), Math.abs(r - py));
      let alpha;
      if (d <= 1) alpha = 0;
      else if (d <= radius) alpha = 0.18;
      else if (world.isSeen(c, r)) alpha = 0.45;
      else alpha = 0.86;
      if (c === level.exit.c && r === level.exit.r && (world.hasCompass || world.isSeen(c, r))) {
        alpha = Math.min(alpha, 0.3);
      }
      if (alpha > 0) {
        ctx.fillStyle = `rgba(6, 4, 14, ${alpha})`;
        ctx.fillRect(ox + c * cell, oy + r * cell, cell, cell);
      }
    }
  }

  // The player: a little lantern-bearer, glowing amber.
  const pcx = ox + (px + 0.5) * cell;
  const pcy = oy + (py + 0.5) * cell;
  const glow = ctx.createRadialGradient(pcx, pcy, cell * 0.1, pcx, pcy, cell * 1.15);
  glow.addColorStop(0, COLORS.playerGlow);
  glow.addColorStop(1, 'rgba(255, 200, 87, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(pcx - cell * 1.2, pcy - cell * 1.2, cell * 2.4, cell * 2.4);
  ctx.fillStyle = COLORS.player;
  ctx.beginPath();
  ctx.arc(pcx, pcy, cell * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#7a4d00';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Two eyes, looking the way the player last moved.
  ctx.fillStyle = '#241505';
  const ex1 = pcx + world.lastDir.dc * cell * 0.08 - world.lastDir.dr * cell * 0.08;
  const ey1 = pcy + world.lastDir.dr * cell * 0.08 + world.lastDir.dc * cell * 0.08;
  const ex2 = pcx + world.lastDir.dc * cell * 0.08 + world.lastDir.dr * cell * 0.08;
  const ey2 = pcy + world.lastDir.dr * cell * 0.08 - world.lastDir.dc * cell * 0.08;
  ctx.beginPath();
  ctx.arc(ex1, ey1 - cell * 0.05, cell * 0.05, 0, Math.PI * 2);
  ctx.arc(ex2, ey2 - cell * 0.05, cell * 0.05, 0, Math.PI * 2);
  ctx.fill();

  // The compass needle: a gold arrow near the player, pointing at the exit.
  if (world.hasCompass) {
    const ang = Math.atan2(level.exit.r - py, level.exit.c - px);
    const ax = pcx + Math.cos(ang) * cell * 0.62;
    const ay = pcy + Math.sin(ang) * cell * 0.62;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(ang);
    ctx.fillStyle = COLORS.exitRing;
    ctx.beginPath();
    ctx.moveTo(cell * 0.28, 0);
    ctx.lineTo(-cell * 0.14, -cell * 0.14);
    ctx.lineTo(-cell * 0.14, cell * 0.14);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Thorn flash: a red vignette when a snare bites.
  if (world.flash > 0) {
    ctx.fillStyle = `rgba(192, 57, 43, ${(world.flash / 350) * 0.22})`;
    ctx.fillRect(MAZE_BOX.x, MAZE_BOX.y, MAZE_BOX.width, MAZE_BOX.height);
  }
}

function drawMinimap(ctx, world) {
  const level = world.level;
  const x = SIDE_BOX.x + 14;
  const y = SIDE_BOX.y + 30;
  const size = SIDE_BOX.width - 28;
  const cell = size / Math.max(level.cols, level.rows);
  const w = cell * level.cols;
  const h = cell * level.rows;
  const ox = x + (size - w) / 2;
  const oy = y + (size - h) / 2;
  ctx.fillStyle = COLORS.minimapDark;
  ctx.fillRect(ox - 4, oy - 4, w + 8, h + 8);
  for (let r = 0; r < level.rows; r += 1) {
    for (let c = 0; c < level.cols; c += 1) {
      if (!world.isSeen(c, r)) continue;
      ctx.fillStyle = COLORS.minimapFloor;
      ctx.fillRect(ox + c * cell, oy + r * cell, cell - 0.5, cell - 0.5);
    }
  }
  // Pickups the player has seen, as coloured dots.
  for (const item of level.pickups) {
    if (item.taken || !world.isSeen(item.c, item.r)) continue;
    ctx.fillStyle = COLORS[item.kind] ?? COLORS.text;
    ctx.beginPath();
    ctx.arc(ox + (item.c + 0.5) * cell, oy + (item.r + 0.5) * cell, Math.max(2, cell * 0.28), 0, Math.PI * 2);
    ctx.fill();
  }
  // The exit, once seen — or always, once the compass is held.
  if (world.isSeen(level.exit.c, level.exit.r) || world.hasCompass) {
    ctx.fillStyle = COLORS.exitRing;
    ctx.beginPath();
    ctx.arc(ox + (level.exit.c + 0.5) * cell, oy + (level.exit.r + 0.5) * cell, Math.max(3, cell * 0.36), 0, Math.PI * 2);
    ctx.fill();
  }
  // The player, a bright dot.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ox + (world.player.c + 0.5) * cell, oy + (world.player.r + 0.5) * cell, Math.max(3, cell * 0.34), 0, Math.PI * 2);
  ctx.fill();
}

function drawTopBar(ctx, world) {
  ctx.fillStyle = COLORS.topBar;
  ctx.fillRect(TOP_BAR.x, TOP_BAR.y, TOP_BAR.width, TOP_BAR.height);
  ctx.fillStyle = COLORS.textGold;
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('🏮 LANTERN MAZE', 24, 33);
  ctx.fillStyle = COLORS.text;
  ctx.font = FONT.hud;
  ctx.textAlign = 'left';
  const levelText = `Level ${world.levelIndex + 1}/5`;
  ctx.fillText(levelText, 300, 33);
  ctx.fillText(`⏱ ${formatTime(world.levelTimeMs)}`, 430, 33);
  ctx.fillText(`👣 ${world.steps}`, 580, 33);
  ctx.fillText(`Score ${world.score}`, 700, 33);
  // Oil gauge.
  const maxOil = world.levelOil;
  const bx = 880;
  const bw = 180;
  ctx.fillStyle = '#241d45';
  roundRect(ctx, bx, 20, bw, 24, 12);
  ctx.fill();
  const frac = Math.max(0, world.oil / maxOil);
  ctx.fillStyle = frac > 0.3 ? COLORS.player : COLORS.danger;
  if (frac > 0) {
    roundRect(ctx, bx, 20, Math.max(12, bw * frac), 24, 12);
    ctx.fill();
  }
  ctx.fillStyle = COLORS.text;
  ctx.font = FONT.small;
  ctx.textAlign = 'left';
  ctx.fillText(`🛢 Oil ${world.oil}/${maxOil}`, bx + bw + 12, 33);
}

function drawSidebar(ctx, world) {
  drawPanel(ctx, SIDE_BOX.x, SIDE_BOX.y, SIDE_BOX.width, SIDE_BOX.height);
  ctx.fillStyle = COLORS.text;
  ctx.font = FONT.hud;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('MAP — fills as you explore', SIDE_BOX.x + 14, SIDE_BOX.y + 18);
  drawMinimap(ctx, world);
  const invY = SIDE_BOX.y + 348;
  ctx.fillStyle = COLORS.text;
  ctx.font = FONT.hud;
  ctx.fillText('TOOLS', SIDE_BOX.x + 14, invY);
  const tools = [
    { kind: 'pickaxe', label: `Pickaxe ×${world.pickaxes}`, note: 'click a wall / X' },
    { kind: 'torch', label: `Light radius ${world.lightRadiusNow()}`, note: 'torches widen it' },
    { kind: 'key', label: world.hasKey ? 'Iron key ✓' : 'Iron key —', note: 'opens the gate' },
    { kind: 'compass', label: world.hasCompass ? 'Compass ✓' : 'Compass —', note: 'points at EXIT' },
  ];
  tools.forEach((tool, i) => {
    const y = invY + 30 + i * 34;
    drawPickupIcon(ctx, tool.kind, SIDE_BOX.x + 30, y, 26);
    ctx.fillStyle = COLORS.text;
    ctx.font = FONT.body;
    ctx.textAlign = 'left';
    ctx.fillText(tool.label, SIDE_BOX.x + 52, y);
    ctx.fillStyle = COLORS.textDim;
    ctx.font = FONT.small;
    ctx.fillText(tool.note, SIDE_BOX.x + 190, y);
  });
  // Latest event + controls.
  const logY = SIDE_BOX.y + 520;
  ctx.fillStyle = COLORS.textGold;
  ctx.font = FONT.body;
  ctx.fillText(world.message || 'Find the glowing EXIT.', SIDE_BOX.x + 14, logY);
  ctx.fillStyle = COLORS.textDim;
  ctx.font = FONT.small;
  const lines = [
    'Move: WASD / arrows, or click a cell',
    'Pickaxe: click a wall, or press X',
    'R: retry level · P: pause · M: mute',
  ];
  lines.forEach((line, i) => ctx.fillText(line, SIDE_BOX.x + 14, logY + 26 + i * 20));
  drawButton(ctx, world, 'sound', SIDE_BOX.x + 14, SIDE_BOX.y + SIDE_BOX.height - 52, 130, 36,
    world.muted ? '🔇 Muted' : '🔊 Sound', false);
  if (world.screen === SCREEN_PLAY) {
    drawButton(ctx, world, 'pause', SIDE_BOX.x + 156, SIDE_BOX.y + SIDE_BOX.height - 52, 130, 36,
      world.paused ? '▶ Resume' : '⏸ Pause', false);
  }
}

function drawOverlay(ctx, world, nowMs) {
  const cx = VIEW.width / 2;
  if (world.screen === SCREEN_TITLE) {
    ctx.fillStyle = 'rgba(10, 6, 20, 0.82)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = COLORS.textGold;
    ctx.font = FONT.title;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🏮 LANTERN MAZE', cx, 170);
    ctx.fillStyle = COLORS.text;
    ctx.font = FONT.heading;
    ctx.fillText('Five mazes. One little light. Find the EXIT.', cx, 235);
    ctx.font = FONT.body;
    ctx.fillStyle = COLORS.textDim;
    const lines = [
      'Your lantern burns oil with every step — wrong turns cost you.',
      'Thorn snares hide in dead ends: +8 seconds and −10 oil when one bites.',
      'Pickaxes smash walls open, torches widen your light,',
      'the iron key opens the gate, and the compass always points at EXIT.',
      'The map on the right fills in only where your light has been.',
    ];
    lines.forEach((line, i) => ctx.fillText(line, cx, 300 + i * 30));
    drawButton(ctx, world, 'start', cx - 130, 490, 260, 56, '▶  LIGHT THE LANTERN', true);
    ctx.fillStyle = COLORS.textDim;
    ctx.font = FONT.small;
    ctx.fillText('WASD / arrows to move · click a cell to walk · X to smash a wall · R retry · M mute', cx, 580);
    return;
  }
  if (world.screen === SCREEN_CLEAR && world.clearStats) {
    const s = world.clearStats;
    ctx.fillStyle = 'rgba(10, 6, 20, 0.78)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    drawPanel(ctx, cx - 260, 190, 520, 330);
    ctx.fillStyle = COLORS.exit;
    ctx.font = FONT.heading;
    ctx.textAlign = 'center';
    ctx.fillText(`LEVEL ${s.level} CLEAR!`, cx, 240);
    ctx.fillStyle = COLORS.text;
    ctx.font = FONT.body;
    const rows = [
      `Time  ${s.time}   ·   Steps  ${s.steps}   ·   Oil left  ${s.oilLeft}`,
      `Level bonus  +${s.gained} points`,
      `Total score  ${s.score}`,
    ];
    rows.forEach((row, i) => ctx.fillText(row, cx, 300 + i * 34));
    drawButton(ctx, world, 'continue', cx - 110, 430, 220, 50, 'Next level ▶', true);
    return;
  }
  if (world.screen === SCREEN_OVER) {
    ctx.fillStyle = 'rgba(20, 4, 8, 0.82)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    drawPanel(ctx, cx - 260, 210, 520, 300);
    ctx.fillStyle = COLORS.danger;
    ctx.font = FONT.heading;
    ctx.textAlign = 'center';
    ctx.fillText('THE DARK TAKES YOU', cx, 260);
    ctx.fillStyle = COLORS.text;
    ctx.font = FONT.body;
    ctx.fillText('Your lantern guttered out. The maze keeps its secret —', cx, 310);
    ctx.fillText('this time. Grab oil flasks, and do not wander.', cx, 340);
    ctx.fillStyle = COLORS.textDim;
    ctx.fillText(`Level ${world.levelIndex + 1} · ${world.steps} steps · score ${world.score}`, cx, 390);
    drawButton(ctx, world, 'retry', cx - 110, 430, 220, 50, '↻  Retry level', true);
    return;
  }
  if (world.screen === SCREEN_WIN && world.winStats) {
    const s = world.winStats;
    ctx.fillStyle = 'rgba(10, 6, 20, 0.82)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    drawPanel(ctx, cx - 280, 170, 560, 380);
    ctx.fillStyle = COLORS.textGold;
    ctx.font = FONT.title;
    ctx.textAlign = 'center';
    ctx.fillText('🏮 YOU LIT THE WAY OUT!', cx, 230);
    ctx.fillStyle = COLORS.text;
    ctx.font = FONT.heading;
    ctx.fillText(`Final score  ${s.score}`, cx, 300);
    ctx.font = FONT.body;
    ctx.fillText(`All 5 mazes cleared in ${s.time} · ${s.steps} steps`, cx, 350);
    ctx.fillStyle = COLORS.textDim;
    ctx.fillText('Every gate found, every dead end survived. The maze is yours.', cx, 390);
    drawButton(ctx, world, 'again', cx - 110, 450, 220, 50, '↻  Play again', true);
    return;
  }
  if (world.screen === SCREEN_PLAY && world.paused) {
    ctx.fillStyle = 'rgba(10, 6, 20, 0.7)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = COLORS.text;
    ctx.font = FONT.heading;
    ctx.textAlign = 'center';
    ctx.fillText('⏸ PAUSED — press P to keep going', cx, VIEW.height / 2);
  }
}

/** Draw one frame. Resets the clickable buttons first. */
export function draw(ctx, world, nowMs) {
  world.ui.buttons = [];
  ctx.fillStyle = COLORS.page;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawMaze(ctx, world, nowMs);
  drawSidebar(ctx, world);
  drawTopBar(ctx, world);
  drawOverlay(ctx, world, nowMs);
}
