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
