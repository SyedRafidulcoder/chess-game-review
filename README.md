# Chess Game Review (Local Stockfish WASM)

A complete, single-page Chess.com-style **Game Review** web application that runs **100% locally in your browser** with zero backend servers or API keys required.

## Quick Start

### Option 1 — Open the standalone single-file HTML
Download [`chess-review.html`](./chess-review.html) (`3.2 MB`) and open it directly in any modern browser. Stockfish 19 Lite WASM is embedded inside the HTML via a Blob Web Worker—no Node.js, server, or external engine files needed.

### Option 2 — Run from source (Vite + React + TypeScript)
```bash
npm install
npm run dev
```

To build for production:
```bash
npm run build
```

## Features

- **100% Local Stockfish 19 Lite WASM Engine:** Runs inside a Web Worker (`MultiPV = 3`) with live depth, nodes/sec, and node counts. Default depth is **16** (toggleable from **12 to 22**).
- **Game Input & Chess.com Importer:** Paste raw PGN or standalone FEN strings, load 3 included sample games (Opera Game, Kasparov's Immortal, Club Tactical Rollercoaster), or fetch games directly from the Chess.com Public API (`https://api.chess.com/pub/player/{username}/games/archives`).
- **Move Classification System:** Uses the logistic Win% formula (`50 + 50 * (2 / (1 + exp(-0.00368208 * cp)) - 1)`) to badge every move:
  - Brilliant (`!!`), Great (`!`), Best (`★`), Excellent, Good, Book (built-in ECO dictionary), Inaccuracy (`?!`), Mistake (`?`), and Blunder (`??`, including missed forced mates).
- **Accuracy & Game Rating:** Per-player Accuracy % and CAPS-style estimated Game Rating with a full classification breakdown.
- **Interactive Board, Overlays & Coach:**
  - Flip-aware animated Evaluation Bar (also updates while hovering engine lines).
  - Automatic green best-move arrows on inaccuracies/mistakes/blunders plus a toggle for Top 3 MultiPV lines.
  - Plain-English Coach panel with tactical explanations and interactive **Retry Mistake** mode.
  - Interactive Recharts Advantage Graph (click any point to jump to that move).
  - Synthesized Web Audio API sound effects (move, capture, castle, check, promotion, game end, retry feedback).
  - 4 selectable board themes (`Classic Green`, `Slate Ice`, `Walnut`, `Charcoal`).
- **Keyboard Shortcuts:** `←` / `→` step moves, `↑` / `↓` start / end, `Space` autoplay, `F` flip board, `Esc` exit modal/retry.

## Tech Stack

- React 19 + Vite + TypeScript + Tailwind CSS v4
- `chess.js` & `react-chessboard` v5
- `stockfish` 19 lite, single-threaded (WASM, GPLv3) in a Web Worker
- `recharts` & `lucide-react`
- Web Audio API
