import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { dirname, extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const output = resolve(dirname(fileURLToPath(import.meta.url)), '../dist');
const port = Number(process.env.MOJE_SLOVICKA_PORT || 4173);
const basePath = process.env.MOJE_SLOVICKA_BASE_PATH || '/';
if (!/^\/(?:[A-Za-z0-9_-]+\/)*$/.test(basePath)) {
  throw new Error('Base path must start and end with / and contain URL path segments.');
}
await stat(resolve(output, 'index.html'));
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.zip': 'application/zip',
  '.webp': 'image/webp',
  '.ico': 'image/vnd.microsoft.icon'
};

createServer(async (request, response) => {
  try {
    const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    if (basePath !== '/' && path === basePath.slice(0, -1)) {
      response.writeHead(308, { Location: basePath }).end();
      return;
    }
    if (!path.startsWith(basePath)) {
      response.writeHead(404).end('Not found');
      return;
    }
    const relativePath = path.slice(basePath.length) || 'index.html';
    const file = resolve(output, relativePath);
    const withinOutput = relative(output, file);
    if (isAbsolute(withinOutput) || withinOutput === '..' || withinOutput.startsWith('..' + sep)) {
      response.writeHead(403).end('Forbidden');
      return;
    }
    const bytes = await readFile(file);
    response.writeHead(200, {
      'Content-Type': types[extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-store'
    }).end(bytes);
  } catch {
    response.writeHead(404).end('Not found');
  }
}).listen(port, '127.0.0.1', () => {
  console.log(`Moje slovíčka: http://127.0.0.1:${port}${basePath}`);
  console.log('Keep this address stable: browser storage belongs to its origin.');
});
