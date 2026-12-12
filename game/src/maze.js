// Lantern Maze — maze generation and pathfinding. One job: build a perfect
// maze (every cell reachable, exactly one route between any two cells) and
// answer "how do I get from here to there" for the player, the autopilot
// and the mouse click-to-walk.
//
// Walls are one bitmask per cell: N=1, E=2, S=4, W=8. The grid is stored
// row-major in a Uint8Array of length cols*rows.
import { rngInt, rngShuffle } from './random.js';

export const N = 1;
export const E = 2;
export const S = 4;
export const W = 8;

const DIRS = [
  { dc: 0, dr: -1, bit: N, opposite: S },
  { dc: 1, dr: 0, bit: E, opposite: W },
  { dc: 0, dr: 1, bit: S, opposite: N },
  { dc: -1, dr: 0, bit: W, opposite: E },
];

export function cellKey(c, r) {
  return `${c},${r}`;
}

function index(cols, c, r) {
  return r * cols + c;
}

function inBounds(cols, rows, c, r) {
  return c >= 0 && c < cols && r >= 0 && r < rows;
}

/**
 * Carve a perfect maze with iterative depth-first search (recursive
 * backtracker) and return the wall bitmask grid.
 */
export function carveMaze(cols, rows, rng) {
  const walls = new Uint8Array(cols * rows).fill(N | E | S | W);
  const seen = new Uint8Array(cols * rows);
  const stack = [{ c: 0, r: 0 }];
  seen[0] = 1;
  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const options = rngShuffle(
      rng,
      DIRS.filter((d) => inBounds(cols, rows, cur.c + d.dc, cur.r + d.dr)
        && !seen[index(cols, cur.c + d.dc, cur.r + d.dr)]),
    );
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const d = options[0];
    const nc = cur.c + d.dc;
    const nr = cur.r + d.dr;
    walls[index(cols, cur.c, cur.r)] &= ~d.bit;
    walls[index(cols, nc, nr)] &= ~d.opposite;
    seen[index(cols, nc, nr)] = 1;
    stack.push({ c: nc, r: nr });
  }
  return walls;
}

/** True when no wall stands between (c, r) and its neighbour in `dir`. */
export function canStep(walls, cols, rows, c, r, dir) {
  if (!inBounds(cols, rows, c, r)) return false;
  if (walls[index(cols, c, r)] & dir.bit) return false;
  return inBounds(cols, rows, c + dir.dc, r + dir.dr);
}

export function dirFor(dc, dr) {
  return DIRS.find((d) => d.dc === dc && d.dr === dr) ?? null;
}

/** Open a wall: knock `dir` out of (c, r) and the opposite out of its neighbour. */
export function smashWall(walls, cols, rows, c, r, dir) {
  const nc = c + dir.dc;
  const nr = r + dir.dr;
  if (!inBounds(cols, rows, nc, nr)) return false;
  walls[index(cols, c, r)] &= ~dir.bit;
  walls[index(cols, nc, nr)] &= ~dir.opposite;
  return true;
}

/**
 * Breadth-first search from `from` to `to`. `blocked` is an optional
 * predicate (c, r, dir) that forbids stepping through an edge — the locked
 * gate uses it. Returns the list of cells after `from` up to and including
 * `to`, or null when no route exists.
 */
export function findPath(walls, cols, rows, from, to, blocked = null) {
  if (from.c === to.c && from.r === to.r) return [];
  const prev = new Int32Array(cols * rows).fill(-1);
  const queue = [index(cols, from.c, from.r)];
  prev[queue[0]] = queue[0];
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head];
    head += 1;
    const cc = cur % cols;
    const cr = Math.floor(cur / cols);
    if (cc === to.c && cr === to.r) break;
    for (const d of DIRS) {
      if (!canStep(walls, cols, rows, cc, cr, d)) continue;
      if (blocked && blocked(cc, cr, d)) continue;
      const ni = index(cols, cc + d.dc, cr + d.dr);
      if (prev[ni] !== -1) continue;
      prev[ni] = cur;
      queue.push(ni);
    }
  }
  const target = index(cols, to.c, to.r);
  if (prev[target] === -1) return null;
  const path = [];
  let cur = target;
  while (cur !== queue[0]) {
    path.push({ c: cur % cols, r: Math.floor(cur / cols) });
    cur = prev[cur];
  }
  path.reverse();
  return path;
}

/** BFS distances from `from` to every cell (Infinity where unreachable). */
export function distanceMap(walls, cols, rows, from, blocked = null) {
  const dist = new Float64Array(cols * rows).fill(Infinity);
  const queue = [index(cols, from.c, from.r)];
  dist[queue[0]] = 0;
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head];
    head += 1;
    const cc = cur % cols;
    const cr = Math.floor(cur / cols);
    for (const d of DIRS) {
      if (!canStep(walls, cols, rows, cc, cr, d)) continue;
      if (blocked && blocked(cc, cr, d)) continue;
      const ni = index(cols, cc + d.dc, cr + d.dr);
      if (dist[ni] !== Infinity) continue;
      dist[ni] = dist[cur] + 1;
      queue.push(ni);
    }
  }
  return dist;
}

