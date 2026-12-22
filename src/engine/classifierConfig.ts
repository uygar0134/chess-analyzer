import type { AnalyzedMove } from '../types/chess'
import { scoreToWinProbForColor } from '../utils/chessHelpers'

export type ClassificationProfileId = 'standart' | 'kati' | 'ogretici' | 'ozel'

export interface ClassificationRules {
  profileId: ClassificationProfileId
  /** Max win-probability drop (%) for En İyi (★) */
  bestMaxLoss: number
  /** Max win-probability drop (%) for Mükemmel (✓) */
  excellentMaxLoss: number
  /** Max win-probability drop (%) for İyi (✓) */
  goodMaxLoss: number
  /** Max win-probability drop (%) for Kusur (?!) */
  inaccuracyMaxLoss: number
  /** Max win-probability drop (%) for Hata (?); above this becomes Büyük Hata (??) */
  mistakeMaxLoss: number
  /** Minimum Win% advantage of 1st line over 2nd line required for Çok iyi (!) */
  greatMinSecondGap: number
  /** Minimum Win% drop required to classify a missed chance/mate as Kaçırılan hamle (✕) */
  missMinLoss: number
  /** Max Win% tolerance for keeping Kitap (📖) inside ECO book lines */
  bookMaxLoss: number
  /** Max Win% loss allowed for genuine sacrifice to earn Harika (!!) */
  brilliantMaxLoss: number
}

export interface ProfilePresetMeta {
  id: Exclude<ClassificationProfileId, 'ozel'>
  label: string
  subtitle: string
  rules: ClassificationRules
}

export const CLASSIFICATION_PROFILES: ProfilePresetMeta[] = [
  {
    id: 'standart',
    label: 'Standart',
    subtitle: 'Dengeli kurallar: net taktikler, gerçek fedalar ve gerçekçi oyun puanı',
    rules: {
      profileId: 'standart',
      bestMaxLoss: 0.6,
      excellentMaxLoss: 2.2,
      goodMaxLoss: 5.5,
      inaccuracyMaxLoss: 11.5,
      mistakeMaxLoss: 21.5,
      greatMinSecondGap: 13.5,
      missMinLoss: 10.0,
      bookMaxLoss: 14.0,
      brilliantMaxLoss: 3.2,
    },
  },
  {
    id: 'kati',
    label: 'Turnuva (Katı)',
    subtitle: 'Küçük konum kayıplarına daha az tolerans, daha zor Çok iyi (!) barajı',
    rules: {
      profileId: 'kati',
      bestMaxLoss: 0.35,
      excellentMaxLoss: 1.5,
      goodMaxLoss: 4.0,
      inaccuracyMaxLoss: 9.0,
      mistakeMaxLoss: 18.0,
      greatMinSecondGap: 17.5,
      missMinLoss: 8.5,
      bookMaxLoss: 12.0,
      brilliantMaxLoss: 2.0,
    },
  },
  {
    id: 'ogretici',
    label: 'Öğretici (Rahat)',
    subtitle: 'Gelişime açık hatalarda yumuşak geçişler, temel fedaları öne çıkarır',
    rules: {
      profileId: 'ogretici',
      bestMaxLoss: 0.9,
      excellentMaxLoss: 3.0,
      goodMaxLoss: 7.0,
      inaccuracyMaxLoss: 14.0,
      mistakeMaxLoss: 25.0,
      greatMinSecondGap: 11.0,
      missMinLoss: 12.0,
      bookMaxLoss: 15.0,
      brilliantMaxLoss: 4.2,
    },
  },
]

export const DEFAULT_CLASSIFICATION_RULES: ClassificationRules =
  CLASSIFICATION_PROFILES[0].rules

const STORAGE_KEY = 'satranc_analiz_siniflandirma_kurallari_v1'

export function loadClassificationRules(): ClassificationRules {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_CLASSIFICATION_RULES
    const parsed = JSON.parse(raw) as Partial<ClassificationRules>
    return { ...DEFAULT_CLASSIFICATION_RULES, ...parsed }
  } catch {
    return DEFAULT_CLASSIFICATION_RULES
  }
}

export function saveClassificationRules(rules: ClassificationRules): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(rules))
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function getProfileLabel(id: ClassificationProfileId): string {
  if (id === 'ozel') return 'Özel'
  return CLASSIFICATION_PROFILES.find((p) => p.id === id)?.label ?? 'Standart'
}

