// Lantern Maze — boot and game loop. One job: wire the world, the input,
// the sounds and the renderer together, run the frame loop, and stage a
// deterministic screenshot scene when the page is opened with ?shot=.
import { VIEW } from './config.js';
import { World } from './world.js';
import { Sfx } from './audio.js';
import { draw } from './render.js';
import { attachInput } from './input.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const params = new URLSearchParams(window.location.search);
const seed = Number.parseInt(params.get('seed') ?? '20261212', 10) || 20261212;
const shot = params.get('shot');

const world = new World(seed);
const sfx = new Sfx();
attachInput(canvas, world, sfx);

// Keep the live game honest about its sounds: the world owns mute, the
// synthesiser follows it.
const originalSay = world.say.bind(world);
world.say = (text) => {
  originalSay(text);
  if (world.screen === 'play') {
    if (text.startsWith('Thorns!')) sfx.trap();
    else if (text.includes('gate swings')) sfx.gate();
    else if (text.includes('CRACK!')) sfx.smash();
    else if (text.includes('Oil flask') || text.includes('Pickaxe') || text.includes('Torch')
      || text.includes('key') || text.includes('Compass')) sfx.pickup();
  }
};

// A screenshot scene plays the real game forward, then draws once.
if (shot) {
  stageShot(shot, world);
  draw(ctx, world, 0);
  requestAnimationFrame(() => {
    draw(ctx, world, 16);
    setTimeout(() => {
      draw(ctx, world, 32);
      window.__shotReady = true;
    }, 50);
  });
} else {
  let last = performance.now();
  let lastScreen = world.screen;
  const loop = (now) => {
    const dt = Math.min(100, now - last);
    last = now;
    world.update(dt);
    if (world.screen !== lastScreen) {
      if (world.screen === 'clear' || world.screen === 'win') sfx.clear();
      else if (world.screen === 'over') sfx.over();
      lastScreen = world.screen;
    }
    draw(ctx, world, now);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

window.__game = world;
