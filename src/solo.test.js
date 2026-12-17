import test from 'node:test';
import assert from 'node:assert/strict';
import { cleared, roll, RECIPES } from './rules.js';
import { evolve, PUZZLES, RARE, soloRoll, startSolo } from './solo.js';

test('a flip rescues the opening Coral tile in place and costs one puzzle move', () => {
  const { board, player } = startSolo('Puzzle');
  const move = (p, d) => soloRoll(board, p, d, 'Puzzle');
  const before = ['left', 'up', 'left', 'up'].reduce(move, player);
  assert.equal(before.faces.bottom, 'coral');
  const after = move(before, 'flip');
  assert.deepEqual([after.x, after.y], [before.x, before.y]);
  assert.equal(after.moves, 5);
  assert.equal(after.flips, 2);
  assert.equal(after.score, 100);
  assert.deepEqual(after.matches, [8]);
  const back = move(after, 'flip');
  assert.deepEqual(back.faces, before.faces);
  assert.equal(move(back, 'flip').score, 100);
  assert.equal(move(move(back, 'flip'), 'flip'), null);
  assert.equal(roll(board, player, 'flip'), null);
});

test('Flow permits a free flip with zero charges on its last turn', () => {
  const { board, player } = startSolo();
  Object.assign(player, { flow: 1, chain: 5, flips: 0 });
  Object.assign(board[24], { kind: 'mix', color: 'leaf' });
  const next = soloRoll(board, player, 'flip');
  assert.equal(next.score, 900);
  assert.equal(next.flips, 0);
  assert.equal(next.flow, 0);
  assert.equal(soloRoll(board, next, 'flip'), null);
});

test('recharge counts solid matches across a five-match threshold and caps at three', () => {
  const { board, player } = startSolo();
  board[25].special = 'radiance';
  Object.assign(board[32], { kind: 'match', color: 'aqua' });
  for (const [total, flips, expected] of [[2, 1, 1], [4, 1, 2], [9, 3, 3]]) {
    assert.equal(soloRoll(board, { ...player, total, flips }, 'right').flips, expected);
  }
});

test('five scoring rolls trigger ten boosted rolls, including the last one', () => {
  const game = startSolo();
  let p = game.player;
  for (let i = 1; i <= 15; i++) {
    const tile = game.board[i % 2 ? 25 : 24];
    Object.assign(tile, { kind: 'match', special: 'prism' });
    p = soloRoll(game.board, p, i % 2 ? 'right' : 'left');
    assert.equal(p.event.points, i > 5 ? 600 : Math.min(i, 3) * 100);
    if (i >= 5) assert.equal(p.flow, 15 - i);
  }
  assert.equal(p.chain, 0);
});

test('scoring on the sixth roll counts, but a longer gap breaks the chain', () => {
  const { board, player } = startSolo();
  const first = soloRoll(board, player, 'right');
  const empty = board.map(({ id, x, y }) => ({ id, x, y }));
  let p = first;
  for (let i = 0; i < 5; i++) p = soloRoll(empty, p, i % 2 ? 'right' : 'left');
  assert.equal(soloRoll(board, p, 'up').event.points, 300);
  p = soloRoll(empty, p, 'right');
  assert.equal(soloRoll(board, soloRoll(empty, p, 'left'), 'up').event.points, 150);
});

test('Vortex turns the landed orientation without scoring a matching face', () => {
  const { board, player } = startSolo();
  board[25].special = 'vortex';
  const p = soloRoll(board, player, 'right');
  assert.equal(p.score, 0);
  assert.equal(p.faces.right, 'gold');
  assert.deepEqual(p.matches, []);
  assert.equal(evolve(board, player, p)[25].kind, undefined);
});

test('Radiance counts neighbours towards level two and keeps three blend targets', () => {
  const { board, player } = startSolo();
  player.total = 8;
  board[25].special = 'radiance';
  Object.assign(board[32], { kind: 'match', color: 'aqua' });
  const p = soloRoll(board, player, 'right');
  assert.equal(p.level, 2);
  assert.equal(p.score, 200);
  const updated = evolve(board, player, p);
  assert.equal(updated[32].kind, undefined);
  assert.equal(updated.filter(t => t.kind === 'mix').length, 3);
  assert.ok(updated.some(t => t.special === 'radiance'));
});

test('linked pair pays its bonus only once; Crystal triples the base match', () => {
  const { board, player } = startSolo();
  Object.assign(board[25], { special: 'link', partner: 24 });
  Object.assign(board[24], { kind: 'match', color: 'orchid', special: 'link', partner: 25 });
  const first = soloRoll(board, player, 'right');
  assert.equal(first.score, 100);
  const second = soloRoll(evolve(board, player, first), first, 'left');
  assert.equal(second.event.points, 600);
  assert.equal(second.linked, null);
  board[25].special = 'crystal';
  assert.equal(soloRoll(board, player, 'right').score, 300);
});

test('each rare blend can be made from real cube orientations at level three', () => {
  for (const { recipe, third, name } of RARE) {
    const { board, player } = startSolo();
    player.total = 20;
    player.level = 3;
    const tiles = board.map(({ x, y, id }) => ({ x, y, id, kind: 'match', color: third }));
    const directions = ['up', 'left', 'down', 'right'];
    const match = directions.map(d => soloRoll(tiles, player, d)).find(p => p.event);
    const stripes = tiles.map(t => ({ ...t, kind: 'mix', color: RECIPES[recipe].tile }));
    assert.ok(directions.some(d => soloRoll(stripes, match, d)?.event?.rare === name));
  }
});

test('all five fixed puzzles have a legal route to a complete clear', () => {
  const solutions = [
    'udrlllluruddrddldlururrdrrlururulu', 'uuurddrdruldldulludldrullddrdrr',
    'ddrdurruuluurldldruululldldldruuldddrdl', 'dldluruuurrrldddrdrduuluuurulldlulllddddrdld',
    'llldddrurrdrurruuuuullllldlurddddddrrrr',
  ];
  const directions = { l: 'left', r: 'right', u: 'up', d: 'down' };
  PUZZLES.forEach(({ name }, i) => {
    const { board, player } = startSolo('Puzzle', i);
    const end = [...solutions[i]].reduce((p, d) => roll(board, p, directions[d]), player);
    assert.ok(cleared(end), name);
  });
});
