// Inlines the Vite build + Stockfish into chess-review.html. Run: npm run build:standalone
import { readFileSync, writeFileSync } from 'node:fs';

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
