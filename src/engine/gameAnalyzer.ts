import { Chess, type Move } from 'chess.js'
import {
  detectOpeningBySanHistory,
  isMoveInOpeningBook,
} from '../data/openings'
import type {
  AnalyzedMove,
  ClassificationCounts,
  GameMetadata,
  PositionAnalysis,
} from '../types/chess'
import {
  computeWazirGameAccuracy,
  extractPgnMetadata,
  moveAccuracyCp,
  sanitizePgnInput,
  scoreToCpEquivalent,
  scoreToWinProbForColor,
  uciLineToSan,
  uciToMoveObj,
} from '../utils/chessHelpers'
import { classifyMove } from './classifier'
import { generateTurkishCoach } from './coach'
import { stockfishService } from './stockfishService'

export interface ParsedPgnResult {
  initialFen: string
  moves: Move[]
  metadata: GameMetadata
}

export function parsePgnGame(rawPgn: string): ParsedPgnResult {
  const cleaned = sanitizePgnInput(rawPgn)
  if (!cleaned) {
    throw new Error('Lütfen geçerli bir PGN metni yapıştırın.')
  }

  const game = new Chess()
  try {
    game.loadPgn(cleaned, { strict: false })
  } catch {
    throw new Error(
      'PGN formatı çözümlenemedi. Hamlelerin standart satranç notasyonunda (ör. 1. e4 e5 2. Nf3) olduğundan emin olun.'
    )
  }

  const verboseMoves = game.history({ verbose: true })
  if (verboseMoves.length === 0) {
    throw new Error('PGN içinde analiz edilecek hiç hamle bulunamadı.')
  }

  // Reconstruct initial FEN (handles custom [FEN "..."] setups too)
  const headerMap = game.getHeaders()
  const initialFen =
    headerMap['FEN'] ||
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

  const metadata = extractPgnMetadata(cleaned)
  return { initialFen, moves: verboseMoves, metadata }
}

export function validateFenString(rawFen: string): string {
  const trimmed = rawFen.trim()
  if (!trimmed) {
    throw new Error('Lütfen bir FEN dizilimi girin.')
  }
  try {
    const chess = new Chess(trimmed)
    return chess.fen()
  } catch {
    throw new Error(
      'Geçersiz FEN dizilimi. Standart 6 bölümlü FEN formatını kontrol edin.'
    )
  }
}

export function detectInputType(text: string): 'fen' | 'pgn' {
  const trimmed = text.trim()
  const firstLine = trimmed.split('\n')[0]?.trim() || ''
  // Quick FEN heuristic: 8 slash-separated rank parts followed by w/b
  if (
    /^([pnbrqkPNBRQK1-8]+\/){7}[pnbrqkPNBRQK1-8]+\s+[wb]\s+/.test(firstLine) &&
    !trimmed.includes('[Event') &&
    !trimmed.includes('1.')
  ) {
    return 'fen'
  }
  return 'pgn'
}

export interface AnalyzeGameCallbacks {
  onProgress: (completedPlies: number, totalPlies: number) => void
  onMoveAnalyzed: (move: AnalyzedMove, allSoFar: AnalyzedMove[]) => void
}

