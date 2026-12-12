# Lantern Maze

A 2D maze game for the make.fun bounty
[Make the best maze game](https://make.fun/c/best-maze-game-20261212-1200).

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/brianwang1226/lantern-maze/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/brianwang1226/lantern-maze/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Guide a little lantern-bearer through five mazes that grow from 11×11 to
19×19. Every step burns lantern oil, the map on the right fills in only
where your light has been, and the glowing EXIT is the only way out.
Thorn snares hide in dead ends (+8 seconds and −10 oil when one bites),
so a wrong turn costs you twice. Pickaxes smash walls open, torches widen
your light, the iron key opens the gate that shuts the exit corridor from
level 3 on, and the compass always points at the exit. The oil budget for
each maze adapts to its shortest route, so the run is always winnable —
but only if you stop wandering.

## Play

Run with `node main.ts` to hand the game in (it writes game/, screenshots/
and dossier.json to `/output`), or play it locally:

```
node serve.ts
# open http://localhost:8080
```

WASD / arrows — move · click a cell — walk there · click a wall next to
you (or press X) — smash it with a pickaxe · R — retry level · P — pause ·
M — mute.

Sounds are synthesised WebAudio; no audio files, no network, no library.

## Structure

- `game/src/config.js` — tuning, levels, palette, layout
- `game/src/random.js` — seeded randomness
- `game/src/maze.js` — maze generation, pathfinding, level placement
- `game/src/world.js` — the rules: oil, tools, traps, gates, timer, score
- `game/src/input.js` — keyboard and mouse input
- `game/src/audio.js` — synthesised sounds
- `game/src/render.js` — all drawing: maze, lantern, minimap, HUD, screens
- `game/src/shots.js` — deterministic screenshot scenes
- `game/src/main.js` — boot and game loop
