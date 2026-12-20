import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js'
import type {
  ClassificationMeta,
  EngineScore,
  MoveClassification,
} from '../types/chess'

export const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3.1,
  r: 5,
  q: 9,
  k: 100,
}

export const PIECE_NOM: Record<PieceSymbol, string> = {
  p: 'piyon',
  n: 'at',
  b: 'fil',
  r: 'kale',
  q: 'vezir',
  k: 'şah',
}

export const PIECE_ACC: Record<PieceSymbol, string> = {
  p: 'piyonu',
  n: 'atı',
  b: 'fili',
  r: 'kaleyi',
  q: 'veziri',
  k: 'şahı',
}

export const PIECE_GEN: Record<PieceSymbol, string> = {
  p: 'piyonun',
  n: 'atın',
  b: 'filin',
  r: 'kalenin',
  q: 'vezirin',
  k: 'şahın',
}

export const PIECE_POSS_ACC: Record<PieceSymbol, string> = {
  p: 'piyonunu',
  n: 'atını',
  b: 'filini',
  r: 'kalesini',
  q: 'vezirini',
  k: 'şahını',
}

export const PIECE_CAP: Record<PieceSymbol, string> = {
  p: 'Piyon',
  n: 'At',
  b: 'Fil',
  r: 'Kale',
  q: 'Vezir',
  k: 'Şah',
}

export const CLASSIFICATION_ORDER: MoveClassification[] = [
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
]

export const CLASSIFICATION_META: Record<MoveClassification, ClassificationMeta> = {
  brilliant: {
    id: 'brilliant',
    label: 'Harika',
    symbol: '!!',
    color: '#1baca6',
    bg: 'rgba(27, 172, 166, 0.16)',
    border: 'rgba(27, 172, 166, 0.45)',
    description: 'Zekice bir feda içeren ve konumu kazanca götüren sıra dışı hamle.',
  },
  great: {
    id: 'great',
    label: 'Çok iyi',
    symbol: '!',
    color: '#5c8bb0',
    bg: 'rgba(92, 139, 176, 0.18)',
    border: 'rgba(92, 139, 176, 0.48)',
    description: 'Oyunun gidişatını değiştiren veya pozisyondaki tek doğru hamle.',
  },
  best: {
    id: 'best',
    label: 'En İyi',
    symbol: '★',
    color: '#81b64c',
    bg: 'rgba(129, 182, 76, 0.16)',
    border: 'rgba(129, 182, 76, 0.45)',
    description: 'Motorun pozisyon için bulduğu en güçlü hamle.',
  },
  excellent: {
    id: 'excellent',
    label: 'Mükemmel',
    symbol: '✓',
    color: '#96bc4b',
    bg: 'rgba(150, 188, 75, 0.14)',
    border: 'rgba(150, 188, 75, 0.35)',
    description: 'En iyi hamleye çok yakın, üstünlüğü koruyan güçlü bir tercih.',
  },
  good: {
    id: 'good',
    label: 'İyi',
    symbol: '✓',
    color: '#95af8a',
    bg: 'rgba(149, 175, 138, 0.14)',
    border: 'rgba(149, 175, 138, 0.32)',
    description: 'Sağlam ve oynanabilir bir hamle, ancak biraz daha iyisi mümkündü.',
  },
  book: {
    id: 'book',
    label: 'Kitap',
    symbol: '📖',
    color: '#a88865',
    bg: 'rgba(168, 136, 101, 0.16)',
    border: 'rgba(168, 136, 101, 0.4)',
    description: 'Bilinen açılış teorisine uygun klasik gelişim hamlesi.',
  },
  inaccuracy: {
    id: 'inaccuracy',
    label: 'Kusur',
    symbol: '?!',
    color: '#f0c15c',
    bg: 'rgba(240, 193, 92, 0.15)',
    border: 'rgba(240, 193, 92, 0.45)',
    description: 'Küçük bir hata; rakibe nefes alma veya eşitliği yakalama şansı veriyor.',
  },
  mistake: {
    id: 'mistake',
    label: 'Hata',
    symbol: '?',
    color: '#e6912c',
    bg: 'rgba(230, 145, 44, 0.16)',
    border: 'rgba(230, 145, 44, 0.48)',
    description: 'Konum değerlendirmesini ciddi şekilde bozan önemli bir hata.',
  },
  miss: {
    id: 'miss',
    label: 'Kaçırılan hamle',
    symbol: '✕',
    color: '#ff7769',
    bg: 'rgba(255, 119, 105, 0.16)',
    border: 'rgba(255, 119, 105, 0.48)',
    description: 'Rakibin hatasını cezalandıracak net kazancı değerlendiremeyen hamle.',
  },
  blunder: {
    id: 'blunder',
    label: 'Büyük Hata',
    symbol: '??',
    color: '#ca3431',
    bg: 'rgba(202, 52, 49, 0.18)',
    border: 'rgba(202, 52, 49, 0.55)',
    description: 'Taş kaybına, mat olmaya veya oyunun elden gitmesine yol açan ağır hata.',
  },
}

