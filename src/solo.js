import {
  COLORS, COMBO_ROLLS, MATCH_POINTS, RECIPES, SIZE, STARTER, land, makeBoard, roll, startPlayer,
} from './rules.js';

export const RUSH_MS = 60_000;
export const LEVEL_SIZE = 10;
export const FLOW_LENGTH = 10;
export const MAX_FLIPS = 3;
export const RECHARGE = 5;
export const WORLDS = ['Sunset', 'Aurora', 'Nebula', 'Supernova', 'Midnight'];
export const SPECIALS = {
  prism: { name: 'Prism', symbol: '✧', hint: 'Any face scores.', unlock: 4 },
  radiance: { name: 'Radiance', symbol: '☀', hint: 'Match to clear adjacent solids of the same colour.', unlock: 10 },
  vortex: { name: 'Vortex', symbol: '↻', hint: 'Land here to turn the cube clockwise in place.', unlock: 20 },
  crystal: { name: 'Crystal', symbol: '♦', hint: 'Match for triple points.', unlock: 30 },
  link: { name: 'Link', symbol: '∞', hint: 'Match both linked tiles for 200 extra points.', unlock: 40 },
};

export const RARE = [
  { name: 'Sun Halo', recipe: 0, third: 'gold' },
  { name: 'Lagoon', recipe: 1, third: 'aqua' },
  { name: 'Rose Quartz', recipe: 2, third: 'coral' },
];

// Six solid targets in palette order, then three striped targets in recipe order.
export const PUZZLES = [
  { name: 'First Light', cells: [8, 25, 12, 37, 40, 22, 26, 17, 36] },
  { name: 'Crossroads', cells: [21, 27, 3, 45, 16, 32, 18, 30, 10] },
  { name: 'Orbit', cells: [2, 13, 34, 46, 35, 14, 8, 26, 38] },
  { name: 'Mirrors', cells: [0, 48, 6, 42, 16, 32, 12, 36, 30] },
  { name: 'Eclipse', cells: [1, 47, 28, 20, 5, 43, 41, 7, 45] },
];

function puzzleBoard(index) {
  const { cells } = PUZZLES[index];
  const solids = Object.keys(COLORS);
  return makeBoard(STARTER).map(({ id, x, y }) => {
    const n = cells.indexOf(id);
    if (n < 0) return { id, x, y };
    return n < solids.length
      ? { id, x, y, kind: 'match', color: solids[n] }
      : { id, x, y, kind: 'mix', color: RECIPES[n - solids.length].tile };
  });
}

export function startSolo(mode = 'Zen', puzzle = 0) {
  return {
    mode, puzzle, deadline: null, finished: false,
    board: mode === 'Puzzle' ? puzzleBoard(puzzle) : makeBoard(STARTER),
    player: {
      ...startPlayer(), total: 0, blends: 0, chain: 0, window: 0,
      flow: 0, level: 1, ingredient: null, linked: null, flips: MAX_FLIPS,
    },
  };
}

export function multiplier(chain) {
  return Math.min(3, Math.max(1, chain));
}

const adjacent = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;

function flip(board, player) {
  if (!player.flow && !player.flips) return null;
  const { top, bottom, up, down } = player.faces;
  const next = land(board, player, player.x, player.y, {
    ...player.faces, top: bottom, bottom: top, up: down, down: up,
  });
  if (!player.flow) next.flips--;
  return next;
}

