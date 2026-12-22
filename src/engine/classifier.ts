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
import {
  type ClassificationRules,
  DEFAULT_CLASSIFICATION_RULES,
} from './classifierConfig'

export interface ClassifyParams {
  move: Move
  fenBefore: string
  fenAfter: string
  evalBefore: PositionAnalysis
  evalAfter: PositionAnalysis
  isOpeningBook: boolean
  prevClassification?: MoveClassification
  isRecapture?: boolean
  rules?: ClassificationRules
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
  classificationReason: string
} {
  const {
    move,
    fenAfter,
    evalBefore,
    evalAfter,
    isOpeningBook,
    prevClassification,
    isRecapture = false,
    rules = DEFAULT_CLASSIFICATION_RULES,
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

  const line1 = evalBefore.lines[0]
  const line2 = evalBefore.lines[1]
  const wp1 = line1 ? scoreToWinProbForColor(line1.score, color) : winProbBefore
  const wp2 = line2 ? scoreToWinProbForColor(line2.score, color) : winProbBefore
  const secondGap = line1 && line2 ? Math.max(0, wp1 - wp2) : 0

  const afterBoard = new Chess(fenAfter)
  if (afterBoard.isCheckmate()) {
    const isSac = detectGenuineSacrifice(move, fenAfter, winProbBefore, 100)
    return {
      classification: isSac ? 'brilliant' : 'best',
      winProbBefore,
      winProbAfter: 100,
      winLoss: 0,
      classificationReason: isSac
        ? 'Taş fedasıyla şah mat edildi'
        : 'Şah mat hamlesi',
    }
  }

  // Opening book (Kitap): covers classical lines and sound/sharp gambits inside ECO
  if (isOpeningBook && winLoss <= rules.bookMaxLoss) {
    return {
      classification: 'book',
      winProbBefore,
      winProbAfter,
      winLoss,
      classificationReason: `ECO açılış teorisi içinde (kayıp %${winLoss.toFixed(1)})`,
    }
  }

  // Brilliant (!!): genuine piece sacrifice that stays best/near-best (ELO-independent)
  const isMateAfter =
    scoreAfter.type === 'mate' &&
    ((color === 'w' && scoreAfter.value > 0) ||
      (color === 'b' && scoreAfter.value < 0))
  if (
    (playedUci === bestMoveUci || winLoss <= rules.brilliantMaxLoss) &&
    detectGenuineSacrifice(move, fenAfter, winProbBefore, winProbAfter, isMateAfter)
  ) {
    return {
      classification: 'brilliant',
      winProbBefore,
      winProbAfter,
      winLoss,
      classificationReason: `Gerçek taş fedası • Konum korunuyor (kayıp %${winLoss.toFixed(1)})`,
    }
  }

  // Great (!): clear gap between 1st and 2nd engine choice (skip routine recaptures)
  const isEngineTop = playedUci === bestMoveUci || winLoss <= Math.max(0.7, rules.bestMaxLoss)
  if (
    isEngineTop &&
    !isRecapture &&
    line1 &&
    line2 &&
    secondGap >= rules.greatMinSecondGap &&
    wp1 >= 38 &&
    wp2 <= 65
  ) {
    return {
      classification: 'great',
      winProbBefore,
      winProbAfter,
      winLoss,
      classificationReason: `Tek güçlü yol • 2. seçenekten +%${secondGap.toFixed(1)} daha iyi`,
    }
  }

  if (playedUci === bestMoveUci || winLoss <= rules.bestMaxLoss) {
    return {
      classification: 'best',
      winProbBefore,
      winProbAfter,
      winLoss,
      classificationReason:
        playedUci === bestMoveUci
          ? 'Motorun 1. önerisi (%0.0 kayıp)'
          : `En iyiye eşdeğer (%${winLoss.toFixed(1)} kayıp ≤ %${rules.bestMaxLoss})`,
    }
  }

  // Miss (✕): missed forced mate, failed punishment of opponent error, or missed decisive tactical shot
  const hadForcedMate =
    scoreBefore.type === 'mate' &&
    ((color === 'w' && scoreBefore.value > 0) ||
      (color === 'b' && scoreBefore.value < 0))
  const missedMate = hadForcedMate && !isMateAfter && winLoss >= 6.0

  const opponentErrored =
    prevClassification === 'blunder' ||
    prevClassification === 'mistake' ||
    prevClassification === 'miss' ||
    prevClassification === 'inaccuracy'

  const missedPunishment =
    opponentErrored &&
    playedUci !== bestMoveUci &&
    winProbBefore >= 58 &&
    winLoss >= rules.missMinLoss &&
    winProbAfter >= 38

  const missedDecisiveShot =
    !opponentErrored &&
    playedUci !== bestMoveUci &&
    winProbBefore >= 68 &&
    secondGap >= Math.max(10, rules.greatMinSecondGap - 2) &&
    winLoss >= rules.missMinLoss + 1.5 &&
    winProbAfter >= 42

  if (missedMate || missedPunishment || missedDecisiveShot) {
    return {
      classification: 'miss',
      winProbBefore,
      winProbAfter,
      winLoss,
      classificationReason: missedMate
        ? `Zorunlu mat devamı kaçırıldı (-%${winLoss.toFixed(1)} kayıp)`
        : opponentErrored
          ? `Rakip hatasını cezalandıran hamle kaçırıldı (-%${winLoss.toFixed(1)})`
          : `Belirleyici taktik fırsat kaçırıldı (-%${winLoss.toFixed(1)})`,
    }
  }

  if (winLoss <= rules.excellentMaxLoss) {
    return {
      classification: 'excellent',
      winProbBefore,
      winProbAfter,
      winLoss,
      classificationReason: `Kazanma şansı kaybı %${winLoss.toFixed(1)} (≤ %${rules.excellentMaxLoss})`,
    }
  }
  if (winLoss <= rules.goodMaxLoss) {
    return {
      classification: 'good',
      winProbBefore,
      winProbAfter,
      winLoss,
      classificationReason: `Kazanma şansı kaybı %${winLoss.toFixed(1)} (≤ %${rules.goodMaxLoss})`,
    }
  }
  if (winLoss <= rules.inaccuracyMaxLoss) {
    return {
      classification: 'inaccuracy',
      winProbBefore,
      winProbAfter,
      winLoss,
      classificationReason: `Kazanma şansı -%${winLoss.toFixed(1)} düştü (kusur eşiği ≤ %${rules.inaccuracyMaxLoss})`,
    }
  }
  if (winLoss <= rules.mistakeMaxLoss) {
    return {
      classification: 'mistake',
      winProbBefore,
      winProbAfter,
      winLoss,
      classificationReason: `Kazanma şansı -%${winLoss.toFixed(1)} düştü (hata aralığı)`,
    }
  }

  return {
    classification: 'blunder',
    winProbBefore,
    winProbAfter,
    winLoss,
    classificationReason: `Kazanma şansı -%${winLoss.toFixed(1)} çöktü (> %${rules.mistakeMaxLoss})`,
  }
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
