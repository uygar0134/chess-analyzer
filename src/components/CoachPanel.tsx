import { ArrowRight, Eye, Lightbulb, Sparkles, Swords, Target } from 'lucide-react'
import type { AnalyzedMove, PositionAnalysis } from '../types/chess'
import {
  CLASSIFICATION_META,
  formatScore,
  formatScoreVerboseTr,
} from '../utils/chessHelpers'

interface CoachPanelProps {
  mode: 'pgn' | 'fen'
  currentMove: AnalyzedMove | null
  fenAnalysis: PositionAnalysis | null
  isSandbox: boolean
  sandboxAnalysis: PositionAnalysis | null
  isAnalyzingEngine: boolean
  showBestMoveArrow: boolean
  onToggleBestMoveArrow: () => void
  onPlayBestContinuation: (fenStart: string, pvUci: string[]) => void
  onExitSandbox: () => void
}

export function CoachPanel({
  mode,
  currentMove,
  fenAnalysis,
  isSandbox,
  sandboxAnalysis,
  isAnalyzingEngine,
  showBestMoveArrow,
  onToggleBestMoveArrow,
  onPlayBestContinuation,
  onExitSandbox,
}: CoachPanelProps) {
  // 1. Sandbox exploration mode (user moved pieces manually on board)
  if (isSandbox) {
    const score = sandboxAnalysis?.score ?? { type: 'cp' as const, value: 0 }
    return (
      <div className="rounded-xl bg-[#262522] border border-sky-500/35 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-md bg-sky-500/20 text-sky-300 text-xs font-bold">
              Serbest İnceleme
            </span>
            <span className="text-xs text-neutral-400">
              Tahta üzerinde deneme varyantı
            </span>
          </div>
          <button
            type="button"
            onClick={onExitSandbox}
            className="text-xs font-semibold px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/15 text-neutral-200 transition-colors cursor-pointer"
          >
            Ana Analize Dön
          </button>
        </div>

        {isAnalyzingEngine && !sandboxAnalysis ? (
          <p className="text-xs text-neutral-400 animate-pulse">
            Stockfish 19 bu varyantı hesaplıyor...
          </p>
        ) : sandboxAnalysis ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold text-neutral-200">
                {formatScoreVerboseTr(score)}
              </span>
              <span className="font-mono-chess font-bold px-2 py-0.5 rounded bg-black/30 text-white text-xs">
                {formatScore(score)} (D{sandboxAnalysis.depth})
              </span>
            </div>
            {sandboxAnalysis.lines.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <p className="text-[11px] uppercase tracking-wider font-semibold text-neutral-400">
                  Motorun En İyi Devam Yolları
                </p>
                {sandboxAnalysis.lines.map((line) => (
                  <button
                    key={line.multipv}
                    type="button"
                    onClick={() =>
                      onPlayBestContinuation(sandboxAnalysis.fen, line.pv)
                    }
                    className="w-full text-left flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#1d1c19] hover:bg-[#312f2b] transition-colors text-xs cursor-pointer"
                  >
                    <span className="font-mono-chess font-bold px-1.5 py-0.5 rounded bg-white/10 text-neutral-100 shrink-0">
                      {formatScore(line.score)}
                    </span>
                    <span className="font-mono-chess text-neutral-300 truncate">
                      {line.pvSan.join(' ')}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </div>
    )
  }

  // 2. Single FEN analysis mode
  if (mode === 'fen') {
    if (!fenAnalysis && isAnalyzingEngine) {
      return (
        <div className="rounded-xl bg-[#262522] border border-white/10 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-neutral-200">
            <Sparkles className="w-4 h-4 text-[#81b64c] animate-spin" />
            Stockfish 19 pozisyonu derinlemesine inceliyor...
          </div>
          <p className="text-xs text-neutral-400 mt-1">
            En güçlü 3 devam yolu ve taktik değerlendirme hesaplanıyor.
          </p>
        </div>
      )
    }

    if (!fenAnalysis) {
      return (
        <div className="rounded-xl bg-[#262522] border border-white/10 p-4 text-xs text-neutral-400">
          Bir FEN dizilimi yapıştırıp &ldquo;Analiz Et&rdquo; butonuna tıklayın.
        </div>
      )
    }

    return (
      <div className="rounded-xl bg-[#262522] border border-white/10 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-[#81b64c]/20 border border-[#81b64c]/40 flex items-center justify-center text-[#81b64c]">
              <Target className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">
                En İyi Hamle: {fenAnalysis.bestMoveSan || '—'}
              </h3>
              <p className="text-xs text-neutral-400">
                {formatScoreVerboseTr(fenAnalysis.score)} • Derinlik {fenAnalysis.depth}
              </p>
            </div>
          </div>
          {fenAnalysis.bestMoveUci && (
            <button
              type="button"
              onClick={() =>
                onPlayBestContinuation(
                  fenAnalysis.fen,
                  fenAnalysis.lines[0]?.pv ?? [fenAnalysis.bestMoveUci]
                )
              }
              className="flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-[#81b64c] hover:bg-[#90c75a] text-[#141311] transition-colors cursor-pointer shrink-0"
            >
              <Eye className="w-3.5 h-3.5" />
              Devamını Oynat
            </button>
          )}
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px] uppercase tracking-wider font-semibold text-neutral-400">
            Stockfish 19 En İyi Varyantlar
          </p>
          {fenAnalysis.lines.map((line) => (
            <button
              key={line.multipv}
              type="button"
              onClick={() => onPlayBestContinuation(fenAnalysis.fen, line.pv)}
              className="w-full text-left flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-[#1d1c19] hover:bg-[#302e2a] border border-white/5 transition-colors text-xs cursor-pointer"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-[10px] font-bold text-neutral-500 w-3">
                  #{line.multipv}
                </span>
                <span className="font-mono-chess font-bold px-1.5 py-0.5 rounded bg-white/10 text-white shrink-0">
                  {formatScore(line.score)}
                </span>
                <span className="font-mono-chess text-neutral-200 truncate">
                  {line.pvSan.join(' ')}
                </span>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
            </button>
          ))}
        </div>
      </div>
    )
  }

  // 3. PGN Mode: Start position (ply 0)
  if (!currentMove) {
    return (
      <div className="rounded-xl bg-[#262522] border border-white/10 p-4 space-y-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-[#81b64c]/15 border border-[#81b64c]/35 flex items-center justify-center text-[#81b64c]">
            <Swords className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">Başlangıç Pozisyonu</h3>
            <p className="text-xs text-neutral-400">
              Hamleleri görmek için sağ ok tuşuna basın veya listeden bir hamle seçin.
            </p>
          </div>
        </div>
      </div>
    )
  }

  const meta = CLASSIFICATION_META[currentMove.classification]
  const isSuboptimal = [
    'inaccuracy',
    'mistake',
    'miss',
    'blunder',
    'good',
  ].includes(currentMove.classification)
  const hasBetterAlternative =
    Boolean(currentMove.bestMoveSan) &&
    currentMove.bestMoveSan !== currentMove.san &&
    (isSuboptimal || Boolean(currentMove.bestMoveReason))

  return (
    <div
      className="rounded-xl bg-[#262522] border p-4 space-y-3 transition-colors"
      style={{ borderColor: meta.border }}
    >
      {/* Header Row */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div
            style={{ backgroundColor: meta.color }}
            className="w-9 h-9 rounded-lg flex items-center justify-center text-white font-extrabold text-sm shadow-md shrink-0"
          >
            {meta.symbol}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm sm:text-base font-bold text-white leading-tight">
                {currentMove.headline}
              </h3>
            </div>
            <div className="flex items-center gap-2 mt-0.5 flex-wrap">
              <span
                style={{ color: meta.color }}
                className="text-xs font-bold"
              >
                {meta.label}
              </span>
              <span className="text-neutral-600 text-xs">•</span>
              <span className="text-xs text-neutral-400">
                {currentMove.moveNumber}.{' '}
                {currentMove.color === 'w' ? 'Beyaz' : 'Siyah'} hamlesi
              </span>
              <span className="text-neutral-600 text-xs">•</span>
              <span className="text-xs font-mono-chess font-semibold text-neutral-300">
                {formatScore(currentMove.evalAfter)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Opening name badge if any */}
      {currentMove.openingName && (
        <div className="text-xs font-medium px-2.5 py-1.5 rounded-lg bg-[#a88865]/15 border border-[#a88865]/30 text-[#d8b998]">
          Açılış: <span className="font-semibold">{currentMove.openingName}</span>
        </div>
      )}

      {/* Tactical Tags */}
      {currentMove.tacticalTags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {currentMove.tacticalTags.map((tag) => (
            <span
              key={tag}
              className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-white/8 text-neutral-200 border border-white/10"
            >
              {tag}
            </span>
          ))}
        </div>
      )}

      {/* Turkish Coach Explanation */}
      <p className="text-xs sm:text-sm text-neutral-200 leading-relaxed">
        {currentMove.explanation}
      </p>

      {/* Best Move Recommendation Box for Mistakes/Blunders/Inaccuracies/Misses */}
      {hasBetterAlternative && (
        <div className="rounded-lg bg-[#81b64c]/12 border border-[#81b64c]/35 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#a4da6d]">
              <Lightbulb className="w-4 h-4 shrink-0" />
              <span>
                En İyi Hamle:{' '}
                <span className="font-mono-chess text-white bg-[#81b64c]/30 px-1.5 py-0.5 rounded">
                  {currentMove.bestMoveSan}
                </span>
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onToggleBestMoveArrow}
                className={`text-[11px] font-semibold px-2 py-1 rounded-md transition-colors cursor-pointer ${
                  showBestMoveArrow
                    ? 'bg-[#81b64c] text-[#141311]'
                    : 'bg-white/10 text-neutral-300 hover:bg-white/15'
                }`}
              >
                {showBestMoveArrow ? 'Ok Açık' : 'Oku Göster'}
              </button>
              {currentMove.bestLineUci.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    onPlayBestContinuation(
                      currentMove.fenBefore,
                      currentMove.bestLineUci
                    )
                  }
                  className="flex items-center gap-1 text-[11px] font-semibold px-2 py-1 rounded-md bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                >
                  <Eye className="w-3 h-3" />
                  Devamını İzle
                </button>
              )}
            </div>
          </div>

          {currentMove.bestMoveReason && (
            <p className="text-xs text-neutral-200 leading-relaxed">
              {currentMove.bestMoveReason}
            </p>
          )}

          {currentMove.bestLineSan.length > 1 && (
            <div className="text-[11px] font-mono-chess text-neutral-400 bg-black/25 rounded px-2 py-1 truncate">
              Devam yolu: {currentMove.bestLineSan.join(' ')}
            </div>
          )}
        </div>
      )}

      {/* Top 2 Engine Lines */}
      {currentMove.topLines.length > 0 && (
        <div className="pt-1 border-t border-white/8 space-y-1">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
            Hamle Öncesi Stockfish Önerileri
          </div>
          {currentMove.topLines.map((line) => (
            <button
              key={line.multipv}
              type="button"
              onClick={() =>
                onPlayBestContinuation(currentMove.fenBefore, line.pv)
              }
              className="w-full text-left flex items-center gap-2 px-2 py-1 rounded bg-[#1c1b18] hover:bg-[#2c2a26] transition-colors text-[11px] cursor-pointer"
            >
              <span className="font-mono-chess font-bold text-neutral-200 w-12 shrink-0">
                {formatScore(line.score)}
              </span>
              <span className="font-mono-chess text-neutral-400 truncate">
                {line.pvSan.join(' ')}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
