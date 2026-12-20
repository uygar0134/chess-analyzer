import type { EngineScore } from '../types/chess'
import { formatScore, scoreToBarPercent } from '../utils/chessHelpers'

interface EvalBarProps {
  score: EngineScore
  orientation: 'w' | 'b'
}

export function EvalBar({ score, orientation }: EvalBarProps) {
  const whitePercent = scoreToBarPercent(score)
  const label = formatScore(score)
  const whiteWinning =
    score.type === 'mate' ? score.value > 0 : score.value >= 0

  // When orientation is 'w', White bar grows from bottom to top.
  // When flipped ('b'), Black bar sits at bottom and White sits at top.
  const bottomPercent = orientation === 'w' ? whitePercent : 100 - whitePercent

  return (
    <div
      className="relative w-7 sm:w-8 self-stretch rounded-md overflow-hidden border border-white/10 shadow-inner shrink-0 select-none"
      style={{
        backgroundColor: orientation === 'w' ? '#252421' : '#ecebe7',
      }}
      title={`Konum Değerlendirmesi: ${label}`}
    >
      {/* Bottom fill */}
      <div
        className="absolute bottom-0 left-0 right-0 transition-all duration-300 ease-out"
        style={{
          height: `${bottomPercent}%`,
          backgroundColor: orientation === 'w' ? '#ecebe7' : '#252421',
        }}
      />

      {/* Score text pinned to the winning side */}
      <span
        className={`absolute left-0 right-0 z-10 text-center text-[10px] font-extrabold font-mono-chess leading-none px-0.5 ${
          whiteWinning
            ? orientation === 'w'
              ? 'bottom-1.5 text-[#1b1a18]'
              : 'top-1.5 text-[#1b1a18]'
            : orientation === 'w'
              ? 'top-1.5 text-[#ecebe7]'
              : 'bottom-1.5 text-[#ecebe7]'
        }`}
      >
        {label.replace('+', '')}
      </span>
    </div>
  )
}
