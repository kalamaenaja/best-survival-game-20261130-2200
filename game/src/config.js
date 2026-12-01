// Emberfall — tuning constants for the whole game.
// One place for every number a designer would want to tweak: world size,
// day length, costs, wolf behaviour, player vitals. Nothing here knows
// about drawing or input; other modules import what they need.
export const WORLD = {
  tiles: 46, // world is WORLD.tiles x WORLD.tiles tiles
  tile: 44, // pixels per tile
  seed: 20261130,
};

export const DAY = {
  length: 150, // seconds for one full day (day + dusk + night + dawn)
  dayEnd: 0.52, // fraction of the cycle that is broad daylight
  duskEnd: 0.62, // dusk runs dayEnd..duskEnd
  nightEnd: 0.92, // night runs duskEnd..nightEnd, dawn after that
  nightsToWin: 5, // survive this many nights; dawn of day 6 is the win
};

export const PLAYER = {
  radius: 15,
  speed: 205, // px per second
  maxHp: 100,
  maxHunger: 100,
  hungerDrain: 100 / 210, // hunger points lost per second (~3.5 min to empty)
  starveDps: 4, // hp lost per second while hunger is 0
  gatherRange: 78, // px from the player a node must be to chop/mine/pick
  chopTime: 0.55, // seconds of swinging per hit on a tree/rock
  swingArc: 1.9, // radians of the axe swing shown on screen
};

export const COSTS = {
  campfire: { wood: 3, stone: 2 },
  torch: { wood: 1, fiber: 2 },
  wall: { wood: 4 },
  spikes: { wood: 2, stone: 2 },
};

export const BUILD = {
  campfire: { name: 'Campfire', key: '1', hp: 60, radius: 20, light: 190 },
  torch: { name: 'Torch', key: '2', hp: 25, radius: 8, light: 120 },
  wall: { name: 'Log Wall', key: '3', hp: 90, radius: 22 },
  spikes: { name: 'Spike Trap', key: '4', hp: 40, radius: 20 },
};

export const WOLF = {
  radius: 16,
  speed: 132, // px per second while hunting
  fleeSpeed: 165,
  hp: 34,
  bite: 9, // hp per bite
  biteCooldown: 0.9, // seconds between bites
  gnawDps: 11, // damage per second to a wall being chewed
  spikeDps: 16, // damage per second a wolf takes standing on spikes
  sight: 520, // px: wolves notice the player (or fire) inside this
  perNight: [2, 3, 4, 5, 6], // how many wolves each night spawns
};

export const NODE = {
  tree: { hp: 3, yield: { wood: 2 } },
  oak: { hp: 4, yield: { wood: 3 } },
  boulder: { hp: 4, yield: { stone: 2 } },
  bush: { hp: 2, yield: { berries: 3 } },
  grass: { hp: 1, yield: { fiber: 2 } },
};

export const FOOD = {
  berries: 14, // hunger restored by eating raw berries
  meal: 46, // hunger restored by a cooked meal
  mealHeal: 12, // hp restored by a cooked meal
};

export const COLORS = {
  grassA: '#4d7a35',
  grassB: '#557f3a',
  grassC: '#43682c',
  dirt: '#7a5c38',
  water: '#2f6f8f',
  sand: '#b09a62',
  pine: '#1e4d2a',
  pineDark: '#163d20',
  oak: '#3f6b2a',
  rock: '#8d8d94',
  rockDark: '#6e6e75',
  berry: '#c23b5e',
  fiber: '#c9b458',
  wall: '#8a6a42',
  wallDark: '#6b4f2e',
  fire: '#ff9a2e',
  fireCore: '#ffd23e',
  wolf: '#5b5f6e',
  wolfDark: '#3d4049',
  player: '#3e6fb0',
  cloak: '#2c4f80',
  lantern: '#ffcf5e',
};
