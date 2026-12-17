export const SIZE = 7;
export const STARTER = 'first-roll';
export const ROUND_SECONDS = 75;
export const MATCH_POINTS = 100;
export const MIX_POINTS = 150;
export const COMBO_POINTS = 75;
export const COMBO_ROLLS = 3;

export const COLORS = {
  coral: { name: 'Coral', paint: 'hsl(10, 100%, 71%)', mark: '●' },
  aqua: { name: 'Aqua', paint: 'hsl(190, 80%, 67%)', mark: '≋' },
  gold: { name: 'Gold', paint: 'hsl(44, 96%, 67%)', mark: '✦' },
  iris: { name: 'Iris', paint: 'hsl(224, 92%, 75%)', mark: '▲' },
  orchid: { name: 'Orchid', paint: 'hsl(292, 72%, 78%)', mark: '◆' },
  leaf: { name: 'Leaf', paint: 'hsl(112, 64%, 69%)', mark: '✿' },
};

// The first colour lands face-down; the second is painted on the tile.
export const RECIPES = [
  { face: 'aqua', tile: 'coral', name: 'Sea Mist', tileRatio: 0.32 },
  { face: 'gold', tile: 'iris', name: 'Moonstone', tileRatio: 0.68 },
  { face: 'orchid', tile: 'leaf', name: 'Soft Sage', tileRatio: 0.68 },
];

const START = { x: 3, y: 3 };
export const START_FACES = { top: 'orchid', bottom: 'leaf', up: 'gold', down: 'iris', left: 'aqua', right: 'coral' };

export const DIRECTIONS = {
  up: { x: 0, y: -1, opposite: 'down', arrow: '↑' },
  left: { x: -1, y: 0, opposite: 'right', arrow: '←' },
  down: { x: 0, y: 1, opposite: 'up', arrow: '↓' },
  right: { x: 1, y: 0, opposite: 'left', arrow: '→' },
};

const STARTER_TILES = [
  ['match', 'coral', 1, 1],
  ['match', 'gold', 5, 1],
  ['match', 'leaf', 1, 3],
  ['match', 'iris', 2, 5],
  ['match', 'orchid', 5, 5],
  ['mix', 'coral', 5, 3],
  ['mix', 'leaf', 1, 5],
];

export const MATCH_GOAL = Object.keys(COLORS).length;
export const MIX_GOAL = RECIPES.length;

export function cleared(player) {
  return player.matches.length === MATCH_GOAL && player.mixes.length === MIX_GOAL;
}

export function makeBoard(seed) {
  let hash = 2166136261;
  for (const char of seed) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);

  const cells = Array.from({ length: SIZE * SIZE }, (_, id) => ({
    id, x: id % SIZE, y: Math.floor(id / SIZE),
  }));
  const targets = [['match', 'aqua', 4, 3], ['mix', 'iris', 3, 2]];
  if (seed === STARTER) {
    targets.push(...STARTER_TILES);
  } else {
    const free = cells.filter(({ x, y }) =>
      !(x === START.x && y === START.y) && !targets.some(([, , tx, ty]) => x === tx && y === ty));
    for (const [kind, color] of STARTER_TILES) {
      hash = (Math.imul(hash, 1664525) + 1013904223) >>> 0;
      const [{ x, y }] = free.splice(Math.floor(hash / 2 ** 32 * free.length), 1);
      targets.push([kind, color, x, y]);
    }
  }
  for (const [kind, color, x, y] of targets) {
    Object.assign(cells[y * SIZE + x], { kind, color });
  }
  return cells;
}

export function startPlayer() {
  return { ...START, faces: { ...START_FACES }, matches: [], mixes: [], moves: 0, score: 0, combo: 0, event: null };
}

export function roll(board, player, direction) {
  if (typeof direction !== 'string' || !Object.hasOwn(DIRECTIONS, direction)) return null;
  const step = DIRECTIONS[direction];
  const x = player.x + step.x;
  const y = player.y + step.y;
  if (x < 0 || x >= SIZE || y < 0 || y >= SIZE) return null;

  const old = player.faces;
  const faces = {
    ...old,
    top: old[step.opposite],
    bottom: old[direction],
    [direction]: old.top,
    [step.opposite]: old.bottom,
  };
  return land(board, player, x, y, faces);
}

export function land(board, player, x, y, faces) {
  const tile = board[y * SIZE + x];
  const next = { ...player, x, y, faces, moves: player.moves + 1, combo: Math.max(0, player.combo - 1), event: null };
  if (tile.kind === 'match' && tile.color === faces.top && !player.matches.includes(tile.id)) {
    next.matches = [...player.matches, tile.id];
    next.score += MATCH_POINTS;
    next.combo = player.mixes.length < MIX_GOAL ? COMBO_ROLLS : 0;
    next.event = { kind: 'match', tile: tile.id, points: MATCH_POINTS, color: tile.color };
  }
  if (tile.kind === 'mix' && !player.mixes.includes(tile.id)) {
    const recipe = RECIPES.findIndex(({ face, tile: color }) => face === faces.bottom && color === tile.color);
    if (recipe !== -1) {
      next.mixes = [...player.mixes, tile.id];
      const combo = player.combo > 0;
      const points = MIX_POINTS + (combo ? COMBO_POINTS : 0);
      next.score += points;
      next.combo = 0;
      next.event = { kind: 'mix', tile: tile.id, points, recipe, combo };
    }
  }
  return next;
}
