import { Chess, type PieceSymbol, type Square } from 'chess.js'
import { useMemo, useState } from 'react'
import type { MoveClassification } from '../types/chess'
import { CLASSIFICATION_META } from '../utils/chessHelpers'
import { ChessPiece } from './ChessPiece'

export type BoardTheme = 'green' | 'wood' | 'slate'

const BOARD_THEMES: Record<
  BoardTheme,
  { light: string; dark: string; coordLight: string; coordDark: string }
> = {
  green: {
    light: '#eeeed2',
    dark: '#769656',
    coordLight: '#769656',
    coordDark: '#eeeed2',
  },
  wood: {
    light: '#f0d9b5',
    dark: '#b58863',
    coordLight: '#b58863',
    coordDark: '#f0d9b5',
  },
  slate: {
    light: '#dee3e6',
    dark: '#728597',
    coordLight: '#728597',
    coordDark: '#dee3e6',
  },
}

export interface BoardArrow {
  from: string
  to: string
  color: string
  opacity?: number
}

interface ChessBoardProps {
  fen: string
  orientation: 'w' | 'b'
  theme: BoardTheme
  lastMove?: { from: string; to: string } | null
  moveBadge?: { square: string; classification: MoveClassification } | null
  arrows?: BoardArrow[]
  interactive?: boolean
  onUserMove?: (from: Square, to: Square, promotion?: PieceSymbol) => void
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1']

function squareToCoords(sq: string, orientation: 'w' | 'b'): { x: number; y: number } {
  const fileIdx = FILES.indexOf(sq[0])
  const rankIdx = RANKS.indexOf(sq[1])
  const col = orientation === 'w' ? fileIdx : 7 - fileIdx
  const row = orientation === 'w' ? rankIdx : 7 - rankIdx
  return { x: col * 100 + 50, y: row * 100 + 50 }
}

export function ChessBoard({
  fen,
  orientation,
  theme,
  lastMove,
  moveBadge,
  arrows = [],
  interactive = true,
  onUserMove,
}: ChessBoardProps) {
  const [selectedSq, setSelectedSq] = useState<Square | null>(null)
  const [dragFrom, setDragFrom] = useState<Square | null>(null)
  const [pendingPromo, setPendingPromo] = useState<{
    from: Square
    to: Square
    color: 'w' | 'b'
  } | null>(null)

  const chess = useMemo(() => {
    try {
      return new Chess(fen)
    } catch {
      return new Chess()
    }
  }, [fen])

  const boardMatrix = useMemo(() => chess.board(), [chess])

  const checkedKingSq = useMemo(() => {
    if (!chess.inCheck()) return null
    const turn = chess.turn()
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = boardMatrix[r][c]
        if (piece && piece.type === 'k' && piece.color === turn) {
          return piece.square
        }
      }
    }
    return null
  }, [boardMatrix, chess])

  const legalTargets = useMemo(() => {
    if (!selectedSq || !interactive) return new Map<Square, boolean>()
    const moves = chess.moves({ square: selectedSq, verbose: true })
    const map = new Map<Square, boolean>()
    for (const m of moves) {
      map.set(m.to, Boolean(m.captured))
    }
    return map
  }, [chess, selectedSq, interactive])

  const colors = BOARD_THEMES[theme]
  const displayRanks = orientation === 'w' ? RANKS : [...RANKS].reverse()
  const displayFiles = orientation === 'w' ? FILES : [...FILES].reverse()

  const tryMove = (from: Square, to: Square) => {
    if (!interactive || !onUserMove) return
    const moves = chess.moves({ square: from, verbose: true })
    const match = moves.filter((m) => m.to === to)
    if (match.length === 0) return

    if (match.some((m) => m.promotion)) {
      setPendingPromo({ from, to, color: chess.turn() })
      setSelectedSq(null)
      return
    }
    setSelectedSq(null)
    onUserMove(from, to)
  }

  const handleSquareClick = (sq: Square) => {
    if (!interactive) return

    if (selectedSq && legalTargets.has(sq)) {
      tryMove(selectedSq, sq)
      return
    }

    const piece = chess.get(sq)
    if (piece && piece.color === chess.turn()) {
      setSelectedSq((prev) => (prev === sq ? null : sq))
    } else {
      setSelectedSq(null)
    }
  }

  return (
    <div className="relative aspect-square w-full select-none rounded-lg overflow-hidden shadow-[0_14px_38px_rgba(0,0,0,0.55)] ring-1 ring-white/10">
      <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
        {displayRanks.map((rank, rVisIdx) =>
          displayFiles.map((file, cVisIdx) => {
            const sq = `${file}${rank}` as Square
            const origFileIdx = FILES.indexOf(file)
            const origRankIdx = RANKS.indexOf(rank)
            const isLight = (origFileIdx + origRankIdx) % 2 === 0
            const piece = boardMatrix[origRankIdx]?.[origFileIdx]

            const isLastFrom = lastMove?.from === sq
            const isLastTo = lastMove?.to === sq
            const isSelected = selectedSq === sq
            const isChecked = checkedKingSq === sq
            const isLegalTarget = legalTargets.has(sq)
            const isCaptureTarget = legalTargets.get(sq) === true

            const showRankLabel = cVisIdx === 0
            const showFileLabel = rVisIdx === 7

            const badgeMeta =
              moveBadge && moveBadge.square === sq
                ? CLASSIFICATION_META[moveBadge.classification]
                : null

            return (
              <div
                key={sq}
                onClick={() => handleSquareClick(sq)}
                onDragOver={(e) => {
                  if (interactive && dragFrom) e.preventDefault()
                }}
                onDrop={(e) => {
                  e.preventDefault()
                  if (interactive && dragFrom && dragFrom !== sq) {
                    tryMove(dragFrom, sq)
                  }
                  setDragFrom(null)
                }}
                style={{
                  backgroundColor: isLight ? colors.light : colors.dark,
                }}
                className={`relative flex items-center justify-center ${
                  interactive ? 'cursor-pointer' : ''
                }`}
              >
                {/* Last Move or Selected Tint */}
                {(isLastFrom || isLastTo || isSelected) && (
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      backgroundColor: isSelected
                        ? 'rgba(255, 213, 0, 0.45)'
                        : 'rgba(246, 246, 105, 0.44)',
                    }}
                  />
                )}

                {/* King in Check Glow */}
                {isChecked && (
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(235, 35, 35, 0.85) 0%, rgba(200, 20, 20, 0.4) 55%, transparent 75%)',
                    }}
                  />
                )}

                {/* Coordinates */}
                {showRankLabel && (
                  <span
                    style={{ color: isLight ? colors.coordLight : colors.coordDark }}
                    className="absolute top-0.5 left-1 text-[10px] sm:text-[11px] font-bold leading-none pointer-events-none"
                  >
                    {rank}
                  </span>
                )}
                {showFileLabel && (
                  <span
                    style={{ color: isLight ? colors.coordLight : colors.coordDark }}
                    className="absolute bottom-0.5 right-1 text-[10px] sm:text-[11px] font-bold leading-none pointer-events-none"
                  >
                    {file}
                  </span>
                )}

                {/* Piece */}
                {piece && (
                  <div
                    draggable={interactive && piece.color === chess.turn()}
                    onDragStart={() => {
                      if (!interactive || piece.color !== chess.turn()) return
                      setDragFrom(sq)
                      setSelectedSq(sq)
                    }}
                    onDragEnd={() => setDragFrom(null)}
                    className="relative z-10 w-[86%] h-[86%] transition-transform duration-100 hover:scale-[1.04]"
                  >
                    <ChessPiece type={piece.type} color={piece.color} />
                  </div>
                )}

                {/* Legal Move Indicators */}
                {isLegalTarget && !isCaptureTarget && (
                  <div className="relative z-20 w-[30%] h-[30%] rounded-full bg-black/22 pointer-events-none" />
                )}
                {isLegalTarget && isCaptureTarget && (
                  <div className="absolute inset-[6%] z-20 rounded-full border-[5px] border-black/22 pointer-events-none" />
                )}

                {/* Chess.com Classification Badge */}
                {badgeMeta && (
                  <div
                    title={`${badgeMeta.label} (${badgeMeta.symbol})`}
                    style={{ backgroundColor: badgeMeta.color }}
                    className="absolute -top-0.5 -right-0.5 z-30 min-w-[20px] h-[20px] sm:min-w-[24px] sm:h-[24px] px-1 rounded-full flex items-center justify-center text-[10px] sm:text-[11px] font-extrabold text-white shadow-[0_2px_6px_rgba(0,0,0,0.65)] ring-2 ring-[#1b1a18] pointer-events-none"
                  >
                    {badgeMeta.symbol}
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>

      {/* SVG Arrows Overlay */}
      {arrows.length > 0 && (
        <svg
          viewBox="0 0 800 800"
          className="absolute inset-0 w-full h-full z-20 pointer-events-none"
        >
          <defs>
            {arrows.map((a, idx) => (
              <marker
                key={`head-${idx}`}
                id={`arrowhead-${idx}`}
                markerWidth="4.2"
                markerHeight="4.2"
                refX="2.3"
                refY="2.1"
                orient="auto"
              >
                <polygon
                  points="0 0, 4.2 2.1, 0 4.2"
                  fill={a.color}
                  fillOpacity={a.opacity ?? 0.88}
                />
              </marker>
            ))}
          </defs>
          {arrows.map((a, idx) => {
            const p1 = squareToCoords(a.from, orientation)
            const p2 = squareToCoords(a.to, orientation)
            const dx = p2.x - p1.x
            const dy = p2.y - p1.y
            const len = Math.hypot(dx, dy)
            if (len === 0) return null
            // Shorten start and end slightly so arrow doesn't cover the center excessively
            const startOffset = 18
            const endOffset = 24
            const x1 = p1.x + (dx / len) * startOffset
            const y1 = p1.y + (dy / len) * startOffset
            const x2 = p2.x - (dx / len) * endOffset
            const y2 = p2.y - (dy / len) * endOffset

            return (
              <line
                key={`arrow-${idx}`}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={a.color}
                strokeOpacity={a.opacity ?? 0.88}
                strokeWidth="15"
                strokeLinecap="round"
                markerEnd={`url(#arrowhead-${idx})`}
              />
            )
          })}
        </svg>
      )}

      {/* Pawn Promotion Picker */}
      {pendingPromo && onUserMove && (
        <div className="absolute inset-0 z-40 bg-black/60 backdrop-blur-[2px] flex items-center justify-center">
          <div className="bg-[#262522] border border-white/15 rounded-xl p-3 shadow-2xl">
            <p className="text-xs font-semibold text-neutral-300 mb-2 text-center">
              Terfi Taşını Seçin
            </p>
            <div className="flex gap-2">
              {(['q', 'r', 'b', 'n'] as PieceSymbol[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    onUserMove(pendingPromo.from, pendingPromo.to, p)
                    setPendingPromo(null)
                  }}
                  className="w-14 h-14 rounded-lg bg-[#33312d] hover:bg-[#44423c] p-1.5 transition-colors cursor-pointer"
                >
                  <ChessPiece type={p} color={pendingPromo.color} />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
