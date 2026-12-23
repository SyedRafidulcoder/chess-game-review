// Picks the fastest Stockfish 19 Lite build this browser can run.
//   const engine = createStockfish('engine/');
//   engine.onmessage = e => console.log(e.data);
//   engine.postMessage('uci');
function createStockfish(base) {
  // Smallest module that uses a relaxed SIMD instruction.
  var relaxed = WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,
    10,15,1,13,0,65,1,253,15,65,2,253,15,253,128,2,11]));
  var jspi = typeof WebAssembly.Suspending === 'function';
  var threads = self.crossOriginIsolated === true; // needs COOP + COEP headers

  var file;
  if (threads) {
    file = relaxed ? 'stockfish-19-lite-turbo.js' : 'fallback/stockfish-19-lite.js';
  } else {
    file = relaxed && jspi ? 'stockfish-19-lite-turbo-single.js'
                           : 'fallback/stockfish-19-lite-single.js';
  }
  return new Worker((base || '') + file);
}
// Multi-threaded tip: after 'uciok' send
//   'setoption name Threads value ' + Math.max(1, navigator.hardwareConcurrency - 2)
//   'setoption name Hash value 64'