export async function analyzeFullGame(
  parsed: ParsedPgnResult,
  depth: number,
  callbacks: AnalyzeGameCallbacks,
  signal: { aborted: boolean }
): Promise<{
  moves: AnalyzedMove[]
  detectedOpening?: string
  whiteAccuracy: number
  blackAccuracy: number
}> {
  await stockfishService.newGame()

  const movetimeCap = depth <= 12 ? 1000 : depth <= 15 ? 2600 : undefined

  const totalPlies = parsed.moves.length
  const analyzed: AnalyzedMove[] = []
  const sanHistory: string[] = []
  const whiteCps: number[] = []
  const moveAccs: number[] = []
  let lastKnownOpening: string | undefined
  let stillInBook =
    parsed.initialFen ===
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

  const board = new Chess(parsed.initialFen)
  const firstMover = board.turn()
  let evalBefore: PositionAnalysis = await stockfishService.analyzePosition(
    board.fen(),
    depth,
    2,
    undefined,
    movetimeCap
  )
  whiteCps.push(scoreToCpEquivalent(evalBefore.score))

  if (signal.aborted) {
    throw new Error('ABORTED')
  }

  callbacks.onProgress(0, totalPlies)

  for (let i = 0; i < totalPlies; i++) {
    if (signal.aborted) throw new Error('ABORTED')

    const m = parsed.moves[i]
    const fenBefore = board.fen()
    const applied = board.move({
      from: m.from,
      to: m.to,
      promotion: m.promotion,
    })
    if (!applied) {
      throw new Error(`Hamle uygulanamadı: ${m.san}`)
    }

    const fenAfter = board.fen()
    sanHistory.push(applied.san)

    let evalAfter = await stockfishService.analyzePosition(
      fenAfter,
      depth,
      2,
      undefined,
      movetimeCap
    )
    if (signal.aborted) throw new Error('ABORTED')

    // 1-ply horizon sanity check: if a move shows a sharp eval drop
    // (e.g. shallow pruning missing a quiet mate follow-up like 15. Bxd7+ -> 16. Qb8+!),
    // verify the opponent's best reply 1 ply deeper.
    const preWin = scoreToWinProbForColor(
      evalBefore.lines[0]?.score ?? evalBefore.score,
      applied.color
    )
    const postWin = scoreToWinProbForColor(evalAfter.score, applied.color)
    if (preWin - postWin >= 8 && evalAfter.bestMoveUci) {
      const parsedReply = uciToMoveObj(evalAfter.bestMoveUci)
      if (parsedReply) {
        const replyBoard = new Chess(fenAfter)
        const replyMove = replyBoard.move(parsedReply)
        if (replyMove) {
          const deeper = await stockfishService.analyzePosition(
            replyBoard.fen(),
            Math.min(12, depth),
            1,
            undefined,
            380
          )
          if (signal.aborted) throw new Error('ABORTED')
          const deeperWin = scoreToWinProbForColor(deeper.score, applied.color)
          const findsMateForUs =
            deeper.score.type === 'mate' &&
            ((applied.color === 'w' && deeper.score.value > 0) ||
              (applied.color === 'b' && deeper.score.value < 0))
          if (findsMateForUs || deeperWin - postWin >= 15) {
            evalAfter = {
              ...evalAfter,
              score: deeper.score,
              lines:
                evalAfter.lines.length > 0
                  ? [
                      { ...evalAfter.lines[0], score: deeper.score },
                      ...evalAfter.lines.slice(1),
                    ]
                  : evalAfter.lines,
            }
          }
        }
      }
    }

    const openingMatch =
      i < 40 ? detectOpeningBySanHistory(sanHistory, fenAfter) : null
    if (openingMatch) {
      lastKnownOpening = `${openingMatch.eco} — ${openingMatch.name}`
    }

    const inBookHere = stillInBook && isMoveInOpeningBook(sanHistory, fenAfter)
    if (!inBookHere) {
      stillInBook = false
    }

    const prevMove = parsed.moves[i - 1]
    const isRecapture = Boolean(
      prevMove?.captured && applied.captured && prevMove.to === applied.to
    )
    const prevClassification = analyzed[i - 1]?.classification
    const clsResult = classifyMove({
      move: applied,
      fenBefore,
      fenAfter,
      evalBefore,
      evalAfter,
      isOpeningBook: inBookHere,
      prevClassification,
      isRecapture,
    })
    if (clsResult.classification !== 'book') {
      stillInBook = false
    }

    const bestLineUci = evalBefore.lines[0]?.pv ?? (evalBefore.bestMoveUci ? [evalBefore.bestMoveUci] : [])
    const bestLineSan =
      evalBefore.lines[0]?.pvSan ??
      uciLineToSan(fenBefore, bestLineUci, 6)

    const coach = generateTurkishCoach({
      move: applied,
      fenBefore,
      fenAfter,
      classification: clsResult.classification,
      evalBefore,
      evalAfter,
      openingName: openingMatch?.name,
      bestLineSan,
    })

    const moveNumber = Math.floor(i / 2) + 1
    const cpBeforeMover =
      applied.color === 'w'
        ? scoreToCpEquivalent(evalBefore.score)
        : -scoreToCpEquivalent(evalBefore.score)
    const cpAfterMover =
      applied.color === 'w'
        ? scoreToCpEquivalent(evalAfter.score)
        : -scoreToCpEquivalent(evalAfter.score)
    const moveAcc = moveAccuracyCp(cpBeforeMover, cpAfterMover)
    whiteCps.push(scoreToCpEquivalent(evalAfter.score))
    moveAccs.push(moveAcc)

    const item: AnalyzedMove = {
      ply: i + 1,
      moveNumber,
      color: applied.color,
      san: applied.san,
      uci: `${applied.from}${applied.to}${applied.promotion ?? ''}`,
      from: applied.from,
      to: applied.to,
      piece: applied.piece,
      captured: applied.captured,
      promotion: applied.promotion,
      flags: applied.flags,
      fenBefore,
      fenAfter,
      classification: clsResult.classification,
      evalBefore: evalBefore.score,
      evalAfter: evalAfter.score,
      winProbBefore: clsResult.winProbBefore,
      winProbAfter: clsResult.winProbAfter,
      winLoss: clsResult.winLoss,
      accuracy: moveAcc,
      bestMoveUci: evalBefore.bestMoveUci,
      bestMoveSan: evalBefore.bestMoveSan,
      bestLineSan,
      bestLineUci,
      topLines: evalBefore.lines,
      openingName: openingMatch
        ? `${openingMatch.eco} — ${openingMatch.name}`
        : undefined,
      headline: coach.headline,
      explanation: coach.explanation,
      bestMoveReason: coach.bestMoveReason,
      tacticalTags: coach.tacticalTags,
    }

    analyzed.push(item)
    callbacks.onProgress(i + 1, totalPlies)
    callbacks.onMoveAnalyzed(item, [...analyzed])

    // Reuse evalAfter as evalBefore for next ply!
    evalBefore = evalAfter
  }

  const { white, black } = computeWazirGameAccuracy(
    whiteCps,
    moveAccs,
    firstMover
  )

  return {
    moves: analyzed,
    detectedOpening: lastKnownOpening,
    whiteAccuracy: white,
    blackAccuracy: black,
  }
}

export function createEmptyCounts(): ClassificationCounts {
  return {
    brilliant: 0,
    great: 0,
    best: 0,
    excellent: 0,
    good: 0,
    book: 0,
    inaccuracy: 0,
    mistake: 0,
    blunder: 0,
    miss: 0,
  }
}

export function countClassifications(
  moves: AnalyzedMove[],
  color: 'w' | 'b'
): ClassificationCounts {
  const counts = createEmptyCounts()
  for (const m of moves) {
    if (m.color === color) {
      counts[m.classification]++
    }
  }
  return counts
}
