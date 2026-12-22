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
  sanitizePgnInput,
  scoreToWinProbForColor,
  uciLineToSan,
  uciToMoveObj,
} from '../utils/chessHelpers'
import { classifyMove } from './classifier'
import {
  type ClassificationRules,
  computeCustomGameAccuracy,
  computeCustomMoveAccuracy,
  computeGamePerformanceRating,
  DEFAULT_CLASSIFICATION_RULES,
} from './classifierConfig'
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

  return { initialFen, moves: verboseMoves, metadata: extractMetadataFromPgn(cleaned) }
}

function extractMetadataFromPgn(pgn: string): GameMetadata {
  const getTag = (name: string) => {
    const match = pgn.match(new RegExp(`\\[${name}\\s+"([^"]*)"\\]`))
    return match?.[1] || undefined
  }
  return {
    white: getTag('White') || 'Beyaz',
    black: getTag('Black') || 'Siyah',
    whiteElo: getTag('WhiteElo'),
    blackElo: getTag('BlackElo'),
    event: getTag('Event'),
    date: getTag('Date'),
    result: getTag('Result'),
    opening: getTag('Opening') || getTag('ECO'),
  }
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

const STANDARD_START_FEN =
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

interface BuildAnalyzedItemInput {
  plyIndex: number
  move: Move
  fenBefore: string
  fenAfter: string
  evalBefore: PositionAnalysis
  evalAfter: PositionAnalysis
  isOpeningBook: boolean
  openingMatch: { eco: string; name: string } | null
  prevMove?: { captured?: string; to: string }
  prevClassification?: AnalyzedMove['classification']
  rules: ClassificationRules
}

function buildAnalyzedMoveItem(input: BuildAnalyzedItemInput): AnalyzedMove {
  const {
    plyIndex,
    move,
    fenBefore,
    fenAfter,
    evalBefore,
    evalAfter,
    isOpeningBook,
    openingMatch,
    prevMove,
    prevClassification,
    rules,
  } = input

  const isRecapture = Boolean(
    prevMove?.captured && move.captured && prevMove.to === move.to
  )
  const clsResult = classifyMove({
    move,
    fenBefore,
    fenAfter,
    evalBefore,
    evalAfter,
    isOpeningBook,
    prevClassification,
    isRecapture,
    rules,
  })

  const bestLineUci =
    evalBefore.lines[0]?.pv ??
    (evalBefore.bestMoveUci ? [evalBefore.bestMoveUci] : [])
  const bestLineSan =
    evalBefore.lines[0]?.pvSan ?? uciLineToSan(fenBefore, bestLineUci, 6)

  const coach = generateTurkishCoach({
    move,
    fenBefore,
    fenAfter,
    classification: clsResult.classification,
    evalBefore,
    evalAfter,
    openingName: openingMatch?.name,
    bestLineSan,
  })

  const moveAcc = computeCustomMoveAccuracy(clsResult.winLoss)

  return {
    ply: plyIndex + 1,
    moveNumber: Math.floor(plyIndex / 2) + 1,
    color: move.color,
    san: move.san,
    uci: `${move.from}${move.to}${move.promotion ?? ''}`,
    from: move.from,
    to: move.to,
    piece: move.piece,
    captured: move.captured,
    promotion: move.promotion,
    flags: move.flags,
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
    classificationReason: clsResult.classificationReason,
    tacticalTags: coach.tacticalTags,
  }
}

export async function analyzeFullGame(
  parsed: ParsedPgnResult,
  depth: number,
  callbacks: AnalyzeGameCallbacks,
  signal: { aborted: boolean },
  rules: ClassificationRules = DEFAULT_CLASSIFICATION_RULES
): Promise<{
  moves: AnalyzedMove[]
  detectedOpening?: string
  whiteAccuracy: number
  blackAccuracy: number
  whiteRating: number
  blackRating: number
}> {
  await stockfishService.newGame()

  const movetimeCap = depth <= 12 ? 1000 : depth <= 15 ? 2600 : undefined

  const totalPlies = parsed.moves.length
  const analyzed: AnalyzedMove[] = []
  const sanHistory: string[] = []
  let lastKnownOpening: string | undefined
  let stillInBook = parsed.initialFen === STANDARD_START_FEN

  const board = new Chess(parsed.initialFen)
  let evalBefore: PositionAnalysis = await stockfishService.analyzePosition(
    board.fen(),
    depth,
    2,
    undefined,
    movetimeCap
  )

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
    const inBookHere = stillInBook && isMoveInOpeningBook(sanHistory, fenAfter)
    if (openingMatch && inBookHere) {
      lastKnownOpening = `${openingMatch.eco} — ${openingMatch.name}`
    }
    if (!inBookHere) {
      stillInBook = false
    }

    const item = buildAnalyzedMoveItem({
      plyIndex: i,
      move: applied,
      fenBefore,
      fenAfter,
      evalBefore,
      evalAfter,
      isOpeningBook: inBookHere,
      openingMatch,
      prevMove: parsed.moves[i - 1],
      prevClassification: analyzed[i - 1]?.classification,
      rules,
    })
    if (item.classification !== 'book') {
      stillInBook = false
    }

    analyzed.push(item)
    callbacks.onProgress(i + 1, totalPlies)
    callbacks.onMoveAnalyzed(item, [...analyzed])

    // Reuse evalAfter as evalBefore for next ply!
    evalBefore = evalAfter
  }

  const { white, black } = computeCustomGameAccuracy(analyzed)
  const whiteRating = computeGamePerformanceRating(analyzed, white, 'w')
  const blackRating = computeGamePerformanceRating(analyzed, black, 'b')

  return {
    moves: analyzed,
    detectedOpening: lastKnownOpening,
    whiteAccuracy: white,
    blackAccuracy: black,
    whiteRating,
    blackRating,
  }
}

