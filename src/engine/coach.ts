import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js'
import type {
  EngineScore,
  MoveClassification,
  PositionAnalysis,
} from '../types/chess'
import {
  formatScoreVerboseTr,
  PIECE_ACC,
  PIECE_CAP,
  PIECE_NOM,
  PIECE_POSS_ACC,
  PIECE_VALUES,
  uciToMoveObj,
} from '../utils/chessHelpers'
import { getAttackedEnemyPieces, isSquareUndefended } from './classifier'

export interface CoachInput {
  move: Move
  fenBefore: string
  fenAfter: string
  classification: MoveClassification
  evalBefore: PositionAnalysis
  evalAfter: PositionAnalysis
  openingName?: string
  bestLineSan: string[]
}

export interface CoachOutput {
  headline: string
  explanation: string
  bestMoveReason?: string
  tacticalTags: string[]
}

function findForkTargets(
  chessAfter: Chess,
  toSquare: Square,
  attackerColor: Color
): Array<{ square: Square; piece: PieceSymbol }> {
  const attacked = getAttackedEnemyPieces(chessAfter, toSquare, attackerColor)
  const moverPiece = chessAfter.get(toSquare)
  if (!moverPiece) return []

  const moverVal = PIECE_VALUES[moverPiece.type]
  // Valuable if target is higher value, King, or undefended
  const valuable = attacked.filter((t) => {
    const tVal = PIECE_VALUES[t.piece]
    const undef = isSquareUndefended(
      chessAfter,
      t.square,
      attackerColor === 'w' ? 'b' : 'w'
    )
    return t.piece === 'k' || tVal > moverVal || undef
  })

  if (valuable.length >= 2) return valuable
  return []
}

function findNewlyHangingFriendlyPiece(
  fenBefore: string,
  fenAfter: string,
  color: Color,
  movedTo: Square
): { square: Square; piece: PieceSymbol; attackedByLower: boolean } | null {
  try {
    const before = new Chess(fenBefore)
    const after = new Chess(fenAfter)
    const enemy: Color = color === 'w' ? 'b' : 'w'

    // Priority 1: Check the moved piece itself
    const movedPiece = after.get(movedTo)
    if (movedPiece && movedPiece.type !== 'k' && movedPiece.type !== 'p') {
      const oppCaps = after
        .moves({ verbose: true })
        .filter((m) => m.to === movedTo && m.captured)
      if (oppCaps.length > 0) {
        const lowestAttacker = Math.min(
          ...oppCaps.map((m) => PIECE_VALUES[m.piece])
        )
        const isDef = after.isAttacked(movedTo, color)
        if (!isDef || lowestAttacker + 0.8 < PIECE_VALUES[movedPiece.type]) {
          return {
            square: movedTo,
            piece: movedPiece.type,
            attackedByLower: isDef && lowestAttacker + 0.8 < PIECE_VALUES[movedPiece.type],
          }
        }
      }
    }

    // Priority 2: Any other valuable piece left undefended after move
    const board = after.board()
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const cell = board[r][c]
        if (!cell || cell.color !== color || cell.type === 'k' || cell.type === 'p') {
          continue
        }
        const sq = cell.square
        if (sq === movedTo) continue
        const wasHangingBefore = isSquareUndefended(before, sq, color)
        const isHangingNow = isSquareUndefended(after, sq, color)
        if (!wasHangingBefore && isHangingNow && after.isAttacked(sq, enemy)) {
          return { square: sq, piece: cell.type, attackedByLower: false }
        }
      }
    }
  } catch {
    return null
  }
  return null
}

