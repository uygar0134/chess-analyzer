import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { MoveClassification } from '../types/chess'
import { ChessPiece } from './ChessPiece'
import { ClassificationBadge } from './ClassificationBadge'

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
  lastMoveClassification?: MoveClassification | null
  moveBadge?: { square: string; classification: MoveClassification } | null
  arrows?: BoardArrow[]
  interactive?: boolean
  onUserMove?: (from: Square, to: Square, promotion?: PieceSymbol) => void
}

interface DragState {
  from: Square
  pieceType: PieceSymbol
  pieceColor: Color
  startX: number
  startY: number
  currX: number
  currY: number
  hasMoved: boolean
  squareSize: number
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

function clientPointToSquare(
  clientX: number,
  clientY: number,
  rect: DOMRect,
  orientation: 'w' | 'b'
): Square | null {
  const relX = clientX - rect.left
  const relY = clientY - rect.top
  if (relX < 0 || relY < 0 || relX >= rect.width || relY >= rect.height) {
    return null
  }
  const col = Math.floor((relX / rect.width) * 8)
  const row = Math.floor((relY / rect.height) * 8)
  if (col < 0 || col > 7 || row < 0 || row > 7) return null
  const file = orientation === 'w' ? FILES[col] : FILES[7 - col]
  const rank = orientation === 'w' ? RANKS[row] : RANKS[7 - row]
  return `${file}${rank}` as Square
}

export function ChessBoard({
  fen,
  orientation,
  theme,
  lastMove,
  lastMoveClassification,
  moveBadge,
  arrows = [],
  interactive = true,
  onUserMove,
}: ChessBoardProps) {
  const boardRef = useRef<HTMLDivElement | null>(null)
  const suppressClickUntilRef = useRef<number>(0)
  const [selectedSq, setSelectedSq] = useState<Square | null>(null)
  const [drag, setDrag] = useState<DragState | null>(null)
  const [hoverSq, setHoverSq] = useState<Square | null>(null)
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

  useEffect(() => {
    setSelectedSq(null)
    setDrag(null)
    setHoverSq(null)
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

  const activeSourceSq = drag?.hasMoved ? drag.from : selectedSq

  const legalTargets = useMemo(() => {
    if (!activeSourceSq || !interactive) return new Map<Square, boolean>()
    const moves = chess.moves({ square: activeSourceSq, verbose: true })
    const map = new Map<Square, boolean>()
    for (const m of moves) {
      map.set(m.to, Boolean(m.captured))
    }
    return map
  }, [chess, activeSourceSq, interactive])

  const tryMove = (from: Square, to: Square): boolean => {
    if (!interactive || !onUserMove) return false
    const moves = chess.moves({ square: from, verbose: true })
    const match = moves.filter((m) => m.to === to)
    if (match.length === 0) return false

    if (match.some((m) => m.promotion)) {
      setPendingPromo({ from, to, color: chess.turn() })
      setSelectedSq(null)
      return true
    }
    setSelectedSq(null)
    onUserMove(from, to)
    return true
  }

  const latestRef = useRef({
    drag,
    orientation,
    tryMove,
  })
  latestRef.current = { drag, orientation, tryMove }

  useEffect(() => {
    if (!drag) return

    const onPointerMove = (e: PointerEvent) => {
      const curr = latestRef.current.drag
      if (!curr) return
      // Require 14px movement before entering drag mode so normal clicks never turn into accidental drags
      const movedEnough =
        curr.hasMoved || Math.hypot(e.clientX - curr.startX, e.clientY - curr.startY) >= 14

      if (movedEnough && boardRef.current) {
        const rect = boardRef.current.getBoundingClientRect()
        setHoverSq(
          clientPointToSquare(
            e.clientX,
            e.clientY,
            rect,
            latestRef.current.orientation
          )
        )
      }

      if (movedEnough !== curr.hasMoved || movedEnough) {
        setDrag((prev) =>
          prev
            ? {
                ...prev,
                currX: e.clientX,
                currY: e.clientY,
                hasMoved: movedEnough,
              }
            : null
        )
      }
    }

    const onPointerUp = (e: PointerEvent) => {
      const { drag: curr, orientation: orient } = latestRef.current
      if (!curr) return

      setDrag(null)
      setHoverSq(null)

      if (curr.hasMoved) {
        suppressClickUntilRef.current = performance.now() + 140
        const rect = boardRef.current?.getBoundingClientRect()
        const targetSq = rect
          ? clientPointToSquare(e.clientX, e.clientY, rect, orient)
          : null
        if (targetSq && targetSq !== curr.from) {
          latestRef.current.tryMove(curr.from, targetSq)
        }
      }
    }

    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerUp)
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerUp)
    }
  }, [drag !== null])

  const colors = BOARD_THEMES[theme]
  const displayRanks = orientation === 'w' ? RANKS : [...RANKS].reverse()
  const displayFiles = orientation === 'w' ? FILES : [...FILES].reverse()

  const handleSquarePointerDown = (e: React.PointerEvent, sq: Square) => {
    if (!interactive) return
    if (e.pointerType === 'mouse' && e.button !== 0) return

    const piece = chess.get(sq)
    // Only track drag if pressing down on a piece of the side-to-move,
    // and NOT if another piece is already selected and sq is a legal target (wait: own piece isn't a legal target anyway)
    if (piece && piece.color === chess.turn()) {
      const rect = boardRef.current?.getBoundingClientRect()
      const squareSize = rect ? rect.width / 8 : 64
      setDrag({
        from: sq,
        pieceType: piece.type,
        pieceColor: piece.color,
        startX: e.clientX,
        startY: e.clientY,
        currX: e.clientX,
        currY: e.clientY,
        hasMoved: false,
        squareSize,
      })
    }
  }

