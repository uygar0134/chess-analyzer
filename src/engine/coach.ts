import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js'
import type {
  EngineScore,
  MoveClassification,
  PositionAnalysis,
} from '../types/chess'
import {
  PIECE_ACC,
  PIECE_CAP,
  PIECE_NOM,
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
  const moverPiece = chessAfter.get(toSquare)
  if (!moverPiece) return []

  // Don't claim a fork if the piece itself is immediately lost to a lower/undefended capture without giving check
  if (!chessAfter.inCheck()) {
    const oppCaps = chessAfter
      .moves({ verbose: true })
      .filter((m) => m.to === toSquare && m.captured)
    if (oppCaps.length > 0) {
      const lowestAttacker = Math.min(...oppCaps.map((m) => PIECE_VALUES[m.piece]))
      const defended = chessAfter.isAttacked(toSquare, attackerColor)
      if (!defended || lowestAttacker + 0.8 < PIECE_VALUES[moverPiece.type]) {
        return []
      }
    }
  }

  const attacked = getAttackedEnemyPieces(chessAfter, toSquare, attackerColor)
  const moverVal = PIECE_VALUES[moverPiece.type]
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
  move: Move,
  fenBefore: string,
  fenAfter: string,
  color: Color,
  movedTo: Square
): { square: Square; piece: PieceSymbol; attackedByLower: boolean } | null {
  try {
    const before = new Chess(fenBefore)
    const after = new Chess(fenAfter)
    const enemy: Color = color === 'w' ? 'b' : 'w'
    const capturedVal = move.captured ? PIECE_VALUES[move.captured] : 0

    // Priority 1: Check if the moved piece itself is lost for free or bad material loss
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
        const movedVal = PIECE_VALUES[movedPiece.type]

        // Only report as hanging if it loses net material (skip equal trades like Bxf3 -> Qxf3!)
        if (!isDef && movedVal - capturedVal >= 1.5) {
          return {
            square: movedTo,
            piece: movedPiece.type,
            attackedByLower: false,
          }
        }
        if (isDef && lowestAttacker + 0.8 < movedVal && movedVal - lowestAttacker - capturedVal >= 1.2) {
          return {
            square: movedTo,
            piece: movedPiece.type,
            attackedByLower: true,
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

function describePositionGoalForMover(scoreBefore: EngineScore, color: Color): string {
  if (scoreBefore.type === 'mate') {
    const moverMates =
      (color === 'w' && scoreBefore.value > 0) ||
      (color === 'b' && scoreBefore.value < 0)
    return moverMates
      ? 'kazanca giden zorunlu yolu koruyordu'
      : 'savunmada kalıp matı geciktiriyordu'
  }
  const cpForMover = color === 'w' ? scoreBefore.value : -scoreBefore.value
  if (cpForMover >= 150) return 'mevcut üstünlüğü koruyordu'
  if (cpForMover >= 50) return 'konumdaki baskıyı ve inisiyatifi sürdürüyordu'
  if (cpForMover > -60) return 'oyundaki dengeyi koruyordu'
  if (cpForMover > -200) return 'konumu savunmada tutuyordu'
  return 'kayıpları sınırlayıp direnme şansı veriyordu'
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
      return `Bunun yerine ${bestMoveSan} oynanarak doğrudan şah mat yapılabiliyordu!`
    }
    if (
      scoreBefore.type === 'mate' &&
      ((color === 'w' && scoreBefore.value > 0) ||
        (color === 'b' && scoreBefore.value < 0))
    ) {
      const mCount = Math.abs(scoreBefore.value)
      return `Bunun yerine ${bestMoveSan} ile ${mCount} hamlede zorunlu mat bulunuyordu.`
    }

    // 2. Fork with best move
    const forkTargets = findForkTargets(chess, bestMove.to, color)
    if (forkTargets.length >= 2) {
      const names = forkTargets
        .slice(0, 2)
        .map((t) => `${t.square} karesindeki ${PIECE_ACC[t.piece]}`)
      return `En iyi hamle ${bestMoveSan} idi; bu hamle rakibin ${names[0]} ve ${names[1]} aynı anda çatala düşürüyordu.`
    }

    // 3. Capturing undefended or higher-value piece
    if (bestMove.captured) {
      const capName = PIECE_ACC[bestMove.captured]
      const capSq = bestMove.to
      const wasUndef = !chess.isAttacked(capSq, color === 'w' ? 'b' : 'w')
      if (wasUndef && bestMove.captured !== 'p') {
        return `Bunun yerine ${bestMoveSan} ile ${capSq} karesindeki korumasız ${capName} almak mümkündü.`
      }
      if (PIECE_VALUES[bestMove.captured] > PIECE_VALUES[bestMove.piece]) {
        return `Bunun yerine ${bestMoveSan} oynayarak ${capSq} karesindeki daha değerli ${capName} kazanmak çok daha güçlüydü.`
      }
    }

    // 4. Castling / check / promotion
    if (bestMove.flags.includes('k') || bestMove.flags.includes('q')) {
      return `Bunun yerine ${bestMoveSan} ile rok atarak şahı güvenceye almak ve kaleyi oyuna sokmak daha doğruydu.`
    }

    if (chess.inCheck()) {
      const lineStr = bestLineSan.slice(0, 3).join(' ')
      return `En iyi hamle ${bestMoveSan} idi; şah çekerek tempoyu elinde tutuyor${lineStr ? ` ve (${lineStr}) devamıyla` : ''} ${describePositionGoalForMover(scoreBefore, color)}.`
    }

    if (bestMove.promotion) {
      return `Bunun yerine ${bestMoveSan} ile piyonu terfi ettirmek büyük avantaj kazandırıyordu.`
    }

    // 5. General line continuation (always tailored to the moving player's perspective!)
    const preview = bestLineSan.slice(0, 4).join(' ')
    const goal = describePositionGoalForMover(scoreBefore, color)
    if (preview && preview !== bestMoveSan) {
      return `En iyi hamle ${bestMoveSan} idi; önerilen (${preview}) devam yolu ${goal}.`
    }
    return `En iyi hamle ${bestMoveSan} idi; bu hamle ${goal}.`
  } catch {
    return `En iyi hamle ${bestMoveSan} idi.`
  }
}

function describeOpponentPunishment(
  evalAfter: PositionAnalysis,
  fenAfter: string,
  playedMove: Move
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
      const moverColor = reply.color
      const targetColor: Color = moverColor === 'w' ? 'b' : 'w'
      const isRecapturable = chess.isAttacked(reply.to, targetColor)
      const capVal = PIECE_VALUES[reply.captured]
      const repVal = PIECE_VALUES[reply.piece]
      const prevCapVal = playedMove.captured ? PIECE_VALUES[playedMove.captured] : 0
      const isSimpleTradeRecapture =
        reply.to === playedMove.to &&
        Boolean(playedMove.captured) &&
        capVal - prevCapVal < 1.5
      if (!isSimpleTradeRecapture && (!isRecapturable || capVal > repVal + 0.8)) {
        return `Rakip ${replySan} hamlesiyle ${reply.to} karesindeki ${PIECE_ACC[reply.captured]} net olarak kazanabiliyor.`
      }
    }
    if (chess.inCheck()) {
      return `Rakip ${replySan} ile şah çekip güçlü bir karşı saldırı başlatabiliyor.`
    }
    return `Rakip ${replySan} hamlesiyle oyunun kontrolünü ve inisiyatifi ele geçiriyor.`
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
    move,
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
    brilliant: `${move.san} harika bir feda hamlesi!`,
    great: `${move.san} çok iyi ve tek doğru hamle!`,
    best: `${move.san} pozisyondaki en iyi hamle`,
    excellent: `${move.san} mükemmel bir hamle`,
    good: `${move.san} sağlam bir hamle`,
    book: `${move.san} bir kitap hamlesi`,
    inaccuracy: `${move.san} küçük bir kusur`,
    mistake: `${move.san} ciddi bir hata`,
    miss: `${move.san} kaçırılan bir hamle`,
    blunder: `${move.san} büyük bir hata!`,
  }
  const headline = headlineMap[classification]

  // Build clean action phrase
  const actionParts: string[] = []
  if (move.flags.includes('k')) {
    actionParts.push('Kısa rok atarak şahı güvenli bölgeye aldı ve kaleyi oyuna bağladı.')
  } else if (move.flags.includes('q')) {
    actionParts.push('Uzun rok atarak şahı güvene aldı ve kaleyi merkez hattına getirdi.')
  } else if (move.promotion) {
    actionParts.push(
      `Piyon ${move.to} karesinde ${PIECE_NOM[move.promotion]} taşına terfi etti.`
    )
  } else if (move.captured) {
    actionParts.push(
      `${moverName} ile ${move.to} karesindeki ${PIECE_ACC[move.captured]} aldı.`
    )
  } else {
    actionParts.push(`${moverName} ${move.to} karesine oynandı.`)
  }

  if (chessAfter.isCheckmate()) {
    return {
      headline: `${move.san} ile Şah Mat!`,
      explanation: `${actionParts[0]} Rakip şahın kaçacak hiçbir karesi kalmadı ve oyun kazanıldı.`,
      tacticalTags: tags,
    }
  }

  if (classification === 'book') {
    const openingText = openingName
      ? `Bu hamle "${openingName}" açılış teorisinin bilinen bir devam yoludur.`
      : 'Bilinen açılış teorisine uygun, gelişim ve merkez kontrolünü destekleyen standart bir hamledir.'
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
      explanation: `Muhteşem bir taş fedası! Rakip bu fedayı kabul etse bile konum kazanca gidiyor.${extra}${pvStr ? ` Güçlü devam yolu: ${pvStr}.` : ''}`,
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
    const wasForcedMate =
      evalBefore.score.type === 'mate' &&
      ((move.color === 'w' && evalBefore.score.value > 0) ||
        (move.color === 'b' && evalBefore.score.value < 0))
    problemParts.push(
      wasForcedMate
        ? 'Zorunlu şah mat fırsatı kaçırıldı ve rakibin savunmasına izin verildi.'
        : 'Rakibin hatasının ardından ortaya çıkan net taktik veya kazanç fırsatı değerlendirilemedi.'
    )
  } else if (hanging) {
    if (hanging.square === move.to) {
      problemParts.push(
        hanging.attackedByLower
          ? `${moverName} ${hanging.square} karesinde daha düşük değerli bir rakip taşın saldırısına açık kaldı.`
          : `${moverName} ${hanging.square} karesinde korumasız kaldı.`
      )
    } else {
      problemParts.push(
        `Bu hamle sonucunda ${hanging.square} karesindeki ${PIECE_NOM[hanging.piece]} savunmasız kaldı.`
      )
    }
  } else {
    const punish = describeOpponentPunishment(evalAfter, fenAfter, move)
    if (punish) {
      problemParts.push(punish)
    } else {
      problemParts.push(
        `Bu tercih taş koordinasyonunu ve konumdaki dengeyi zayıflattı.`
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
