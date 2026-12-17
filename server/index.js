import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sirv from 'sirv';
import { attachRooms } from './rooms.js';

const dist = fileURLToPath(new URL('../dist/', import.meta.url));
if (!existsSync(`${dist}index.html`)) {
  console.error('Run npm run build before starting the game.');
  process.exit(1);
}

const files = sirv(dist);
const server = createServer((request, response) => {
  files(request, response, () => response.writeHead(404).end('Page not found'));
});
attachRooms(server);
const port = Number(process.env.PORT ?? 4173);
server.listen(port, '0.0.0.0', () => {
  console.log(`Hue Roll is running on http://localhost:${server.address().port}`);
});
