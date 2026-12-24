# Chess Game Review (Local Stockfish WASM)

A complete, single-page Chess.com-style **Game Review** app that runs **100% locally** with zero backend servers or API keys required. Available as both an **Android app (APK)** with automatic in-app updates and a **standalone single-file HTML** for any browser.

## Download

| Platform | File | Size | Link |
| --- | --- | --- | --- |
| **Android (7.0+)** | `ChessReview.apk` (v1.1 / app v1.1.0) | ~1.7 MB | **[Download ChessReview.apk](https://github.com/SyedRafidulcoder/chess-game-review/raw/main/ChessReview.apk)** |
| **Desktop & Mobile Web** | `chess-review.html` (v1.1.0) | ~3.2 MB | **[Download chess-review.html](https://github.com/SyedRafidulcoder/chess-game-review/raw/main/chess-review.html)** |

> **Upgrading from v1.0 APK:** Uninstall the previous `ChessReview.apk` once before installing v1.1 (the APK signing key was regenerated). From v1.1 onward, app updates download and install automatically inside the app.

## Automatic Updates

The app checks [`version.json`](./version.json) on launch (and whenever you tap the **version pill**, e.g. `v1.1.0`, in the top bar):

- **Android APK (`ChessReview.apk`):**
  - Silently checks for updates on launch (and on resume after 15 minutes).
  - Automatically downloads the latest `chess-review.html` bundle over HTTPS, verifies its **SHA-256 checksum** and HTML integrity, replaces the cached bundle atomically, and reloads into the new version after a short countdown (with **Reload now** and **Later** controls).
  - Works offline seamlessly—if the device has no connection, background checks fail silently.
  - If a future update changes the native Android wrapper (`apkVersionCode`), the app shows a button to download the new APK in your browser.
- **Standalone HTML (`chess-review.html`):**
  - Checks for updates on load and shows a notification with release notes and a one-click **Download HTML** link (browsers do not allow a `file://` page to overwrite itself on disk).
- **Hosted Web App:**
  - Checks `./version.json` on the same origin and automatically reloads when a newer deployed build is available (with a session guard to prevent reload loops).

## Quick Start

### Option 1 — Install the Android App
Download **[`ChessReview.apk`](https://github.com/SyedRafidulcoder/chess-game-review/raw/main/ChessReview.apk)** on your Android device (Android 7.0+) and open it to install.

### Option 2 — Open the Standalone Single-File HTML
Download **[`chess-review.html`](https://github.com/SyedRafidulcoder/chess-game-review/raw/main/chess-review.html)** and open it directly in any modern browser. Stockfish 19 Lite WASM is embedded inside the HTML via a Blob Web Worker—no Node.js, server, or external engine files needed.

### Option 3 — Run from Source (Vite + React + TypeScript)
```bash
npm install
npm run dev
```

To build:
```bash
npm run build            # Vite web bundle (dist/)
npm run build:standalone # Standalone chess-review.html + updated version.json
npm run build:apk        # Signed ChessReview.apk (requires Android SDK CLI tools)
npm run build:all        # Build HTML, version.json, and ChessReview.apk
```

### Multi-threaded engine
Off by default: for whole-game reviews, one engine per core is expected to be faster. Turn it on in Settings to compare. Stockfish can only use several threads on a cross-origin isolated page, so this does not work in the APK or when `chess-review.html` is opened as a file. Run the included server (Node only, Termux works) and open the address in Chrome:
```bash
node scripts/serve.mjs   # http://localhost:8080
```
`npm run dev` and `npm run preview` send the same headers.

### Publishing an Update
1. Bump `"version"` in `package.json`.
2. Run `UPDATE_NOTES="What changed" npm run build:standalone` (updates `chess-review.html` and regenerates `version.json` with the new SHA-256 hash).
3. Commit and push to `main`—existing Android v1.1+ users will automatically receive and install the update without reinstalling the APK.

*(If you also edit `android/`, bump `android:versionCode` and `android:versionName` in `android/AndroidManifest.xml`, then run `npm run build:all`.)*

## Features

- **100% Local Stockfish 19 Lite WASM Engine:** Runs inside a Web Worker (`MultiPV = 3`) with live depth, nodes/sec, and node counts. Default depth is **16** (toggleable from **12 to 22**).
- **Automatic Update Checker & OTA Self-Updater:** SHA-256-verified in-app background updates for the Android APK, auto-reload for hosted deployments, and update notices with direct downloads for standalone HTML.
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
- Stockfish 19 Lite turbo (WASM, GPLv3): one single-threaded engine per core, with an optional multi-threaded mode when served cross-origin isolated
- `recharts` & `lucide-react`
- Web Audio API
- Android WebView wrapper (`android/`, zero external dependencies, built with `aapt2` + `javac` + `d8` + `zipalign` + `apksigner`)
