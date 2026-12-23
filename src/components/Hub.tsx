import { useEffect, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { Chessboard } from 'react-chessboard';
import type { GameMeta, MoveAnalysis, MoveRecord } from '../types/chess';
import { StockfishEngine } from '../utils/stockfishWorker';
import { load, save, type Saved } from '../utils/library';

interface Props { fen: string; meta: GameMeta; moves: MoveRecord[]; analyses: Map<number, MoveAnalysis>;
  stats: Record<string, number>; onOpen: (pgn: string) => void; onRecheck: () => void; onClose: () => void }
const TABS = ['Games', 'Report', 'Puzzles', 'Play', 'Progress', 'Explorer'] as const;
const btn = 'rounded-lg bg-[#3a3835] px-3 py-2 text-sm font-bold disabled:opacity-40';
const BAD = ['blunder', 'mistake', 'miss'];
const avg = (a: number[]) => (a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1) : '–');
const tally = (keys: string[]) => Object.entries(keys.reduce<Record<string, number>>((t, k) => ({ ...t, [k]: (t[k] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]);

/** Board that accepts both tap-tap and drag, for touch screens. */
function TapBoard({ fen, side, onMove }: { fen: string; side: string; onMove: (from: string, to: string) => boolean }) {
  const [from, setFrom] = useState<string | null>(null);
  return (
    <div style={{ touchAction: 'none' }}>
      <Chessboard options={{ id: 'hub-board', position: fen, boardOrientation: side === 'w' ? 'white' : 'black',
        squareStyles: from ? { [from]: { boxShadow: 'inset 0 0 0 4px #81b64c' } } : {},
        onSquareClick: ({ square }) => {
          const piece = new Chess(fen).get(square as Square);
          if (piece?.color === side) return setFrom(square);
          if (from) onMove(from, square);
          setFrom(null);
        },
        onPieceDrop: ({ sourceSquare, targetSquare }) => { setFrom(null); return !!targetSquare && onMove(sourceSquare, targetSquare); } }} />
    </div>
  );
}

function Puzzles({ games }: { games: Saved[] }) {
  const all = games.flatMap((g) => g.mistakes);
  const day = Math.floor(Date.now() / 86400000);
  const set = all.slice().sort((a, b) => ((a.fen.length * 31 + a.best.charCodeAt(0) + day) % 17) - ((b.fen.length * 31 + b.best.charCodeAt(0) + day) % 17)).slice(0, 5);
  const [i, setI] = useState(0);
  const [msg, setMsg] = useState('Find the best move.');
  const p = set[i];
  if (!p) return <p>No puzzles yet. Analyze a game that has mistakes.</p>;
  return (
    <div className="space-y-2">
      <p>Puzzle {i + 1} of {set.length}. {p.fen.split(' ')[1] === 'w' ? 'White' : 'Black'} to move. {msg}</p>
      <TapBoard key={i} fen={p.fen} side={p.fen.split(' ')[1]}
        onMove={(from, to) => { setMsg(p.best.startsWith(from + to) ? 'Correct!' : 'Not that one. Try again.'); return false; }} />
      <button className={btn} onClick={() => setMsg(`Best move: ${p.best}`)}>Show answer</button>{' '}
      <button className={btn} onClick={() => { setI((i + 1) % set.length); setMsg('Find the best move.'); }}>Next</button>
    </div>
  );
}

function Play({ start }: { start: string }) {
  const [fen, setFen] = useState(start);
  const [level, setLevel] = useState(6);
  const engine = useRef<StockfishEngine | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { engine.current = new StockfishEngine(16); return () => engine.current?.terminate(); }, []);
  const me = start.split(' ')[1];
  const game = new Chess(fen);
  useEffect(() => {
    const g = new Chess(fen);
    if (g.turn() === me || g.isGameOver()) return;
    let live = true;
    engine.current?.analyzePosition(fen, level, undefined, { multiPv: 1 }).then((r) => {
      const m = r.bestMove;
      if (!live || !m) return;
      g.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
      setFen(g.fen());
    }).catch((e) => live && setError(String(e.message ?? e)));
    return () => { live = false; };
  }, [fen, level, me]);
  return (
    <div className="space-y-2">
      <label>Strength (search depth) {level} <input type="range" min={1} max={15} value={level} onChange={(e) => setLevel(+e.target.value)} /></label>
      <p>{error ? `Stockfish failed: ${error}` : game.isCheckmate() ? 'Checkmate.' : game.isGameOver() ? 'Draw.' : game.turn() === me ? 'Your move.' : 'Stockfish is thinking…'}</p>
      <TapBoard fen={fen} side={me} onMove={(from, to) => {
        const g = new Chess(fen);
        if (g.turn() !== me) return false;
        try { g.move({ from, to, promotion: 'q' }); } catch { return false; }
        setFen(g.fen()); return true;
      }} />
      <button className={btn} onClick={() => setFen(start)}>Restart</button>
    </div>
  );
}

function Explorer({ fen }: { fen: string }) {
  const [token, setToken] = useState(() => load<string>('lichess-token', ''));
  const [rows, setRows] = useState<{ san: string; white: number; draws: number; black: number }[]>([]);
  const [msg, setMsg] = useState('');
  const look = async () => {
    save('lichess-token', token);
    setMsg('Loading…'); setRows([]);
    try {
      const res = await fetch(`https://explorer.lichess.org/lichess?ratings=2000,2200,2500&moves=8&fen=${encodeURIComponent(fen)}`, { headers: { Authorization: `Bearer ${token.trim()}` } });
      if (!res.ok) return setMsg(res.status === 401 ? 'Lichess rejected the token.' : `Lichess error ${res.status}.`);
      const d = await res.json();
      setRows(d.moves); setMsg(d.moves.length ? 'White win / draw / Black win, players rated 2000+' : 'No games from this position.');
    } catch { setMsg('Could not reach Lichess.'); }
  };
  return (
    <div className="space-y-2">
      <p>Needs a Lichess personal access token with no permissions ticked. It is stored on this device.</p>
      <input type="password" className="w-full rounded-lg bg-[#22201d] p-2" placeholder="Lichess token" value={token} onChange={(e) => setToken(e.target.value)} />
      <button className={btn} onClick={look} disabled={!token}>Look up this position</button>
      <p>{msg}</p>
      {rows.map((m) => { const n = m.white + m.draws + m.black; const pc = (v: number) => Math.round((v * 100) / n); return (
        <div key={m.san} className="flex justify-between"><b>{m.san}</b><span>{n.toLocaleString()} games</span><span>{pc(m.white)} / {pc(m.draws)} / {pc(m.black)}%</span></div>
      ); })}
    </div>
  );
}

export function Hub(p: Props) {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Games');
  const [games] = useState(() => load<Saved[]>('games', []));
  const [name, setName] = useState(() => load<string>('player', ''));
  const acc = (color: 'w' | 'b') => avg(p.moves.filter((m) => m.color === color).flatMap((m) => p.analyses.get(m.ply)?.accuracy ?? []));
  const share = () => {
    const c = document.createElement('canvas'); c.width = 800; c.height = 600;
    const x = c.getContext('2d')!;
    x.fillStyle = '#302e2b'; x.fillRect(0, 0, 800, 600); x.fillStyle = '#fff'; x.font = 'bold 28px sans-serif';
    x.fillText(`${p.meta.white} vs ${p.meta.black}  ${p.meta.result}`, 30, 50);
    x.font = '22px sans-serif';
    x.fillText(`Accuracy: White ${acc('w')}%, Black ${acc('b')}%`, 30, 95);
    x.strokeStyle = '#81b64c'; x.lineWidth = 3; x.beginPath();
    p.moves.forEach((m, i) => { const y = 370 - (p.analyses.get(m.ply)?.winPctAfter ?? 50) * (m.color === 'w' ? 1 : -1) * 2 - (m.color === 'w' ? 0 : 200); x[i ? 'lineTo' : 'moveTo'](30 + (i * 740) / Math.max(1, p.moves.length - 1), y); });
    x.stroke();
    x.fillText('Biggest mistakes (graph: White win chance)', 30, 420);
    p.moves.filter((m) => p.analyses.has(m.ply)).sort((a, b) => p.analyses.get(b.ply)!.winPctLoss - p.analyses.get(a.ply)!.winPctLoss).slice(0, 4)
      .forEach((m, i) => x.fillText(`${m.moveNumber}${m.color === 'w' ? '.' : '...'} ${m.san} (${p.analyses.get(m.ply)!.classification})`, 30, 455 + i * 32));
    c.toBlob(async (blob) => {
      const file = new File([blob!], 'game-report.png', { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file] }).catch(() => {});
      const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click();
    });
  };
  const mine = games.flatMap((g) => g.plies.filter((m) => !name || (m.color === 'w' ? g.white : g.black).toLowerCase() === name.toLowerCase()));
  const bad = mine.filter((m) => BAD.includes(m.cls));
  return (
    <div role="dialog" aria-modal="true" aria-label="More" className="fixed inset-0 z-50 overflow-y-auto bg-[#302e2b] text-[#e8e6e3]">
      <div className="mx-auto max-w-lg space-y-3 p-4 text-sm">
        <div className="sticky top-0 z-10 -mx-4 -mt-4 flex flex-wrap items-center gap-1.5 border-b border-white/10 bg-[#1f1e1b] p-4">
          <h2 className="mr-auto text-xl font-bold">More</h2>
          <button className={`${btn} !bg-[#81b64c] text-black`} onClick={p.onClose}>Done</button>
          <div role="tablist" className="flex w-full gap-1.5 overflow-x-auto pt-2">
          {TABS.map((t) => <button key={t} className={`${btn} ${t === tab ? '!bg-[#81b64c] text-black' : ''}`} onClick={() => setTab(t)}>{t}</button>)}
          </div>
        </div>
        {tab === 'Games' && (games.length ? games.map((g) => (
          <button key={g.pgn} className={`${btn} block w-full text-left`} onClick={() => p.onOpen(g.pgn)}>{g.white} vs {g.black} ({g.result}), {g.date}</button>
        )) : <p>Games appear here after analysis finishes.</p>)}
        {tab === 'Report' && (<>
          <p>White {acc('w')}%, Black {acc('b')}%</p>
          <p>Positions this run: {Object.entries(p.stats).map(([k, v]) => `${k} ${v}`).join(', ') || 'none yet'}</p>
          <button className={btn} onClick={share} disabled={!p.analyses.size}>Share report image</button>{' '}
          <button className={btn} onClick={p.onRecheck} disabled={!p.analyses.size}>Re-check critical moments deeper</button>
        </>)}
        {tab === 'Puzzles' && <Puzzles games={games} />}
        {tab === 'Play' && <Play start={p.fen} />}
        {tab === 'Progress' && (<>
          <input className="w-full rounded-lg bg-[#22201d] p-2" placeholder="Your player name (blank counts both sides)" value={name} onChange={(e) => { setName(e.target.value); save('player', e.target.value); }} />
          <p>{games.length} saved games. Average accuracy {avg(mine.map((m) => m.acc))}%.</p>
          <p>Mistakes by phase: {tally(bad.map((m) => m.phase)).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'}</p>
          <p>Common openings: {tally(games.map((g) => g.opening)).slice(0, 5).map(([k, v]) => `${k} (${v})`).join(', ')}</p>
        </>)}
        {tab === 'Explorer' && <Explorer fen={p.fen} />}
      </div>
    </div>
  );
}
