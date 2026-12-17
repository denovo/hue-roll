const colours = ['Icy', 'Mint', 'Coral', 'Gold', 'Lilac', 'Blue', 'Pink', 'Jade'];
const animals = ['Fox', 'Panda', 'Otter', 'Cat', 'Owl', 'Bee', 'Seal', 'Koala'];

// Group IPv6 devices by LAN prefix rather than each phone's interface address.
export function network(address) {
  if (address.startsWith('::ffff:')) return network(address.slice(7));
  // During local development the Node server sees LAN addresses before NAT.
  if (/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(address)) return address.split('.').slice(0, 3).join('.');
  if (!address.includes(':')) return address;
  const [prefix, suffix] = address.split('::');
  const first = prefix ? prefix.split(':') : [];
  const last = suffix ? suffix.split(':') : [];
  return [...first, ...Array(8 - first.length - last.length).fill('0'), ...last].slice(0, 4).join(':');
}

function send(peer, message) {
  if (peer.socket.readyState === 1) peer.socket.send(JSON.stringify(message));
}

export class Nearby {
  peers = new Map();

  list() {
    const visible = [...this.peers.values()].filter(p => !p.paired);
    for (const me of visible) {
      send(me, {
        type: 'list', name: me.name, selected: me.selected,
        players: visible.filter(p => p !== me).map(p => ({
          id: p.id, name: p.name, invited: p.selected === me.id,
        })),
      });
    }
  }

  add(socket, onEmpty = () => {}) {
    if (this.peers.size >= 12) {
      socket.close(4001, 'Busy');
      return;
    }
    const used = new Set([...this.peers.values()].map(p => p.name));
    const names = colours.flatMap(c => animals.map(a => `${c} ${a}`)).filter(n => !used.has(n));
    const me = { socket, id: crypto.randomUUID(), name: names[Math.floor(Math.random() * names.length)] };
    this.peers.set(me.id, me);
    const timeout = setTimeout(() => {
      remove();
      socket.close(4000, 'Search ended');
    }, 60000);
    const remove = () => {
      if (!this.peers.delete(me.id)) return;
      clearTimeout(timeout);
      if (me.paired && !me.done) this.peers.get(me.selected)?.socket.close(4002, 'Friend left');
      for (const peer of this.peers.values()) {
        if (peer.selected === me.id) peer.selected = null;
      }
      this.list();
      if (!this.peers.size) onEmpty();
    };
    socket.addEventListener('close', () => {
      remove();
      // Workers using manual close handling need the other half of the handshake.
      if (socket.readyState === 2) socket.close(1000);
    });
    socket.addEventListener('error', remove);
    socket.addEventListener('message', ({ data }) => {
      if (!this.peers.has(me.id) || typeof data !== 'string' || data.length > 256 || me.done) return;
      let message;
      try { message = JSON.parse(data); } catch { return; }
      if (me.paired) {
        const guest = this.peers.get(me.selected);
        if (me.host && guest && typeof message?.code === 'string' && /^[A-HJ-NP-Z2-9]{6}$/.test(message.code)) {
          me.done = guest.done = true;
          send(guest, { type: 'join', code: message.code });
          send(me, { type: 'sent' });
        }
        return;
      }
      if (message?.type !== 'select') return;
      const other = this.peers.get(message.id);
      if (other === me || other?.paired || (!other && message.id !== null)) return;
      if (me.selected === message.id) return;
      me.selected = message.id;
      if (other?.selected === me.id) {
        other.host = true;
        other.paired = me.paired = true;
        for (const peer of this.peers.values()) {
          if (!peer.paired && (peer.selected === me.id || peer.selected === other.id)) peer.selected = null;
        }
        send(other, { type: 'create' });
        send(me, { type: 'waiting' });
      }
      this.list();
    });
    this.list();
  }
}
