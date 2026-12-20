import { useEffect, useRef } from 'react'
import type { AnalyzedMove } from '../types/chess'
import { CLASSIFICATION_META } from '../utils/chessHelpers'
import { ClassificationBadge } from './ClassificationBadge'

interface MoveListProps {
  moves: AnalyzedMove[]
  currentPly: number
  onSelectPly: (ply: number) => void
}

export function MoveList({ moves, currentPly, onSelectPly }: MoveListProps) {
  const listRef = useRef<HTMLDivElement | null>(null)
  const activeRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    const container = listRef.current
    const el = activeRef.current
    if (!container || !el) return

    // Scroll ONLY inside the move list box — never scroll the outer page/window on mobile!
    const containerRect = container.getBoundingClientRect()
    const elRect = el.getBoundingClientRect()
    const relTop = elRect.top - containerRect.top + container.scrollTop
    const relBottom = relTop + el.offsetHeight

    if (relTop < container.scrollTop) {
      container.scrollTo({ top: Math.max(0, relTop - 6), behavior: 'smooth' })
    } else if (relBottom > container.scrollTop + container.clientHeight) {
      container.scrollTo({
        top: relBottom - container.clientHeight + 6,
        behavior: 'smooth',
      })
    }
  }, [currentPly])

  if (moves.length === 0) {
    return (
      <div className="rounded-xl bg-[#21201d] border border-white/8 p-4 text-center text-xs text-neutral-500">
        Henüz analiz edilmiş hamle yok.
      </div>
    )
  }

  const rows: Array<{
    moveNumber: number
    white?: AnalyzedMove
    black?: AnalyzedMove
  }> = []

  for (const m of moves) {
    if (m.color === 'w') {
      rows.push({ moveNumber: m.moveNumber, white: m })
    } else {
      const last = rows[rows.length - 1]
      if (last && !last.black && last.moveNumber === m.moveNumber) {
        last.black = m
      } else {
        rows.push({ moveNumber: m.moveNumber, black: m })
      }
    }
  }

  const renderMoveBtn = (m: AnalyzedMove | undefined) => {
    if (!m) return <div />
    const isActive = currentPly === m.ply
    const meta = CLASSIFICATION_META[m.classification]
    const showBadge = m.classification !== 'good' && m.classification !== 'excellent'

    return (
      <button
        key={m.ply}
        ref={isActive ? activeRef : undefined}
        type="button"
        onClick={() => onSelectPly(m.ply)}
        className={`flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-md text-xs font-mono-chess transition-colors cursor-pointer ${
          isActive
            ? 'bg-[#81b64c]/25 text-white ring-1 ring-[#81b64c]/60 font-bold'
            : 'text-neutral-200 hover:bg-white/8'
        }`}
      >
        <span className="truncate">{m.san}</span>
        {showBadge ? (
          <ClassificationBadge classification={m.classification} size="xs" />
        ) : (
          <span
            style={{ color: meta.color }}
            title={meta.label}
            className="text-[10px] font-bold shrink-0 opacity-85"
          >
            {meta.symbol}
          </span>
        )}
      </button>
    )
  }

  return (
    <div className="rounded-xl bg-[#21201d] border border-white/10 overflow-hidden">
      <div ref={listRef} className="max-h-[260px] overflow-y-auto p-1.5 space-y-0.5">
        {rows.map((row) => (
          <div
            key={`${row.moveNumber}-${row.white?.ply ?? 'b'}-${row.black?.ply ?? ''}`}
            className="grid grid-cols-[34px_1fr_1fr] items-center gap-1"
          >
            <span className="text-[11px] font-mono-chess text-neutral-500 text-right pr-1.5 select-none">
              {row.moveNumber}.
            </span>
            {renderMoveBtn(row.white)}
            {renderMoveBtn(row.black)}
          </div>
        ))}
      </div>
    </div>
  )
}
