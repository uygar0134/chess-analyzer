export type MoveClassification =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'book'
  | 'inaccuracy'
  | 'mistake'
  | 'blunder'
  | 'miss'

export interface EngineScore {
  /** Centipawn score or mate-in-N, always normalized to White's perspective */
  type: 'cp' | 'mate'
  value: number
}

export interface EngineLine {
  multipv: number
  score: EngineScore
  pv: string[]
  pvSan: string[]
  depth: number
}

export interface PositionAnalysis {
  fen: string
  depth: number
  bestMoveUci: string
  bestMoveSan: string
  lines: EngineLine[]
  score: EngineScore
}

export interface AnalyzedMove {
  ply: number
  moveNumber: number
  color: 'w' | 'b'
  san: string
  uci: string
  from: string
  to: string
  piece: string
  captured?: string
  promotion?: string
  flags: string
  fenBefore: string
  fenAfter: string
  classification: MoveClassification
  evalBefore: EngineScore
  evalAfter: EngineScore
  /** Win probability (0-100) from the moving player's perspective */
  winProbBefore: number
  /** Win probability (0-100) from the moving player's perspective */
  winProbAfter: number
  winLoss: number
  accuracy: number
  bestMoveUci: string
  bestMoveSan: string
  bestLineSan: string[]
  bestLineUci: string[]
  topLines: EngineLine[]
  openingName?: string
  headline: string
  explanation: string
  bestMoveReason?: string
  classificationReason?: string
  tacticalTags: string[]
}

export interface GameMetadata {
  white: string
  black: string
  whiteElo?: string
  blackElo?: string
  event?: string
  date?: string
  result?: string
  opening?: string
}

export interface ClassificationMeta {
  id: MoveClassification
  label: string
  symbol: string
  color: string
  bg: string
  border: string
  description: string
}

export type InputMode = 'pgn' | 'fen'

export interface ClassificationCounts {
  brilliant: number
  great: number
  best: number
  excellent: number
  good: number
  book: number
  inaccuracy: number
  mistake: number
  blunder: number
  miss: number
}

export interface SandboxStep {
  fen: string
  move?: AnalyzedMove
  positionEval?: PositionAnalysis
  /** Stores raw move metadata immediately while Stockfish finishes classifying */
  pendingMove?: {
    from: string
    to: string
    san: string
    color: 'w' | 'b'
    moveNumber: number
  }
}
