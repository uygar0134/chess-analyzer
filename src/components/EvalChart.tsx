import type { AnalyzedMove } from '../types/chess'
import { CLASSIFICATION_META, scoreToBarPercent } from '../utils/chessHelpers'

interface EvalChartProps {
  moves: AnalyzedMove[]
  currentPly: number
  onSelectPly: (ply: number) => void
}

export function EvalChart({ moves, currentPly, onSelectPly }: EvalChartProps) {
  if (moves.length === 0) {
    return (
      <div className="h-24 rounded-lg bg-[#21201d] border border-white/8 flex items-center justify-center text-xs text-neutral-500">
        Hamle analizi tamamlandıkça avantaj grafiği burada görünecek
      </div>
    )
  }

  const width = 400
  const height = 96

  // Points: ply 0 starts at 50%, then each move's evalAfter
  const points = [
    { ply: 0, pct: 50, cls: null as AnalyzedMove['classification'] | null },
    ...moves.map((m) => ({
      ply: m.ply,
      pct: scoreToBarPercent(m.evalAfter),
      cls: m.classification,
    })),
  ]

  const total = Math.max(1, points.length - 1)
  const coords = points.map((p, i) => ({
    x: (i / total) * width,
    y: height - (p.pct / 100) * height,
    ply: p.ply,
    cls: p.cls,
  }))

  const areaPath = [
    `M 0 ${height}`,
    ...coords.map((c) => `L ${c.x.toFixed(1)} ${c.y.toFixed(1)}`),
    `L ${width} ${height}`,
    'Z',
  ].join(' ')

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ')

  const activeCoord = coords.find((c) => c.ply === currentPly)

  return (
    <div className="rounded-lg bg-[#1d1c19] border border-white/10 overflow-hidden p-1.5">
      <div className="flex items-center justify-between px-1 mb-1">
        <span className="text-[11px] font-semibold text-neutral-400">
          Oyun İçi Avantaj Grafiği
        </span>
        <span className="text-[10px] text-neutral-500">
          Tıklayarak hamleye atlayın
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-20 cursor-pointer rounded bg-[#181715]"
        preserveAspectRatio="none"
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect()
          const relX = (e.clientX - rect.left) / rect.width
          const nearestIdx = Math.round(relX * total)
          const clamped = Math.max(0, Math.min(moves.length, nearestIdx))
          onSelectPly(clamped)
        }}
      >
        {/* Midline (0.00 equilibrium) */}
        <line
          x1={0}
          y1={height / 2}
          x2={width}
          y2={height / 2}
          stroke="rgba(255,255,255,0.14)"
          strokeDasharray="3 3"
          strokeWidth="1"
        />

        {/* White Advantage Fill */}
        <path d={areaPath} fill="rgba(236, 235, 231, 0.85)" />

        {/* Evaluation Curve */}
        <path
          d={linePath}
          fill="none"
          stroke="#9aa0a6"
          strokeWidth="1.6"
        />

        {/* Key moment markers (Brilliant, Great, Mistake, Miss, Blunder) */}
        {coords.map((c) => {
          if (
            !c.cls ||
            !['brilliant', 'great', 'mistake', 'miss', 'blunder'].includes(c.cls)
          ) {
            return null
          }
          return (
            <circle
              key={`pt-${c.ply}`}
              cx={c.x}
              cy={c.y}
              r={3.2}
              fill={CLASSIFICATION_META[c.cls].color}
              stroke="#141311"
              strokeWidth="1"
            />
          )
        })}

        {/* Active Ply Cursor */}
        {activeCoord && (
          <>
            <line
              x1={activeCoord.x}
              y1={0}
              x2={activeCoord.x}
              y2={height}
              stroke="#81b64c"
              strokeWidth="2"
            />
            <circle
              cx={activeCoord.x}
              cy={activeCoord.y}
              r={4.2}
              fill="#81b64c"
              stroke="#141311"
              strokeWidth="1.5"
            />
          </>
        )}
      </svg>
    </div>
  )
}
