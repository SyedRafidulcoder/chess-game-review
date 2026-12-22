import React from 'react';
import { Cpu, Eye, Play, RefreshCw, Square } from 'lucide-react';
import type { EngineLine, EngineTelemetry } from '../types/chess';
import { formatNodes, formatNps, formatScore } from '../utils/chessHelpers';

interface EngineTabProps {
  telemetry: EngineTelemetry;
  targetDepth: number;
  onChangeDepth: (depth: number) => void;
  onReanalyze: () => void;
  onStop: () => void;
  showTop3Arrows: boolean;
  onToggleTop3Arrows: () => void;
  lines: EngineLine[];
  onHoverLineMove: (line: EngineLine | null, moveIndex: number | null) => void;
  fen: string;
}

export const EngineTab: React.FC<EngineTabProps> = ({
  telemetry,
  targetDepth,
  onChangeDepth,
  onReanalyze,
  onStop,
  showTop3Arrows,
  onToggleTop3Arrows,
  lines,
  onHoverLineMove,
  fen,
}) => {
  const isBusy = telemetry.status === 'analyzing' || telemetry.status === 'live';

  const statusColor =
    telemetry.status === 'error'
      ? 'text-[#fa412d]'
      : telemetry.status === 'analyzing'
        ? 'text-[#f7c631]'
        : telemetry.status === 'live'
          ? 'text-[#81b64c]'
          : 'text-[#9a968f]';

  const statusLabel =
    telemetry.status === 'initializing'
      ? 'Loading WASM…'
      : telemetry.status === 'analyzing'
        ? `Analyzing game (${telemetry.currentPly}/${telemetry.totalPlies})`
        : telemetry.status === 'live'
          ? 'Live position search'
          : telemetry.status === 'error'
            ? 'Engine error'
            : 'Ready';

  return (
    <div className="flex flex-col gap-3.5 pb-4">
      {/* Live Engine Telemetry Card */}
      <div className="rounded-xl bg-[#302e2b] p-3.5 ring-1 ring-white/8">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#22201d] ring-1 ring-white/10">
              <Cpu className={`h-4 w-4 ${isBusy ? 'text-[#81b64c] animate-pulse' : 'text-[#9a968f]'}`} />
            </div>
            <div className="min-w-0">
              <div
                className="truncate text-xs font-bold text-[#eae8e3]"
                title={telemetry.engineName || 'Stockfish WASM'}
              >
                {telemetry.engineName?.includes('Multi-Variant') || telemetry.engineName?.includes('2019')
                  ? 'Stockfish 10 (WASM)'
                  : telemetry.engineName || 'Stockfish WASM'}
              </div>
              <div className={`text-[11px] font-medium ${statusColor}`}>{statusLabel}</div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {isBusy ? (
              <button
                onClick={onStop}
                className="inline-flex items-center gap-1 rounded-md bg-[#3c3a36] px-2.5 py-1.5 text-[11px] font-semibold text-[#f0eee9] hover:bg-[#4c4943] cursor-pointer"
                title="Stop analysis"
              >
                <Square className="h-3 w-3 fill-current" />
                Stop
              </button>
            ) : (
              <button
                onClick={onReanalyze}
                className="inline-flex items-center gap-1 rounded-md bg-[#81b64c] px-2.5 py-1.5 text-[11px] font-bold text-[#141d0b] hover:bg-[#93c95c] cursor-pointer"
                title="Re-run full game analysis"
              >
                <RefreshCw className="h-3 w-3" />
                Analyze
              </button>
            )}
          </div>
        </div>

        {/* Metrics grid */}
        <div className="mt-3 grid grid-cols-3 gap-2">
          <div className="rounded-lg bg-[#22201d] px-2.5 py-2 text-center">
            <div className="text-[10px] font-medium uppercase tracking-wider text-[#7d7972]">
              Depth
            </div>
            <div className="mt-0.5 font-mono text-sm font-bold text-[#f0eee9]">
              {telemetry.depth}
              <span className="text-[11px] font-medium text-[#76726c]">/{targetDepth}</span>
            </div>
          </div>

          <div className="rounded-lg bg-[#22201d] px-2.5 py-2 text-center">
            <div className="text-[10px] font-medium uppercase tracking-wider text-[#7d7972]">
              Speed
            </div>
            <div className="mt-0.5 font-mono text-sm font-bold text-[#81b64c]">
              {formatNps(telemetry.nps)}
            </div>
          </div>

          <div className="rounded-lg bg-[#22201d] px-2.5 py-2 text-center">
            <div className="text-[10px] font-medium uppercase tracking-wider text-[#7d7972]">
              Nodes
            </div>
            <div className="mt-0.5 font-mono text-sm font-bold text-[#f0eee9]">
              {formatNodes(telemetry.nodes)}
            </div>
          </div>
        </div>

        {/* Depth selector slider */}
        <div className="mt-3.5 border-t border-white/8 pt-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[#bdb9b0]">Target Analysis Depth</span>
            <span className="rounded bg-[#22201d] px-2 py-0.5 font-mono font-bold text-[#81b64c]">
              Depth {targetDepth}
            </span>
          </div>
          <input
            type="range"
            min={12}
            max={22}
            step={1}
            value={targetDepth}
            onChange={(e) => onChangeDepth(parseInt(e.target.value, 10))}
            className="mt-2 h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-[#22201d] accent-[#81b64c]"
          />
          <div className="mt-1 flex justify-between font-mono text-[10px] text-[#76726c]">
            <span>12 (Fast)</span>
            <span>16 (Default)</span>
            <span>22 (Deep)</span>
          </div>
        </div>

        {/* Top 3 arrows toggle */}
        <button
          onClick={onToggleTop3Arrows}
          className={`mt-3 flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold transition cursor-pointer ${
            showTop3Arrows
              ? 'bg-[#81b64c]/20 text-[#a7d674] ring-1 ring-[#81b64c]/40'
              : 'bg-[#22201d] text-[#c9c6be] hover:bg-[#2a2824]'
          }`}
        >
          <span className="flex items-center gap-2">
            <Eye className="h-3.5 w-3.5" />
            Show Top 3 Engine Arrows
          </span>
          <span
            className={`h-4 w-7 rounded-full p-0.5 transition ${
              showTop3Arrows ? 'bg-[#81b64c]' : 'bg-[#46433e]'
            }`}
          >
            <span
              className={`block h-3 w-3 rounded-full bg-white transition-transform ${
                showTop3Arrows ? 'translate-x-3' : 'translate-x-0'
              }`}
            />
          </span>
        </button>

        {telemetry.errorMessage && (
          <div className="mt-2.5 rounded-lg bg-[#fa412d]/15 px-3 py-2 text-xs text-[#ff8a7a] ring-1 ring-[#fa412d]/30">
            {telemetry.errorMessage}
          </div>
        )}
      </div>

      {/* Top 3 MultiPV Lines */}
      <div className="rounded-xl bg-[#302e2b] p-3 ring-1 ring-white/8">
        <div className="mb-2 flex items-center justify-between px-0.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9a968f]">
            Top 3 Engine Lines (MultiPV)
          </span>
          <span className="text-[10px] text-[#76726c]">Hover to preview</span>
        </div>

        {lines.length === 0 ? (
          <div className="flex h-20 items-center justify-center rounded-lg bg-[#22201d] text-xs text-[#7d7972]">
            {isBusy ? 'Calculating principal variations…' : 'No engine lines yet for this position.'}
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            {lines.slice(0, 3).map((line, lineIdx) => {
              const scoreText = formatScore(line.score);
              const isWhiteBetter =
                line.score.mate !== null ? line.score.mate > 0 : (line.score.cp ?? 0) >= 0;

              return (
                <div
                  key={`${fen}-pv-${line.multipv}`}
                  onMouseLeave={() => onHoverLineMove(null, null)}
                  className="group rounded-lg bg-[#22201d] p-2 ring-1 ring-white/5 transition hover:ring-[#1baca6]/50"
                >
                  <div className="flex items-start gap-2">
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[11px] font-bold ${
                        isWhiteBetter
                          ? 'bg-[#e8e5dd] text-[#1f1e1b]'
                          : 'bg-[#131210] text-[#f0eee9] ring-1 ring-white/15'
                      }`}
                    >
                      {scoreText}
                    </span>

                    <div className="flex flex-wrap gap-1 font-mono text-xs leading-snug">
                      {line.pvSan.slice(0, 8).map((san, idx) => (
                        <button
                          key={`${line.multipv}-${idx}`}
                          onMouseEnter={() => onHoverLineMove(line, idx)}
                          className={`rounded px-1 py-0.5 transition cursor-pointer ${
                            idx === 0
                              ? 'font-bold text-[#eae8e3] hover:bg-[#1baca6]/30 hover:text-white'
                              : 'text-[#a8a49e] hover:bg-[#1baca6]/25 hover:text-white'
                          }`}
                        >
                          {san}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="mt-1 flex items-center justify-between px-0.5 text-[10px] text-[#6d6962]">
                    <span className="flex items-center gap-1">
                      <Play className="h-2.5 w-2.5 opacity-60" />
                      Line #{lineIdx + 1} · Depth {line.depth}
                    </span>
                    <span>{formatNps(line.nps)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Compact FEN viewer */}
      <div className="rounded-xl bg-[#24221f] px-3 py-2 ring-1 ring-white/5">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-[#76726c]">
          Current FEN
        </div>
        <div className="mt-0.5 select-all truncate font-mono text-[11px] text-[#a8a49e]">
          {fen}
        </div>
      </div>
    </div>
  );
};
