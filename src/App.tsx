import { Chess, type PieceSymbol, type Square } from 'chess.js'
import {
  ArrowLeftRight,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ClipboardPaste,
  Cpu,
  Download,
  FileCode2,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Square as StopIcon,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChessBoard, type BoardArrow, type BoardTheme } from './components/ChessBoard'
import { ChessPiece } from './components/ChessPiece'
import { ClassifierRulesModal } from './components/ClassifierRulesModal'
import { CoachPanel } from './components/CoachPanel'
import { EvalBar } from './components/EvalBar'
import { EvalChart } from './components/EvalChart'
import { MoveList } from './components/MoveList'
import { SummaryTab } from './components/SummaryTab'
import {
  detectOpeningBySanHistory,
  isMoveInOpeningBook,
  SAMPLE_PRESETS,
} from './data/openings'
import { classifyMove } from './engine/classifier'
import {
  type ClassificationRules,
  computeCustomMoveAccuracy,
  getProfileLabel,
  loadClassificationRules,
  saveClassificationRules,
} from './engine/classifierConfig'
import { generateTurkishCoach } from './engine/coach'
import {
  analyzeFullGame,
  detectInputType,
  parsePgnGame,
  reclassifyAnalyzedGame,
  validateFenString,
} from './engine/gameAnalyzer'
import { type EngineFlavor, stockfishService } from './engine/stockfishService'
import type {
  AnalyzedMove,
  EngineScore,
  GameMetadata,
  InputMode,
  PositionAnalysis,
  SandboxStep,
} from './types/chess'
import {
  uciLineToSan,
  uciToMoveObj,
} from './utils/chessHelpers'
import { playChessSound, playClassificationSound } from './utils/sound'

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

type SidebarTab = 'review' | 'summary' | 'import'

const MATERIAL_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
}

const INITIAL_COUNTS: Record<'p' | 'n' | 'b' | 'r' | 'q', number> = {
  p: 8,
  n: 2,
  b: 2,
  r: 2,
  q: 1,
}

function getCapturedSummary(fen: string) {
  try {
    const chess = new Chess(fen)
    const onBoard = {
      w: { p: 0, n: 0, b: 0, r: 0, q: 0 },
      b: { p: 0, n: 0, b: 0, r: 0, q: 0 },
    }
    let wMat = 0
    let bMat = 0

    for (const row of chess.board()) {
      for (const cell of row) {
        if (!cell || cell.type === 'k') continue
        onBoard[cell.color][cell.type]++
        if (cell.color === 'w') wMat += MATERIAL_VALUES[cell.type]
        else bMat += MATERIAL_VALUES[cell.type]
      }
    }

    const buildCaptured = (victimColor: 'w' | 'b') => {
      const order: Array<'q' | 'r' | 'b' | 'n' | 'p'> = ['q', 'r', 'b', 'n', 'p']
      const list: Array<'q' | 'r' | 'b' | 'n' | 'p'> = []
      for (const type of order) {
        const diff = Math.max(0, INITIAL_COUNTS[type] - onBoard[victimColor][type])
        for (let i = 0; i < diff; i++) list.push(type)
      }
      return list
    }

    return {
      // White captured Black's missing pieces
      capturedByWhite: buildCaptured('b'),
      // Black captured White's missing pieces
      capturedByBlack: buildCaptured('w'),
      whiteLead: wMat - bMat,
    }
  } catch {
    return { capturedByWhite: [], capturedByBlack: [], whiteLead: 0 }
  }
}

