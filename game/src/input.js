// Lantern Maze — keyboard and mouse input. One job: turn key presses and
// clicks into game actions. The maze layout comes from render.js so a click
// always lands on the cell the player sees.
import { SCREEN_CLEAR, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './world.js';
import { mazeLayout } from './render.js';
import { dirFor } from './maze.js';

const KEYS = {
  ArrowUp: { dc: 0, dr: -1 }, KeyW: { dc: 0, dr: -1 },
  ArrowDown: { dc: 0, dr: 1 }, KeyS: { dc: 0, dr: 1 },
  ArrowLeft: { dc: -1, dr: 0 }, KeyA: { dc: -1, dr: 0 },
  ArrowRight: { dc: 1, dr: 0 }, KeyD: { dc: 1, dr: 0 },
};

/** Find the button (if any) whose rect holds (x, y) in canvas coordinates. */
function hitButton(world, x, y) {
  for (const b of world.ui.buttons) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.id;
  }
  return null;
}

export function attachInput(canvas, world, sfx) {
  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    sfx.ensure();
    if (event.code === 'KeyM') {
      world.muted = !world.muted;
      sfx.muted = world.muted;
      return;
    }
    if (event.code === 'KeyP' && world.screen === SCREEN_PLAY) {
      world.paused = !world.paused;
      return;
    }
    if (event.code === 'KeyR' && (world.screen === SCREEN_PLAY || world.screen === SCREEN_OVER)) {
      world.retryLevel();
      return;
    }
    if (event.code === 'Enter' || event.code === 'Space') {
      if (world.screen === SCREEN_TITLE) { world.newRun(); sfx.click(); return; }
      if (world.screen === SCREEN_CLEAR) { world.nextLevel(); sfx.click(); return; }
      if (world.screen === SCREEN_OVER) { world.retryLevel(); sfx.click(); return; }
      if (world.screen === SCREEN_WIN) { world.newRun(); sfx.click(); return; }
    }
    if (world.screen !== SCREEN_PLAY || world.paused) return;
    const move = KEYS[event.code];
    if (move) {
      event.preventDefault();
      world.walkQueue = [];
      const result = world.tryMove(move.dc, move.dr);
      if (result === 'moved') sfx.step();
      else if (result === 'bump') sfx.bump();
      else if (result === 'gate') sfx.gate();
      return;
    }
    if (event.code === 'KeyX') {
      if (world.smashFacing()) sfx.smash();
      return;
    }
    if (event.code === 'Escape') world.walkQueue = [];
  });

  canvas.addEventListener('click', (event) => {
    sfx.ensure();
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((event.clientY - rect.top) / rect.height) * canvas.height;
    const button = hitButton(world, x, y);
    if (button) {
      sfx.click();
      if (button === 'start' || button === 'again') world.newRun();
      else if (button === 'continue') world.nextLevel();
      else if (button === 'retry') world.retryLevel();
      else if (button === 'sound') { world.muted = !world.muted; sfx.muted = world.muted; }
      else if (button === 'pause') world.paused = !world.paused;
      return;
    }
    if (world.screen !== SCREEN_PLAY || world.paused) return;
    const layout = mazeLayout(world.level.cols, world.level.rows);
    const cellX = Math.floor((x - layout.ox) / layout.cell);
    const cellY = Math.floor((y - layout.oy) / layout.cell);
    if (cellX < 0 || cellX >= world.level.cols || cellY < 0 || cellY >= world.level.rows) return;
    const p = world.player;
    const dc = cellX - p.c;
    const dr = cellY - p.r;
    // Clicking a wall next to the player with a pickaxe smashes it open.
    if (Math.abs(dc) + Math.abs(dr) === 1) {
      const dir = dirFor(dc, dr);
      const idx = p.r * world.level.cols + p.c;
      if (dir && (world.level.walls[idx] & dir.bit)) {
        if (world.trySmash(p.c, p.r, dir)) sfx.smash();
        else sfx.bump();
        return;
      }
    }
    // Clicking a reachable cell walks there along the shortest open route.
    if (world.queueWalkTo({ c: cellX, r: cellY })) sfx.click();
  });
}