export function soloRoll(board, player, direction, mode = 'Zen') {
  const next = direction === 'flip' ? flip(board, player) : roll(board, player, direction);
  if (!next) return null;
  if (mode === 'Puzzle') {
    next.total = next.matches.length;
    recharge(player, next);
    return next;
  }
  const tile = board[next.y * SIZE + next.x];
  if (tile.special === 'vortex') {
    next.matches = player.matches;
    next.score = player.score;
    next.combo = Math.max(0, player.combo - 1);
    const { up, left, down, right } = next.faces;
    Object.assign(next.faces, { up: left, right: up, down: right, left: down });
    next.event = { kind: 'spin', special: 'vortex', points: 0, tile: tile.id, color: tile.color };
  } else if (tile.special === 'prism') {
    next.event = { kind: 'match', tile: tile.id, color: next.faces.top, points: MATCH_POINTS };
  }
  const event = next.event;
  next.flow = Math.max(0, player.flow - 1);
  next.window = Math.max(0, player.window - 1);
  if (!next.window && !next.flow) next.chain = 0;
  if (!event || event.kind === 'spin') return next;

  event.special = tile.special;
  event.collected = [tile.id];
  if (event.kind === 'match') {
    if (tile.special === 'radiance') {
      for (const other of board) {
        if (other.kind === 'match' && !other.special && other.color === tile.color && adjacent(tile, other)) {
          event.collected.push(other.id);
          event.points += MATCH_POINTS;
        }
      }
    }
    if (tile.special === 'crystal') event.points *= 3;
    if (tile.special === 'link') {
      event.linked = player.linked === tile.id;
      next.linked = event.linked ? null : tile.partner;
      if (event.linked) event.points += 200;
    }
    next.total += event.collected.length;
    recharge(player, next);
    next.level = 1 + Math.floor(next.total / LEVEL_SIZE);
    next.combo = COMBO_ROLLS;
    next.ingredient = event.color;
  } else {
    next.blends++;
    if (player.level >= 3 && event.combo) {
      event.rare = RARE.find(({ recipe, third }) => recipe === event.recipe && third === player.ingredient)?.name;
    }
  }
  // A scoring landing is one link, even when Radiance collects several tiles.
  if (player.flow) {
    event.points *= 2 * multiplier(player.chain);
    if (!next.flow) next.chain = 0;
  } else {
    next.chain = player.window ? player.chain + 1 : 1;
    next.window = 6;
    event.points *= multiplier(next.chain);
    if (next.chain === 5) {
      next.flow = FLOW_LENGTH;
      next.window = 0;
    }
  }
  next.score = player.score + event.points;
  // Endless tiles are removed from the board, not permanently claimed by coordinate.
  next.matches = [];
  next.mixes = [];
  return next;
}

function recharge(before, next) {
  const earned = Math.floor(next.total / RECHARGE) - Math.floor(before.total / RECHARGE);
  next.flips = Math.min(MAX_FLIPS, next.flips + earned);
}

const choose = (items) => items[Math.floor(Math.random() * items.length)];

export function evolve(board, before, player) {
  const event = player.event;
  if (!event) return board;
  const removed = event.collected ?? [event.tile];
  const tiles = board.map((tile) => {
    if (!removed.includes(tile.id)) return tile;
    const { x, y, id } = tile;
    return { x, y, id };
  });
  const free = () => tiles.filter(t => !t.kind && !removed.includes(t.id));
  const place = (cell, props) => {
    tiles[cell.id] = { ...cell, ...props };
  };
  const pick = () => {
    const empty = free();
    // Later worlds favour the perimeter, requiring longer, more deliberate routes.
    const spread = Math.min(5, player.level + 1);
    const far = empty.filter(t => Math.abs(t.x - player.x) + Math.abs(t.y - player.y) >= spread);
    return choose(far.length ? far : empty);
  };
  const solid = () => ({ kind: 'match', color: choose(Object.keys(COLORS)) });
  const unlocked = Object.keys(SPECIALS).filter(key => SPECIALS[key].unlock <= player.total);
  const debut = unlocked.find(key => SPECIALS[key].unlock > before.total);
  const available = unlocked.filter(key => !tiles.some(t => t.special === key));
  const special = debut ?? (event.kind === 'match' && player.total % 4 === 0 && choose(available));
  if (special) {
    const cell = pick();
    const props = solid();
    if (special === 'radiance' || special === 'link') {
      const pair = free().filter(a => free().some(b => adjacent(a, b)));
      const a = choose(pair);
      const b = choose(pair.filter(t => adjacent(a, t)));
      if (special === 'link') {
        place(a, { ...props, special, partner: b.id });
        place(b, { ...solid(), special, partner: a.id });
      } else {
        place(a, { ...props, special });
        place(b, props);
      }
    } else {
      place(cell, { ...props, special });
    }
  }
  if (event.kind === 'mix') {
    place(pick(), { kind: 'mix', color: board[event.tile].color });
  }
  const target = 6 + Math.min(6, player.level - 1);
  while (tiles.filter(t => t.kind === 'match').length < target) place(pick(), solid());
  return tiles;
}