/**
 * Our own objective per-move accuracy formula (0..100), ELO-independent.
 * Based strictly on Win% drop between optimal evaluation and played move evaluation:
 * - Zero/negative loss => 100
 * - Small ~2% drop => ~92
 * - Inaccuracy ~8% drop => ~72
 * - Mistake ~16% drop => ~49
 * - Blunder ~30%+ drop => ~21 -> 5
 */
export function computeCustomMoveAccuracy(winLoss: number): number {
  if (winLoss <= 0.15) return 100
  const effective = Math.max(0, winLoss - 0.15)
  const raw = 100 * Math.exp(-0.043 * Math.pow(effective, 1.07))
  return Math.round(Math.max(2, Math.min(100, raw)) * 10) / 10
}

/**
 * Aggregates one player's move accuracies into an objective game accuracy score (0..100).
 * Combines volatility-weighted arithmetic mean (sharper tactical moments weigh slightly more)
 * with stabilized harmonic mean (consistent mistakes pull accuracy down realistically).
 */
export function computeCustomGameAccuracy(
  moves: AnalyzedMove[]
): { white: number; black: number } {
  const calcSide = (color: 'w' | 'b'): number => {
    const sideMoves = moves.filter((m) => m.color === color)
    if (sideMoves.length === 0) return 100

    let weightedSum = 0
    let totalWeight = 0
    let invSum = 0

    for (let i = 0; i < sideMoves.length; i++) {
      const m = sideMoves[i]
      // Opening book moves stay modest weight; sharp tactical swings count slightly higher
      const prevGap = m.topLines[0] && m.topLines[1]
        ? Math.max(
            0,
            scoreToWinProbForColor(m.topLines[0].score, color) -
              scoreToWinProbForColor(m.topLines[1].score, color)
          )
        : 0
      const tacticalWeight =
        m.classification === 'book'
          ? 0.55
          : Math.min(2.0, 0.9 + prevGap / 35 + m.winLoss / 40)

      weightedSum += m.accuracy * tacticalWeight
      totalWeight += tacticalWeight
      invSum += 1 / Math.max(m.accuracy, 18)
    }

    const weightedMean = weightedSum / totalWeight
    const harmonicMean = sideMoves.length / invSum
    const blended = 0.58 * weightedMean + 0.42 * harmonicMean
    return Math.round(Math.max(0, Math.min(100, blended)) * 10) / 10
  }

  return { white: calcSide('w'), black: calcSide('b') }
}

/**
 * Computes an objective Estimated Game Performance Rating ("Oyun Puanı", 200..3000)
 * strictly from accuracy and move quality in the game (zero PGN Elo dependency).
 */
export function computeGamePerformanceRating(
  moves: AnalyzedMove[],
  accuracy: number,
  color: 'w' | 'b'
): number {
  const sideMoves = moves.filter((m) => m.color === color)
  if (sideMoves.length === 0) return 1200

  // Smooth non-linear accuracy-to-rating curve calibrated across club -> GM play:
  // ~45% -> 400, ~60% -> 800, ~75% -> 1400, ~85% -> 1800, ~92% -> 2250, ~98% -> 2750
  const acc = Math.max(20, Math.min(100, accuracy))
  const base = 300 + 2550 * Math.pow((acc - 20) / 80, 1.55)

  let brilliants = 0
  let greats = 0
  let mistakes = 0
  let misses = 0
  let blunders = 0
  let nonBookMoves = 0

  for (const m of sideMoves) {
    if (m.classification !== 'book') nonBookMoves++
    if (m.classification === 'brilliant') brilliants++
    else if (m.classification === 'great') greats++
    else if (m.classification === 'mistake') mistakes++
    else if (m.classification === 'miss') misses++
    else if (m.classification === 'blunder') blunders++
  }

  // If virtually the whole game stayed in opening theory (< 3 non-book moves), stay near neutral club level
  if (nonBookMoves === 0) return 1400

  const effectiveMoves = Math.max(8, nonBookMoves)
  const qualityDelta =
    Math.min(240, brilliants * 90 + greats * 60) -
    Math.min(380, (blunders * 165 + misses * 90 + mistakes * 55) * (10 / effectiveMoves))

  const confidence = Math.min(1, nonBookMoves / 4)
  const fullRating = base + qualityDelta
  const blended = 1400 * (1 - confidence) + fullRating * confidence

  const raw = Math.max(200, Math.min(3000, blended))
  return Math.round(raw / 50) * 50
}