export function App() {
  const [inputMode, setInputMode] = useState<InputMode>('pgn')
  const [rawInput, setRawInput] = useState<string>('')
  const [depth, setDepth] = useState<number>(15)
  const [engineFlavor, setEngineFlavor] = useState<EngineFlavor>('full')
  const [engineDownload, setEngineDownload] = useState<{
    loading: boolean
    percent: number
  }>({ loading: false, percent: 0 })
  const [activeTab, setActiveTab] = useState<SidebarTab>('import')
  const [inputError, setInputError] = useState<string | null>(null)

  const [orientation, setOrientation] = useState<'w' | 'b'>('w')
  const [boardTheme, setBoardTheme] = useState<BoardTheme>('green')
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true)
  const [showBestMoveArrow, setShowBestMoveArrow] = useState<boolean>(true)

  const [initialFen, setInitialFen] = useState<string>(START_FEN)
  const [metadata, setMetadata] = useState<GameMetadata>({
    white: 'Beyaz',
    black: 'Siyah',
  })
  const [analyzedMoves, setAnalyzedMoves] = useState<AnalyzedMove[]>([])
  const [currentPly, setCurrentPly] = useState<number>(0)
  const [whiteAccuracy, setWhiteAccuracy] = useState<number>(0)
  const [blackAccuracy, setBlackAccuracy] = useState<number>(0)
  const [whiteRating, setWhiteRating] = useState<number>(1200)
  const [blackRating, setBlackRating] = useState<number>(1200)
  const [detectedOpening, setDetectedOpening] = useState<string | undefined>()
  const [rules, setRules] = useState<ClassificationRules>(() =>
    loadClassificationRules()
  )
  const [rulesModalOpen, setRulesModalOpen] = useState<boolean>(false)

  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false)
  const [progress, setProgress] = useState<{ done: number; total: number }>({
    done: 0,
    total: 0,
  })
  const abortRef = useRef<{ aborted: boolean }>({ aborted: false })

  const handleChangeRules = useCallback(
    (next: ClassificationRules) => {
      setRules(next)
      saveClassificationRules(next)
      if (!isAnalyzing && analyzedMoves.length > 0) {
        const res = reclassifyAnalyzedGame(analyzedMoves, initialFen, next)
        setAnalyzedMoves(res.moves)
        setWhiteAccuracy(res.whiteAccuracy)
        setBlackAccuracy(res.blackAccuracy)
        setWhiteRating(res.whiteRating)
        setBlackRating(res.blackRating)
      }
    },
    [isAnalyzing, analyzedMoves, initialFen]
  )

  const [fenTarget, setFenTarget] = useState<string>(START_FEN)
  const [fenAnalysis, setFenAnalysis] = useState<PositionAnalysis | null>(null)

  const [sandboxSteps, setSandboxSteps] = useState<SandboxStep[]>([])
  const [sandboxIndex, setSandboxIndex] = useState<number>(0)
  const [isSandboxAnalyzing, setIsSandboxAnalyzing] = useState<boolean>(false)
  const sandboxReqRef = useRef<number>(0)
  const playbackTimerRef = useRef<number | null>(null)
  const [isAutoPlaying, setIsAutoPlaying] = useState<boolean>(false)

  useEffect(() => {
    return stockfishService.onDownloadChange((st) => {
      setEngineDownload({ loading: st.loading, percent: st.percent })
    })
  }, [])

  const handleEngineFlavorChange = (next: EngineFlavor) => {
    setEngineFlavor(next)
    stockfishService.setFlavor(next)
  }

  const isSandbox = sandboxSteps.length > 0

  const clearLinePlayback = useCallback(() => {
    if (playbackTimerRef.current !== null) {
      window.clearTimeout(playbackTimerRef.current)
      playbackTimerRef.current = null
    }
  }, [])

  const exitSandbox = useCallback(() => {
    clearLinePlayback()
    sandboxReqRef.current++
    setSandboxSteps([])
    setSandboxIndex(0)
    setIsSandboxAnalyzing(false)
  }, [clearLinePlayback])

  const currentMove =
    inputMode === 'pgn' && currentPly > 0
      ? analyzedMoves[currentPly - 1] ?? null
      : null

  const activeSandboxStep = isSandbox ? sandboxSteps[sandboxIndex] ?? null : null

  const activeFen = useMemo(() => {
    if (activeSandboxStep) return activeSandboxStep.fen
    if (inputMode === 'fen') return fenTarget
    if (currentMove) return currentMove.fenAfter
    return initialFen
  }, [activeSandboxStep, inputMode, fenTarget, currentMove, initialFen])

  const capturedSummary = useMemo(() => getCapturedSummary(activeFen), [activeFen])

  const activeScore: EngineScore = useMemo(() => {
    if (activeSandboxStep) {
      if (activeSandboxStep.move) return activeSandboxStep.move.evalAfter
      if (activeSandboxStep.positionEval) return activeSandboxStep.positionEval.score
      const prevStep = sandboxSteps[sandboxIndex - 1]
      if (prevStep?.move) return prevStep.move.evalAfter
      if (prevStep?.positionEval) return prevStep.positionEval.score
    }
    if (inputMode === 'fen' && fenAnalysis) return fenAnalysis.score
    if (currentMove) return currentMove.evalAfter
    if (analyzedMoves[0]) return analyzedMoves[0].evalBefore
    return { type: 'cp', value: 0 }
  }, [
    activeSandboxStep,
    sandboxSteps,
    sandboxIndex,
    inputMode,
    fenAnalysis,
    currentMove,
    analyzedMoves,
  ])

  const activeLastMove = useMemo(() => {
    if (activeSandboxStep) {
      const m = activeSandboxStep.move ?? activeSandboxStep.pendingMove
      return m ? { from: m.from, to: m.to } : null
    }
    if (currentMove) return { from: currentMove.from, to: currentMove.to }
    return null
  }, [activeSandboxStep, currentMove])

  const activeBadge = useMemo(() => {
    if (activeSandboxStep) {
      if (!activeSandboxStep.move) return null
      return {
        square: activeSandboxStep.move.to,
        classification: activeSandboxStep.move.classification,
      }
    }
    if (inputMode !== 'pgn' || !currentMove) return null
    return {
      square: currentMove.to,
      classification: currentMove.classification,
    }
  }, [activeSandboxStep, inputMode, currentMove])

  const boardArrows: BoardArrow[] = useMemo(() => {
    const arrows: BoardArrow[] = []
    if (activeSandboxStep) {
      const moveObj = activeSandboxStep.move
      if (
        moveObj &&
        showBestMoveArrow &&
        ['inaccuracy', 'mistake', 'miss', 'blunder', 'good'].includes(
          moveObj.classification
        ) &&
        moveObj.bestMoveUci &&
        moveObj.bestMoveUci !== moveObj.uci
      ) {
        arrows.push({
          from: moveObj.bestMoveUci.slice(0, 2),
          to: moveObj.bestMoveUci.slice(2, 4),
          color: '#81b64c',
          opacity: 0.9,
        })
        return arrows
      }
      const nextBest = activeSandboxStep.positionEval?.bestMoveUci
      if (!moveObj && nextBest && nextBest.length >= 4) {
        arrows.push({
          from: nextBest.slice(0, 2),
          to: nextBest.slice(2, 4),
          color: '#38bdf8',
          opacity: 0.85,
        })
      }
      return arrows
    }

    if (inputMode === 'fen' && fenAnalysis?.bestMoveUci) {
      arrows.push({
        from: fenAnalysis.bestMoveUci.slice(0, 2),
        to: fenAnalysis.bestMoveUci.slice(2, 4),
        color: '#81b64c',
        opacity: 0.9,
      })
      return arrows
    }

    if (inputMode === 'pgn' && currentMove && showBestMoveArrow) {
      const showOnThisMove =
        ['inaccuracy', 'mistake', 'miss', 'blunder', 'good'].includes(
          currentMove.classification
        ) &&
        currentMove.bestMoveUci &&
        currentMove.bestMoveUci !== currentMove.uci

      if (showOnThisMove) {
        arrows.push({
          from: currentMove.bestMoveUci.slice(0, 2),
          to: currentMove.bestMoveUci.slice(2, 4),
          color: '#81b64c',
          opacity: 0.9,
        })
      }
    }
    return arrows
  }, [
    activeSandboxStep,
    inputMode,
    fenAnalysis,
    currentMove,
    showBestMoveArrow,
  ])

  const triggerMoveSound = useCallback(
    (m: AnalyzedMove | null) => {
      if (!m) return
      if (m.classification === 'good' || m.classification === 'excellent') {
        if (m.san.includes('+') || m.san.includes('#')) {
          playChessSound('check', soundEnabled)
        } else if (m.captured) {
          playChessSound('capture', soundEnabled)
        } else if (m.flags.includes('k') || m.flags.includes('q')) {
          playChessSound('castle', soundEnabled)
        } else {
          playClassificationSound(m.classification, soundEnabled)
        }
        return
      }
      playClassificationSound(m.classification, soundEnabled)
    },
    [soundEnabled]
  )

  const goToPly = useCallback(
    (ply: number) => {
      exitSandbox()
      setIsAutoPlaying(false)
      const clamped = Math.max(0, Math.min(analyzedMoves.length, ply))
      setCurrentPly(clamped)
      if (clamped > 0) {
        triggerMoveSound(analyzedMoves[clamped - 1] ?? null)
      }
    },
    [analyzedMoves, exitSandbox, triggerMoveSound]
  )

  const goToSandboxIndex = useCallback(
    (idx: number) => {
      clearLinePlayback()
      setIsAutoPlaying(false)
      const clamped = Math.max(0, Math.min(sandboxSteps.length - 1, idx))
      setSandboxIndex(clamped)
      const step = sandboxSteps[clamped]
      if (step?.move) {
        triggerMoveSound(step.move)
      } else if (step?.pendingMove) {
        playChessSound('move', soundEnabled)
      }
    },
    [sandboxSteps, clearLinePlayback, triggerMoveSound, soundEnabled]
  )

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'TEXTAREA' ||
          target.tagName === 'INPUT' ||
          target.tagName === 'SELECT')
      ) {
        return
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        if (isSandbox) goToSandboxIndex(sandboxIndex - 1)
        else if (inputMode === 'pgn') goToPly(currentPly - 1)
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        if (isSandbox) goToSandboxIndex(sandboxIndex + 1)
        else if (inputMode === 'pgn') goToPly(currentPly + 1)
      } else if (e.key === 'Home') {
        e.preventDefault()
        if (isSandbox) goToSandboxIndex(0)
        else if (inputMode === 'pgn') goToPly(0)
      } else if (e.key === 'End') {
        e.preventDefault()
        if (isSandbox) goToSandboxIndex(sandboxSteps.length - 1)
        else if (inputMode === 'pgn') goToPly(analyzedMoves.length)
      } else if (e.key.toLowerCase() === 'f') {
        setOrientation((o) => (o === 'w' ? 'b' : 'w'))
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    isSandbox,
    sandboxIndex,
    sandboxSteps.length,
    goToSandboxIndex,
    inputMode,
    currentPly,
    analyzedMoves.length,
    goToPly,
  ])

  useEffect(() => {
    if (!isAutoPlaying || inputMode !== 'pgn' || isSandbox) return
    if (currentPly >= analyzedMoves.length) {
      setIsAutoPlaying(false)
      return
    }
    const timer = window.setTimeout(() => {
      const next = currentPly + 1
      setCurrentPly(next)
      triggerMoveSound(analyzedMoves[next - 1] ?? null)
    }, 950)
    return () => window.clearTimeout(timer)
  }, [
    isAutoPlaying,
    inputMode,
    isSandbox,
    currentPly,
    analyzedMoves,
    triggerMoveSound,
  ])

  const handleStopAnalysis = () => {
    abortRef.current.aborted = true
    stockfishService.stopActive()
    setIsAnalyzing(false)
  }

  const handleRunAnalysis = async (
    overrideText?: string,
    overrideMode?: InputMode
  ) => {
    const textToUse = overrideText ?? rawInput
    const autoDetected = detectInputType(textToUse)
    const modeToUse = overrideMode ?? autoDetected

    setInputError(null)
    exitSandbox()
    setIsAutoPlaying(false)
    abortRef.current.aborted = true
    stockfishService.stopActive()

    if (modeToUse === 'fen') {
      try {
        const cleanFen = validateFenString(textToUse)
        setInputMode('fen')
        setFenTarget(cleanFen)
        setFenAnalysis(null)
        setOrientation(cleanFen.split(' ')[1] === 'b' ? 'b' : 'w')
        setActiveTab('review')
        setIsAnalyzing(true)

        const controller = { aborted: false }
        abortRef.current = controller
        const fenDepth = Math.max(depth, 15)
        const result = await stockfishService.analyzePosition(
          cleanFen,
          fenDepth,
          3,
          (partial) => {
            if (!controller.aborted) setFenAnalysis(partial)
          }
        )
        if (!controller.aborted) {
          setFenAnalysis(result)
          setIsAnalyzing(false)
        }
      } catch (err) {
        if ((err as Error).message !== 'ABORTED') {
          setInputError((err as Error).message || 'FEN analiz edilemedi.')
          setIsAnalyzing(false)
        }
      }
      return
    }

    try {
      const parsed = parsePgnGame(textToUse)
      setInputMode('pgn')
      setInitialFen(parsed.initialFen)
      setMetadata(parsed.metadata)
      setAnalyzedMoves([])
      setCurrentPly(0)
      setWhiteAccuracy(0)
      setBlackAccuracy(0)
      setWhiteRating(1200)
      setBlackRating(1200)
      setDetectedOpening(parsed.metadata.opening)
      setProgress({ done: 0, total: parsed.moves.length })
      setActiveTab('review')
      setIsAnalyzing(true)

      const controller = { aborted: false }
      abortRef.current = controller

      const result = await analyzeFullGame(
        parsed,
        depth,
        {
          onProgress: (done, total) => {
            if (!controller.aborted) setProgress({ done, total })
          },
          onMoveAnalyzed: (_move, allSoFar) => {
            if (!controller.aborted) {
              setAnalyzedMoves(allSoFar)
              setCurrentPly((prev) =>
                prev === 0 && allSoFar.length === 1 ? 1 : prev
              )
            }
          },
        },
        controller,
        rules
      )

      if (!controller.aborted) {
        setAnalyzedMoves(result.moves)
        setWhiteAccuracy(result.whiteAccuracy)
        setBlackAccuracy(result.blackAccuracy)
        setWhiteRating(result.whiteRating)
        setBlackRating(result.blackRating)
        if (result.detectedOpening) setDetectedOpening(result.detectedOpening)
        setIsAnalyzing(false)
      }
    } catch (err) {
      if ((err as Error).message !== 'ABORTED') {
        setInputError((err as Error).message || 'PGN analiz edilemedi.')
        setIsAnalyzing(false)
      }
    }
  }

  const handleUserMove = async (
    from: Square,
    to: Square,
    promotion?: PieceSymbol
  ) => {
    clearLinePlayback()
    setIsAutoPlaying(false)

    let baseSteps = sandboxSteps
    let baseIdx = sandboxIndex
    let cachedBeforeEval: PositionAnalysis | undefined

    if (!isSandbox) {
      const startFen = activeFen
      if (inputMode === 'fen' && fenAnalysis && fenAnalysis.fen === startFen) {
        cachedBeforeEval = fenAnalysis
      } else if (inputMode === 'pgn') {
        const nextGameMove = analyzedMoves[currentPly]
        if (nextGameMove && nextGameMove.fenBefore === startFen) {
          cachedBeforeEval = {
            fen: startFen,
            depth,
            bestMoveUci: nextGameMove.bestMoveUci,
            bestMoveSan: nextGameMove.bestMoveSan,
            lines: nextGameMove.topLines,
            score: nextGameMove.evalBefore,
          }
        }
      }
      baseSteps = [{ fen: startFen, positionEval: cachedBeforeEval }]
      baseIdx = 0
    } else {
      cachedBeforeEval = baseSteps[baseIdx]?.positionEval
    }

    const prevFen = baseSteps[baseIdx].fen
    const chess = new Chess(prevFen)
    const applied = chess.move(
      promotion ? { from, to, promotion } : { from, to }
    )
    if (!applied) return

    const nextFen = chess.fen()
    const fullMoveNum = chess.moveNumber() - (applied.color === 'b' ? 1 : 0)

    const truncated = baseSteps.slice(0, baseIdx + 1)
    const newStepIndex = truncated.length
    const nextSteps: SandboxStep[] = [
      ...truncated,
      {
        fen: nextFen,
        pendingMove: {
          from: applied.from,
          to: applied.to,
          san: applied.san,
          color: applied.color,
          moveNumber: Math.max(1, fullMoveNum),
        },
      },
    ]

    setSandboxSteps(nextSteps)
    setSandboxIndex(newStepIndex)
    if (activeTab !== 'review') {
      setActiveTab('review')
    }

    if (chess.inCheck()) playChessSound('check', soundEnabled)
    else if (applied.captured) playChessSound('capture', soundEnabled)
    else if (applied.flags.includes('k') || applied.flags.includes('q'))
      playChessSound('castle', soundEnabled)
    else playChessSound('move', soundEnabled)

    if (isAnalyzing) return

    const reqId = ++sandboxReqRef.current
    setIsSandboxAnalyzing(true)
    stockfishService.stopActive()

    try {
      const sandboxDepth = depth
      const sandboxCap =
        sandboxDepth <= 12 ? 1000 : sandboxDepth <= 15 ? 2400 : undefined
      const evalBefore =
        cachedBeforeEval ??
        (await stockfishService.analyzePosition(
          prevFen,
          sandboxDepth,
          2,
          undefined,
          sandboxCap
        ))
      if (sandboxReqRef.current !== reqId) return

      const evalAfter = await stockfishService.analyzePosition(
        nextFen,
        sandboxDepth,
        2,
        undefined,
        sandboxCap
      )
      if (sandboxReqRef.current !== reqId) return

      const sanHistory = nextSteps
        .slice(1)
        .map((s) => s.move?.san ?? s.pendingMove?.san ?? '')
      const prevStepMove = truncated[baseIdx]?.move
      const prevWasBook = !prevStepMove || prevStepMove.classification === 'book'
      const inBookHere =
        prevWasBook &&
        baseSteps[0].fen === START_FEN &&
        newStepIndex <= 40 &&
        isMoveInOpeningBook(sanHistory, nextFen)
      const openingMatch =
        baseSteps[0].fen === START_FEN && newStepIndex <= 40
          ? detectOpeningBySanHistory(sanHistory, nextFen)
          : null

      const isRecapture = Boolean(
        prevStepMove?.captured &&
          applied.captured &&
          prevStepMove.to === applied.to
      )
      const prevClassification = prevStepMove?.classification
      const clsResult = classifyMove({
        move: applied,
        fenBefore: prevFen,
        fenAfter: nextFen,
        evalBefore,
        evalAfter,
        isOpeningBook: inBookHere,
        prevClassification,
        isRecapture,
        rules,
      })

      const bestLineUci =
        evalBefore.lines[0]?.pv ??
        (evalBefore.bestMoveUci ? [evalBefore.bestMoveUci] : [])
      const bestLineSan =
        evalBefore.lines[0]?.pvSan ?? uciLineToSan(prevFen, bestLineUci, 6)

      const coach = generateTurkishCoach({
        move: applied,
        fenBefore: prevFen,
        fenAfter: nextFen,
        classification: clsResult.classification,
        evalBefore,
        evalAfter,
        openingName: openingMatch?.name,
        bestLineSan,
      })

      const analyzedSandboxMove: AnalyzedMove = {
        ply: newStepIndex,
        moveNumber: Math.max(1, fullMoveNum),
        color: applied.color,
        san: applied.san,
        uci: `${applied.from}${applied.to}${applied.promotion ?? ''}`,
        from: applied.from,
        to: applied.to,
        piece: applied.piece,
        captured: applied.captured,
        promotion: applied.promotion,
        flags: applied.flags,
        fenBefore: prevFen,
        fenAfter: nextFen,
        classification: clsResult.classification,
        evalBefore: evalBefore.score,
        evalAfter: evalAfter.score,
        winProbBefore: clsResult.winProbBefore,
        winProbAfter: clsResult.winProbAfter,
        winLoss: clsResult.winLoss,
        accuracy: computeCustomMoveAccuracy(clsResult.winLoss),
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

      setSandboxSteps((prev) =>
        prev.map((step, i) => {
          if (i === baseIdx && !step.positionEval) {
            return { ...step, positionEval: evalBefore }
          }
          if (i === newStepIndex) {
            return {
              ...step,
              move: analyzedSandboxMove,
              positionEval: evalAfter,
            }
          }
          return step
        })
      )
      setIsSandboxAnalyzing(false)

      if (
        [
          'brilliant',
          'great',
          'best',
          'book',
          'inaccuracy',
          'mistake',
          'miss',
          'blunder',
        ].includes(clsResult.classification)
      ) {
        playClassificationSound(clsResult.classification, soundEnabled)
      }
    } catch {
      if (sandboxReqRef.current === reqId) {
        setIsSandboxAnalyzing(false)
      }
    }
  }

  const handlePromoteSandboxToAnalysis = () => {
    if (sandboxSteps.length <= 1) return
    const startFen = sandboxSteps[0].fen
    const chess = new Chess(startFen)
    for (const step of sandboxSteps.slice(1)) {
      const san = step.move?.san ?? step.pendingMove?.san
      if (!san) break
      chess.move(san)
    }

    const headers: string[] = [
      `[Event "Serbest İnceleme Varyantı"]`,
      `[White "Beyaz"]`,
      `[Black "Siyah"]`,
    ]
    if (startFen !== START_FEN) {
      headers.push(`[SetUp "1"]`)
      headers.push(`[FEN "${startFen}"]`)
    }

    const generatedPgn = `${headers.join('\n')}\n\n${chess
      .pgn({ maxWidth: 0 })
      .replace(/^\[.*\]\s*\n?/gm, '')
      .trim()}`
    setRawInput(generatedPgn)
    handleRunAnalysis(generatedPgn, 'pgn')
  }

  const handlePlayBestContinuation = (fenStart: string, pvUci: string[]) => {
    if (!pvUci.length) return
    clearLinePlayback()
    setIsAutoPlaying(false)
    sandboxReqRef.current++

    const chess = new Chess(fenStart)
    const stepsList: SandboxStep[] = [{ fen: fenStart }]
    setSandboxSteps(stepsList)
    setSandboxIndex(0)

    const pvSubset = pvUci.slice(0, 6)
    let idx = 0

    const stepNext = () => {
      if (idx >= pvSubset.length) {
        if (!isAnalyzing) {
          setIsSandboxAnalyzing(true)
          stockfishService
            .analyzePosition(chess.fen(), 12, 2)
            .then((res) => {
              setSandboxSteps((prev) =>
                prev.map((s, i) =>
                  i === prev.length - 1 ? { ...s, positionEval: res } : s
                )
              )
              setIsSandboxAnalyzing(false)
            })
            .catch(() => setIsSandboxAnalyzing(false))
        }
        return
      }

      const parsed = uciToMoveObj(pvSubset[idx])
      if (!parsed) return
      const moveNum = chess.moveNumber()
      const moved = chess.move(parsed)
      if (!moved) return

      const nextFen = chess.fen()
      setSandboxSteps((prev) => [
        ...prev,
        {
          fen: nextFen,
          pendingMove: {
            from: moved.from,
            to: moved.to,
            san: moved.san,
            color: moved.color,
            moveNumber: moveNum,
          },
        },
      ])
      setSandboxIndex(idx + 1)

      if (chess.inCheck()) playChessSound('check', soundEnabled)
      else if (moved.captured) playChessSound('capture', soundEnabled)
      else playChessSound('move', soundEnabled)

      idx++
      playbackTimerRef.current = window.setTimeout(stepNext, 600)
    }

    playbackTimerRef.current = window.setTimeout(stepNext, 160)
  }

  const topColor: 'w' | 'b' = orientation === 'w' ? 'b' : 'w'
  const bottomColor: 'w' | 'b' = orientation
  const topPlayerName = orientation === 'w' ? metadata.black : metadata.white
  const topPlayerElo = orientation === 'w' ? metadata.blackElo : metadata.whiteElo
  const bottomPlayerName = orientation === 'w' ? metadata.white : metadata.black
  const bottomPlayerElo = orientation === 'w' ? metadata.whiteElo : metadata.blackElo

  const topCaptured =
    topColor === 'w'
      ? capturedSummary.capturedByWhite
      : capturedSummary.capturedByBlack
  const bottomCaptured =
    bottomColor === 'w'
      ? capturedSummary.capturedByWhite
      : capturedSummary.capturedByBlack
  const topLead =
    topColor === 'w' ? capturedSummary.whiteLead : -capturedSummary.whiteLead
  const bottomLead =
    bottomColor === 'w' ? capturedSummary.whiteLead : -capturedSummary.whiteLead

  const showNavBar = isSandbox || (inputMode === 'pgn' && analyzedMoves.length > 0)
  const navAtStart = isSandbox ? sandboxIndex === 0 : currentPly === 0
  const navAtEnd = isSandbox
    ? sandboxIndex >= sandboxSteps.length - 1
    : currentPly >= analyzedMoves.length

  const renderCapturedStrip = (
    pieces: Array<'q' | 'r' | 'b' | 'n' | 'p'>,
    victimColor: 'w' | 'b',
    lead: number
  ) => (
    <div className="flex items-center gap-0.5 min-h-[16px]">
      {pieces.map((p, idx) => (
        <div key={`${p}-${idx}`} className="w-3.5 h-3.5 -ml-0.5 first:ml-0 opacity-90">
          <ChessPiece type={p} color={victimColor} />
        </div>
      ))}
      {lead > 0 && (
        <span className="ml-1 text-[11px] font-bold text-neutral-400">
          +{lead}
        </span>
      )}
    </div>
  )

  return (
    <div className="min-h-screen bg-[#302e2b] text-[#eceae6] flex flex-col">
      {/* Top Navbar (Chess.com dark header) */}
      <header className="border-b border-black/30 bg-[#262421]/95 backdrop-blur sticky top-0 z-40">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-5 h-13 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#81b64c] text-[#141311] flex items-center justify-center font-black text-lg shadow-sm shrink-0">
              ♞
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold text-white tracking-tight truncate">
                Satranç Analiz
              </h1>
              <p className="text-[10px] sm:text-[11px] text-neutral-400 truncate">
                {engineFlavor === 'full'
                  ? 'Stockfish 19 Analiz'
                  : 'Stockfish 19 Hızlı Analiz'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <select
              value={engineFlavor}
              onChange={(e) =>
                handleEngineFlavorChange(e.target.value as EngineFlavor)
              }
              aria-label="Motor Seçimi"
              title="Motor"
              className="hidden sm:block bg-[#1e1d1a] border border-white/10 text-xs text-neutral-200 rounded-lg px-2 py-1.5 focus:outline-none focus:border-[#81b64c] cursor-pointer"
            >
              <option value="full">Stockfish 19</option>
              <option value="lite">Stockfish 19 Hızlı</option>
            </select>

            <select
              value={boardTheme}
              onChange={(e) => setBoardTheme(e.target.value as BoardTheme)}
              aria-label="Tahta Teması"
              className="bg-[#1e1d1a] border border-white/10 text-xs text-neutral-200 rounded-lg px-2 py-1.5 focus:outline-none focus:border-[#81b64c] cursor-pointer"
            >
              <option value="green">Yeşil Tahta</option>
              <option value="wood">Ahşap Tahta</option>
              <option value="slate">Gri Tahta</option>
            </select>

            <button
              type="button"
              onClick={() => setSoundEnabled((s) => !s)}
              title={soundEnabled ? 'Sesi Kapat' : 'Sesi Aç'}
              className="p-2 rounded-lg bg-[#1e1d1a] hover:bg-[#3a3733] border border-white/10 text-neutral-300 transition-colors cursor-pointer"
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4" />
              ) : (
                <VolumeX className="w-4 h-4 text-neutral-500" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
              title="Tahtayı Çevir (F)"
              className="p-2 rounded-lg bg-[#1e1d1a] hover:bg-[#3a3733] border border-white/10 text-neutral-300 transition-colors cursor-pointer"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setRulesModalOpen(true)}
              title="Sınıflandırma Kurallarımız"
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#1e1d1a] hover:bg-[#3a3733] border border-white/10 text-neutral-200 text-xs font-semibold transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#81b64c]" />
              <span className="hidden md:inline">
                {getProfileLabel(rules.profileId)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('import')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#81b64c] hover:bg-[#91c75b] text-[#141311] text-xs font-bold transition-colors cursor-pointer"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">PGN / FEN Yükle</span>
              <span className="sm:hidden">Yükle</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Grid — Large Chess.com-proportioned Board + Sleek Review Sidebar */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-2.5 sm:px-5 py-3 lg:py-4 grid grid-cols-1 lg:grid-cols-[minmax(0,min(calc(100vh-132px),740px))_minmax(360px,460px)] lg:justify-center gap-4 lg:gap-6 items-start">
        {/* LEFT COLUMN: Top Player + EvalBar + Board + Bottom Player + Controls */}
        <div className="flex flex-col gap-2 w-full max-w-[min(calc(100vh-132px),740px)] mx-auto lg:mx-0">
          {/* Top Player Strip */}
          <div className="flex items-center justify-between px-1 min-h-[28px]">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-4 h-4 rounded-[3px] border border-white/20 shrink-0 ${
                  orientation === 'w' ? 'bg-[#1e1d1a]' : 'bg-[#ecebe7]'
                }`}
              />
              <span className="text-xs sm:text-sm font-bold text-white truncate">
                {inputMode === 'fen' && !isSandbox
                  ? 'Pozisyon İncelemesi'
                  : isSandbox
                    ? 'Serbest İnceleme'
                    : topPlayerName}
              </span>
              {!isSandbox && inputMode === 'pgn' && topPlayerElo && (
                <span className="text-xs text-neutral-400 font-mono-chess">
                  ({topPlayerElo})
                </span>
              )}
              {renderCapturedStrip(
                topCaptured,
                topColor === 'w' ? 'b' : 'w',
                topLead
              )}
            </div>
            {(isAnalyzing || isSandboxAnalyzing) && (
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#81b64c] shrink-0">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                {engineDownload.loading
                  ? `Motor %${Math.round(engineDownload.percent * 100)}`
                  : isAnalyzing && inputMode === 'pgn'
                    ? `${progress.done}/${progress.total}`
                    : 'Hesaplıyor...'}
              </div>
            )}
          </div>

          {/* EvalBar + ChessBoard */}
          <div className="flex items-stretch gap-2">
            <EvalBar score={activeScore} orientation={orientation} />
            <div className="flex-1 min-w-0">
              <ChessBoard
                fen={activeFen}
                orientation={orientation}
                theme={boardTheme}
                lastMove={activeLastMove}
                lastMoveClassification={activeBadge?.classification ?? null}
                moveBadge={activeBadge}
                arrows={boardArrows}
                interactive
                onUserMove={handleUserMove}
              />
            </div>
          </div>

          {/* Bottom Player Strip */}
          <div className="flex items-center justify-between px-1 min-h-[28px]">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-4 h-4 rounded-[3px] border border-white/20 shrink-0 ${
                  orientation === 'w' ? 'bg-[#ecebe7]' : 'bg-[#1e1d1a]'
                }`}
              />
              <span className="text-xs sm:text-sm font-bold text-white truncate">
                {inputMode === 'fen' || isSandbox
                  ? activeFen.split(' ')[1] === 'b'
                    ? 'Sıra: Siyah'
                    : 'Sıra: Beyaz'
                  : bottomPlayerName}
              </span>
              {!isSandbox && inputMode === 'pgn' && bottomPlayerElo && (
                <span className="text-xs text-neutral-400 font-mono-chess">
                  ({bottomPlayerElo})
                </span>
              )}
              {renderCapturedStrip(
                bottomCaptured,
                bottomColor === 'w' ? 'b' : 'w',
                bottomLead
              )}
            </div>

            {isSandbox && (
              <button
                type="button"
                onClick={exitSandbox}
                className="flex items-center gap-1 text-[11px] font-semibold text-sky-300 hover:text-sky-200 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Denemeden Çık
              </button>
            )}
          </div>

          {/* Navigation Controls (PGN & Sandbox modes) */}
          {showNavBar && (
            <div
              className={`grid ${
                isSandbox ? 'grid-cols-4' : 'grid-cols-5'
              } gap-1.5 pt-0.5`}
            >
              <button
                type="button"
                onClick={() => (isSandbox ? goToSandboxIndex(0) : goToPly(0))}
                disabled={navAtStart}
                title="Başa Dön (Home)"
                className="h-10 rounded-lg bg-[#262421] hover:bg-[#383531] disabled:opacity-35 flex items-center justify-center border border-white/8 transition-colors cursor-pointer disabled:cursor-default"
              >
                <ChevronsLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  isSandbox
                    ? goToSandboxIndex(sandboxIndex - 1)
                    : goToPly(currentPly - 1)
                }
                disabled={navAtStart}
                title="Önceki Hamle (Sol Ok)"
                className="h-10 rounded-lg bg-[#262421] hover:bg-[#383531] disabled:opacity-35 flex items-center justify-center border border-white/8 transition-colors cursor-pointer disabled:cursor-default"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>

              {!isSandbox && (
                <button
                  type="button"
                  onClick={() => setIsAutoPlaying((p) => !p)}
                  title={isAutoPlaying ? 'Duraklat' : 'Otomatik Oynat'}
                  className="h-10 rounded-lg bg-[#262421] hover:bg-[#383531] flex items-center justify-center border border-white/8 transition-colors cursor-pointer"
                >
                  {isAutoPlaying ? (
                    <Pause className="w-4 h-4 text-[#81b64c]" />
                  ) : (
                    <Play className="w-4 h-4" />
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  isSandbox
                    ? goToSandboxIndex(sandboxIndex + 1)
                    : goToPly(currentPly + 1)
                }
                disabled={navAtEnd}
                title="Sonraki Hamle (Sağ Ok)"
                className="h-10 rounded-lg bg-[#262421] hover:bg-[#383531] disabled:opacity-35 flex items-center justify-center border border-white/8 transition-colors cursor-pointer disabled:cursor-default"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  isSandbox
                    ? goToSandboxIndex(sandboxSteps.length - 1)
                    : goToPly(analyzedMoves.length)
                }
                disabled={navAtEnd}
                title="Sona Git (End)"
                className="h-10 rounded-lg bg-[#262421] hover:bg-[#383531] disabled:opacity-35 flex items-center justify-center border border-white/8 transition-colors cursor-pointer disabled:cursor-default"
              >
                <ChevronsRight className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Sidebar */}
        <div className="flex flex-col gap-3 min-w-0 w-full">
          {/* Full Engine Download Banner (only on initial ~95 MB WASM fetch) */}
          {engineDownload.loading && engineFlavor === 'full' && (
            <div className="rounded-xl bg-[#262421] border border-sky-500/40 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-neutral-100 flex items-center gap-2">
                  <Download className="w-4 h-4 text-sky-400 animate-bounce" />
                  Motor ilk kez önbelleğe alınıyor (%
                  {Math.round(engineDownload.percent * 100)})
                </span>
                <button
                  type="button"
                  onClick={() => handleEngineFlavorChange('lite')}
                  className="text-[11px] font-bold px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-neutral-200 cursor-pointer"
                >
                  Hızlı Moda Geç
                </button>
              </div>
              <div className="w-full h-1.5 rounded-full bg-black/40 overflow-hidden">
                <div
                  className="h-full bg-sky-400 transition-all duration-150"
                  style={{ width: `${Math.round(engineDownload.percent * 100)}%` }}
                />
              </div>
            </div>
          )}

          {/* Analysis Progress Bar */}
          {isAnalyzing && inputMode === 'pgn' && !engineDownload.loading && (
            <div className="rounded-xl bg-[#262421] border border-[#81b64c]/35 p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-neutral-200 flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-[#81b64c] animate-pulse" />
                  {engineFlavor === 'full'
                    ? 'Stockfish 19'
                    : 'Stockfish 19 Hızlı'}{' '}
                  inceliyor ({progress.done} / {progress.total} yarı hamle)
                </span>
                <button
                  type="button"
                  onClick={handleStopAnalysis}
                  className="flex items-center gap-1 px-2 py-1 rounded bg-red-500/20 hover:bg-red-500/30 text-red-300 text-[11px] font-bold cursor-pointer"
                >
                  <StopIcon className="w-3 h-3" />
                  Durdur
                </button>
              </div>
              <div className="w-full h-2 rounded-full bg-black/40 overflow-hidden">
                <div
                  className="h-full bg-[#81b64c] transition-all duration-200"
                  style={{
                    width: `${
                      progress.total > 0
                        ? Math.round((progress.done / progress.total) * 100)
                        : 4
                    }%`,
                  }}
                />
              </div>
            </div>
          )}

          {/* Tab Switcher */}
          <div className="grid grid-cols-3 p-1 rounded-xl bg-[#211f1d] border border-white/10 gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('review')}
              className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'review'
                  ? 'bg-[#302e2b] text-white shadow-sm'
                  : 'text-neutral-400 hover:text-neutral-200'
              }`}
            >
              <Cpu className="w-3.5 h-3.5" />
              İnceleme
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('summary')}
              disabled={inputMode !== 'pgn' || analyzedMoves.length === 0}
              className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-default ${
                activeTab === 'summary'
                  ? 'bg-[#302e2b] text-white shadow-sm'
                  : 'text-neutral-400 hover:text-neutral-200'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              Özet
            </button>
            <button
              type="button"
              onClick={() => setRulesModalOpen(true)}
              title="Sınıflandırma Kurallarımız"
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#1e1d1a] hover:bg-[#3a3733] border border-white/10 text-neutral-200 text-xs font-semibold transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#81b64c]" />
              <span className="hidden md:inline">
                {getProfileLabel(rules.profileId)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('import')}
              className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'import'
                  ? 'bg-[#302e2b] text-white shadow-sm'
                  : 'text-neutral-400 hover:text-neutral-200'
              }`}
            >
              <FileCode2 className="w-3.5 h-3.5" />
              PGN / FEN
            </button>
          </div>

          {/* TAB 1: REVIEW */}
          {activeTab === 'review' && (
            <div className="space-y-3">
              <CoachPanel
                mode={inputMode}
                currentMove={currentMove}
                fenAnalysis={fenAnalysis}
                sandboxSteps={sandboxSteps}
                sandboxIndex={sandboxIndex}
                isAnalyzingEngine={isAnalyzing || isSandboxAnalyzing}
                showBestMoveArrow={showBestMoveArrow}
                onToggleBestMoveArrow={() => setShowBestMoveArrow((v) => !v)}
                onPlayBestContinuation={handlePlayBestContinuation}
                onSelectSandboxIndex={goToSandboxIndex}
                onPromoteSandboxToAnalysis={handlePromoteSandboxToAnalysis}
                onExitSandbox={exitSandbox}
              />

              {inputMode === 'pgn' && !isSandbox && (
                <>
                  <EvalChart
                    moves={analyzedMoves}
                    currentPly={currentPly}
                    onSelectPly={goToPly}
                  />
                  <MoveList
                    moves={analyzedMoves}
                    currentPly={currentPly}
                    onSelectPly={goToPly}
                  />
                </>
              )}
            </div>
          )}

          {/* TAB 2: SUMMARY */}
          {activeTab === 'summary' && inputMode === 'pgn' && (
            <SummaryTab
              moves={analyzedMoves}
              metadata={metadata}
              whiteAccuracy={whiteAccuracy}
              blackAccuracy={blackAccuracy}
              whiteRating={whiteRating}
              blackRating={blackRating}
              profileId={rules.profileId}
              detectedOpening={detectedOpening}
              onOpenRulesModal={() => setRulesModalOpen(true)}
            />
          )}

          {/* TAB 3: IMPORT PGN / FEN */}
          {activeTab === 'import' && (
            <div className="rounded-xl bg-[#262421] border border-white/10 p-4 space-y-3.5">
              <div>
                <h2 className="text-sm sm:text-base font-bold text-white">
                  PGN veya FEN Yapıştır & Analiz Et
                </h2>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Chess.com veya Lichess&apos;ten kopyaladığınız PGN oyununu ya da FEN
                  konumunu yapıştırın. Tahtadan hamle oynatarak serbest incelemeye de
                  geçebilirsiniz.
                </p>
              </div>

              {/* Engine + Depth + Mode Selectors */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-400 mb-1">
                    Motor
                  </label>
                  <select
                    value={engineFlavor}
                    onChange={(e) =>
                      handleEngineFlavorChange(e.target.value as EngineFlavor)
                    }
                    className="w-full bg-[#1e1d1a] border border-white/10 rounded-lg px-2 py-2 text-xs text-neutral-200 focus:outline-none focus:border-[#81b64c]"
                  >
                    <option value="full">Stockfish 19</option>
                    <option value="lite">Stockfish 19 Hızlı</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-400 mb-1">
                    Girdi Türü
                  </label>
                  <select
                    value={inputMode}
                    onChange={(e) => setInputMode(e.target.value as InputMode)}
                    className="w-full bg-[#1e1d1a] border border-white/10 rounded-lg px-2 py-2 text-xs text-neutral-200 focus:outline-none focus:border-[#81b64c]"
                  >
                    <option value="pgn">Oyun (PGN)</option>
                    <option value="fen">Pozisyon (FEN)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-400 mb-1">
                    Derinlik
                  </label>
                  <select
                    value={depth}
                    onChange={(e) => setDepth(Number(e.target.value))}
                    className="w-full bg-[#1e1d1a] border border-white/10 rounded-lg px-2 py-2 text-xs text-neutral-200 focus:outline-none focus:border-[#81b64c]"
                  >
                    <option value={12}>Hızlı (12)</option>
                    <option value={15}>Dengeli (15)</option>
                    <option value={18}>Derin (18)</option>
                  </select>
                </div>
              </div>

              <div>
                <textarea
                  value={rawInput}
                  onChange={(e) => {
                    const val = e.target.value
                    setRawInput(val)
                    setInputMode(detectInputType(val))
                    if (inputError) setInputError(null)
                  }}
                  rows={7}
                  spellCheck={false}
                  placeholder="PGN (ör. 1. e4 e5 2. Nf3 Nc6 ...) veya FEN kodunu buraya yapıştırın..."
                  className="w-full rounded-lg bg-[#1c1a18] border border-white/12 p-3 text-xs font-mono-chess text-neutral-200 placeholder:text-neutral-600 focus:outline-none focus:border-[#81b64c] resize-y"
                />
                {inputError && (
                  <p className="mt-1.5 text-xs font-semibold text-red-400">
                    {inputError}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleRunAnalysis()}
                  className="flex-1 py-2.5 px-4 rounded-lg bg-[#81b64c] hover:bg-[#91c75b] text-[#141311] font-extrabold text-sm transition-colors flex items-center justify-center gap-2 shadow-md cursor-pointer"
                >
                  <Cpu className="w-4 h-4" />
                  Stockfish 19 ile Analiz Et
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRawInput('')
                    setInputError(null)
                  }}
                  className="py-2.5 px-3 rounded-lg bg-white/8 hover:bg-white/12 text-xs font-semibold text-neutral-300 transition-colors cursor-pointer"
                >
                  Temizle
                </button>
              </div>

              <div className="pt-2 border-t border-white/8 space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                  Hızlı Test İçin Örnek Oyunlar ve Pozisyonlar
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {SAMPLE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setRawInput(preset.content)
                        setInputMode(preset.mode)
                        handleRunAnalysis(preset.content, preset.mode)
                      }}
                      className="text-left p-2.5 rounded-lg bg-[#1f1d1a] hover:bg-[#322f2b] border border-white/8 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-neutral-100">
                          {preset.title}
                        </span>
                        <span className="text-[10px] font-mono-chess font-bold px-1.5 py-0.5 rounded bg-white/10 text-neutral-300 uppercase">
                          {preset.mode}
                        </span>
                      </div>
                      <p className="text-[11px] text-neutral-400 mt-0.5 line-clamp-2">
                        {preset.subtitle}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      <ClassifierRulesModal
        open={rulesModalOpen}
        rules={rules}
        onChangeRules={handleChangeRules}
        onClose={() => setRulesModalOpen(false)}
      />
    </div>
  )
}

export default App