function describeBestMoveReason(
  fenBefore: string,
  bestMoveUci: string,
  bestMoveSan: string,
  bestLineSan: string[],
  scoreBefore: EngineScore,
  color: Color
): string {
  if (!bestMoveUci || !bestMoveSan) return ''

  try {
    const chess = new Chess(fenBefore)
    const parsed = uciToMoveObj(bestMoveUci)
    if (!parsed) return `En iyi hamle ${bestMoveSan} idi.`

    const bestMove = chess.move(parsed)
    if (!bestMove) return `En iyi hamle ${bestMoveSan} idi.`

    // 1. Mate check
    if (chess.isCheckmate()) {
      return `Bunun yerine ${bestMoveSan} oynayarak doğrudan şah mat yapabilirdiniz!`
    }
    if (
      scoreBefore.type === 'mate' &&
      ((color === 'w' && scoreBefore.value > 0) ||
        (color === 'b' && scoreBefore.value < 0))
    ) {
      const mCount = Math.abs(scoreBefore.value)
      return `Bunun yerine ${bestMoveSan} ile ${mCount} hamlede zorunlu mat vardı.`
    }

    // 2. Fork with best move
    const forkTargets = findForkTargets(chess, bestMove.to, color)
    if (forkTargets.length >= 2) {
      const names = forkTargets
        .slice(0, 2)
        .map((t) => `${t.square} karesindeki ${PIECE_ACC[t.piece]}`)
      return `En iyi hamle ${bestMoveSan} idi; bu hamleyle rakibin ${names[0]} ve ${names[1]} aynı anda çatala düşürebilirdiniz.`
    }

    // 3. Capturing undefended or high-value piece
    if (bestMove.captured) {
      const capName = PIECE_ACC[bestMove.captured]
      const capSq = bestMove.to
      const wasUndef = !new Chess(fenBefore).isAttacked(
        capSq,
        color === 'w' ? 'b' : 'w'
      )
      if (wasUndef && bestMove.captured !== 'p') {
        return `Bunun yerine ${bestMoveSan} ile ${capSq} karesindeki korumasız ${capName} bedavaya alabilirdiniz.`
      }
      if (PIECE_VALUES[bestMove.captured] > PIECE_VALUES[bestMove.piece]) {
        return `Bunun yerine ${bestMoveSan} oynayarak rakibin değerli ${capName} (${capSq}) kazanmak çok daha güçlüydü.`
      }
    }

    // 4. Castling / check / promotion
    if (bestMove.flags.includes('k') || bestMove.flags.includes('q')) {
      return `Bunun yerine ${bestMoveSan} ile rok atarak şahınızı güvenceye almak ve kalenizi oyuna sokmak daha doğruydu.`
    }

    if (chess.inCheck()) {
      const lineStr = bestLineSan.slice(0, 3).join(' ')
      return `En iyi hamle ${bestMoveSan} idi; şah çekerek inisiyatifi ele geçiriyor ve (${lineStr}) devamıyla üstünlük sağlıyordu.`
    }

    if (bestMove.promotion) {
      return `Bunun yerine ${bestMoveSan} ile piyonu terfi ettirmek büyük avantaj kazandırıyordu.`
    }

    // 5. General line continuation
    const preview = bestLineSan.slice(0, 4).join(' ')
    return `En iyi hamle ${bestMoveSan} idi. Önerilen devam yolu (${preview}) ile ${formatScoreVerboseTr(scoreBefore).toLowerCase()} durumu korunuyordu.`
  } catch {
    return `En iyi hamle ${bestMoveSan} idi.`
  }
}

function describeOpponentPunishment(
  evalAfter: PositionAnalysis,
  fenAfter: string
): string | null {
  const replyUci = evalAfter.bestMoveUci
  const replySan = evalAfter.bestMoveSan
  if (!replyUci || !replySan) return null

  try {
    const chess = new Chess(fenAfter)
    const parsed = uciToMoveObj(replyUci)
    if (!parsed) return null
    const reply = chess.move(parsed)
    if (!reply) return null

    if (chess.isCheckmate()) {
      return `Rakip bir sonraki hamlede ${replySan} ile şah mat edebiliyor!`
    }
    if (reply.captured) {
      return `Rakip ${replySan} hamlesiyle ${reply.to} karesindeki ${PIECE_POSS_ACC[reply.captured]} alarak üstünlük kurabiliyor.`
    }
    if (chess.inCheck()) {
      return `Rakip ${replySan} ile şah çekip güçlü bir hücum başlatabiliyor.`
    }
    return `Rakip ${replySan} hamlesiyle konumdaki inisiyatifi ele geçiriyor.`
  } catch {
    return null
  }
}