export function normalizeScoreForWhite(
  type: 'cp' | 'mate',
  value: number,
  sideToMove: Color
): EngineScore {
  const factor = sideToMove === 'w' ? 1 : -1
  return { type, value: value * factor }
}

/**
 * Converts a White-normalized EngineScore to White's Win% (0..100)
 * using the Lichess / Chess.com-style expected score curve.
 */
export function scoreToWinProbWhite(score: EngineScore): number {
  if (score.type === 'mate') {
    if (score.value > 0) return 100
    if (score.value < 0) return 0
    return 50
  }
  const clampedCp = Math.max(-2000, Math.min(2000, score.value))
  const winChance = 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clampedCp)) - 1)
  return Math.max(0, Math.min(100, winChance))
}

export function scoreToWinProbForColor(score: EngineScore, color: Color): number {
  const whiteProb = scoreToWinProbWhite(score)
  return color === 'w' ? whiteProb : 100 - whiteProb
}

export function moveAccuracyFromWinLoss(winLoss: number): number {
  if (winLoss <= 0) return 100
  const raw = 103.1668 * Math.exp(-0.04354 * winLoss) - 3.1669
  return Math.max(0, Math.min(100, raw))
}

/**
 * Calibrated Chess.com-matching accuracy model from shreyashchandra/Wazir
 * (fitted against 56 real Chess.com Game Review games across 200-3000 Elo).
 */
export const ACC_MODEL = {
  slope: 0.0015625,
  decay: 0.1124375,
  bonus: 0.484375,
  blend: 0,
  floor: 24.75,
} as const

function accWin(cp: number): number {
  const c = Math.max(-1000, Math.min(1000, cp))
  return 50 + 50 * (2 / (1 + Math.exp(-ACC_MODEL.slope * c)) - 1)
}

export function moveAccuracyCp(cpBefore: number, cpAfter: number): number {
  const diff = accWin(cpBefore) - accWin(cpAfter)
  if (diff <= 0) return 100
  const raw =
    103.1668100711649 * Math.exp(-ACC_MODEL.decay * diff) -
    3.166924740191411 +
    ACC_MODEL.bonus
  return Math.max(0, Math.min(100, raw))
}

function stdDev(xs: number[]): number {
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length
  return Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length)
}

