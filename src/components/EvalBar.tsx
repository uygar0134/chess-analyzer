import type { EngineScore } from '../types/chess'
import { formatScore, scoreToBarPercent } from '../utils/chessHelpers'

interface EvalBarProps {
  score: EngineScore
  orientation: 'w' | 'b'
}

export function EvalBar({ score, orientation }: EvalBarProps) {
  const whitePercent = scoreToBarPercent(score)
  const fullLabel = formatScore(score)
  const compactLabel =
    score.type === 'mate'
      ? fullLabel.replace('+', '')
      : Math.abs(score.value / 100) >= 10
        ? String(Math.round(Math.abs(score.value / 100)))
        : Math.abs(score.value / 100).toFixed(1)
  const whiteWinning =
    score.type === 'mate' ? score.value > 0 : score.value >= 0

  const bottomPercent = orientation === 'w' ? whitePercent : 100 - whitePercent

  return (
    <div
      className="relative w-5 sm:w-6 self-stretch rounded-[3px] overflow-hidden shrink-0 select-none"
      style={{
        backgroundColor: orientation === 'w' ? '#403d39' : '#ffffff',
      }}
      title={`Konum Değerlendirmesi: ${fullLabel}`}
    >
      {/* Bottom fill */}
      <div
        className="absolute bottom-0 left-0 right-0 transition-all duration-300 ease-out"
        style={{
          height: `${bottomPercent}%`,
          backgroundColor: orientation === 'w' ? '#ffffff' : '#403d39',
        }}
      />

      {/* Score text pinned to the winning side */}
      <span
        className={`absolute left-0 right-0 z-10 text-center text-[8px] sm:text-[9px] font-extrabold font-mono-chess leading-none px-0.5 ${
          whiteWinning
            ? orientation === 'w'
              ? 'bottom-1.5 text-[#312e2b]'
              : 'top-1.5 text-[#312e2b]'
            : orientation === 'w'
              ? 'top-1.5 text-[#f0efe9]'
              : 'bottom-1.5 text-[#f0efe9]'
        }`}
      >
        {compactLabel}
      </span>
    </div>
  )
}
