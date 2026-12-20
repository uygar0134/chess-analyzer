import { Chess } from 'chess.js'
import type { EngineLine, EngineScore, PositionAnalysis } from '../types/chess'
import {
  getTurnFromFen,
  normalizeScoreForWhite,
  uciLineToSan,
} from '../utils/chessHelpers'

export type EngineFlavor = 'full' | 'lite'

interface PendingSearch {
  id: number
  fen: string
  depth: number
  multiPv: number
  aborted: boolean
  onProgress?: (partial: PositionAnalysis) => void
  resolve: (analysis: PositionAnalysis) => void
  reject: (err: Error) => void
}

type DownloadListener = (state: {
  flavor: EngineFlavor
  percent: number
  loading: boolean
}) => void

class StockfishService {
  private worker: Worker | null = null
  private readyPromise: Promise<void> | null = null
  private flavor: EngineFlavor = 'full'
  private currentMultiPv = 2
  private activeSearch: PendingSearch | null = null
  private searchCounter = 0
  private latestRequestedId = 0
  private queue: Promise<void> = Promise.resolve()

  private linesMap = new Map<number, EngineLine>()
  private highestDepth = 0
  private downloadListeners = new Set<DownloadListener>()
  private downloadPercent = 0
  private isDownloading = false
  private readyResolve: (() => void) | null = null

  public getFlavor(): EngineFlavor {
    return this.flavor
  }

  public setFlavor(next: EngineFlavor): void {
    if (this.flavor === next) return
    this.stopActive()
    if (this.worker) {
      this.worker.terminate()
      this.worker = null
    }
    this.readyPromise = null
    this.activeSearch = null
    this.flavor = next
    this.downloadPercent = 0
    this.isDownloading = false
    this.emitDownload()
  }

  public onDownloadChange(listener: DownloadListener): () => void {
    this.downloadListeners.add(listener)
    listener({
      flavor: this.flavor,
      percent: this.downloadPercent,
      loading: this.isDownloading,
    })
    return () => {
      this.downloadListeners.delete(listener)
    }
  }

  private emitDownload() {
    for (const l of this.downloadListeners) {
      l({
        flavor: this.flavor,
        percent: this.downloadPercent,
        loading: this.isDownloading,
      })
    }
  }

