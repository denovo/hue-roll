import { DIRECTIONS, ROUND_SECONDS, cleared, makeBoard, roll, startPlayer } from '../src/rules.js';

const COUNTDOWN = 3000;
const MIN_ROLL_INTERVAL = 95;

export function newRoom(code) {
  return { code, seed: crypto.randomUUID(), round: 0, phase: 'waiting', players: [] };
}

export function addPlayer(room) {
  room.players.push({ game: startPlayer(), lastMoveId: 0, lastRoll: 0 });
}

export function snapshot(room, seat) {
  const { code, round, phase, seed, startsAt, endsAt, result, departed, players } = room;
  return JSON.stringify({
    type: 'room', seat, code, round, phase, seed, startsAt, endsAt, result, departed, now: Date.now(),
    players: players.map(({ game, lastMoveId }) => ({ game, lastMoveId })),
  });
}

export function leave(room, seat) {
  const [departed] = room.players.splice(seat, 1);
  if (!room.players.length) return;
  room.departed = departed.game;
  const winner = room.result?.winner;
  room.result = room.phase === 'finished' && room.result
    ? { ...room.result, winner: winner === null ? null : Number(winner === seat) }
    : { winner: null, left: true };
  room.phase = 'finished';
}

export function completeRound(room) {
  if (room.phase !== 'racing') return;
  const [first, second] = room.players.map(({ game }) => game);
  const difference = first.score - second.score || (first.score > 0 ? second.moves - first.moves : 0);
  room.phase = 'finished';
  room.result = { winner: difference === 0 ? null : Number(difference < 0), left: false };
}

export function play(room, seat, message) {
  const player = room.players[seat];
  const now = Date.now();
  if (message.type === 'start' && seat === 0 && room.players.length === 2 &&
    (room.phase === 'waiting' || room.phase === 'finished')) {
    if (room.round > 0) room.seed = crypto.randomUUID();
    room.round++;
    room.phase = 'racing';
    room.result = null;
    room.startsAt = now + COUNTDOWN;
    room.endsAt = room.startsAt + ROUND_SECONDS * 1000;
    for (const racer of room.players) {
      Object.assign(racer, { game: startPlayer(), lastMoveId: 0, lastRoll: 0 });
    }
    return true;
  }
  if (message.type !== 'roll' || message.round !== room.round || room.phase !== 'racing' ||
    now < room.startsAt || cleared(player.game) ||
    typeof message.direction !== 'string' || !Object.hasOwn(DIRECTIONS, message.direction) ||
    !Number.isSafeInteger(message.id) || message.id <= player.lastMoveId) return false;
  if (now >= room.endsAt) {
    completeRound(room);
    return true;
  }
  player.lastMoveId = message.id;
  if (now - player.lastRoll >= MIN_ROLL_INTERVAL) {
    const next = roll(makeBoard(room.seed), player.game, message.direction);
    if (next) {
      player.lastRoll = now;
      player.game = next;
    }
  }
  if (room.players.every(({ game }) => cleared(game))) completeRound(room);
  return true;
}
