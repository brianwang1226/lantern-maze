// Lantern Maze — game state and rules. One job: own everything that can
// change while playing (level, player, oil, tools, timer, score, screens)
// and enforce the rules: walls block, steps burn oil, thorns punish wrong
// turns, the gate needs its key, the exit ends the level.
import { COSTS, LEVELS, LIGHT } from './config.js';
import { cellKey, dirFor, findPath, generateLevel, smashWall } from './maze.js';
import { makeRng } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_CLEAR = 'clear';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

function formatTime(ms) {
  const total = Math.floor(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export { formatTime };

export class World {
  constructor(seed) {
    this.seed = seed;
    this.rng = makeRng(seed);
    this.screen = SCREEN_TITLE;
    this.levelIndex = 0;
    this.level = null;
    this.player = null;
    this.oil = 0;
    this.steps = 0;
    this.levelTimeMs = 0;
    this.totalTimeMs = 0;
    this.score = 0;
    this.totalSteps = 0;
    this.pickaxes = 0;
    this.lightRadius = LIGHT.startRadius;
    this.hasKey = false;
    this.hasCompass = false;
    this.explored = new Set();
    this.walkQueue = [];
    this.lastDir = { dc: 1, dr: 0 };
    this.paused = false;
    this.muted = false;
    this.avoidExit = false; // staging only: detours that never cross the exit
    this.message = '';
    this.messageAt = 0;
    this.log = [];
    this.flash = 0; // red flash timer after a thorn snare, ms
    this.clearStats = null;
    this.overReason = '';
    this.winStats = null;
    this.nowMs = 0;
    this.ui = { buttons: [] };
    this.startLevel(0, true);
  }

  say(text) {
    this.message = text;
    this.messageAt = this.nowMs;
    this.log.unshift(text);
    if (this.log.length > 4) this.log.length = 4;
  }

  lightRadiusNow() {
    return this.lightRadius;
  }

  startLevel(index, first = false) {
    this.levelIndex = index;
    const spec = LEVELS[index];
    this.level = generateLevel(spec, this.rng);
    // The oil budget adapts to this maze: the optimal route (start -> key
    // -> exit, or start -> exit) always fits with ~35% margin plus a flat
    // allowance, so a level is never unwinnable by arithmetic — but a
    // player who wanders, backtracks or eats thorns still runs dry.
    const { walls, cols, rows, start, exit, gate, gateBlocked } = this.level;
    const direct = findPath(walls, cols, rows, start, exit, null);
    let minRoute = direct ? direct.length : 0;
    if (gate) {
      const key = this.level.pickups.find((item) => item.kind === 'key');
      if (key) {
        const toKey = findPath(walls, cols, rows, start, key, gateBlocked);
        const keyToExit = findPath(walls, cols, rows, key, exit, null);
        if (toKey && keyToExit) minRoute = toKey.length + keyToExit.length;
      }
    }
    this.levelOil = Math.max(spec.oil, Math.ceil(minRoute * 1.35) + 15);
    this.player = {
      c: this.level.start.c, r: this.level.start.r,
      fx: this.level.start.c, fy: this.level.start.r,
      moving: false, fromC: 0, fromR: 0, toC: 0, toR: 0, moveT: 0,
    };
    this.oil = this.levelOil;
    this.steps = 0;
    this.levelTimeMs = 0;
    this.walkQueue = [];
    this.explored = new Set();
    this.pickaxes = 0;
    this.hasKey = false;
    this.markSeen();
    if (!first) this.say(`Level ${index + 1}: find the glowing gate.`);
  }

  newRun() {
    this.rng = makeRng(this.seed);
    this.score = 0;
    this.totalSteps = 0;
    this.totalTimeMs = 0;
    this.lightRadius = LIGHT.startRadius;
    this.hasCompass = false;
    this.clearStats = null;
    this.winStats = null;
    this.startLevel(0);
    this.screen = SCREEN_PLAY;
    this.say('Level 1: find the glowing gate.');
  }

  retryLevel() {
    const keptScore = this.score;
    const keptSteps = this.totalSteps;
    const keptTime = this.totalTimeMs;
    this.score = keptScore;
    this.startLevel(this.levelIndex);
    // A retry replays the level, so its steps and time do not count twice.
    this.totalSteps = keptSteps;
    this.totalTimeMs = keptTime;
    this.screen = SCREEN_PLAY;
  }

  markSeen() {
    const radius = this.lightRadiusNow();
    const { c, r } = this.player;
    for (let dr = -radius; dr <= radius; dr += 1) {
      for (let dc = -radius; dc <= radius; dc += 1) {
        if (Math.max(Math.abs(dc), Math.abs(dr)) > radius) continue;
        const nc = c + dc;
        const nr = r + dr;
        if (nc >= 0 && nc < this.level.cols && nr >= 0 && nr < this.level.rows) {
          this.explored.add(cellKey(nc, nr));
        }
      }
    }
  }

  isSeen(c, r) {
    return this.explored.has(cellKey(c, r));
  }

  /** Route from the player to `cell`, honouring the locked gate — unless the
   * player holds the key, in which case stepping through the gate opens it,
   * so the route may cross it. With `avoidExit` set (screenshot staging),
   * the route never steps on the exit cell, so a detour cannot clear the
   * level early. */
  pathTo(cell) {
    let blocked = this.hasKey ? null : this.level.gateBlocked;
    if (this.avoidExit) {
      const prev = blocked;
      const { exit } = this.level;
      blocked = (c, r, d) => (prev && prev(c, r, d))
        || (c + d.dc === exit.c && r + d.dr === exit.r);
    }
    return findPath(
      this.level.walls, this.level.cols, this.level.rows,
      { c: this.player.c, r: this.player.r }, cell, blocked,
    );
  }

  /** Queue an auto-walk along a path (cells after the player's cell). */
  queuePath(path) {
    if (!path) return false;
    this.walkQueue = path.slice();
    return true;
  }

  queueWalkTo(cell) {
    const path = this.pathTo(cell);
    if (!path) {
      this.say('No open route there.');
      return false;
    }
    this.walkQueue = path;
    return true;
  }

  /**
   * Try to step one cell in (dc, dr). Instant steps (autopilot, screenshots)
   * skip the slide animation but pay every cost a real step pays.
   * Returns 'moved' | 'bump' | 'gate' | 'busy'.
   */
  tryMove(dc, dr, instant = false) {
    if (this.screen !== SCREEN_PLAY || this.paused) return 'busy';
    if (this.player.moving && !instant) return 'busy';
    const dir = dirFor(dc, dr);
    if (!dir) return 'bump';
    const { c, r } = this.player;
    const nc = c + dc;
    const nr = r + dr;
    if (nc < 0 || nc >= this.level.cols || nr < 0 || nr >= this.level.rows) return 'bump';
    if (this.level.walls[r * this.level.cols + c] & dir.bit) return 'bump';
    const gate = this.level.gate;
    if (gate && !gate.open && c === gate.c && r === gate.r && dir.bit === gate.dir.bit) {
      if (!this.hasKey) {
        this.say('Locked! The iron gate needs its key.');
        return 'gate';
      }
      gate.open = true;
      this.hasKey = false;
      this.say('The iron gate swings open.');
      // Fall through: the same step carries the player through the gate.
    }
    this.lastDir = { dc, dr };
    if (instant) {
      this.player.c = nc;
      this.player.r = nr;
      this.player.fx = nc;
      this.player.fy = nr;
      this.payStep();
      this.onArrive();
    } else {
      this.player.moving = true;
      this.player.fromC = c;
      this.player.fromR = r;
      this.player.toC = nc;
      this.player.toR = nr;
      this.player.moveT = 0;
    }
    return 'moved';
  }

  /** Smash the wall in `dir` from (c, r) with a pickaxe. */
  trySmash(c, r, dir) {
    if (this.screen !== SCREEN_PLAY || this.paused) return false;
    if (this.pickaxes <= 0) {
      this.say('No pickaxe — find one in a dead end.');
      return false;
    }
    if (!(this.level.walls[r * this.level.cols + c] & dir.bit)) return false;
    if (!smashWall(this.level.walls, this.level.cols, this.level.rows, c, r, dir)) return false;
    this.pickaxes -= 1;
    this.say('CRACK! A new shortcut opens.');
    return true;
  }

  /** Smash the wall the player is facing (the X key). */
  smashFacing() {
    return this.trySmash(this.player.c, this.player.r, dirFor(this.lastDir.dc, this.lastDir.dr));
  }

  payStep() {
    this.steps += 1;
    this.totalSteps += 1;
    this.oil -= COSTS.stepOil;
    this.markSeen();
  }

  /** Everything a new cell can do to the player, in arrival order. */
  onArrive() {
    const { c, r } = this.player;
    const key = cellKey(c, r);
    // Thorn snare: a dead end that bites. Once sprung it is scorched ground.
    if (this.level.thorns.has(key)) {
      this.level.thorns.delete(key);
      this.oil -= COSTS.trapOil;
      this.levelTimeMs += COSTS.trapSeconds * 1000;
      this.flash = 350;
      this.say(`Thorns! +${COSTS.trapSeconds}s and -${COSTS.trapOil} oil. Wrong turn.`);
    }
    // Pickups.
    for (const item of this.level.pickups) {
      if (item.taken || item.c !== c || item.r !== r) continue;
      item.taken = true;
      if (item.kind === 'flask') {
        this.oil = Math.min(this.oil + COSTS.flaskOil, this.levelOil);
        this.say(`Oil flask! +${COSTS.flaskOil} oil.`);
      } else if (item.kind === 'pickaxe') {
        this.pickaxes += 1;
        this.say('Pickaxe! Click a wall (or press X) to smash through it.');
      } else if (item.kind === 'torch') {
        this.lightRadius = Math.min(this.lightRadius + LIGHT.torchBonus, LIGHT.maxRadius);
        this.say('Torch! Your lantern burns brighter and further.');
      } else if (item.kind === 'key') {
        this.hasKey = true;
        this.say('Iron key! It opens the gate to the exit.');
      } else if (item.kind === 'compass') {
        this.hasCompass = true;
        this.say('Compass! It always points at the exit.');
      }
    }
    // The exit.
    if (c === this.level.exit.c && r === this.level.exit.r) {
      this.clearLevel();
      return;
    }
    // The dark takes the lantern.
    if (this.oil <= 0) {
      this.oil = 0;
      this.overReason = 'oil';
      this.screen = SCREEN_OVER;
      this.say('Your lantern guttered out in the dark.');
    }
  }

  clearLevel() {
    const timeSec = this.levelTimeMs / 1000;
    const par = LEVELS[this.levelIndex].parSeconds;
    const timeBonus = Math.max(0, Math.round(par - timeSec)) * COSTS.parPoint;
    const oilBonus = this.oil * COSTS.oilPoint;
    const gained = COSTS.levelBase + oilBonus + timeBonus;
    this.score += gained;
    this.clearStats = {
      level: this.levelIndex + 1,
      time: formatTime(this.levelTimeMs),
      steps: this.steps,
      oilLeft: this.oil,
      gained,
      score: this.score,
    };
    this.totalTimeMs += this.levelTimeMs;
    if (this.levelIndex + 1 >= LEVELS.length) {
      this.winStats = {
        score: this.score,
        time: formatTime(this.totalTimeMs),
        steps: this.totalSteps,
      };
      this.screen = SCREEN_WIN;
      this.say('Every gate found. The maze is yours!');
    } else {
      this.screen = SCREEN_CLEAR;
      this.say(`Level ${this.levelIndex + 1} clear! +${gained} points.`);
    }
  }

  nextLevel() {
    this.startLevel(this.levelIndex + 1);
    this.screen = SCREEN_PLAY;
  }

  update(dtMs) {
    this.nowMs += dtMs;
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dtMs);
    if (this.screen !== SCREEN_PLAY || this.paused) return;
    this.levelTimeMs += dtMs;
    const p = this.player;
    if (p.moving) {
      p.moveT += dtMs / COSTS.moveMs;
      if (p.moveT >= 1) {
        p.moveT = 1;
        p.moving = false;
        p.c = p.toC;
        p.r = p.toR;
        p.fx = p.toC;
        p.fy = p.toR;
        this.payStep();
        this.onArrive();
      } else {
        p.fx = p.fromC + (p.toC - p.fromC) * p.moveT;
        p.fy = p.fromR + (p.toR - p.fromR) * p.moveT;
      }
      return;
    }
    // Auto-walk: one queued cell per idle frame.
    if (this.walkQueue.length > 0) {
      const next = this.walkQueue[0];
      const dc = next.c - p.c;
      const dr = next.r - p.r;
      if (Math.abs(dc) + Math.abs(dr) !== 1) {
        this.walkQueue = [];
        return;
      }
      const result = this.tryMove(dc, dr);
      if (result === 'moved') this.walkQueue.shift();
      else this.walkQueue = [];
    }
  }
}