  private ensureInit(): Promise<void> {
    if (this.readyPromise) return this.readyPromise

    const activeFlavor = this.flavor
    this.downloadPercent = 0
    this.isDownloading = false

    this.readyPromise = new Promise<void>((resolve, reject) => {
      try {
        const baseUrl = import.meta.env.BASE_URL || './'
        const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`
        const workerFile =
          activeFlavor === 'full'
            ? 'stockfish-full-worker.js'
            : 'stockfish-19-lite-single.js'
        const workerUrl = `${normalizedBase}stockfish/${workerFile}`
        const worker = new Worker(workerUrl)
        this.worker = worker

        let uciOk = false
        let resolved = false

        const onInitMessage = (ev: MessageEvent<unknown>) => {
          if (
            ev.data &&
            typeof ev.data === 'object' &&
            '__downloadProgress' in ev.data
          ) {
            const p = Number(
              (ev.data as { __downloadProgress: number }).__downloadProgress
            )
            this.isDownloading = p < 1
            this.downloadPercent = Math.max(0, Math.min(1, p))
            this.emitDownload()
            return
          }

          const line = typeof ev.data === 'string' ? ev.data : String(ev.data)
          if (!uciOk && line.includes('uciok')) {
            uciOk = true
            const hashMb = activeFlavor === 'full' ? 128 : 32
            worker.postMessage(`setoption name Hash value ${hashMb}`)
            worker.postMessage(`setoption name MultiPV value ${this.currentMultiPv}`)
            worker.postMessage('isready')
            return
          }
          if (uciOk && !resolved && line.includes('readyok')) {
            resolved = true
            this.isDownloading = false
            this.downloadPercent = 1
            this.emitDownload()
            worker.removeEventListener('message', onInitMessage)
            worker.addEventListener('message', this.handleMessage)
            resolve()
          }
        }

        worker.addEventListener('message', onInitMessage)
        worker.addEventListener('error', (err) => {
          if (!resolved) {
            this.isDownloading = false
            this.emitDownload()
            this.readyPromise = null
            reject(new Error(err.message || 'Stockfish motoru yüklenemedi'))
          }
        })

        worker.postMessage('uci')
      } catch (err) {
        this.isDownloading = false
        this.emitDownload()
        this.readyPromise = null
        reject(err instanceof Error ? err : new Error(String(err)))
      }
    })

    return this.readyPromise
  }

  private handleMessage = (ev: MessageEvent<unknown>) => {
    if (
      ev.data &&
      typeof ev.data === 'object' &&
      '__downloadProgress' in ev.data
    ) {
      return
    }
    const line = typeof ev.data === 'string' ? ev.data : String(ev.data)
    if (line.includes('readyok') && this.readyResolve) {
      const done = this.readyResolve
      this.readyResolve = null
      done()
      return
    }

    const search = this.activeSearch
    if (!search) return

    if (search.aborted) {
      if (line.startsWith('bestmove ')) {
        this.activeSearch = null
        search.reject(new Error('ABORTED'))
      }
      return
    }

    if (line.startsWith('info ')) {
      this.parseInfoLine(line, search)
    } else if (line.startsWith('bestmove ')) {
      const parts = line.split(/\s+/)
      const bestMoveUci = parts[1] && parts[1] !== '(none)' ? parts[1] : ''
      const analysis = this.buildAnalysis(search.fen, bestMoveUci)
      this.activeSearch = null
      search.resolve(analysis)
    }
  }

  private parseInfoLine(line: string, search: PendingSearch) {
    if (line.includes(' upperbound') || line.includes(' lowerbound')) {
      return
    }

    const depthMatch = line.match(/\bdepth\s+(\d+)/)
    const multipvMatch = line.match(/\bmultipv\s+(\d+)/)
    const scoreMatch = line.match(/\bscore\s+(cp|mate)\s+(-?\d+)/)
    const pvMatch = line.match(/\bpv\s+(.+)$/)

    if (!depthMatch || !scoreMatch || !pvMatch) return

    const depth = parseInt(depthMatch[1], 10)
    const multipv = multipvMatch ? parseInt(multipvMatch[1], 10) : 1
    const rawType = scoreMatch[1] as 'cp' | 'mate'
    const rawVal = parseInt(scoreMatch[2], 10)
    const pvUci = pvMatch[1].trim().split(/\s+/).filter(Boolean)

    if (pvUci.length === 0) return

    const turn = getTurnFromFen(search.fen)
    const score = normalizeScoreForWhite(rawType, rawVal, turn)
    const pvSan = uciLineToSan(search.fen, pvUci, 6)

    if (depth > this.highestDepth) {
      this.highestDepth = depth
    }

    const prev = this.linesMap.get(multipv)
    if (!prev || depth >= prev.depth) {
      this.linesMap.set(multipv, {
        multipv,
        depth,
        score,
        pv: pvUci,
        pvSan,
      })
    }

    if (search.onProgress && multipv === 1) {
      const partial = this.buildAnalysis(search.fen, pvUci[0] || '')
      search.onProgress(partial)
    }
  }

  private buildAnalysis(fen: string, bestMoveUci: string): PositionAnalysis {
    const all = Array.from(this.linesMap.values()).sort(
      (a, b) => a.multipv - b.multipv
    )
    const top = all[0]
    const topDepth = top?.depth ?? 0
    // Drop stale secondary lines left behind from much shallower iterations
    const lines = all.filter(
      (x) => x.multipv === 1 || x.depth >= topDepth - 1
    )

    const resolvedBestUci = bestMoveUci || top?.pv[0] || ''
    const bestMoveSan =
      top?.pvSan[0] ||
      (resolvedBestUci ? uciLineToSan(fen, [resolvedBestUci], 1)[0] || resolvedBestUci : '')

    const fallbackScore: EngineScore = top?.score ?? { type: 'cp', value: 0 }

    return {
      fen,
      depth: this.highestDepth || topDepth,
      bestMoveUci: resolvedBestUci,
      bestMoveSan,
      lines,
      score: fallbackScore,
    }
  }

  public stopActive(): void {
    this.latestRequestedId++
    if (this.activeSearch && !this.activeSearch.aborted) {
      this.activeSearch.aborted = true
      this.worker?.postMessage('stop')
    }
  }

  public analyzePosition(
    fen: string,
    depth = 15,
    multiPv = 2,
    onProgress?: (partial: PositionAnalysis) => void,
    movetimeMs?: number
  ): Promise<PositionAnalysis> {
    try {
      const chess = new Chess(fen)
      if (chess.isCheckmate()) {
        return Promise.resolve({
          fen,
          depth,
          bestMoveUci: '',
          bestMoveSan: '',
          lines: [],
          score: {
            type: 'mate' as const,
            value: chess.turn() === 'w' ? -1 : 1,
          },
        })
      }
      if (chess.isDraw() || chess.isStalemate()) {
        return Promise.resolve({
          fen,
          depth,
          bestMoveUci: '',
          bestMoveSan: '',
          lines: [],
          score: { type: 'cp', value: 0 },
        })
      }
    } catch {
      return Promise.reject(new Error('Geçersiz FEN dizilimi'))
    }

    const requestId = ++this.latestRequestedId

    const run = async (): Promise<PositionAnalysis> => {
      if (requestId !== this.latestRequestedId) {
        throw new Error('ABORTED')
      }

      await this.ensureInit()
      if (!this.worker) throw new Error('Stockfish worker hazır değil')
      if (requestId !== this.latestRequestedId) {
        throw new Error('ABORTED')
      }

      if (this.currentMultiPv !== multiPv) {
        this.currentMultiPv = multiPv
        this.worker.postMessage(`setoption name MultiPV value ${multiPv}`)
        await new Promise<void>((res) => {
          this.readyResolve = res
          this.worker?.postMessage('isready')
        })
        if (requestId !== this.latestRequestedId) {
          throw new Error('ABORTED')
        }
      }

      this.linesMap.clear()
      this.highestDepth = 0

      return new Promise<PositionAnalysis>((resolve, reject) => {
        const id = ++this.searchCounter
        this.activeSearch = {
          id,
          fen,
          depth,
          multiPv,
          aborted: false,
          onProgress,
          resolve,
          reject,
        }
        this.worker?.postMessage(`position fen ${fen}`)
        const goCmd = movetimeMs
          ? `go depth ${depth} movetime ${movetimeMs}`
          : `go depth ${depth}`
        this.worker?.postMessage(goCmd)
      })
    }

    const next = this.queue.then(run, run)
    this.queue = next.then(
      () => undefined,
      () => undefined
    )
    return next
  }

  public async newGame(): Promise<void> {
    this.stopActive()
    const runReset = async () => {
      await this.ensureInit()
      if (!this.worker) return
      this.worker.postMessage('ucinewgame')
      await new Promise<void>((res) => {
        this.readyResolve = res
        this.worker?.postMessage('isready')
      })
    }
    const next = this.queue.then(runReset, runReset)
    this.queue = next.then(
      () => undefined,
      () => undefined
    )
    return next
  }
}

export const stockfishService = new StockfishService()