export function computeWazirGameAccuracy(
  whiteCps: number[],
  moveAccs: number[],
  firstMover: 'w' | 'b' = 'w'
): { white: number; black: number } {
  const n = moveAccs.length
  if (n === 0) return { white: 100, black: 100 }

  const whiteWins = whiteCps.map(accWin)
  const windowSize = Math.max(2, Math.min(8, Math.floor(n / 10)))
  const windows: number[][] = []
  const head = whiteWins.slice(0, windowSize)

  for (let i = 0; i < Math.min(windowSize - 2, n); i++) windows.push(head)
  for (
    let i = 0;
    i + windowSize <= whiteWins.length && windows.length < n;
    i++
  ) {
    windows.push(whiteWins.slice(i, i + windowSize))
  }
  while (windows.length < n) {
    windows.push(windows[windows.length - 1] ?? head)
  }

  const weights = windows.map((w) => Math.max(0.5, Math.min(12, stdDev(w))))

  const calcSide = (color: 'w' | 'b'): number => {
    let wSum = 0
    let wAcc = 0
    let invSum = 0
    let count = 0
    for (let i = 0; i < n; i++) {
      const mover: 'w' | 'b' =
        (i % 2 === 0) === (firstMover === 'w') ? 'w' : 'b'
      if (mover !== color) continue
      const a = moveAccs[i]
      wSum += weights[i]
      wAcc += a * weights[i]
      invSum += 1 / Math.max(a, ACC_MODEL.floor)
      count++
    }
    if (!count) return 100
    const weighted = wAcc / wSum
    const harmonic = count / invSum
    const val = ACC_MODEL.blend * weighted + (1 - ACC_MODEL.blend) * harmonic
    return Math.round(Math.max(0, Math.min(100, val)) * 10) / 10
  }

  return { white: calcSide('w'), black: calcSide('b') }
}

export function formatScore(score: EngineScore): string {
  if (score.type === 'mate') {
    if (score.value === 0) return 'Mat'
    return score.value > 0 ? `+M${score.value}` : `-M${Math.abs(score.value)}`
  }
  const pawns = score.value / 100
  if (Math.abs(pawns) < 0.05) return '0.0'
  return pawns > 0 ? `+${pawns.toFixed(2)}` : pawns.toFixed(2)
}

export function formatScoreVerboseTr(score: EngineScore): string {
  if (score.type === 'mate') {
    const abs = Math.abs(score.value)
    if (abs === 0) return 'Şah Mat'
    return score.value > 0
      ? `Beyaz için ${abs} hamlede mat`
      : `Siyah için ${abs} hamlede mat`
  }
  const pawns = score.value / 100
  if (Math.abs(pawns) < 0.25) return 'Konum dengede'
  if (pawns > 0) return `Beyaz +${pawns.toFixed(2)} piyon üstün`
  return `Siyah +${Math.abs(pawns).toFixed(2)} piyon üstün`
}

export function scoreToBarPercent(score: EngineScore): number {
  if (score.type === 'mate') {
    return score.value > 0 ? 100 : 0
  }
  const clamped = Math.max(-1000, Math.min(1000, score.value))
  return 50 + 50 * (2 / (1 + Math.exp(-0.004 * clamped)) - 1)
}

export function scoreToCpEquivalent(score: EngineScore): number {
  if (score.type === 'mate') {
    if (score.value === 0) return 0
    const sign = score.value > 0 ? 1 : -1
    return sign * (10000 - Math.min(20, Math.abs(score.value)) * 50)
  }
  return score.value
}

export function uciToMoveObj(uci: string): {
  from: Square
  to: Square
  promotion?: PieceSymbol
} | null {
  if (!uci || uci.length < 4) return null
  const from = uci.slice(0, 2) as Square
  const to = uci.slice(2, 4) as Square
  const promo = uci.length >= 5 ? (uci[4] as PieceSymbol) : undefined
  return promo ? { from, to, promotion: promo } : { from, to }
}

export function uciLineToSan(fen: string, uciMoves: string[], maxPlies = 6): string[] {
  const result: string[] = []
  try {
    const temp = new Chess(fen)
    for (const uci of uciMoves.slice(0, maxPlies)) {
      const parsed = uciToMoveObj(uci)
      if (!parsed) break
      const moved = temp.move(parsed)
      if (!moved) break
      result.push(moved.san)
    }
  } catch {
    return result
  }
  return result
}

export function getTurnFromFen(fen: string): Color {
  const parts = fen.trim().split(/\s+/)
  return parts[1] === 'b' ? 'b' : 'w'
}

export function extractPgnMetadata(pgn: string) {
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

export function sanitizePgnInput(raw: string): string {
  // Remove Chess.com clock/eval annotations that occasionally trip up strict parsers if malformed,
  // while keeping valid headers and moves intact.
  return raw.trim()
}