/**
 * Re-classifies an already-analyzed game with updated ClassificationRules
 * instantaneously without re-running Stockfish.
 */
export function reclassifyAnalyzedGame(
  moves: AnalyzedMove[],
  initialFen: string,
  rules: ClassificationRules
): {
  moves: AnalyzedMove[]
  whiteAccuracy: number
  blackAccuracy: number
  whiteRating: number
  blackRating: number
} {
  const sanHistory: string[] = []
  let stillInBook = initialFen === STANDARD_START_FEN
  const updated: AnalyzedMove[] = []

  for (let i = 0; i < moves.length; i++) {
    const m = moves[i]
    sanHistory.push(m.san)

    const b = new Chess(m.fenBefore)
    const applied = b.move({
      from: m.from,
      to: m.to,
      promotion: m.promotion,
    })
    if (!applied) {
      updated.push(m)
      continue
    }

    const openingMatch =
      i < 40 ? detectOpeningBySanHistory(sanHistory, m.fenAfter) : null
    const inBookHere =
      stillInBook && isMoveInOpeningBook(sanHistory, m.fenAfter)
    if (!inBookHere) {
      stillInBook = false
    }

    const evalBefore: PositionAnalysis = {
      fen: m.fenBefore,
      depth: m.topLines[0]?.depth ?? 15,
      bestMoveUci: m.bestMoveUci,
      bestMoveSan: m.bestMoveSan,
      lines: m.topLines,
      score: m.evalBefore,
    }
    const evalAfter: PositionAnalysis = {
      fen: m.fenAfter,
      depth: m.topLines[0]?.depth ?? 15,
      bestMoveUci: '',
      bestMoveSan: '',
      lines: [],
      score: m.evalAfter,
    }

    const item = buildAnalyzedMoveItem({
      plyIndex: i,
      move: applied,
      fenBefore: m.fenBefore,
      fenAfter: m.fenAfter,
      evalBefore,
      evalAfter,
      isOpeningBook: inBookHere,
      openingMatch,
      prevMove: moves[i - 1],
      prevClassification: updated[i - 1]?.classification,
      rules,
    })
    if (item.classification !== 'book') {
      stillInBook = false
    }
    updated.push(item)
  }

  const { white, black } = computeCustomGameAccuracy(updated)
  return {
    moves: updated,
    whiteAccuracy: white,
    blackAccuracy: black,
    whiteRating: computeGamePerformanceRating(updated, white, 'w'),
    blackRating: computeGamePerformanceRating(updated, black, 'b'),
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
