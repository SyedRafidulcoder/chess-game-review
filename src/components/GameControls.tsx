import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Eye,
  FlipVertical2,
  Pause,
  Play,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { BOARD_THEMES, type BoardThemeId } from '../types/chess';

interface GameControlsProps {
  currentPly: number;
  totalPlies: number;
  isPlaying: boolean;
  onFirst: () => void;
  onPrev: () => void;
  onTogglePlay: () => void;
  onNext: () => void;
  onLast: () => void;
  onFlip: () => void;
  muted: boolean;
  onToggleMute: () => void;
  showTop3Arrows: boolean;
  onToggleTop3Arrows: () => void;
  themeId: BoardThemeId;
  onChangeTheme: (id: BoardThemeId) => void;
}

export const GameControls: React.FC<GameControlsProps> = ({
  currentPly,
  totalPlies,
  isPlaying,
  onFirst,
  onPrev,
  onTogglePlay,
  onNext,
  onLast,
  onFlip,
  muted,
  onToggleMute,
  showTop3Arrows,
  onToggleTop3Arrows,
  themeId,
  onChangeTheme,
}) => {
  const btnBase =
    'flex h-9 items-center justify-center rounded-lg bg-[#302e2b] text-[#d4d1ca] ring-1 ring-white/5 transition hover:bg-[#3f3c37] hover:text-white disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer';

  return (
    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#262421] p-2 ring-1 ring-white/8">
      {/* Navigation group */}
      <div className="flex items-center gap-1.5">
        <button
          onClick={onFirst}
          disabled={currentPly <= 0}
          className={`${btnBase} w-9`}
          title="First move (↑)"
          aria-label="First move"
        >
          <ChevronsLeft className="h-4 w-4" />
        </button>
        <button
          onClick={onPrev}
          disabled={currentPly <= 0}
          className={`${btnBase} w-10`}
          title="Previous move (←)"
          aria-label="Previous move"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          onClick={onTogglePlay}
          disabled={totalPlies === 0}
          className={`${btnBase} w-10 ${isPlaying ? 'bg-[#81b64c]/25 text-[#a7d674] ring-[#81b64c]/40' : ''}`}
          title={isPlaying ? 'Pause autoplay' : 'Autoplay moves'}
          aria-label={isPlaying ? 'Pause autoplay' : 'Autoplay moves'}
        >
          {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </button>
        <button
          onClick={onNext}
          disabled={currentPly >= totalPlies}
          className={`${btnBase} w-10`}
          title="Next move (→)"
          aria-label="Next move"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
        <button
          onClick={onLast}
          disabled={currentPly >= totalPlies}
          className={`${btnBase} w-9`}
          title="Last move (↓)"
          aria-label="Last move"
        >
          <ChevronsRight className="h-4 w-4" />
        </button>
      </div>

      {/* Utility group */}
      <div className="flex items-center gap-1.5">
        <button
          onClick={onToggleTop3Arrows}
          className={`${btnBase} gap-1.5 px-2.5 text-[11px] font-semibold ${
            showTop3Arrows ? 'bg-[#81b64c]/20 text-[#a7d674] ring-[#81b64c]/40' : ''
          }`}
          title="Toggle Top 3 engine arrows"
        >
          <Eye className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Top 3</span>
        </button>

        <button
          onClick={onFlip}
          className={`${btnBase} w-9`}
          title="Flip board (F)"
          aria-label="Flip board"
        >
          <FlipVertical2 className="h-4 w-4" />
        </button>

        <button
          onClick={onToggleMute}
          className={`${btnBase} w-9`}
          title={muted ? 'Unmute sounds' : 'Mute sounds'}
          aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
        >
          {muted ? <VolumeX className="h-4 w-4 text-[#fa412d]" /> : <Volume2 className="h-4 w-4" />}
        </button>

        {/* Board theme swatch switcher */}
        <div className="flex items-center gap-1 rounded-lg bg-[#201f1c] px-1.5 py-1 ring-1 ring-white/5">
          {Object.values(BOARD_THEMES).map((t) => (
            <button
              key={t.id}
              onClick={() => onChangeTheme(t.id)}
              title={`Theme: ${t.name}`}
              aria-label={`Board theme ${t.name}`}
              className={`h-5 w-5 overflow-hidden rounded-sm transition cursor-pointer ${
                themeId === t.id ? 'ring-2 ring-[#81b64c] scale-105' : 'opacity-65 hover:opacity-100'
              }`}
            >
              <div className="grid h-full w-full grid-cols-2 grid-rows-2">
                <span style={{ backgroundColor: t.light }} />
                <span style={{ backgroundColor: t.dark }} />
                <span style={{ backgroundColor: t.dark }} />
                <span style={{ backgroundColor: t.light }} />
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
