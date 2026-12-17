import { randomInt } from 'node:crypto';
import { Nearby, network } from './nearby.js';
import { WebSocket, WebSocketServer } from 'ws';
import { addPlayer, completeRound, leave, newRoom, play, snapshot } from './race.js';

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function attachRooms(server, { allowOtherUpgrades = false } = {}) {
  const rooms = new Map();
  const searches = new Map();
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 1024 });
  server.on('upgrade', (request, socket, head) => {
    const nearby = request.url === '/nearby';
    if (!nearby && request.url.split('?')[0] !== '/rooms') {
      if (!allowOtherUpgrades) socket.destroy();
      return;
    }
    if (request.headers.origin) {
      const origin = request.headers.origin;
      const originHost = URL.canParse(origin) && new URL(origin).host;
      if (originHost !== request.headers.host) {
        socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
        return;
      }
    }
    sockets.handleUpgrade(request, socket, head, client => {
      if (!nearby) return sockets.emit('connection', client);
      client.on('error', () => client.terminate());
      const key = network(request.socket.remoteAddress);
      if (!searches.has(key)) searches.set(key, new Nearby());
      searches.get(key).add(client, () => searches.delete(key));
    });
  });
  server.on('close', () => {
    for (const room of rooms.values()) clearTimeout(room.timer);
    for (const client of sockets.clients) client.terminate();
    sockets.close();
  });

  function broadcast(room) {
    if (room.phase === 'finished') clearTimeout(room.timer);
    room.clients.forEach((socket, seat) => {
      if (socket.readyState === WebSocket.OPEN) socket.send(snapshot(room, seat));
    });
  }

  sockets.on('connection', (socket) => {
    let room;
    socket.on('error', () => socket.terminate());
    socket.on('close', () => {
      if (!room) return;
      const seat = room.clients.indexOf(socket);
      room.clients.splice(seat, 1);
      leave(room, seat);
      if (!room.players.length) rooms.delete(room.code);
      else broadcast(room);
    });
    socket.on('message', (data, isBinary) => {
      if (isBinary) return;
      let message;
      try { message = JSON.parse(data); } catch { return; }
      if (!message || typeof message !== 'object') return;
      if (!room) {
        if (message.type === 'create') {
          let code;
          do {
            code = Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
          } while (rooms.has(code));
          room = { ...newRoom(code), clients: [] };
          rooms.set(code, room);
        } else if (message.type === 'join') {
          const found = rooms.get(message.code);
          if (!found || found.phase !== 'waiting' || found.players.length !== 1) {
            socket.send(JSON.stringify({ type: 'unavailable' }));
            return;
          }
          room = found;
        } else return;
        addPlayer(room);
        room.clients.push(socket);
      } else {
        if (!play(room, room.clients.indexOf(socket), message)) return;
        if (message.type === 'start') {
          room.timer = setTimeout(() => {
            completeRound(room);
            broadcast(room);
          }, room.endsAt - Date.now());
        }
      }
      broadcast(room);
    });
  });
}
