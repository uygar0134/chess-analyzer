import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js'
import type {
  EngineScore,
  MoveClassification,
  PositionAnalysis,
} from '../types/chess'
import {
  PIECE_VALUES,
  scoreToWinProbForColor,
} from '../utils/chessHelpers'

export interface ClassifyParams {
  move: Move
  fenBefore: string
  fenAfter: string
  evalBefore: PositionAnalysis
  evalAfter: PositionAnalysis
  isOpeningBook: boolean
  prevClassification?: MoveClassification
  isRecapture?: boolean
}

/**
 * Checks whether the played move leaves a friendly piece (N/B/R/Q)
 * genuinely sacrificed (opponent can win net material by capturing it,
 * yet our move remains objectively strong).
 */
export function detectGenuineSacrifice(
  move: Move,
  fenAfter: string,
  winProbBefore: number,
  winProbAfter: number,
  isMateLine = false
): boolean {
  if (winProbAfter < 44) return false
  // Allow checkmating / mate-forcing sacrifices even in already winning positions,
  // but skip trivial mop-up moves when already >96% winning without a mate sac.
  if (winProbBefore >= 96 && !isMateLine) return false

  try {
    const afterBoard = new Chess(fenAfter)
    if (afterBoard.isCheckmate() || afterBoard.isDraw()) return false

    const capturedVal = move.captured ? PIECE_VALUES[move.captured] : 0
    const opponentCaptures = afterBoard
      .moves({ verbose: true })
      .filter((m) => m.captured)

    for (const oppCap of opponentCaptures) {
      if (!oppCap.captured) continue
      const targetVal = PIECE_VALUES[oppCap.captured]
      // Only consider sacrificing minor piece or higher
      if (targetVal < 3) continue
      // Not a sacrifice if we already captured equal or greater material unless it's another hanging piece
      if (capturedVal >= targetVal && oppCap.to === move.to) continue

      // Simulate opponent's capture and see if we can recapture with equal/lower value
      const sim = new Chess(fenAfter)
      sim.move(oppCap)
      const recaptures = sim
        .moves({ verbose: true })
        .filter((m) => m.to === oppCap.to && m.captured)

      const attackerVal = PIECE_VALUES[oppCap.piece]
      if (recaptures.length === 0) {
        // Piece is completely undefended!
        if (targetVal - capturedVal >= 1.9) return true
      } else if (isMateLine && targetVal >= 5 && oppCap.to === move.to) {
        // Direct sacrifice of Rook/Queen on the destination square forcing mate (e.g. Qb8+ Nxb8 Rd8#)
        if (targetVal - capturedVal >= 4) return true
      } else if (attackerVal + 1.2 < targetVal) {
        // Opponent wins material by capturing our higher-value piece with a lower-value piece
        // (e.g. Nxh5 gxh5 Qxh5, Bxh6 gxh6 Qxh6, Qxe6+ fxe6)
        const netLoss = targetVal - attackerVal
        if (netLoss - capturedVal >= 0.9) return true
      }
    }
  } catch {
    return false
  }

  return false
}

