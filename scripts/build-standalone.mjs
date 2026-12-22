// Inlines the Vite build + Stockfish into chess-review.html and updates version.json. Run: npm run build:standalone
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const safe = (s) => s.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const asset = (p) => readFileSync('dist' + p, 'utf8');
const engine = readFileSync('public/stockfish/stockfish-19-lite-single.js', 'utf8');
const wasm = readFileSync('public/stockfish/stockfish-19-lite-single.wasm').toString('base64');

const shim = `<script>
(function () {
  var engine = ${safe(JSON.stringify(engine))};
  var wasm = "${wasm}";
  var Native = window.Worker;
  var url;
  window.Worker = function (src, options) {
    if (String(src).indexOf('/stockfish/') === -1) return new Native(src, options);
    if (!url) {
      // A file:// page can't share blob URLs with its worker, so the worker unpacks the WASM itself.
      var preamble = 'var b64="' + wasm + '";var nativeFetch=self.fetch.bind(self);' +
        'self.fetch=function(u,o){if(String(u)!=="sf.wasm")return nativeFetch(u,o);' +
        'var bytes=Uint8Array.from(atob(b64),function(c){return c.charCodeAt(0)});' +
        'return Promise.resolve(new Response(bytes,{headers:{"Content-Type":"application/wasm"}}))};';
      url = URL.createObjectURL(new Blob([preamble, engine], { type: 'application/javascript' })) + '#sf.wasm';
    }
    return new Native(url, options);
  };
})();
</script>`;

let html = asset('/index.html');
const scripts = [];
html = html.replace(/<script type="module"[^>]*src="([^"]+)"><\/script>/g, (_, p) => {
  scripts.push(`<script type="module">${safe(asset(p))}</script>`);
  return '';
});
html = html.replace(/<link rel="stylesheet"[^>]*href="(\/[^"]+)">/g, (_, p) => `<style>${asset(p)}</style>`);
html = html.replace('</body>', () => `${shim}\n${scripts.join('\n')}\n</body>`);
writeFileSync('chess-review.html', html);

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const htmlBuf = Buffer.from(html, 'utf8');
const sha256 = createHash('sha256').update(htmlBuf).digest('hex');

let apkVersion = '1.1';
let apkVersionCode = 2;
if (existsSync('android/AndroidManifest.xml')) {
  const manifestXml = readFileSync('android/AndroidManifest.xml', 'utf8');
  const codeMatch = manifestXml.match(/android:versionCode="(\d+)"/);
  const nameMatch = manifestXml.match(/android:versionName="([^"]+)"/);
  if (codeMatch) apkVersionCode = Number.parseInt(codeMatch[1], 10);
  if (nameMatch) apkVersion = nameMatch[1];
}

let previousNotes = 'Automatic update checker and OTA self-updater.';
if (existsSync('version.json')) {
  try {
    const prev = JSON.parse(readFileSync('version.json', 'utf8'));
    if (typeof prev.notes === 'string' && prev.notes.trim()) {
      previousNotes = prev.notes.trim();
    }
  } catch {
    // ignore invalid previous manifest
  }
}

const manifest = {
  version: pkg.version,
  apkVersion,
  apkVersionCode,
  buildTime: new Date().toISOString(),
  htmlUrl: 'https://raw.githubusercontent.com/SyedRafidulcoder/chess-game-review/main/chess-review.html',
  htmlDownloadUrl: 'https://github.com/SyedRafidulcoder/chess-game-review/raw/main/chess-review.html',
  htmlSha256: sha256,
  htmlSize: htmlBuf.byteLength,
  apkUrl: 'https://github.com/SyedRafidulcoder/chess-game-review/raw/main/ChessReview.apk',
  notes: process.env.UPDATE_NOTES?.trim() || previousNotes,
};

writeFileSync('version.json', JSON.stringify(manifest, null, 2) + '\n');
console.log(
  `Built chess-review.html (${(htmlBuf.byteLength / (1024 * 1024)).toFixed(2)} MB, sha256=${sha256.slice(0, 12)}…) and updated version.json (v${manifest.version})`
);

