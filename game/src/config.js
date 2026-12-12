// Lantern Maze — tuning, palette and layout constants. One job: the numbers
// every other module reads, so a balance change touches this file only.
export const VIEW = { width: 1280, height: 800 };

// Maze area (left) and sidebar (right) inside the 1280x800 canvas.
export const MAZE_BOX = { x: 24, y: 84, width: 880, height: 692 };
export const SIDE_BOX = { x: 928, y: 84, width: 328, height: 692 };
export const TOP_BAR = { x: 0, y: 0, width: 1280, height: 64 };

// Five levels: the maze grows, the oil budget tightens, and from level 3
// the exit corridor is shut by a locked iron gate that needs the key.
export const LEVELS = [
  { cols: 11, rows: 11, oil: 140, parSeconds: 75, gate: false, thornChance: 0.2, pickaxes: 1, flasks: 4 },
  { cols: 13, rows: 13, oil: 150, parSeconds: 95, gate: false, thornChance: 0.25, pickaxes: 1, flasks: 4 },
  { cols: 15, rows: 15, oil: 170, parSeconds: 120, gate: true, thornChance: 0.3, pickaxes: 2, flasks: 5 },
  { cols: 17, rows: 17, oil: 190, parSeconds: 150, gate: true, thornChance: 0.3, pickaxes: 2, flasks: 5 },
  { cols: 19, rows: 19, oil: 210, parSeconds: 180, gate: true, thornChance: 0.35, pickaxes: 2, flasks: 6 },
];

export const COSTS = {
  stepOil: 1, // every step burns one drop of lantern oil
  flaskOil: 30, // an oil flask refills this much
  trapSeconds: 8, // a thorn snare adds this many seconds
  trapOil: 10, // ...and burns this much oil
  moveMs: 130, // slide time for one cell
  levelBase: 400, // points for clearing a level
  oilPoint: 2, // points per drop of oil left at the exit
  parPoint: 2, // points per second under par at the exit
};

export const LIGHT = { startRadius: 2, torchBonus: 1, maxRadius: 4 };

export const COLORS = {
  page: '#14101f',
  topBar: '#1c1530',
  floorSeen: '#2a2340',
  floorLit: '#3a2f5e',
  floorDark: '#100c1c',
  wall: '#6b5ca8',
  wallTop: '#9b8bd8',
  wallDark: '#241d45',
  gridLine: '#241d45',
  player: '#ffc857',
  playerGlow: 'rgba(255, 200, 87, 0.35)',
  exit: '#7dff9a',
  exitRing: '#ffd34d',
  exitDark: '#1d4d2a',
  flask: '#59d8ff',
  pickaxe: '#ff9f43',
  torch: '#ffe066',
  key: '#ffd34d',
  compass: '#c77dff',
  thorn: '#c0392b',
  thornDark: '#7b241c',
  text: '#f2ecff',
  textDim: '#a89fd0',
  textGold: '#ffd34d',
  danger: '#ff6b6b',
  panel: '#1d1733',
  panelEdge: '#3a2f5e',
  button: '#5a4a9e',
  buttonHot: '#7a68c8',
  minimapFloor: '#4a3f78',
  minimapWall: '#2c2450',
  minimapDark: '#120d24',
};

export const FONT = {
  title: 'bold 54px system-ui, sans-serif',
  heading: 'bold 28px system-ui, sans-serif',
  hud: 'bold 20px system-ui, sans-serif',
  body: '18px system-ui, sans-serif',
  small: '15px system-ui, sans-serif',
  tiny: '13px system-ui, sans-serif',
};
