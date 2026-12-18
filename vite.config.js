import { defineConfig } from 'vite';
import { attachRooms } from './server/rooms.js';

export default defineConfig({
  plugins: [{
    name: 'pipiro-rooms',
    configureServer(server) {
      attachRooms(server.httpServer, { allowOtherUpgrades: true });
    },
  }],
});
