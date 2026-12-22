import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CLASSIFICATION_META, type MoveAnalysis, type MoveRecord, type PositionEval } from '../types/chess';
import { formatScore, scoreToChartValue } from '../utils/chessHelpers';

interface EvalChartProps {
  moves: MoveRecord[];
  evaluations: Map<number, PositionEval>;
  analyses: Map<number, MoveAnalysis>;
  currentPly: number;
  onSelectPly: (ply: number) => void;
}

interface DataPoint {
  ply: number;
  label: string;
  san: string;
  evalVal: number;
  scoreStr: string;
  classification?: string;
  dotColor?: string;
}

interface CustomDotProps {
  cx?: number;
  cy?: number;
  payload?: DataPoint;
  currentPly: number;
}

const CustomDot: React.FC<CustomDotProps> = ({ cx, cy, payload, currentPly }) => {
  if (typeof cx !== 'number' || typeof cy !== 'number' || !payload) return null;
  const isActive = payload.ply === currentPly;

  if (isActive) {
    return (
      <g>
        <circle cx={cx} cy={cy} r={6} fill="#81b64c" stroke="#1e1e1e" strokeWidth={2} />
      </g>
    );
  }

  if (
    payload.classification === 'blunder' ||
    payload.classification === 'mistake' ||
    payload.classification === 'miss' ||
    payload.classification === 'brilliant' ||
    payload.classification === 'tricky'
  ) {
    return (
      <circle
        cx={cx}
        cy={cy}
        r={3.5}
        fill={payload.dotColor}
        stroke="#1e1e1e"
        strokeWidth={1.2}
      />
    );
  }
  return null;
};

export const EvalChart: React.FC<EvalChartProps> = ({
  moves,
  evaluations,
  analyses,
  currentPly,
  onSelectPly,
}) => {
  const data = useMemo<DataPoint[]>(() => {
    const points: DataPoint[] = [];
    const startEval = evaluations.get(0);
    points.push({
      ply: 0,
      label: 'Start',
      san: 'Start',
      evalVal: startEval ? scoreToChartValue(startEval.score) : 0.2,
      scoreStr: startEval ? formatScore(startEval.score) : '0.0',
    });

    for (const move of moves) {
      const ev = evaluations.get(move.ply);
      const analysis = analyses.get(move.ply);
      const score = analysis?.evalAfter ?? ev?.score;
      const evalVal = score ? scoreToChartValue(score) : points[points.length - 1].evalVal;
      const cls = analysis?.classification;
      points.push({
        ply: move.ply,
        label: `${move.moveNumber}${move.color === 'w' ? '.' : '...'} ${move.san}`,
        san: move.san,
        evalVal,
        scoreStr: score ? formatScore(score) : '—',
        classification: cls,
        dotColor: cls ? CLASSIFICATION_META[cls].color : undefined,
      });
    }
    return points;
  }, [moves, evaluations, analyses]);

  // Compute gradient split offset so positive values fill white/cream and negative fill dark
  const gradientOffset = useMemo(() => {
    const vals = data.map((d) => d.evalVal);
    const max = Math.max(...vals, 0);
    const min = Math.min(...vals, 0);
    if (max <= 0) return 0;
    if (min >= 0) return 1;
    return max / (max - min);
  }, [data]);

  if (moves.length === 0) {
    return (
      <div className="flex h-28 items-center justify-center rounded-lg bg-[#1f1e1b] text-xs text-[#7a7670]">
        Evaluation graph will appear after loading a game.
      </div>
    );
  }

  return (
    <div className="h-[118px] w-full rounded-lg bg-[#1b1a18] p-2 ring-1 ring-white/5 cursor-pointer select-none">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={data}
          margin={{ top: 6, right: 6, left: 6, bottom: 2 }}
          onClick={(state) => {
            if (state && typeof state.activeTooltipIndex === 'number') {
              const pt = data[state.activeTooltipIndex];
              if (pt) onSelectPly(pt.ply);
            } else if (state && state.activeLabel !== undefined) {
              const idx = Number(state.activeLabel);
              if (Number.isFinite(idx)) onSelectPly(idx);
            }
          }}
        >
          <defs>
            <linearGradient id="evalSplitFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset={0} stopColor="#eceae4" stopOpacity={0.85} />
              <stop offset={gradientOffset} stopColor="#eceae4" stopOpacity={0.45} />
              <stop offset={gradientOffset} stopColor="#3c3a36" stopOpacity={0.95} />
              <stop offset={1} stopColor="#141311" stopOpacity={1} />
            </linearGradient>
          </defs>

          <XAxis dataKey="ply" hide />
          <YAxis domain={[-10, 10]} hide />
          <ReferenceLine y={0} stroke="rgba(255,255,255,0.22)" strokeDasharray="2 2" />
          <ReferenceLine x={currentPly} stroke="#81b64c" strokeWidth={1.8} />

          <Tooltip
            cursor={{ stroke: 'rgba(129,182,76,0.65)', strokeWidth: 1 }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as DataPoint;
              return (
                <div className="rounded-md bg-[#262421]/95 px-2.5 py-1.5 shadow-xl ring-1 ring-white/15 backdrop-blur">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-[#f0eee9]">{p.label}</span>
                    <span className="font-mono font-bold text-[#81b64c]">{p.scoreStr}</span>
                  </div>
                  {p.classification && (
                    <div
                      className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide"
                      style={{ color: p.dotColor }}
                    >
                      {p.classification}
                    </div>
                  )}
                </div>
              );
            }}
          />

          <Area
            type="monotone"
            dataKey="evalVal"
            stroke="#c9c6be"
            strokeWidth={1.4}
            fill="url(#evalSplitFill)"
            isAnimationActive={false}
            dot={(props) => (
              <CustomDot
                key={props.payload?.ply ?? props.index}
                cx={props.cx}
                cy={props.cy}
                payload={props.payload}
                currentPly={currentPly}
              />
            )}
            activeDot={{ r: 5, fill: '#81b64c', stroke: '#1e1e1e', strokeWidth: 1.5 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};
