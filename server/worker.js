import { DurableObject } from 'cloudflare:workers';
import { Nearby, network } from './nearby.js';
import { addPlayer, completeRound, leave, newRoom, play, snapshot } from './race.js';

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!['/rooms', '/nearby'].includes(url.pathname)) return env.ASSETS.fetch(request);
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response(null, { status: 426 });
    const origin = request.headers.get('Origin');
    if (origin && origin !== url.origin) return new Response(null, { status: 403 });
    if (url.pathname === '/nearby') {
      const address = request.headers.get('CF-Connecting-IP');
      if (!address) return new Response(null, { status: 503 });
      return env.NEARBY.getByName(network(address)).fetch(request);
    }
    const join = url.searchParams.get('code');
    if (join !== null && !/^[A-HJ-NP-Z2-9]{6}$/.test(join)) return new Response(null, { status: 400 });
    for (let attempt = 0; attempt < 3; attempt++) {
      const code = join ?? Array.from(crypto.getRandomValues(new Uint8Array(6)), n => alphabet[n % 32]).join('');
      const room = env.ROOMS.getByName(code);
      const response = await room.fetch(request, { headers: { Upgrade: 'websocket', 'X-Room': code } });
      if (response.status !== 409 || join !== null) return response;
    }
    return new Response(null, { status: 503 });
  },
};

export class SearchGroup extends DurableObject {
  search = new Nearby();

  fetch() {
    const [client, server] = Object.values(new WebSocketPair());
    server.accept();
    this.search.add(server);
    return new Response(null, { status: 101, webSocket: client });
  }
}

export class RaceRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.clients = [];
    // Socket attachments survive hibernation and disappear with the last player.
    for (const socket of ctx.getWebSockets()) {
      const { seat, room } = socket.deserializeAttachment();
      this.clients[seat] = socket;
      this.room = room;
    }
  }

  fetch(request) {
    const joining = new URL(request.url).searchParams.has('code');
    if (!joining && this.room) return new Response(null, { status: 409 });
    const [client, server] = Object.values(new WebSocketPair());
    if (joining && (this.room?.phase !== 'waiting' || this.clients.length !== 1)) {
      server.accept();
      server.send(JSON.stringify({ type: 'unavailable' }));
      server.close(1000);
    } else {
      this.room ??= newRoom(request.headers.get('X-Room'));
      this.ctx.acceptWebSocket(server);
      this.clients.push(server);
      addPlayer(this.room);
      this.broadcast();
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  broadcast() {
    this.clients.forEach((socket, seat) => {
      socket.serializeAttachment({ seat, room: this.room });
      if (socket.readyState === WebSocket.OPEN) socket.send(snapshot(this.room, seat));
    });
  }

  async webSocketMessage(socket, data) {
    if (typeof data !== 'string' || data.length > 1024) return;
    let command;
    try { command = JSON.parse(data); } catch { return; }
    const seat = this.clients.indexOf(socket);
    if (seat < 0 || !command || !play(this.room, seat, command)) return;
    this.broadcast();
    if (command.type === 'start') await this.ctx.storage.setAlarm(this.room.endsAt);
  }

  async alarm() {
    if (this.room?.phase !== 'racing' || Date.now() < this.room.endsAt) return;
    completeRound(this.room);
    this.broadcast();
  }

  webSocketClose(socket) {
    const seat = this.clients.indexOf(socket);
    if (seat < 0) return;
    this.clients.splice(seat, 1);
    leave(this.room, seat);
    if (this.clients.length) this.broadcast();
    else this.room = null;
  }

  webSocketError(socket) {
    this.webSocketClose(socket);
  }
}
