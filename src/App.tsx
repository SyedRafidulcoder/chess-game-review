import { Hub } from './components/Hub';
import { load, save, saveGame } from './utils/library';
import { loadSettings, saveSettings, type Settings } from './utils/settings';
import { SettingsPage } from './components/SettingsPage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  Cpu,
  List,
  Sparkles,
  Upload,
  CheckCircle2,
  Loader2,
  RotateCcw,
  RefreshCw,
} from 'lucide-react';
import { SAMPLE_GAMES } from './data/sampleGames';
import {
  CLASSIFICATION_META,
  type EngineLine,
  type EngineTelemetry,
  type GameMeta,
  type MoveAnalysis,
  type MoveRecord,
  type PositionEval,
} from './types/chess';
import {
  applyUciMove,
  calculateMaterial,
  parseGameInput,
} from './utils/chessHelpers';
import { buildReviewSummary, classifyMove } from './utils/classifier';
import { EnginePool } from './utils/enginePool';
import { THREADS_AVAILABLE } from './utils/stockfishWorker';
import { playChessSound, setSoundMuted } from './utils/audio';
import {
  applyNativeUpdateAndReload,
  checkWebOrStandaloneUpdate,
  detectUpdateSource,
  getInstalledVersion,
  getNativeBridge,
  markWebVersionReloadAttempted,
  parseNativeUpdatePayload,
  type UpdateState,
} from './utils/updater';
import { ClassificationIcon } from './components/ClassificationIcon';
import { BoardArea } from './components/BoardArea';
import { EvalBar } from './components/EvalBar';
import { PlayerBanner } from './components/PlayerBanner';
import { GameControls } from './components/GameControls';
import { ReviewTab } from './components/ReviewTab';
import { MovesTab } from './components/MovesTab';
import { EngineTab } from './components/EngineTab';
import { ImportModal } from './components/ImportModal';
import { UpdateBanner } from './components/UpdateBanner';

type SidebarTab = 'review' | 'moves' | 'engine';

function createTerminalEval(fen: string): PositionEval | null {
  try {
    const chess = new Chess(fen);
    if (chess.isCheckmate()) {
      // Side to move is checkmated
      const winner = chess.turn() === 'w' ? 'b' : 'w';
      return {
        fen,
        depth: 0,
        score: { cp: null, mate: winner === 'w' ? 1 : -1 },
        bestMove: null,
        bestMoveSan: null,
        lines: [],
        nodes: 0,
        nps: 0,
      };
    }
    if (chess.isStalemate() || chess.isDraw()) {
      return {
        fen,
        depth: 0,
        score: { cp: 0, mate: null },
        bestMove: null,
        bestMoveSan: null,
        lines: [],
        nodes: 0,
        nps: 0,
      };
    }
  } catch {
    return null;
  }
  return null;
}

