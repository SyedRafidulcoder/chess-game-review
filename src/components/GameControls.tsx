import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  FlipVertical2,
  Pause,
  Play,
} from 'lucide-react';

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
          onClick={onFlip}
          className={`${btnBase} w-9`}
          title="Flip board (F)"
          aria-label="Flip board"
        >
          <FlipVertical2 className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};