export function generateTurkishCoach(input: CoachInput): CoachOutput {
  const {
    move,
    fenBefore,
    fenAfter,
    classification,
    evalBefore,
    evalAfter,
    openingName,
    bestLineSan,
  } = input

  const tags: string[] = []
  const chessAfter = new Chess(fenAfter)
  const moverName = PIECE_CAP[move.piece]
  const moverNom = PIECE_NOM[move.piece]

  // Collect tactical tags
  if (chessAfter.isCheckmate()) tags.push('Şah Mat')
  else if (chessAfter.inCheck()) tags.push('Şah')

  if (move.flags.includes('k')) tags.push('Kısa Rok')
  if (move.flags.includes('q')) tags.push('Uzun Rok')
  if (move.flags.includes('e')) tags.push('Geçerken Alma')
  if (move.promotion) tags.push('Terfi')

  const forks = findForkTargets(chessAfter, move.to, move.color)
  if (forks.length >= 2) tags.push('Çatal')

  const hanging = findNewlyHangingFriendlyPiece(
    fenBefore,
    fenAfter,
    move.color,
    move.to
  )
  if (hanging && ['inaccuracy', 'mistake', 'blunder', 'miss'].includes(classification)) {
    tags.push('Boştaki Taş')
  }

  if (classification === 'brilliant') tags.push('Feda')
  if (classification === 'book') tags.push('Açılış Teorisi')

  // Build Headline
  const headlineMap: Record<MoveClassification, string> = {
    brilliant: `${move.san} parlak bir feda hamlesi!`,
    great: `${move.san} harika ve tek doğru hamle!`,
    best: `${move.san} pozisyondaki en iyi hamle`,
    excellent: `${move.san} mükemmel bir hamle`,
    good: `${move.san} sağlam bir hamle`,
    book: `${move.san} bir kitap hamlesi`,
    inaccuracy: `${move.san} küçük bir kusur`,
    mistake: `${move.san} ciddi bir hata`,
    miss: `${move.san} kaçırılan bir fırsat`,
    blunder: `${move.san} büyük bir hata!`,
  }
  const headline = headlineMap[classification]

  // Build action phrase for what this move did
  const actionParts: string[] = []
  if (move.flags.includes('k')) {
    actionParts.push('Kısa rok atarak şahı güvenli bölgeye aldı ve kaleyi oyuna bağladı.')
  } else if (move.flags.includes('q')) {
    actionParts.push('Uzun rok atarak şahı güvene aldı ve kaleyi merkez hattına getirdi.')
  } else if (move.promotion) {
    actionParts.push(
      `Piyonunu ${move.to} karesinde ${PIECE_NOM[move.promotion]} taşına terfi ettirdi.`
    )
  } else if (move.captured) {
    actionParts.push(
      `${moverName} ile ${move.to} karesindeki rakip ${PIECE_ACC[move.captured]} aldı.`
    )
  } else {
    actionParts.push(`${moverName} ${move.to} karesine oynandı.`)
  }

  if (chessAfter.isCheckmate()) {
    return {
      headline: `${move.san} ile Şah Mat!`,
      explanation: `${actionParts.join(' ')} Rakip şahın kaçacak hiçbir karesi kalmadı ve oyun kazanıldı.`,
      tacticalTags: tags,
    }
  }

  if (classification === 'book') {
    const openingText = openingName
      ? `Bu hamle "${openingName}" açılış teorisinin bilinen bir devam yoludur.`
      : 'Bilinen açılış teorisine uygun, gelişim ve merkez kontrolünü destekleyen standart bir hamle.'
    return {
      headline,
      explanation: `${openingText} ${actionParts[0]}`,
      tacticalTags: tags,
    }
  }

  if (classification === 'brilliant') {
    const pvStr = bestLineSan.slice(0, 4).join(' ')
    const extra =
      forks.length >= 2
        ? ' Aynı anda birden fazla taşı tehdit ederek rakibi savunmasız bırakıyor.'
        : ''
    return {
      headline,
      explanation: `Muhteşem bir taş fedası! Rakip bu fedayı kabul etse bile konumunuz kazanca gidiyor.${extra}${pvStr ? ` Güçlü devam yolu: ${pvStr}.` : ''}`,
      tacticalTags: tags,
    }
  }

  if (classification === 'great') {
    return {
      headline,
      explanation: `${actionParts[0]} Diğer seçenekler avantajı yitirirken bu hamle konumu ayakta tutan veya kazancı getiren tek doğru yoldu.`,
      tacticalTags: tags,
    }
  }

  if (classification === 'best' || classification === 'excellent' || classification === 'good') {
    let extra = ''
    if (forks.length >= 2) {
      extra = ` Rakibin ${PIECE_ACC[forks[0].piece]} ve ${PIECE_ACC[forks[1].piece]} aynı anda tehdit ederek çatal kurdu.`
    } else if (chessAfter.inCheck()) {
      extra = ' Rakip şaha şah çekerek tempoyu korudu.'
    } else if (classification === 'good' && evalBefore.bestMoveSan && evalBefore.bestMoveSan !== move.san) {
      extra = ` Oynanabilir bir tercih olsa da ${evalBefore.bestMoveSan} hamlesi biraz daha etkiliydi.`
    }
    return {
      headline,
      explanation: `${actionParts[0]}${extra}`,
      bestMoveReason:
        classification === 'good' && evalBefore.bestMoveSan !== move.san
          ? describeBestMoveReason(
              fenBefore,
              evalBefore.bestMoveUci,
              evalBefore.bestMoveSan,
              bestLineSan,
              evalBefore.score,
              move.color
            )
          : undefined,
      tacticalTags: tags,
    }
  }

  // Suboptimal moves: inaccuracy, mistake, miss, blunder
  const problemParts: string[] = []

  if (classification === 'miss') {
    problemParts.push(
      `Rakibin zayıf hamlesinin ardından elinize geçen net fırsatı değerlendiremediniz.`
    )
  } else if (hanging) {
    if (hanging.square === move.to) {
      problemParts.push(
        hanging.attackedByLower
          ? `${moverName} ${hanging.square} karesinde daha düşük değerli bir rakip taşın saldırısına açık kaldı.`
          : `${moverName} ${hanging.square} karesinde tamamen korumasız kaldı.`
      )
    } else {
      problemParts.push(
        `Bu hamle sonucunda ${hanging.square} karesindeki ${PIECE_NOM[hanging.piece]} savunmasız kaldı.`
      )
    }
  } else {
    const punish = describeOpponentPunishment(evalAfter, fenAfter)
    if (punish) {
      problemParts.push(punish)
    } else {
      problemParts.push(
        `${moverNom.charAt(0).toUpperCase() + moverNom.slice(1)} ile yapılan bu hamle konumunuzdaki dengeyi ve taş koordinasyonunu zayıflattı.`
      )
    }
  }

  const bestMoveReason = describeBestMoveReason(
    fenBefore,
    evalBefore.bestMoveUci,
    evalBefore.bestMoveSan,
    bestLineSan,
    evalBefore.score,
    move.color
  )

  return {
    headline,
    explanation: `${actionParts[0]} ${problemParts.join(' ')}`,
    bestMoveReason,
    tacticalTags: tags,
  }
}