export function classifyMove(params: ClassifyParams): {
  classification: MoveClassification
  winProbBefore: number
  winProbAfter: number
  winLoss: number
} {
  const {
    move,
    fenAfter,
    evalBefore,
    evalAfter,
    isOpeningBook,
    prevClassification,
    isRecapture = false,
  } = params

  const color = move.color
  const bestMoveUci = evalBefore.bestMoveUci
  const playedUci = `${move.from}${move.to}${move.promotion ?? ''}`

  // Pre-move win probability comes from best line before move (or evalBefore.score)
  const scoreBefore: EngineScore = evalBefore.lines[0]?.score ?? evalBefore.score
  const scoreAfter: EngineScore = evalAfter.score

  const winProbBefore = scoreToWinProbForColor(scoreBefore, color)
  const winProbAfter = scoreToWinProbForColor(scoreAfter, color)
  const winLoss = Math.max(0, winProbBefore - winProbAfter)

  const afterBoard = new Chess(fenAfter)
  if (afterBoard.isCheckmate()) {
    const isSac = detectGenuineSacrifice(move, fenAfter, winProbBefore, 100)
    return {
      classification: isSac ? 'brilliant' : 'best',
      winProbBefore,
      winProbAfter: 100,
      winLoss: 0,
    }
  }

  // Opening book (Kitap): covers classical lines and sound/sharp gambits
  // (Philidor, King's Gambit 2.f4, Fried Liver, Stafford, Traxler 4...Bc5 ~13.0%)
  // while still rejecting outright blunders/traps (Halloween 16.5%, Fool's Mate 44%).
  if (isOpeningBook && winLoss <= 14.0) {
    return {
      classification: 'book',
      winProbBefore,
      winProbAfter,
      winLoss,
    }
  }

  // Brilliant (!!): genuine piece sacrifice that stays best/near-best
  const isMateAfter =
    scoreAfter.type === 'mate' &&
    ((color === 'w' && scoreAfter.value > 0) ||
      (color === 'b' && scoreAfter.value < 0))
  if (
    (playedUci === bestMoveUci || winLoss <= 3.0) &&
    detectGenuineSacrifice(move, fenAfter, winProbBefore, winProbAfter, isMateAfter)
  ) {
    return {
      classification: 'brilliant',
      winProbBefore,
      winProbAfter,
      winLoss,
    }
  }

  // Check gap between 1st and 2nd best engine move for Great (!) (skip obvious recaptures)
  const line1 = evalBefore.lines[0]
  const line2 = evalBefore.lines[1]
  const isEngineTop = playedUci === bestMoveUci || winLoss <= 0.7

  if (isEngineTop && !isRecapture && line1 && line2) {
    const wp1 = scoreToWinProbForColor(line1.score, color)
    const wp2 = scoreToWinProbForColor(line2.score, color)
    const secondGap = wp1 - wp2
    if (secondGap >= 14 && wp1 >= 38 && wp2 <= 65) {
      return {
        classification: 'great',
        winProbBefore,
        winProbAfter,
        winLoss,
      }
    }
  }

  if (playedUci === bestMoveUci || winLoss <= 0.6) {
    return {
      classification: 'best',
      winProbBefore,
      winProbAfter,
      winLoss,
    }
  }

  // Miss (✕): opponent blundered or left a huge winning opportunity, and we failed to punish
  const missedBigChance =
    (prevClassification === 'blunder' || prevClassification === 'mistake') &&
    winProbBefore >= 68 &&
    winLoss >= 12 &&
    winProbAfter >= 40
  const missedMate =
    scoreBefore.type === 'mate' &&
    ((color === 'w' && scoreBefore.value > 0) ||
      (color === 'b' && scoreBefore.value < 0)) &&
    scoreAfter.type !== 'mate' &&
    winLoss >= 9

  if (missedBigChance || missedMate) {
    return {
      classification: 'miss',
      winProbBefore,
      winProbAfter,
      winLoss,
    }
  }

  if (winLoss <= 2.2) {
    return { classification: 'excellent', winProbBefore, winProbAfter, winLoss }
  }
  if (winLoss <= 5.5) {
    return { classification: 'good', winProbBefore, winProbAfter, winLoss }
  }
  if (winLoss <= 11.5) {
    return { classification: 'inaccuracy', winProbBefore, winProbAfter, winLoss }
  }
  if (winLoss <= 22) {
    return { classification: 'mistake', winProbBefore, winProbAfter, winLoss }
  }

  return { classification: 'blunder', winProbBefore, winProbAfter, winLoss }
}

/**
 * Helper used by coach to inspect hanging pieces on a square.
 */
export function isSquareUndefended(
  chess: Chess,
  square: Square,
  defenderColor: 'w' | 'b'
): boolean {
  const piece = chess.get(square)
  if (!piece || piece.color !== defenderColor) return false
  const attackerColor = defenderColor === 'w' ? 'b' : 'w'
  const isAttacked = chess.isAttacked(square, attackerColor)
  if (!isAttacked) return false
  const isDefended = chess.isAttacked(square, defenderColor)
  return !isDefended
}

export function getAttackedEnemyPieces(
  chess: Chess,
  fromSquare: Square,
  attackerColor: 'w' | 'b'
): Array<{ square: Square; piece: PieceSymbol }> {
  const enemyColor = attackerColor === 'w' ? 'b' : 'w'
  const moves = chess.moves({ square: fromSquare, verbose: true })
  const targets: Array<{ square: Square; piece: PieceSymbol }> = []
  for (const m of moves) {
    if (m.captured) {
      const target = chess.get(m.to)
      if (target && target.color === enemyColor && target.type !== 'p') {
        targets.push({ square: m.to, piece: target.type })
      }
    }
  }
  return targets
}