export function App() {
  // Game state
  const [initial] = useState(() => {
    try {
      const last = load<{ raw: string; source: GameMeta['source'] } | null>('last', null);
      if (last) return parseGameInput(last.raw, last.source);
    } catch { /* saved game no longer parses */ }
    return parseGameInput(SAMPLE_GAMES[0].pgn, 'sample');
  });
  const [meta, setMeta] = useState<GameMeta>(initial.meta);
  const [moves, setMoves] = useState<MoveRecord[]>(initial.moves);
  const [fens, setFens] = useState<string[]>(initial.fens);
  const [currentPly, setCurrentPly] = useState(0);

  // Analysis state
  const [targetDepth, setTargetDepth] = useState<number>(16);
  const [evaluations, setEvaluations] = useState<Map<number, PositionEval>>(() => new Map());
  const [analyses, setAnalyses] = useState<Map<number, MoveAnalysis>>(() => new Map());
  const [telemetry, setTelemetry] = useState<EngineTelemetry>({
    status: 'initializing',
    depth: 0,
    targetDepth: 16,
    nodes: 0,
    nps: 0,
    currentPly: 0,
    totalPlies: 0,
    engineName: 'Stockfish WASM',
  });

  // UI state
  const [activeTab, setActiveTab] = useState<SidebarTab>('review');
  const [flipped, setFlipped] = useState(false);
  const [settings, setSettings] = useState(loadSettings);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { themeId, arrows: showTop3Arrows, lines, engines, hashMb, sources, saver, fast, multiThread } = settings;
  const updateSettings = (patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch }));
  useEffect(() => {
    saveSettings(settings);
    setSoundMuted(settings.muted);
  }, [settings]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  // Auto-updater state
  const [updateState, setUpdateState] = useState<UpdateState>(() => ({
    status: 'idle',
    source: detectUpdateSource(),
    currentVersion: getInstalledVersion(),
  }));
  const [updateDismissed, setUpdateDismissed] = useState(false);

  // Retry Mistake state
  const [isRetrying, setIsRetrying] = useState(false);
  const [retryFeedback, setRetryFeedback] = useState<'none' | 'correct' | 'wrong'>('none');
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);

  // Engine line hover preview state
  const [hoveredPreviewFen, setHoveredPreviewFen] = useState<string | null>(null);
  const [hoveredPreviewArrow, setHoveredPreviewArrow] = useState<{ from: string; to: string } | null>(null);
  const [hoveredPreviewScore, setHoveredPreviewScore] = useState<PositionEval['score'] | null>(null);

  // Refs for cancellable analysis pipeline
  const engineRef = useRef<EnginePool | null>(null);
  const analysisRunIdRef = useRef(0);
  const userInteractedAudioRef = useRef(false);

  const ensureEngine = useCallback(() => {
    if (!engineRef.current) {
      engineRef.current = new EnginePool((name) => {
        setTelemetry((prev) => ({ ...prev, engineName: name }));
      });
    }
    return engineRef.current;
  }, []);

  // Cleanup worker on unmount
  useEffect(() => {
    return () => {
      analysisRunIdRef.current++;
      engineRef.current?.terminate();
      engineRef.current = null;
    };
  }, []);

  // Full-game Stockfish WASM analysis pipeline
  const runFullGameAnalysis = useCallback(
    async (
      targetFens: string[],
      targetMoves: MoveRecord[],
      depth: number
    ) => {
      const runId = ++analysisRunIdRef.current;
      const engine = ensureEngine();
      const perf = loadSettings();
      const cores = perf.saver ? Math.min(2, perf.engines) : perf.engines;
      const hashMb = perf.saver ? 16 : perf.hashMb;
      if (THREADS_AVAILABLE && perf.multiThread && cores > 1) {
        // one engine on all cores, with the same total hash memory
        engine.configure(1, Math.min(512, hashMb * cores), perf.lines, perf.fast, cores);
      } else {
        engine.configure(cores, hashMb, perf.lines, perf.fast);
      }
      engine.sources = perf.sources;

      setEvaluations(new Map());
      setAnalyses(new Map());
      setTelemetry((prev) => ({
        ...prev,
        status: 'initializing',
        depth: 0,
        targetDepth: depth,
        nodes: 0,
        nps: 0,
        currentPly: 0,
        totalPlies: targetFens.length,
        errorMessage: undefined,
      }));

      try {
        await engine.init();
        if (analysisRunIdRef.current !== runId) return;

        const evalMap = new Map<number, PositionEval>();
        const analysisMap = new Map<number, MoveAnalysis>();
        const sanHistory: string[] = [];
        let stillInOpening = targetMoves.length > 0 && !targetMoves[0].fenBefore.includes(' b ');
        let nextPly = 0; // moves are classified strictly in order

        const addEval = (index: number, result: PositionEval) => {
          if (analysisRunIdRef.current !== runId) return;
          evalMap.set(index, result);
          setEvaluations(new Map(evalMap));
          setTelemetry((prev) => ({ ...prev, status: 'analyzing', currentPly: evalMap.size }));

          let classified = false;
          for (; evalMap.has(nextPly); nextPly++) {
            const ply = nextPly;
            const move = targetMoves[ply - 1];
            if (!move) continue;
            sanHistory.push(move.san);
            const analyzed = classifyMove(
              move,
              evalMap.get(ply - 1)!,
              evalMap.get(ply)!,
              [...sanHistory],
              stillInOpening,
              ply > 1 && analysisMap.has(ply - 1)
                ? { move: targetMoves[ply - 2], analysis: analysisMap.get(ply - 1)! }
                : undefined
            );
            if (analyzed.classification !== 'book') {
              stillInOpening = false;
            }
            analysisMap.set(move.ply, analyzed);
            classified = true;
          }
          if (classified) setAnalyses(new Map(analysisMap));
        };

        setTelemetry((prev) => ({ ...prev, status: 'analyzing' }));

        const jobs: { index: number; fen: string }[] = [];
        targetFens.forEach((fen, index) => {
          const terminal = createTerminalEval(fen);
          if (terminal) addEval(index, terminal);
          else jobs.push({ index, fen });
        });

        await engine.analyzeAll(jobs, depth, addEval, (stats) => {
          if (analysisRunIdRef.current !== runId) return;
          setTelemetry((prev) => ({ ...prev, ...stats }));
        });

        if (analysisRunIdRef.current === runId) {
          setTelemetry((prev) => ({
            ...prev,
            status: 'idle',
            currentPly: targetFens.length,
            totalPlies: targetFens.length,
          }));
        }
      } catch (err) {
        if (analysisRunIdRef.current !== runId) return;
        setTelemetry((prev) => ({
          ...prev,
          status: 'error',
          errorMessage:
            err instanceof Error ? err.message : 'Stockfish WASM failed to run.',
        }));
      }
    },
    [ensureEngine]
  );

  const [hubOpen, setHubOpen] = useState(false);
  useEffect(() => {
    if (telemetry.status === 'idle' && moves.length && analyses.size >= moves.length) saveGame(meta, moves, analyses);
  }, [telemetry.status, analyses, meta, moves]);

  const perfKey = `${lines}/${engines}/${hashMb}/${sources.join()}/${saver}/${fast}/${multiThread}`;
  const appliedPerf = useRef(perfKey);
  useEffect(() => {
    if (settingsOpen || appliedPerf.current === perfKey) return;
    appliedPerf.current = perfKey;
    runFullGameAnalysis(fens, moves, targetDepth);
  }, [settingsOpen, perfKey, fens, moves, targetDepth, runFullGameAnalysis]);

  // Auto-analyze initial sample game on mount
  useEffect(() => {
    runFullGameAnalysis(fens, moves, targetDepth);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-update checker (native Android OTA bridge, hosted web auto-reload, or standalone HTML notice)
  const runManualUpdateCheck = useCallback(async () => {
    setUpdateDismissed(false);
    const bridge = getNativeBridge();
    if (bridge) {
      setUpdateState((prev) => ({
        ...prev,
        status: 'checking',
        source: 'native',
        currentVersion: getInstalledVersion(),
        manualCheck: true,
        errorMessage: undefined,
      }));
      try {
        bridge.checkForUpdates(true);
      } catch (err) {
        setUpdateState((prev) => ({
          ...prev,
          status: 'error',
          manualCheck: true,
          errorMessage: err instanceof Error ? err.message : 'Update check failed',
        }));
      }
      return;
    }

    setUpdateState((prev) => ({
      ...prev,
      status: 'checking',
      source: detectUpdateSource(),
      currentVersion: getInstalledVersion(),
      manualCheck: true,
      errorMessage: undefined,
    }));
    const next = await checkWebOrStandaloneUpdate(true);
    setUpdateState(next);
  }, []);

  const handleApplyUpdate = useCallback(() => {
    if (updateState.source === 'native') {
      applyNativeUpdateAndReload();
      return;
    }
    if (updateState.latestVersion) {
      markWebVersionReloadAttempted(updateState.latestVersion);
    }
    window.location.reload();
  }, [updateState.source, updateState.latestVersion]);

  useEffect(() => {
    const bridge = getNativeBridge();
    if (bridge) {
      const handleNativePayload = (payloadJson: string) => {
        const parsed = parseNativeUpdatePayload(payloadJson, getInstalledVersion());
        if (!parsed) return;
        setUpdateState(parsed);
        if (
          parsed.status === 'ready' ||
          parsed.status === 'downloading' ||
          parsed.status === 'apk-available' ||
          parsed.manualCheck
        ) {
          setUpdateDismissed(false);
        }
      };
      window.__onNativeUpdateEvent = handleNativePayload;
      try {
        const existing = bridge.getStatus();
        if (existing) handleNativePayload(existing);
      } catch {
        // ignore bridge status read errors
      }
      return () => {
        if (window.__onNativeUpdateEvent === handleNativePayload) {
          delete window.__onNativeUpdateEvent;
        }
      };
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const next = await checkWebOrStandaloneUpdate(false);
      if (cancelled) return;
      setUpdateState(next);
      if (next.status === 'ready' || next.status === 'available') {
        setUpdateDismissed(false);
      }
    }, 1200);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  // Auto-dismiss "up to date" toast after a few seconds
  useEffect(() => {
    if (updateState.status !== 'up-to-date' || !updateState.manualCheck || updateDismissed) return;
    const timer = window.setTimeout(() => setUpdateDismissed(true), 4000);
    return () => window.clearTimeout(timer);
  }, [updateState.status, updateState.manualCheck, updateDismissed]);

  const handleStopAnalysis = useCallback(async () => {
    analysisRunIdRef.current++;
    await engineRef.current?.stopSearch();
    setTelemetry((prev) => ({ ...prev, status: 'idle' }));
  }, []);

  const handleReanalyze = useCallback(() => {
    runFullGameAnalysis(fens, moves, targetDepth);
  }, [fens, moves, targetDepth, runFullGameAnalysis]);

  const handleChangeDepth = useCallback((newDepth: number) => {
    setTargetDepth(newDepth);
    setTelemetry((prev) => ({ ...prev, targetDepth: newDepth }));
  }, []);

  const handleLoadGame = useCallback(
    (raw: string, source: GameMeta['source'] = 'pgn') => {
      const parsed = parseGameInput(raw, source);
      save('last', { raw, source });
      setIsPlaying(false);
      setIsRetrying(false);
      setRetryFeedback('none');
      setSelectedSquare(null);
      setHoveredPreviewFen(null);
      setHoveredPreviewArrow(null);
      setMeta(parsed.meta);
      setMoves(parsed.moves);
      setFens(parsed.fens);
      setCurrentPly(0);
      runFullGameAnalysis(parsed.fens, parsed.moves, targetDepth);
    },
    [runFullGameAnalysis, targetDepth]
  );

  // Play appropriate synthesized sound for a given move
  const triggerSoundForMove = useCallback((move: MoveRecord | null, isFirstLoad = false) => {
    if (isFirstLoad || !move) return;
    if (move.isCheckmate || move.isStalemate || move.isDraw) {
      playChessSound('gameEnd');
    } else if (move.isCheck) {
      playChessSound('check');
    } else if (move.promotion) {
      playChessSound('promote');
    } else if (move.isCastle) {
      playChessSound('castle');
    } else if (move.captured) {
      playChessSound('capture');
    } else {
      playChessSound('move');
    }
  }, []);

  const goToPly = useCallback(
    (nextPly: number, playAudio = true) => {
      const clamped = Math.max(0, Math.min(moves.length, nextPly));
      setIsRetrying(false);
      setRetryFeedback('none');
      setSelectedSquare(null);
      setHoveredPreviewFen(null);
      setHoveredPreviewArrow(null);
      setCurrentPly((prev) => {
        if (playAudio && clamped !== prev && clamped > 0) {
          userInteractedAudioRef.current = true;
          triggerSoundForMove(moves[clamped - 1]);
        } else if (playAudio && clamped !== prev && clamped === 0) {
          playChessSound('move');
        }
        return clamped;
      });
    },
    [moves, triggerSoundForMove]
  );

  // Autoplay interval
  const togglePlay = useCallback(() => {
    if (!isPlaying && currentPly >= moves.length) goToPly(0, false);
    setIsPlaying((p) => !p);
  }, [isPlaying, currentPly, moves.length, goToPly]);

  useEffect(() => {
    if (!isPlaying) return;
    if (currentPly >= moves.length) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      goToPly(currentPly + 1, true);
    }, 850);
    return () => window.clearTimeout(timer);
  }, [isPlaying, currentPly, moves.length, goToPly]);

  // Global keyboard shortcuts (Left/Right, Up/Down, F to flip, Esc)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (hubOpen || settingsOpen) {
        if (e.key === 'Escape') {
          setHubOpen(false);
          setSettingsOpen(false);
        }
        return;
      }
      if (importOpen) {
        if (e.key === 'Escape') setImportOpen(false);
        return;
      }

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setIsPlaying(false);
        goToPly(currentPly + 1, true);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setIsPlaying(false);
        goToPly(currentPly - 1, true);
      } else if (e.key === 'ArrowUp' || e.key === 'Home') {
        e.preventDefault();
        setIsPlaying(false);
        goToPly(0, false);
      } else if (e.key === 'ArrowDown' || e.key === 'End') {
        e.preventDefault();
        setIsPlaying(false);
        goToPly(moves.length, true);
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (e.key === ' ') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'Escape' && isRetrying) {
        setIsRetrying(false);
        setRetryFeedback('none');
        setSelectedSquare(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentPly, moves.length, goToPly, importOpen, isRetrying, hubOpen, settingsOpen, togglePlay]);

  // Derived active state
  const currentMove = currentPly > 0 ? moves[currentPly - 1] ?? null : null;
  const currentAnalysis = currentPly > 0 ? analyses.get(currentPly) ?? null : null;
  const baseFen = fens[currentPly] ?? meta.startingFen;
  const retryFen = currentMove ? currentMove.fenBefore : baseFen;
  const displayedFen = hoveredPreviewFen ?? (isRetrying ? retryFen : baseFen);

  const currentEval = evaluations.get(currentPly) ?? evaluations.get(Math.max(0, currentPly - 1)) ?? null;
  const activeEngineLines = useMemo<EngineLine[]>(() => {
    return evaluations.get(currentPly)?.lines ?? [];
  }, [evaluations, currentPly]);

  const summary = useMemo(() => buildReviewSummary(moves, analyses, meta), [moves, analyses, meta]);
  const material = useMemo(() => calculateMaterial(displayedFen), [displayedFen]);
  const turnColor = useMemo(() => (displayedFen.split(' ')[1] === 'b' ? 'b' : 'w'), [displayedFen]);

  // Mistake navigation helper
  const mistakePlies = useMemo(() => {
    const arr: number[] = [];
    for (const m of moves) {
      const a = analyses.get(m.ply);
      if (a && ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(a.classification)) {
        arr.push(m.ply);
      }
    }
    return arr;
  }, [moves, analyses]);

  const handleNextMistake = useCallback(() => {
    if (mistakePlies.length === 0) return;
    const next = mistakePlies.find((p) => p > currentPly) ?? mistakePlies[0];
    goToPly(next, true);
    setActiveTab('review');
  }, [mistakePlies, currentPly, goToPly]);

  // Retry Mistake logic
  const handleStartRetry = useCallback(() => {
    if (!currentAnalysis || !currentMove) return;
    setIsPlaying(false);
    setIsRetrying(true);
    setRetryFeedback('none');
    setSelectedSquare(null);
  }, [currentAnalysis, currentMove]);

  const handleCancelRetry = useCallback(() => {
    setIsRetrying(false);
    setRetryFeedback('none');
    setSelectedSquare(null);
  }, []);

  const attemptRetryMove = useCallback(
    (source: string, target: string): boolean => {
      if (!isRetrying || !currentAnalysis || !currentMove) return false;
      const chess = new Chess(currentMove.fenBefore);
      let legal;
      try {
        legal = chess.move({ from: source, to: target, promotion: currentAnalysis.bestMoveUci?.[4] ?? 'q' });
      } catch {
        return false;
      }
      if (!legal) return false;

      const playedUci = legal.from + legal.to;
      const bestUci = currentAnalysis.bestMoveUci?.slice(0, 4) ?? '';

      if (playedUci === bestUci) {
        setRetryFeedback('correct');
        playChessSound('correct');
        setSelectedSquare(null);
        return true;
      } else {
        setRetryFeedback('wrong');
        playChessSound('wrong');
        setSelectedSquare(null);
        return false;
      }
    },
    [isRetrying, currentAnalysis, currentMove]
  );

  useEffect(() => {
    if (!isRetrying || retryFeedback !== 'correct') return;
    const timer = window.setTimeout(() => setIsRetrying(false), 1200);
    return () => window.clearTimeout(timer);
  }, [isRetrying, retryFeedback]);

  const handleSquareClick = useCallback(
    (square: string) => {
      if (!isRetrying || !currentMove) return;
      if (!selectedSquare) {
        const chess = new Chess(currentMove.fenBefore);
        const piece = chess.get(square as never);
        if (piece && piece.color === currentMove.color) {
          setSelectedSquare(square);
        }
        return;
      }
      if (selectedSquare === square) {
        setSelectedSquare(null);
        return;
      }
      const ok = attemptRetryMove(selectedSquare, square);
      if (!ok) {
        const chess = new Chess(currentMove.fenBefore);
        const piece = chess.get(square as never);
        if (piece && piece.color === currentMove.color) {
          setSelectedSquare(square);
        }
      }
    },
    [isRetrying, currentMove, selectedSquare, attemptRetryMove]
  );

  // Hover preview handler for Engine Tab Top-3 lines
  const handleHoverLineMove = useCallback(
    (line: EngineLine | null, moveIndex: number | null) => {
      if (!line || moveIndex === null) {
        setHoveredPreviewFen(null);
        setHoveredPreviewArrow(null);
        setHoveredPreviewScore(null);
        return;
      }
      let tempFen = baseFen;
      let lastArrow: { from: string; to: string } | null = null;
      for (let i = 0; i <= moveIndex; i++) {
        const uci = line.pv[i];
        if (!uci || uci.length < 4) break;
        const applied = applyUciMove(tempFen, uci);
        if (!applied) break;
        lastArrow = { from: uci.slice(0, 2), to: uci.slice(2, 4) };
        tempFen = applied.fen;
      }
      setHoveredPreviewFen(tempFen);
      setHoveredPreviewArrow(lastArrow);
      setHoveredPreviewScore(line.score);
    },
    [baseFen]
  );

  // Progress bar percentage
  const isAnalyzing = telemetry.status === 'analyzing' || telemetry.status === 'initializing';
  const progressPct =
    telemetry.totalPlies > 0
      ? Math.min(100, Math.round((telemetry.currentPly / telemetry.totalPlies) * 100))
      : 0;

  const swipeStart = useRef<{ x: number; y: number } | null>(null);

  const topPlayer = flipped ? 'w' : 'b';
  const bottomPlayer = flipped ? 'b' : 'w';

  const renderBanner = (color: 'w' | 'b') => (
    <PlayerBanner
      name={color === 'w' ? meta.white : meta.black}
      elo={color === 'w' ? meta.whiteElo : meta.blackElo}
      color={color}
      capturedPieces={color === 'w' ? material.capturedByWhite : material.capturedByBlack}
      materialAdvantage={color === 'w' ? material.advantage : -material.advantage}
      isTurn={turnColor === color}
      accuracy={analyses.size > 0 ? (color === 'w' ? summary.white.accuracy : summary.black.accuracy) : undefined}
    />
  );

  return (
    <div className="min-h-screen bg-[#1e1e1e] text-[#eae8e3] flex flex-col">
      {/* Top App Bar */}
      {hubOpen && (
        <Hub
          fen={fens[currentPly] ?? meta.startingFen} meta={meta} moves={moves} analyses={analyses}
          stats={engineRef.current?.stats ?? {}}
          onOpen={(pgn) => { setHubOpen(false); handleLoadGame(pgn); }}
          onClose={() => setHubOpen(false)}
          onRecheck={async () => {
            setHubOpen(false);
            const critical = moves.filter((m) => ['blunder', 'mistake', 'miss', 'brilliant'].includes(analyses.get(m.ply)?.classification ?? ''));
            setTelemetry((t) => ({ ...t, status: 'analyzing' }));
            const run = ++analysisRunIdRef.current;
            await ensureEngine().deepen(critical.flatMap((m) => [m.fenBefore, m.fenAfter]), targetDepth);
            if (run === analysisRunIdRef.current) runFullGameAnalysis(fens, moves, targetDepth);
          }}
        />
      )}
      {settingsOpen && (
        <SettingsPage settings={settings} onChange={updateSettings} onClose={() => setSettingsOpen(false)} />
      )}
      <header className="sticky top-0 z-30 border-b border-white/8 bg-[#22201d]/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1380px] items-center justify-between gap-4 px-4 py-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#81b64c] text-[#141d0b] shadow-sm">
              <span className="text-lg font-black leading-none">♞</span>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-sm font-extrabold tracking-tight text-white">
                  Game Review
                </h1>
                <button
                  type="button"
                  onClick={runManualUpdateCheck}
                  disabled={updateState.status === 'checking' || updateState.status === 'downloading'}
                  title="Check for updates"
                  className="inline-flex shrink-0 items-center gap-1 rounded bg-[#302e2b] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#a8a49e] ring-1 ring-white/8 transition hover:bg-[#3d3a35] hover:text-white disabled:opacity-75 cursor-pointer"
                >
                  {updateState.status === 'checking' || updateState.status === 'downloading' ? (
                    <Loader2 className="h-2.5 w-2.5 animate-spin text-[#81b64c]" />
                  ) : updateState.status === 'ready' ||
                    updateState.status === 'available' ||
                    updateState.status === 'apk-available' ? (
                    <span className="h-1.5 w-1.5 rounded-full bg-[#81b64c] animate-pulse" />
                  ) : (
                    <RefreshCw className="h-2.5 w-2.5 text-[#81b64c]" />
                  )}
                  v{updateState.currentVersion}
                </button>
                <span className="hidden rounded bg-[#302e2b] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#9a968f] xl:inline-block">
                  100% Local · Stockfish WASM
                </span>
              </div>
              <p className="truncate text-[11px] text-[#9a968f]">
                {meta.event ? `${meta.event} · ` : ''}
                {meta.white} vs {meta.black}
                {meta.result && meta.result !== '*' ? ` (${meta.result})` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Compact depth selector */}
            <label className="hidden items-center gap-1.5 rounded-lg bg-[#2b2926] px-2.5 py-1.5 text-xs ring-1 ring-white/8 md:flex">
              <Cpu className="h-3.5 w-3.5 text-[#81b64c]" />
              <span className="text-[#9a968f]">Depth</span>
              <select
                value={targetDepth}
                onChange={(e) => {
                  const d = parseInt(e.target.value, 10);
                  handleChangeDepth(d);
                  runFullGameAnalysis(fens, moves, d);
                }}
                className="bg-transparent font-mono font-bold text-white focus:outline-none cursor-pointer"
              >
                {Array.from({ length: 11 }, (_, i) => i + 12).map((d) => (
                  <option key={d} value={d} className="bg-[#262421] text-white">
                    {d}
                  </option>
                ))}
              </select>
            </label>

            {isAnalyzing ? (
              <button
                onClick={handleStopAnalysis}
                className="hidden items-center gap-1.5 rounded-lg bg-[#35332f] px-3 py-1.5 text-xs font-semibold text-[#f7c631] ring-1 ring-white/10 transition hover:bg-[#423f3a] sm:inline-flex cursor-pointer"
              >
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {progressPct}%
              </button>
            ) : (
              <button
                onClick={handleReanalyze}
                className="hidden items-center gap-1.5 rounded-lg bg-[#302e2b] px-3 py-1.5 text-xs font-semibold text-[#d4d1ca] ring-1 ring-white/10 transition hover:bg-[#3d3a35] hover:text-white sm:inline-flex cursor-pointer"
                title="Re-analyze game with Stockfish"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Re-analyze
              </button>
            )}

            <button
              onClick={() => setHubOpen(true)}
              className="rounded-lg bg-[#3a3835] px-3 py-1.5 text-xs font-bold cursor-pointer"
            >
              More
            </button>

            <button
              onClick={() => setSettingsOpen(true)}
              className="rounded-lg bg-[#3a3835] px-3 py-1.5 text-xs font-bold cursor-pointer"
            >
              Settings
            </button>

            <button
              onClick={() => setImportOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#81b64c] px-3.5 py-1.5 text-xs font-bold text-[#141d0b] shadow-sm transition hover:bg-[#93c95c] cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              Load Game
            </button>
          </div>
        </div>

        {/* Sleek Full-Width Analysis Progress Bar */}
        <div className="relative h-1 w-full bg-[#1a1917] overflow-hidden">
          {isAnalyzing ? (
            <div
              className="h-full bg-gradient-to-r from-[#6ca03a] via-[#81b64c] to-[#1baca6] transition-all duration-300"
              style={{ width: `${Math.max(4, progressPct)}%` }}
            />
          ) : analyses.size > 0 && analyses.size >= moves.length ? (
            <div className="h-full w-full bg-[#81b64c]/60" />
          ) : null}
        </div>
      </header>

      {/* Main Layout */}
      <main className="mx-auto grid w-full max-w-[1380px] flex-1 grid-cols-1 gap-4 px-4 py-2.5 lg:grid-cols-[minmax(0,1fr)_410px] xl:grid-cols-[minmax(0,1fr)_440px]">
        {/* Left / Center: Board + Eval Bar + Banners + Controls */}
        <section className="flex flex-col items-center justify-start">
          <div className="w-full max-w-[min(640px,calc(100vh-250px))] min-w-[300px]">
            {/* Top Player Banner */}
            {renderBanner(topPlayer)}

            {/* Eval Bar + Interactive Chessboard */}
            <div className="flex items-stretch gap-2">
              <div className="flex py-0">
                <EvalBar
                  score={hoveredPreviewFen ? hoveredPreviewScore : currentEval?.score}
                  flipped={flipped}
                />
              </div>

              <div
                className="flex-1 min-w-0 touch-pan-y"
                onTouchStart={(e) => {
                  swipeStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
                }}
                onTouchEnd={(e) => {
                  const start = swipeStart.current;
                  if (!start || isRetrying) return;
                  const dx = e.changedTouches[0].clientX - start.x;
                  const dy = e.changedTouches[0].clientY - start.y;
                  if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
                  setIsPlaying(false);
                  goToPly(currentPly + (dx < 0 ? 1 : -1), true);
                }}
              >
                <BoardArea
                  fen={displayedFen}
                  lastMove={currentMove}
                  currentAnalysis={currentAnalysis}
                  flipped={flipped}
                  themeId={themeId}
                  showTop3Arrows={showTop3Arrows}
                  activeEngineLines={activeEngineLines.slice(0, lines)}
                  hoveredPreviewArrow={hoveredPreviewArrow}
                  isRetrying={isRetrying}
                  retryFeedback={retryFeedback}
                  onRetryDrop={attemptRetryMove}
                  selectedSquare={selectedSquare}
                  onSquareClick={handleSquareClick}
                  isPreviewingLine={Boolean(hoveredPreviewFen)}
                />
              </div>
            </div>

            {/* Bottom Player Banner */}
            {renderBanner(bottomPlayer)}

            {/* Transport & Board Controls */}
            <GameControls
              currentPly={currentPly}
              totalPlies={moves.length}
              isPlaying={isPlaying}
              onFirst={() => {
                setIsPlaying(false);
                goToPly(0, false);
              }}
              onPrev={() => {
                setIsPlaying(false);
                goToPly(currentPly - 1, true);
              }}
              onTogglePlay={togglePlay}
              onNext={() => {
                setIsPlaying(false);
                goToPly(currentPly + 1, true);
              }}
              onLast={() => {
                setIsPlaying(false);
                goToPly(moves.length, true);
              }}
              onFlip={() => setFlipped((f) => !f)}
            />

            {currentAnalysis && currentMove && !isRetrying && (
              <div
                aria-live="polite"
                className="mt-2 flex items-center gap-3 rounded-xl border-l-4 bg-[#302e2b] px-3 py-2.5"
                style={{ borderColor: CLASSIFICATION_META[currentAnalysis.classification].color }}
              >
                <ClassificationIcon classification={currentAnalysis.classification} size={32} />
                <div className="min-w-0 text-sm">
                  <div className="font-bold">
                    {currentMove.san}: {CLASSIFICATION_META[currentAnalysis.classification].label}
                  </div>
                  <div className="text-xs text-[#a8a49e]">
                    {CLASSIFICATION_META[currentAnalysis.classification].description}
                  </div>
                </div>
              </div>
            )}

            {/* Keyboard hint strip */}
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-[#76726c]">
              <div className="flex flex-wrap items-center gap-3">
                <span>
                  <kbd className="rounded bg-[#2b2926] px-1.5 py-0.5 font-mono text-[10px] text-[#bdb9b0]">←</kbd>{' '}
                  <kbd className="rounded bg-[#2b2926] px-1.5 py-0.5 font-mono text-[10px] text-[#bdb9b0]">→</kbd>{' '}
                  Step
                </span>
                <span>
                  <kbd className="rounded bg-[#2b2926] px-1.5 py-0.5 font-mono text-[10px] text-[#bdb9b0]">↑</kbd>{' '}
                  <kbd className="rounded bg-[#2b2926] px-1.5 py-0.5 font-mono text-[10px] text-[#bdb9b0]">↓</kbd>{' '}
                  Start / End
                </span>
                <span>
                  <kbd className="rounded bg-[#2b2926] px-1.5 py-0.5 font-mono text-[10px] text-[#bdb9b0]">F</kbd>{' '}
                  Flip
                </span>
              </div>
              {isAnalyzing ? (
                <span className="flex items-center gap-1.5 text-[#a7d674]">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Ply {telemetry.currentPly}/{telemetry.totalPlies} · D{telemetry.depth}/{targetDepth}
                </span>
              ) : analyses.size > 0 && analyses.size >= moves.length ? (
                <span className="flex items-center gap-1 text-[#81b64c]">
                  <CheckCircle2 className="h-3 w-3" />
                  Review Complete (Depth {targetDepth})
                </span>
              ) : null}
            </div>
          </div>
        </section>

        {/* Right Sidebar: Tabbed Panel */}
        <aside className="flex h-[calc(100vh-84px)] min-h-[480px] flex-col overflow-hidden rounded-2xl bg-[#262421] ring-1 ring-white/8">
          {/* Sidebar Tabs */}
          <div data-tab={activeTab} className="tabs grid grid-cols-3 border-b border-white/8 bg-[#201f1c] p-1">
            {(
              [
                { id: 'review', label: 'Review', icon: Sparkles },
                { id: 'moves', label: 'Moves', icon: List },
                { id: 'engine', label: 'Engine', icon: Cpu },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  onClick={() => setActiveTab(id)}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition cursor-pointer ${
                    active
                      ? 'bg-[#302e2b] text-white shadow ring-1 ring-white/10'
                      : 'text-[#9a968f] hover:text-[#e6e4e0]'
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#81b64c]' : ''}`} />
                  {label}
                </button>
              );
            })}
          </div>

          {/* Tab Content */}
          <div key={activeTab} className="tab-in custom-scroll flex-1 overflow-y-auto p-3.5">
            {activeTab === 'review' && (
              <ReviewTab
                meta={meta}
                moves={moves}
                evaluations={evaluations}
                analyses={analyses}
                summary={summary}
                currentPly={currentPly}
                currentMove={currentMove}
                currentAnalysis={currentAnalysis}
                onSelectPly={(p) => {
                  setIsPlaying(false);
                  goToPly(p, true);
                }}
                isRetrying={isRetrying}
                retryFeedback={retryFeedback}
                onStartRetry={handleStartRetry}
                onCancelRetry={handleCancelRetry}
                onNextMistake={handleNextMistake}
                isAnalyzing={isAnalyzing}
                hasMistakes={mistakePlies.length > 0}
              />
            )}

            {activeTab === 'moves' && (
              <MovesTab
                moves={moves}
                analyses={analyses}
                currentPly={currentPly}
                summary={summary}
                onSelectPly={(p) => {
                  setIsPlaying(false);
                  goToPly(p, true);
                }}
              />
            )}

            {activeTab === 'engine' && (
              <EngineTab
                telemetry={telemetry}
                targetDepth={targetDepth}
                onChangeDepth={handleChangeDepth}
                onReanalyze={handleReanalyze}
                onStop={handleStopAnalysis}
                lines={(activeEngineLines).slice(0, lines)}
                onHoverLineMove={handleHoverLineMove}
                fen={baseFen}
              />
            )}
          </div>
        </aside>
      </main>

      {/* PGN / FEN / Chess.com Import Modal */}
      <ImportModal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        onLoadInput={handleLoadGame}
      />

      {/* Automatic Update Notification Banner */}
      <UpdateBanner
        state={updateState}
        dismissed={updateDismissed}
        onDismiss={() => setUpdateDismissed(true)}
        onApplyUpdate={handleApplyUpdate}
        onRetryCheck={runManualUpdateCheck}
      />
    </div>
  );
}

export default App;
