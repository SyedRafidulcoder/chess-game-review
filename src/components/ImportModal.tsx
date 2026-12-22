import React, { useState } from 'react';
import { FileText, Globe, Loader2, Search, X, ChevronRight } from 'lucide-react';
import { SAMPLE_GAMES } from '../data/sampleGames';
import { formatTimeControl } from '../utils/chessHelpers';

interface ChessComGame {
  url: string;
  pgn?: string;
  time_control?: string;
  time_class?: string;
  end_time?: number;
  rated?: boolean;
  white: { username: string; rating: number; result: string };
  black: { username: string; rating: number; result: string };
}

interface ImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoadInput: (raw: string, source: 'pgn' | 'fen' | 'chesscom' | 'sample') => void;
}

export const ImportModal: React.FC<ImportModalProps> = ({ isOpen, onClose, onLoadInput }) => {
  const [tab, setTab] = useState<'paste' | 'chesscom'>('paste');
  const [rawText, setRawText] = useState('');
  const [pasteError, setPasteError] = useState<string | null>(null);

  // Chess.com API state
  const [username, setUsername] = useState('');
  const [archives, setArchives] = useState<string[]>([]);
  const [selectedArchive, setSelectedArchive] = useState<string>('');
  const [games, setGames] = useState<ChessComGame[]>([]);
  const [loadingArchives, setLoadingArchives] = useState(false);
  const [loadingGames, setLoadingGames] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleLoadPaste = () => {
    setPasteError(null);
    if (!rawText.trim()) {
      setPasteError('Please paste a PGN or FEN string first.');
      return;
    }
    try {
      onLoadInput(rawText, 'pgn');
      setRawText('');
      onClose();
    } catch (err) {
      setPasteError(err instanceof Error ? err.message : 'Invalid PGN or FEN.');
    }
  };

  const fetchArchiveGames = async (archiveUrl: string) => {
    setLoadingGames(true);
    setApiError(null);
    setSelectedArchive(archiveUrl);
    try {
      const res = await fetch(archiveUrl);
      if (!res.ok) throw new Error(`Failed to fetch archive (HTTP ${res.status}).`);
      const data = (await res.json()) as { games?: ChessComGame[] };
      const list = (data.games || []).filter((g) => Boolean(g.pgn)).reverse();
      setGames(list);
      if (list.length === 0) {
        setApiError('No standard PGN games found in this month.');
      }
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Could not load monthly games.');
      setGames([]);
    } finally {
      setLoadingGames(false);
    }
  };

  const handleSearchUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = username.trim().toLowerCase();
    if (!cleaned) {
      setApiError('Enter a Chess.com username.');
      return;
    }
    setLoadingArchives(true);
    setApiError(null);
    setArchives([]);
    setGames([]);
    try {
      const url = `https://api.chess.com/pub/player/${encodeURIComponent(cleaned)}/games/archives`;
      const res = await fetch(url);
      if (res.status === 404) {
        throw new Error(`Player "${cleaned}" was not found on Chess.com.`);
      }
      if (!res.ok) {
        throw new Error(`Chess.com API returned HTTP ${res.status}.`);
      }
      const data = (await res.json()) as { archives?: string[] };
      const list = (data.archives || []).slice().reverse();
      if (list.length === 0) {
        setApiError(`No archived games found for "${cleaned}".`);
        return;
      }
      setArchives(list);
      await fetchArchiveGames(list[0]);
    } catch (err) {
      setApiError(
        err instanceof Error
          ? err.message
          : 'Failed to reach Chess.com Public API (check network or username).'
      );
    } finally {
      setLoadingArchives(false);
    }
  };

  const formatArchiveLabel = (url: string) => {
    const parts = url.split('/').filter(Boolean);
    const month = parts[parts.length - 1];
    const year = parts[parts.length - 2];
    const date = new Date(Number(year), Number(month) - 1, 1);
    if (isNaN(date.getTime())) return `${year}/${month}`;
    return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  };

  const formatResultBadge = (game: ChessComGame) => {
    if (game.white.result === 'win') return '1-0';
    if (game.black.result === 'win') return '0-1';
    return '½-½';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[86vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-[#262421] shadow-2xl ring-1 ring-white/12"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/8 px-5 py-3.5">
          <h2 className="text-base font-bold text-[#f0eee9]">Load Game or Position</h2>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#9a968f] transition hover:bg-white/10 hover:text-white cursor-pointer"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-2 border-b border-white/8 bg-[#201f1c] p-1">
          <button
            onClick={() => setTab('paste')}
            className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${
              tab === 'paste'
                ? 'bg-[#302e2b] text-white shadow ring-1 ring-white/10'
                : 'text-[#9a968f] hover:text-[#e6e4e0]'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            Paste PGN / FEN
          </button>
          <button
            onClick={() => setTab('chesscom')}
            className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${
              tab === 'chesscom'
                ? 'bg-[#302e2b] text-white shadow ring-1 ring-white/10'
                : 'text-[#9a968f] hover:text-[#e6e4e0]'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            Chess.com Import
          </button>
        </div>

        {/* Body */}
        <div className="custom-scroll flex-1 overflow-y-auto p-5">
          {tab === 'paste' ? (
            <div className="flex flex-col gap-3.5">
              <div>
                <label
                  htmlFor="pgn-input"
                  className="mb-1.5 block text-xs font-semibold text-[#c9c6be]"
                >
                  PGN Game Text or FEN String
                </label>
                <textarea
                  id="pgn-input"
                  rows={7}
                  value={rawText}
                  onChange={(e) => {
                    setRawText(e.target.value);
                    if (pasteError) setPasteError(null);
                  }}
                  placeholder={`[Event "Rated Rapid"]\n[White "Player1"]\n[Black "Player2"]\n1. e4 e5 2. Nf3 Nc6 3. Bc4 ... \n\nOr paste a single FEN line:\nrnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1`}
                  className="w-full rounded-xl bg-[#1a1917] p-3 font-mono text-xs leading-relaxed text-[#eae8e3] placeholder-[#635f59] ring-1 ring-white/10 focus:outline-none focus:ring-2 focus:ring-[#81b64c]"
                />
              </div>

              {pasteError && (
                <div className="rounded-lg bg-[#fa412d]/15 px-3 py-2 text-xs text-[#ff8a7a] ring-1 ring-[#fa412d]/30">
                  {pasteError}
                </div>
              )}

              <button
                onClick={handleLoadPaste}
                className="w-full rounded-xl bg-[#81b64c] py-2.5 text-sm font-bold text-[#141d0b] transition hover:bg-[#93c95c] cursor-pointer"
              >
                Review Game
              </button>

              {/* Sample games */}
              <div className="border-t border-white/8 pt-3.5">
                <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#8d8982]">
                  Quick Sample Games
                </div>
                <div className="flex flex-col gap-1.5">
                  {SAMPLE_GAMES.map((sample) => (
                    <button
                      key={sample.id}
                      onClick={() => {
                        onLoadInput(sample.pgn, 'sample');
                        onClose();
                      }}
                      className="flex items-center justify-between rounded-lg bg-[#302e2b] px-3 py-2 text-left ring-1 ring-white/5 transition hover:bg-[#3a3733] hover:ring-white/15 cursor-pointer"
                    >
                      <div>
                        <div className="text-xs font-bold text-[#eae8e3]">{sample.label}</div>
                        <div className="text-[11px] text-[#9a968f]">{sample.subtitle}</div>
                      </div>
                      <ChevronRight className="h-4 w-4 text-[#8d8982]" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3.5">
              <form onSubmit={handleSearchUser} className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#76726c]" />
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Chess.com username (e.g. MagnusCarlsen, Hikaru)"
                    className="w-full rounded-xl bg-[#1a1917] py-2.5 pl-9 pr-3 text-xs text-[#eae8e3] placeholder-[#635f59] ring-1 ring-white/10 focus:outline-none focus:ring-2 focus:ring-[#81b64c]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loadingArchives}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#81b64c] px-4 py-2 text-xs font-bold text-[#141d0b] transition hover:bg-[#93c95c] disabled:opacity-50 cursor-pointer"
                >
                  {loadingArchives ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Fetch'}
                </button>
              </form>

              <p className="text-[11px] text-[#8d8982]">
                Fetches directly from <span className="font-mono text-[#a8a49e]">api.chess.com/pub/player/&#123;username&#125;/games/archives</span> — no API key needed.
              </p>

              {apiError && (
                <div className="rounded-lg bg-[#fa412d]/15 px-3 py-2 text-xs text-[#ff8a7a] ring-1 ring-[#fa412d]/30">
                  {apiError}
                </div>
              )}

              {archives.length > 0 && (
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#8d8982]">
                    Monthly Archive
                  </label>
                  <select
                    value={selectedArchive}
                    onChange={(e) => fetchArchiveGames(e.target.value)}
                    className="w-full rounded-lg bg-[#1a1917] px-3 py-2 text-xs font-medium text-[#eae8e3] ring-1 ring-white/10 focus:outline-none focus:ring-2 focus:ring-[#81b64c]"
                  >
                    {archives.map((url) => (
                      <option key={url} value={url}>
                        {formatArchiveLabel(url)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {loadingGames ? (
                <div className="flex h-32 items-center justify-center gap-2 text-xs text-[#9a968f]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#81b64c]" />
                  Loading games…
                </div>
              ) : (
                games.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    {games.slice(0, 40).map((g) => (
                      <button
                        key={g.url}
                        onClick={() => {
                          if (!g.pgn) return;
                          onLoadInput(g.pgn, 'chesscom');
                          onClose();
                        }}
                        className="flex items-center justify-between gap-3 rounded-lg bg-[#302e2b] px-3 py-2.5 text-left ring-1 ring-white/5 transition hover:bg-[#3b3834] hover:ring-[#81b64c]/40 cursor-pointer"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 text-xs">
                            <span className="h-2.5 w-2.5 rounded-sm bg-[#eceae4] shrink-0" />
                            <span className="truncate font-semibold text-[#f0eee9]">
                              {g.white.username}
                            </span>
                            <span className="font-mono text-[11px] text-[#9a968f]">
                              ({g.white.rating})
                            </span>
                          </div>
                          <div className="mt-0.5 flex items-center gap-1.5 text-xs">
                            <span className="h-2.5 w-2.5 rounded-sm bg-[#161513] ring-1 ring-white/20 shrink-0" />
                            <span className="truncate font-semibold text-[#d4d1ca]">
                              {g.black.username}
                            </span>
                            <span className="font-mono text-[11px] text-[#9a968f]">
                              ({g.black.rating})
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-0.5 shrink-0">
                          <span className="rounded bg-[#22201d] px-2 py-0.5 font-mono text-[11px] font-bold text-[#eae8e3]">
                            {formatResultBadge(g)}
                          </span>
                          <span className="text-[10px] text-[#8d8982]">
                            {formatTimeControl(g.time_control) || g.time_class || ''}
                            {g.end_time
                              ? ` · ${new Date(g.end_time * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`
                              : ''}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                )
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
