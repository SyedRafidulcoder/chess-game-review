Stockfish 19 Lite "turbo" (GPLv3, see Copying.txt)

Files
  stockfish-19-lite-turbo.{js,wasm}         multi-threaded (page must be cross-origin isolated)
  stockfish-19-lite-turbo-single.{js,wasm}  single-threaded (needs JSPI)
  fallback/                                 official 19.0.1 files for other browsers
  load-engine.js                            picks the right one

Changes: relaxed SIMD enabled; profile-guided optimisation; single-threaded build
uses JSPI instead of Asyncify and yields through MessageChannel.

Source: https://github.com/nmrugg/stockfish.js tag v19.0.1, plus turbo.patch.
Network: nn-61e7af4bb97d.nnue (release assets of github.com/hutronafx/stockfish.js v19.0.1)
Built with Emscripten 4.0.9 (conda-forge) and Binaryen 123:
  XFLAGS="-mrelaxed-simd -fprofile-instr-use=$PWD/stockfish.profdata"
  single: USE_JSPI=yes XFLAGS="$XFLAGS" node build.js --lite --single-threaded --skip-em-check --no-minify --force
  multi:  XFLAGS="$XFLAGS" node build.js --lite --skip-em-check --no-minify --force
The profile came from a native clang 21 build running: bench 64 1 14

--- Updated build (multithreaded only) ---
stockfish-19-lite-turbo.{js,wasm} were rebuilt with stockfish.profdata collected
from the WebAssembly engine itself. The single-threaded and fallback files are
unchanged; the original native profile is now stockfish-single.profdata.
To rebuild the multithreaded files, use the multi command above with the new
stockfish.profdata. The profile was collected with a temporary instrumented
build (a profile-dump command added to uci.cpp, not part of these files);
train-profile.js is the workload driver, with paths from the build machine.
Speed in Node, 1 thread, 9 runs: median about 1% above the previous turbo
build, which is within measurement noise. Not tested in a browser.

--- v2 ---
The multithreaded files also include a shorter WebAssembly path for the
feature-transform step (now in turbo.patch; identical search results).
Speed gain is small and was measured on x86 only, not on ARM or in a browser.
The single-threaded files were not rebuilt, so they lack the v2 change.
