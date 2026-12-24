// Serves chess-review.html with the headers the multi-threaded engine needs.
// Run: node scripts/serve.mjs   then open http://localhost:8080 (no npm install needed)
import { createReadStream, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const files = {
  '/': ['chess-review.html', 'text/html; charset=utf-8'],
  '/version.json': ['version.json', 'application/json'],
  '/stockfish/stockfish-19-lite-turbo.js': ['public/stockfish/stockfish-19-lite-turbo.js', 'text/javascript'],
  '/stockfish/stockfish-19-lite-turbo.wasm': ['public/stockfish/stockfish-19-lite-turbo.wasm', 'application/wasm'],
};
const port = Number(process.env.PORT) || 8080;

createServer((req, res) => {
  const entry = files[req.url.split(/[?#]/)[0]];
  const path = entry && fileURLToPath(new URL(entry[0], root));
  if (!path || !existsSync(path)) return res.writeHead(404).end('Not found');
  res.writeHead(200, {
    'Content-Type': entry[1],
    'Cache-Control': 'no-store',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Embedder-Policy': 'require-corp',
  });
  createReadStream(path).pipe(res);
}).listen(port, '127.0.0.1', () => console.log(`Chess Review: http://localhost:${port}`));
