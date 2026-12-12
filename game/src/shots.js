// Lantern Maze — screenshot scenes behind ?shot=title|play|tool|win. Each
// scene plays the real rules forward from a fresh run: a solver walks the
// maze with the same tryMove / pickups / thorns / gate logic a player uses,
// so the frame is what a short game really looks like, and the same seed
// always gives the same frame.
import { SCREEN_CLEAR, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './world.js';
import { dirFor } from './maze.js';

/** One instant step toward `target` along the shortest open route. */
function stepToward(world, target) {
  const path = world.pathTo(target);
  if (!path || path.length === 0) return false;
  const next = path[0];
  const result = world.tryMove(next.c - world.player.c, next.r - world.player.r, true);
  if (result === 'moved' || result === 'gate') {
    // A real step takes a moment: advance the level clock so staged
    // scenes show a plausible time instead of 0:00.
    world.update(450);
    return true;
  }
  return false;
}

/**
 * Drive the player to `target` one instant step at a time, watching the
 * oil: whenever the oil cannot cover the remaining route (plus a margin
 * for thorn snares), detour to the nearest affordable oil flask first.
 * The flask detour itself never refuels again, so the recursion ends.
 */
function driveTo(world, target, allowRefuel = true) {
  let guard = 0;
  while (world.screen === SCREEN_PLAY && guard < 2000) {
    guard += 1;
    if (world.player.c === target.c && world.player.r === target.r) return true;
    const path = world.pathTo(target);
    if (!path || path.length === 0) return false;
    if (allowRefuel && world.oil <= path.length + 10) {
      const flask = nearestPickup(world, 'flask');
      if (flask) {
        const flaskRoute = world.pathTo(flask);
        if (flaskRoute && flaskRoute.length > 0 && flaskRoute.length <= world.oil - 5) {
          if (!driveTo(world, flask, false)) return false;
          continue;
        }
      }
    }
    if (!stepToward(world, target)) return false;
  }
  return world.player.c === target.c && world.player.r === target.r;
}

/** The nearest pickup of `kind` the solver can reach, or null. */
function nearestPickup(world, kind) {
  let best = null;
  let bestLen = Infinity;
  for (const item of world.level.pickups) {
    if (item.taken || item.kind !== kind) continue;
    const path = world.pathTo(item);
    if (path && path.length < bestLen) {
      best = item;
      bestLen = path.length;
    }
  }
  return best;
}

/** Play the current level to its exit with the real rules (key first when gated). */
function solveLevel(world) {
  let guard = 0;
  while (world.screen === SCREEN_PLAY && guard < 4000) {
    guard += 1;
    if (world.level.gate && !world.level.gate.open && !world.hasKey) {
      const key = nearestPickup(world, 'key');
      if (!key) break; // no key placed: unsolvable, stop
      if (driveTo(world, key)) continue;
      break; // key unreachable: unsolvable, stop
    }
    if (!driveTo(world, world.level.exit)) break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * title: a fresh level 1 behind the title card. play: level 2, mid-run,
 * torch in hand, map half filled. tool: level 3, pickaxe in hand beside a
 * freshly smashed wall, key found, gate ahead. win: all five levels solved,
 * the victory card.
 */
export function stageShot(name, world) {
  world.newRun();
  if (name !== 'play' && name !== 'tool' && name !== 'win') {
    world.screen = SCREEN_TITLE;
    return SCREEN_TITLE;
  }
  if (name === 'play') {
    solveLevel(world);
    if (world.screen === SCREEN_CLEAR) world.nextLevel();
    // Detours avoid the exit cell, so none of them can clear the level
    // early: the shot must stay mid-run.
    world.avoidExit = true;
    const torch = nearestPickup(world, 'torch');
    if (torch) driveTo(world, torch);
    const flask = nearestPickup(world, 'flask');
    if (flask) driveTo(world, flask);
    // The compass marks the exit on the minimap and points at it, so the
    // play shot shows the exit as findable, not just as a dark corner.
    const compass = nearestPickup(world, 'compass');
    if (compass) driveTo(world, compass);
    world.avoidExit = false;
    // Wander toward the exit but stop part-way, map half filled.
    // Wander toward the exit but stop part-way, map half filled.
    const path = world.pathTo(world.level.exit) ?? [];
    const stopAt = Math.floor(path.length * 0.55);
    for (let i = 0; i < stopAt && world.screen === SCREEN_PLAY; i += 1) {
      stepToward(world, path[i]);
    }
    return SCREEN_PLAY;
  }
  if (name === 'tool') {
    solveLevel(world);
    if (world.screen === SCREEN_CLEAR) world.nextLevel();
    solveLevel(world);
    if (world.screen === SCREEN_CLEAR) world.nextLevel();
    // Level 3: fetch the pickaxe and the key, then smash one wall beside
    // the route so the screenshot shows the shortcut it opened.
    const axe = nearestPickup(world, 'pickaxe');
    if (axe) driveTo(world, axe);
    const key = nearestPickup(world, 'key');
    if (key) driveTo(world, key);
    const { c, r } = world.player;
    for (const d of [{ dc: 0, dr: -1 }, { dc: 1, dr: 0 }, { dc: 0, dr: 1 }, { dc: -1, dr: 0 }]) {
      const dir = dirFor(d.dc, d.dr);
      if (world.level.walls[r * world.level.cols + c] & dir.bit) {
        if (world.trySmash(c, r, dir)) break;
      }
    }
    // Step one cell toward the gate so the smashed gap is in view.
    stepToward(world, world.level.exit);
    return SCREEN_PLAY;
  }
  // win: solve all five levels with the real rules.
  while (world.screen === SCREEN_PLAY || world.screen === SCREEN_CLEAR) {
    if (world.screen === SCREEN_CLEAR) {
      world.nextLevel();
      continue;
    }
    solveLevel(world);
  }
  return SCREEN_WIN;
}