  const handleSquareClick = (sq: Square) => {
    if (!interactive) return
    if (performance.now() < suppressClickUntilRef.current) return

    if (selectedSq && legalTargets.has(sq)) {
      tryMove(selectedSq, sq)
      return
    }

    if (selectedSq === sq) {
      setSelectedSq(null)
      return
    }

    const piece = chess.get(sq)
    if (piece && piece.color === chess.turn()) {
      setSelectedSq(sq)
    } else {
      setSelectedSq(null)
    }
  }

  return (
    <div
      ref={boardRef}
      className="relative aspect-square w-full select-none touch-none rounded-[4px] shadow-[0_12px_32px_rgba(0,0,0,0.5)]"
    >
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
            const isSelected = activeSourceSq === sq
            const isChecked = checkedKingSq === sq
            const isLegalTarget = legalTargets.has(sq)
            const isCaptureTarget = legalTargets.get(sq) === true
            const isHoveredLegal = drag?.hasMoved && hoverSq === sq && isLegalTarget
            const isHiddenDuringDrag = drag?.hasMoved && drag.from === sq

            const showRankLabel = cVisIdx === 0
            const showFileLabel = rVisIdx === 7
            const hasBadge = moveBadge && moveBadge.square === sq
            const cornerRadiusClass =
              rVisIdx === 0 && cVisIdx === 0
                ? 'rounded-tl-[4px]'
                : rVisIdx === 0 && cVisIdx === 7
                  ? 'rounded-tr-[4px]'
                  : rVisIdx === 7 && cVisIdx === 0
                    ? 'rounded-bl-[4px]'
                    : rVisIdx === 7 && cVisIdx === 7
                      ? 'rounded-br-[4px]'
                      : ''
            const badgePosClass =
              rVisIdx === 0 && cVisIdx === 7
                ? 'top-[3%] right-[3%]'
                : rVisIdx === 0
                  ? 'top-[3%] -right-[9%]'
                  : cVisIdx === 7
                    ? '-top-[9%] right-[3%]'
                    : '-top-[9%] -right-[9%]'

            return (
              <div
                key={sq}
                onPointerDown={(e) => handleSquarePointerDown(e, sq)}
                onClick={() => handleSquareClick(sq)}
                style={{
                  backgroundColor: isLight ? colors.light : colors.dark,
                }}
                className={`relative flex items-center justify-center ${cornerRadiusClass} ${
                  interactive ? 'cursor-pointer' : ''
                }`}
              >
                {/* Last Move or Selected Tint (Chess.com classification-tinted highlight!) */}
                {(isLastFrom || isLastTo || isSelected) && (
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      backgroundColor: isSelected
                        ? 'rgba(255, 213, 0, 0.5)'
                        : lastMoveClassification === 'brilliant'
                          ? 'rgba(27, 172, 166, 0.48)'
                          : lastMoveClassification === 'blunder'
                            ? 'rgba(202, 52, 49, 0.42)'
                            : 'rgba(246, 246, 105, 0.46)',
                    }}
                  />
                )}

                {/* Hover Target Highlight While Dragging */}
                {isHoveredLegal && (
                  <div className="absolute inset-0 border-[3px] border-white/75 pointer-events-none z-20" />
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

                {/* Piece — full Chess.com 94% square fill */}
                {piece && !isHiddenDuringDrag && (
                  <div className="relative z-10 w-[94%] h-[94%] pointer-events-none">
                    <ChessPiece type={piece.type} color={piece.color} />
                  </div>
                )}

                {/* Legal Move Indicators */}
                {isLegalTarget && !isCaptureTarget && (
                  <div className="relative z-20 w-[30%] h-[30%] rounded-full bg-black/24 pointer-events-none" />
                )}
                {isLegalTarget && isCaptureTarget && (
                  <div className="absolute inset-[6%] z-20 rounded-full border-[5px] border-black/24 pointer-events-none" />
                )}

                {/* Proportional Chess.com-sized Classification Badge (scales with board squares) */}
                {hasBadge && moveBadge && (
                  <div
                    className={`absolute ${badgePosClass} z-30 pointer-events-none flex items-center justify-center w-[32%] h-[32%] min-w-[22px] min-h-[22px]`}
                  >
                    <ClassificationBadge
                      classification={moveBadge.classification}
                      size="board"
                    />
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>

      {/* Floating Piece Follows Cursor Smoothly at 60fps */}
      {drag?.hasMoved && (
        <div
          className="fixed z-50 pointer-events-none"
          style={{
            width: `${drag.squareSize * 1.05}px`,
            height: `${drag.squareSize * 1.05}px`,
            left: 0,
            top: 0,
            transform: `translate3d(${drag.currX - (drag.squareSize * 1.05) / 2}px, ${
              drag.currY - (drag.squareSize * 1.05) / 2
            }px, 0)`,
          }}
        >
          <ChessPiece type={drag.pieceType} color={drag.pieceColor} />
        </div>
      )}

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
