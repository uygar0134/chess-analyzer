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
  FileCode2,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Square as StopIcon,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChessBoard, type BoardArrow, type BoardTheme } from './components/ChessBoard'
import { CoachPanel } from './components/CoachPanel'
import { EvalBar } from './components/EvalBar'
import { EvalChart } from './components/EvalChart'
import { MoveList } from './components/MoveList'
import { SummaryTab } from './components/SummaryTab'
import { SAMPLE_PRESETS } from './data/openings'
import {
  analyzeFullGame,
  detectInputType,
  parsePgnGame,
  validateFenString,
} from './engine/gameAnalyzer'
import { stockfishService } from './engine/stockfishService'
import type {
  AnalyzedMove,
  EngineScore,
  GameMetadata,
  InputMode,
  PositionAnalysis,
} from './types/chess'
import { uciToMoveObj } from './utils/chessHelpers'
import { playChessSound } from './utils/sound'

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

type SidebarTab = 'review' | 'summary' | 'import'

export function App() {
  // Input & Mode state
  const [inputMode, setInputMode] = useState<InputMode>('pgn')
  const [rawInput, setRawInput] = useState<string>(SAMPLE_PRESETS[0].content)
  const [depth, setDepth] = useState<number>(13)
  const [activeTab, setActiveTab] = useState<SidebarTab>('import')
  const [inputError, setInputError] = useState<string | null>(null)

  // Board preferences
  const [orientation, setOrientation] = useState<'w' | 'b'>('w')
  const [boardTheme, setBoardTheme] = useState<BoardTheme>('green')
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true)
  const [showBestMoveArrow, setShowBestMoveArrow] = useState<boolean>(true)

  // PGN game analysis state
  const [initialFen, setInitialFen] = useState<string>(START_FEN)
  const [metadata, setMetadata] = useState<GameMetadata>({
    white: 'Beyaz',
    black: 'Siyah',
  })
  const [analyzedMoves, setAnalyzedMoves] = useState<AnalyzedMove[]>([])
  const [currentPly, setCurrentPly] = useState<number>(0)
  const [whiteAccuracy, setWhiteAccuracy] = useState<number>(0)
  const [blackAccuracy, setBlackAccuracy] = useState<number>(0)
  const [detectedOpening, setDetectedOpening] = useState<string | undefined>()

  // Analysis progress state
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false)
  const [progress, setProgress] = useState<{ done: number; total: number }>({
    done: 0,
    total: 0,
  })
  const abortRef = useRef<{ aborted: boolean }>({ aborted: false })

  // Single FEN analysis state
  const [fenTarget, setFenTarget] = useState<string>(START_FEN)
  const [fenAnalysis, setFenAnalysis] = useState<PositionAnalysis | null>(null)

  // Interactive Sandbox / Best Line playback state
  const [sandboxFen, setSandboxFen] = useState<string | null>(null)
  const [sandboxLastMove, setSandboxLastMove] = useState<{
    from: string
    to: string
  } | null>(null)
  const [sandboxAnalysis, setSandboxAnalysis] =
    useState<PositionAnalysis | null>(null)
  const [isSandboxAnalyzing, setIsSandboxAnalyzing] = useState<boolean>(false)
  const playbackTimerRef = useRef<number | null>(null)
  const [isAutoPlaying, setIsAutoPlaying] = useState<boolean>(false)

  const clearLinePlayback = useCallback(() => {
    if (playbackTimerRef.current !== null) {
      window.clearTimeout(playbackTimerRef.current)
      playbackTimerRef.current = null
    }
  }, [])

  const exitSandbox = useCallback(() => {
    clearLinePlayback()
    setSandboxFen(null)
    setSandboxLastMove(null)
    setSandboxAnalysis(null)
    setIsSandboxAnalyzing(false)
  }, [clearLinePlayback])

  // Current board state derived from mode + ply + sandbox
  const currentMove =
    inputMode === 'pgn' && currentPly > 0
      ? analyzedMoves[currentPly - 1] ?? null
      : null

  const activeFen = useMemo(() => {
    if (sandboxFen) return sandboxFen
    if (inputMode === 'fen') return fenTarget
    if (currentMove) return currentMove.fenAfter
    return initialFen
  }, [sandboxFen, inputMode, fenTarget, currentMove, initialFen])

  const activeScore: EngineScore = useMemo(() => {
    if (sandboxFen && sandboxAnalysis) return sandboxAnalysis.score
    if (inputMode === 'fen' && fenAnalysis) return fenAnalysis.score
    if (currentMove) return currentMove.evalAfter
    if (analyzedMoves[0]) return analyzedMoves[0].evalBefore
    return { type: 'cp', value: 0 }
  }, [sandboxFen, sandboxAnalysis, inputMode, fenAnalysis, currentMove, analyzedMoves])

  const activeLastMove = useMemo(() => {
    if (sandboxFen) return sandboxLastMove
    if (currentMove) return { from: currentMove.from, to: currentMove.to }
    return null
  }, [sandboxFen, sandboxLastMove, currentMove])

  const activeBadge = useMemo(() => {
    if (sandboxFen || inputMode !== 'pgn' || !currentMove) return null
    return {
      square: currentMove.to,
      classification: currentMove.classification,
    }
  }, [sandboxFen, inputMode, currentMove])

  const boardArrows: BoardArrow[] = useMemo(() => {
    const arrows: BoardArrow[] = []
    if (sandboxFen) {
      const best = sandboxAnalysis?.bestMoveUci
      if (best && best.length >= 4) {
        arrows.push({
          from: best.slice(0, 2),
          to: best.slice(2, 4),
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
    sandboxFen,
    sandboxAnalysis,
    inputMode,
    fenAnalysis,
    currentMove,
    showBestMoveArrow,
  ])

  // Play sound for a move
  const triggerMoveSound = useCallback(
    (m: AnalyzedMove | null) => {
      if (!m) return
      if (m.classification === 'brilliant') playChessSound('brilliant', soundEnabled)
      else if (m.classification === 'blunder') playChessSound('blunder', soundEnabled)
      else if (m.san.includes('+') || m.san.includes('#'))
        playChessSound('check', soundEnabled)
      else if (m.captured) playChessSound('capture', soundEnabled)
      else if (m.flags.includes('k') || m.flags.includes('q'))
        playChessSound('castle', soundEnabled)
      else playChessSound('move', soundEnabled)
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

  // Keyboard navigation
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
        if (inputMode === 'pgn') goToPly(currentPly - 1)
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        if (inputMode === 'pgn') goToPly(currentPly + 1)
      } else if (e.key === 'Home') {
        e.preventDefault()
        if (inputMode === 'pgn') goToPly(0)
      } else if (e.key === 'End') {
        e.preventDefault()
        if (inputMode === 'pgn') goToPly(analyzedMoves.length)
      } else if (e.key.toLowerCase() === 'f') {
        setOrientation((o) => (o === 'w' ? 'b' : 'w'))
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [inputMode, currentPly, analyzedMoves.length, goToPly])

  // Auto-play timer for PGN review
  useEffect(() => {
    if (!isAutoPlaying || inputMode !== 'pgn') return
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
  }, [isAutoPlaying, inputMode, currentPly, analyzedMoves, triggerMoveSound])

  // Stop running analysis
  const handleStopAnalysis = () => {
    abortRef.current.aborted = true
    stockfishService.stopActive()
    setIsAnalyzing(false)
  }

  // Start PGN or FEN analysis
  const handleRunAnalysis = async (overrideText?: string, overrideMode?: InputMode) => {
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

    // PGN Mode
    try {
      const parsed = parsePgnGame(textToUse)
      setInputMode('pgn')
      setInitialFen(parsed.initialFen)
      setMetadata(parsed.metadata)
      setAnalyzedMoves([])
      setCurrentPly(0)
      setWhiteAccuracy(0)
      setBlackAccuracy(0)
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
              // Move cursor to ply 1 as soon as first move is ready so user sees live evaluation immediately
              setCurrentPly((prev) => (prev === 0 && allSoFar.length === 1 ? 1 : prev))
            }
          },
        },
        controller
      )

      if (!controller.aborted) {
        setAnalyzedMoves(result.moves)
        setWhiteAccuracy(result.whiteAccuracy)
        setBlackAccuracy(result.blackAccuracy)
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

  // Handle user making manual exploration moves on the board
  const handleUserMove = async (
    from: Square,
    to: Square,
    promotion?: PieceSymbol
  ) => {
    clearLinePlayback()
    setIsAutoPlaying(false)
    try {
      const chess = new Chess(activeFen)
      const moved = chess.move(promotion ? { from, to, promotion } : { from, to })
      if (!moved) return

      const nextFen = chess.fen()
      setSandboxFen(nextFen)
      setSandboxLastMove({ from: moved.from, to: moved.to })
      setSandboxAnalysis(null)
      setIsSandboxAnalyzing(true)

      if (chess.inCheck()) playChessSound('check', soundEnabled)
      else if (moved.captured) playChessSound('capture', soundEnabled)
      else playChessSound('move', soundEnabled)

      if (!isAnalyzing) {
        stockfishService.stopActive()
        const res = await stockfishService.analyzePosition(nextFen, 14, 2, (partial) => {
          setSandboxAnalysis(partial)
        })
        setSandboxAnalysis(res)
      }
      setIsSandboxAnalyzing(false)
    } catch {
      setIsSandboxAnalyzing(false)
    }
  }

  // Step-by-step animated playback of engine's best continuation
  const handlePlayBestContinuation = (fenStart: string, pvUci: string[]) => {
    if (!pvUci.length) return
    clearLinePlayback()
    setIsAutoPlaying(false)

    const chess = new Chess(fenStart)
    setSandboxFen(fenStart)
    setSandboxLastMove(null)
    setSandboxAnalysis(null)

    const steps = pvUci.slice(0, 6)
    let idx = 0

    const stepNext = () => {
      if (idx >= steps.length) {
        // Analyze final position if idle
        if (!isAnalyzing) {
          setIsSandboxAnalyzing(true)
          stockfishService
            .analyzePosition(chess.fen(), 13, 2)
            .then((res) => {
              setSandboxAnalysis(res)
              setIsSandboxAnalyzing(false)
            })
            .catch(() => setIsSandboxAnalyzing(false))
        }
        return
      }

      const parsed = uciToMoveObj(steps[idx])
      if (!parsed) return
      const moved = chess.move(parsed)
      if (!moved) return

      setSandboxFen(chess.fen())
      setSandboxLastMove({ from: moved.from, to: moved.to })
      if (chess.inCheck()) playChessSound('check', soundEnabled)
      else if (moved.captured) playChessSound('capture', soundEnabled)
      else playChessSound('move', soundEnabled)

      idx++
      playbackTimerRef.current = window.setTimeout(stepNext, 650)
    }

    playbackTimerRef.current = window.setTimeout(stepNext, 180)
  }

  const topPlayerName = orientation === 'w' ? metadata.black : metadata.white
  const topPlayerElo = orientation === 'w' ? metadata.blackElo : metadata.whiteElo
  const bottomPlayerName = orientation === 'w' ? metadata.white : metadata.black
  const bottomPlayerElo = orientation === 'w' ? metadata.whiteElo : metadata.blackElo

  return (
    <div className="min-h-screen bg-[#1b1a18] text-[#eceae6] flex flex-col">
      {/* Top Navbar */}
      <header className="border-b border-white/10 bg-[#161513]/95 backdrop-blur sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-3 sm:px-5 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#81b64c] text-[#141311] flex items-center justify-center font-black text-lg shadow-sm shrink-0">
              ♞
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold text-white tracking-tight truncate">
                Satranç Analiz
              </h1>
              <p className="text-[10px] sm:text-[11px] text-neutral-400 truncate">
                Stockfish 19 WASM • Türkçe Taktik Koç
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <select
              value={boardTheme}
              onChange={(e) => setBoardTheme(e.target.value as BoardTheme)}
              aria-label="Tahta Teması"
              className="bg-[#262522] border border-white/10 text-xs text-neutral-200 rounded-lg px-2 py-1.5 focus:outline-none focus:border-[#81b64c] cursor-pointer"
            >
              <option value="green">Yeşil Tahta</option>
              <option value="wood">Ahşap Tahta</option>
              <option value="slate">Gri Tahta</option>
            </select>

            <button
              type="button"
              onClick={() => setSoundEnabled((s) => !s)}
              title={soundEnabled ? 'Sesi Kapat' : 'Sesi Aç'}
              className="p-2 rounded-lg bg-[#262522] hover:bg-[#32302c] border border-white/10 text-neutral-300 transition-colors cursor-pointer"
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
              className="p-2 rounded-lg bg-[#262522] hover:bg-[#32302c] border border-white/10 text-neutral-300 transition-colors cursor-pointer"
            >
              <ArrowLeftRight className="w-4 h-4" />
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

      {/* Main Content Grid */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-5 py-4 lg:py-6 grid grid-cols-1 lg:grid-cols-[minmax(320px,560px)_1fr] gap-5 items-start">
        {/* LEFT COLUMN: EvalBar + Board + Player Strips + Controls */}
        <div className="flex flex-col gap-2.5 w-full max-w-[560px] mx-auto lg:mx-0">
          {/* Top Player Bar */}
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-3.5 h-3.5 rounded-sm border border-white/20 shrink-0 ${
                  orientation === 'w' ? 'bg-[#252421]' : 'bg-[#ecebe7]'
                }`}
              />
              <span className="text-xs sm:text-sm font-bold text-neutral-100 truncate">
                {inputMode === 'fen' ? 'Pozisyon İncelemesi' : topPlayerName}
              </span>
              {inputMode === 'pgn' && topPlayerElo && (
                <span className="text-xs text-neutral-500 font-mono-chess">
                  ({topPlayerElo})
                </span>
              )}
            </div>
            {isAnalyzing && (
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#81b64c]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                {inputMode === 'pgn'
                  ? `Analiz: ${progress.done}/${progress.total}`
                  : 'Stockfish Hesaplıyor...'}
              </div>
            )}
          </div>

          {/* EvalBar + ChessBoard */}
          <div className="flex items-stretch gap-2.5">
            <EvalBar score={activeScore} orientation={orientation} />
            <div className="flex-1 min-w-0">
              <ChessBoard
                fen={activeFen}
                orientation={orientation}
                theme={boardTheme}
                lastMove={activeLastMove}
                moveBadge={activeBadge}
                arrows={boardArrows}
                interactive
                onUserMove={handleUserMove}
              />
            </div>
          </div>

          {/* Bottom Player Bar */}
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-3.5 h-3.5 rounded-sm border border-white/20 shrink-0 ${
                  orientation === 'w' ? 'bg-[#ecebe7]' : 'bg-[#252421]'
                }`}
              />
              <span className="text-xs sm:text-sm font-bold text-neutral-100 truncate">
                {inputMode === 'fen'
                  ? activeFen.split(' ')[1] === 'b'
                    ? 'Sıra: Siyah'
                    : 'Sıra: Beyaz'
                  : bottomPlayerName}
              </span>
              {inputMode === 'pgn' && bottomPlayerElo && (
                <span className="text-xs text-neutral-500 font-mono-chess">
                  ({bottomPlayerElo})
                </span>
              )}
            </div>

            {sandboxFen && (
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

          {/* Navigation Controls (for PGN mode) */}
          {inputMode === 'pgn' && analyzedMoves.length > 0 && (
            <div className="grid grid-cols-5 gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => goToPly(0)}
                disabled={currentPly === 0 && !sandboxFen}
                title="Başa Dön"
                className="h-10 rounded-lg bg-[#262522] hover:bg-[#32302c] disabled:opacity-35 flex items-center justify-center border border-white/8 transition-colors cursor-pointer disabled:cursor-default"
              >
                <ChevronsLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => goToPly(currentPly - 1)}
                disabled={currentPly === 0 && !sandboxFen}
                title="Önceki Hamle (Sol Ok)"
                className="h-10 rounded-lg bg-[#262522] hover:bg-[#32302c] disabled:opacity-35 flex items-center justify-center border border-white/8 transition-colors cursor-pointer disabled:cursor-default"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  exitSandbox()
                  setIsAutoPlaying((p) => !p)
                }}
                title={isAutoPlaying ? 'Duraklat' : 'Otomatik Oynat'}
                className="h-10 rounded-lg bg-[#262522] hover:bg-[#32302c] flex items-center justify-center border border-white/8 transition-colors cursor-pointer"
              >
                {isAutoPlaying ? (
                  <Pause className="w-4 h-4 text-[#81b64c]" />
                ) : (
                  <Play className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() => goToPly(currentPly + 1)}
                disabled={currentPly >= analyzedMoves.length && !sandboxFen}
                title="Sonraki Hamle (Sağ Ok)"
                className="h-10 rounded-lg bg-[#262522] hover:bg-[#32302c] disabled:opacity-35 flex items-center justify-center border border-white/8 transition-colors cursor-pointer disabled:cursor-default"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => goToPly(analyzedMoves.length)}
                disabled={currentPly >= analyzedMoves.length && !sandboxFen}
                title="Sona Git"
                className="h-10 rounded-lg bg-[#262522] hover:bg-[#32302c] disabled:opacity-35 flex items-center justify-center border border-white/8 transition-colors cursor-pointer disabled:cursor-default"
              >
                <ChevronsRight className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Tabs + Coach + Chart + Move List + Import */}
        <div className="flex flex-col gap-3 min-w-0 w-full">
          {/* Progress Bar when analyzing */}
          {isAnalyzing && inputMode === 'pgn' && (
            <div className="rounded-xl bg-[#262522] border border-[#81b64c]/35 p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-neutral-200 flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-[#81b64c] animate-pulse" />
                  Stockfish 19 oyunu inceliyor ({progress.done} / {progress.total} yarı hamle)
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
          <div className="grid grid-cols-3 p-1 rounded-xl bg-[#161513] border border-white/10 gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('review')}
              className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'review'
                  ? 'bg-[#262522] text-white shadow-sm'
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
                  ? 'bg-[#262522] text-white shadow-sm'
                  : 'text-neutral-400 hover:text-neutral-200'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              Özet
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('import')}
              className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'import'
                  ? 'bg-[#262522] text-white shadow-sm'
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
                isSandbox={Boolean(sandboxFen)}
                sandboxAnalysis={sandboxAnalysis}
                isAnalyzingEngine={isAnalyzing || isSandboxAnalyzing}
                showBestMoveArrow={showBestMoveArrow}
                onToggleBestMoveArrow={() => setShowBestMoveArrow((v) => !v)}
                onPlayBestContinuation={handlePlayBestContinuation}
                onExitSandbox={exitSandbox}
              />

              {inputMode === 'pgn' && (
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
              detectedOpening={detectedOpening}
            />
          )}

          {/* TAB 3: IMPORT PGN / FEN */}
          {activeTab === 'import' && (
            <div className="rounded-xl bg-[#262522] border border-white/10 p-4 space-y-4">
              <div>
                <h2 className="text-sm sm:text-base font-bold text-white">
                  PGN veya FEN Yapıştır & Analiz Et
                </h2>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Chess.com veya Lichess&apos;ten kopyaladığınız PGN oyununu ya da tek bir
                  pozisyonun FEN kodunu yapıştırın. Sistem türünü otomatik tanır.
                </p>
              </div>

              {/* Depth & Mode Selector */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-400 mb-1">
                    Girdi Türü
                  </label>
                  <select
                    value={inputMode}
                    onChange={(e) => setInputMode(e.target.value as InputMode)}
                    className="w-full bg-[#191815] border border-white/10 rounded-lg px-2.5 py-2 text-xs text-neutral-200 focus:outline-none focus:border-[#81b64c]"
                  >
                    <option value="pgn">Oyun Analizi (PGN)</option>
                    <option value="fen">Pozisyon Analizi (FEN)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-neutral-400 mb-1">
                    Stockfish Derinliği
                  </label>
                  <select
                    value={depth}
                    onChange={(e) => setDepth(Number(e.target.value))}
                    className="w-full bg-[#191815] border border-white/10 rounded-lg px-2.5 py-2 text-xs text-neutral-200 focus:outline-none focus:border-[#81b64c]"
                  >
                    <option value={10}>Hızlı (Derinlik 10)</option>
                    <option value={13}>Dengeli — Önerilen (Derinlik 13)</option>
                    <option value={16}>Derin Analiz (Derinlik 16)</option>
                  </select>
                </div>
              </div>

              {/* Paste Textarea */}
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
                  className="w-full rounded-lg bg-[#161513] border border-white/12 p-3 text-xs font-mono-chess text-neutral-200 placeholder:text-neutral-600 focus:outline-none focus:border-[#81b64c] resize-y"
                />
                {inputError && (
                  <p className="mt-1.5 text-xs font-semibold text-red-400">
                    {inputError}
                  </p>
                )}
              </div>

              {/* Main Analyze Action */}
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

              {/* Sample Presets */}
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
                      className="text-left p-2.5 rounded-lg bg-[#1b1a17] hover:bg-[#2c2a25] border border-white/8 transition-colors cursor-pointer"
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
    </div>
  )
}

export default App