/** Every cell with exactly one open neighbour (a dead end). */
export function deadEnds(walls, cols, rows) {
  const out = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      let open = 0;
      for (const d of DIRS) if (canStep(walls, cols, rows, c, r, d)) open += 1;
      if (open === 1) out.push({ c, r });
    }
  }
  return out;
}

/**
 * Build one level: carve the maze, then place the exit, the locked gate
 * (levels with one), the pickups and the thorn snares. Placement rules keep
 * the run fair: nothing sits on the start or the exit, the key (when there
 * is a gate) sits far from the start, and thorns hide only in dead ends.
 */
export function generateLevel(level, rng) {
  const { cols, rows } = level;
  const walls = carveMaze(cols, rows, rng);
  const start = { c: 0, r: 0 };
  const exit = { c: cols - 1, r: rows - 1 };

  // The gate shuts the last edge of the solution path into the exit.
  let gate = null;
  let gateBlocked = null;
  if (level.gate) {
    const solution = findPath(walls, cols, rows, start, exit);
    const before = solution[solution.length - 2];
    const dir = dirFor(exit.c - before.c, exit.r - before.r);
    gate = { c: before.c, r: before.r, dir, open: false };
    gateBlocked = (c, r, d) => gate && !gate.open
      && c === gate.c && r === gate.r && d.bit === gate.dir.bit;
  }

  const blockedForPlacement = new Set([cellKey(start.c, start.r), cellKey(exit.c, exit.r)]);
  const dist = distanceMap(walls, cols, rows, start, gateBlocked);
  const farCells = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      // Finite distance only: Infinity means "beyond the locked gate", and
      // the key must never sit there or the level cannot be solved.
      const d = dist[index(cols, c, r)];
      if (!blockedForPlacement.has(cellKey(c, r)) && d !== Infinity && d > (cols + rows) / 2) farCells.push({ c, r });
    }
  }

  const pickups = [];
  const takeCell = (pool) => {
    if (pool.length === 0) return null;
    const cell = pool.splice(rngInt(rng, pool.length), 1)[0];
    blockedForPlacement.add(cellKey(cell.c, cell.r));
    return cell;
  };
  // The key goes far away, so the gate forces a real detour — and it must
  // sit on the player's side of the gate, or the level cannot be solved.
  // farCells are exactly the cells reachable without crossing the gate.
  // But "far" is capped: the key sits in the middle-far band (40–80% of
  // the longest reachable distance), so fetching it is a detour, not a
  // marathon that eats the whole oil budget before the exit run.
  if (level.gate) {
    let maxDist = 0;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const d = dist[index(cols, c, r)];
        if (d !== Infinity && d > maxDist) maxDist = d;
      }
    }
    const keyPool = farCells.filter((cell) => {
      const d = dist[index(cols, cell.c, cell.r)];
      return d >= maxDist * 0.4 && d <= maxDist * 0.8;
    });
    const keyCell = takeCell(keyPool.length > 0 ? keyPool : farCells);
    if (keyCell) pickups.push({ kind: 'key', ...keyCell, taken: false });
  }
  const ends = rngShuffle(rng, deadEnds(walls, cols, rows)
    .filter((cell) => !blockedForPlacement.has(cellKey(cell.c, cell.r))));
  for (let i = 0; i < level.pickaxes && ends.length > 0; i += 1) {
    const cell = ends.pop();
    blockedForPlacement.add(cellKey(cell.c, cell.r));
    pickups.push({ kind: 'pickaxe', ...cell, taken: false });
  }
  const torchCell = takeCell(ends.length > 0 ? ends : farCells);
  if (torchCell) pickups.push({ kind: 'torch', ...torchCell, taken: false });
  const compassCell = takeCell(ends.length > 0 ? ends : farCells);
  if (compassCell) pickups.push({ kind: 'compass', ...compassCell, taken: false });
  for (let i = 0; i < level.flasks; i += 1) {
    const cell = takeCell(ends.length > 0 ? ends : farCells);
    if (cell) pickups.push({ kind: 'flask', ...cell, taken: false });
  }

  // Thorn snares hide in the remaining dead ends: a wrong turn that ends
  // in one costs time and oil.
  const thorns = new Set();
  for (const cell of ends) {
    if (rng() < level.thornChance && !blockedForPlacement.has(cellKey(cell.c, cell.r))) {
      thorns.add(cellKey(cell.c, cell.r));
    }
  }

  return { cols, rows, walls, start, exit, gate, gateBlocked, pickups, thorns };
}
