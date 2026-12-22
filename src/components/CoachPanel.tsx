import {
  ArrowRight,
  BarChart2,
  Eye,
  Lightbulb,
  Loader2,
  RotateCcw,
  Sparkles,
  Swords,
  Target,
} from 'lucide-react'
import type {
  AnalyzedMove,
  PositionAnalysis,
  SandboxStep,
} from '../types/chess'
import {
  CLASSIFICATION_META,
  formatScore,
  formatScoreVerboseTr,
} from '../utils/chessHelpers'
import { ClassificationBadge } from './ClassificationBadge'

interface CoachPanelProps {
  mode: 'pgn' | 'fen'
  currentMove: AnalyzedMove | null
  fenAnalysis: PositionAnalysis | null
  sandboxSteps: SandboxStep[]
  sandboxIndex: number
  isAnalyzingEngine: boolean
  showBestMoveArrow: boolean
  onToggleBestMoveArrow: () => void
  onPlayBestContinuation: (fenStart: string, pvUci: string[]) => void
  onSelectSandboxIndex: (idx: number) => void
  onPromoteSandboxToAnalysis: () => void
  onExitSandbox: () => void
}

function MoveReviewCard({
  move,
  showBestMoveArrow,
  onToggleBestMoveArrow,
  onPlayBestContinuation,
}: {
  move: AnalyzedMove
  showBestMoveArrow: boolean
  onToggleBestMoveArrow: () => void
  onPlayBestContinuation: (fenStart: string, pvUci: string[]) => void
}) {
  const meta = CLASSIFICATION_META[move.classification]
  const isSuboptimal = [
    'inaccuracy',
    'mistake',
    'miss',
    'blunder',
    'good',
  ].includes(move.classification)
  const hasBetterAlternative =
    Boolean(move.bestMoveSan) &&
    move.bestMoveSan !== move.san &&
    (isSuboptimal || Boolean(move.bestMoveReason))

  return (
    <div
      className="rounded-xl bg-[#262522] border overflow-hidden transition-colors shadow-lg"
      style={{ borderColor: meta.border }}
    >
      {/* Hero Banner with Glossy Emblem & Gradient Accent */}
      <div
        className="px-4 py-3.5 flex items-center gap-3.5 border-b border-white/8"
        style={{
          background: `linear-gradient(135deg, ${meta.bg} 0%, rgba(38, 37, 34, 0.4) 70%)`,
        }}
      >
        <ClassificationBadge
          classification={move.classification}
          size="lg"
          animated
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              style={{ color: meta.color }}
              className="text-[11px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-black/30 border border-white/10"
            >
              {meta.label}
            </span>
            <span className="text-xs text-neutral-400">
              {move.moveNumber}. {move.color === 'w' ? 'Beyaz' : 'Siyah'}
            </span>
            <span className="ml-auto text-xs font-mono-chess font-bold px-2 py-0.5 rounded bg-black/35 text-neutral-100">
              {formatScore(move.evalAfter)}
            </span>
          </div>
          <h3 className="text-base sm:text-lg font-extrabold text-white leading-snug mt-1">
            {move.headline}
          </h3>
        </div>
      </div>

      <div className="p-4 space-y-3">
        {/* Opening name badge if any */}
        {move.openingName && (
          <div className="text-xs font-medium px-2.5 py-1.5 rounded-lg bg-[#a88865]/15 border border-[#a88865]/30 text-[#d8b998]">
            Açılış: <span className="font-semibold">{move.openingName}</span>
          </div>
        )}

        {/* Transparent Classification Reason & Move Accuracy */}
        {move.classificationReason && (
          <div className="text-[11px] px-2.5 py-1.5 rounded-lg bg-black/25 border border-white/8 text-neutral-300 flex items-center justify-between gap-2 flex-wrap">
            <span>{move.classificationReason}</span>
            <span className="font-mono-chess font-bold text-neutral-200 shrink-0">
              Hamle Doğruluğu: %{move.accuracy.toFixed(1)}
            </span>
          </div>
        )}

        {/* Tactical Tags */}
        {move.tacticalTags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {move.tacticalTags.map((tag) => (
              <span
                key={tag}
                className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/8 text-neutral-200 border border-white/10"
              >
                {tag}
              </span>
            ))}
          </div>
        )}

        {/* Turkish Coach Explanation */}
        <p className="text-sm sm:text-[15px] text-neutral-100 leading-relaxed">
          {move.explanation}
        </p>

        {/* Best Move Recommendation Box */}
        {hasBetterAlternative && (
          <div className="rounded-lg bg-[#81b64c]/12 border border-[#81b64c]/35 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#a4da6d]">
                <Lightbulb className="w-4 h-4 shrink-0" />
                <span>
                  En İyi Hamle:{' '}
                  <span className="font-mono-chess text-white bg-[#81b64c]/30 px-1.5 py-0.5 rounded">
                    {move.bestMoveSan}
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
                {move.bestLineUci.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      onPlayBestContinuation(move.fenBefore, move.bestLineUci)
                    }
                    className="flex items-center gap-1 text-[11px] font-semibold px-2 py-1 rounded-md bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                  >
                    <Eye className="w-3 h-3" />
                    Devamını İzle
                  </button>
                )}
              </div>
            </div>

            {move.bestMoveReason && (
              <p className="text-[13px] sm:text-sm text-neutral-100 leading-relaxed">
                {move.bestMoveReason}
              </p>
            )}

            {move.bestLineSan.length > 1 && (
              <div className="text-[11px] font-mono-chess text-neutral-400 bg-black/25 rounded px-2 py-1 truncate">
                Devam yolu: {move.bestLineSan.join(' ')}
              </div>
            )}
          </div>
        )}

        {/* Top Engine Lines */}
        {move.topLines.length > 0 && (
          <div className="pt-1.5 border-t border-white/8 space-y-1">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
              Hamle Öncesi Stockfish Önerileri
            </div>
            {move.topLines.map((line) => (
              <button
                key={line.multipv}
                type="button"
                onClick={() => onPlayBestContinuation(move.fenBefore, line.pv)}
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
    </div>
  )
}

export function CoachPanel({
  mode,
  currentMove,
  fenAnalysis,
  sandboxSteps,
  sandboxIndex,
  isAnalyzingEngine,
  showBestMoveArrow,
  onToggleBestMoveArrow,
  onPlayBestContinuation,
  onSelectSandboxIndex,
  onPromoteSandboxToAnalysis,
  onExitSandbox,
}: CoachPanelProps) {
  const isSandbox = sandboxSteps.length > 0

  // 1. Sandbox exploration mode with history, move classifications & promote-to-analysis
  if (isSandbox) {
    const activeStep = sandboxSteps[sandboxIndex]
    const stepMove = activeStep?.move ?? null
    const stepEval = activeStep?.positionEval ?? null
    const playedCount = sandboxSteps.length - 1

    return (
      <div className="space-y-3">
        {/* Sandbox Header & Actions Bar */}
        <div className="rounded-xl bg-[#262522] border border-sky-500/35 p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-md bg-sky-500/20 text-sky-300 text-xs font-bold">
                Serbest İnceleme
              </span>
              <span className="text-xs text-neutral-400">
                {playedCount > 0
                  ? `${playedCount} deneme hamlesi (${sandboxIndex}/${playedCount})`
                  : 'Tahtada hamle oynayarak deneyin'}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {playedCount > 0 && (
                <button
                  type="button"
                  onClick={onPromoteSandboxToAnalysis}
                  className="flex items-center gap-1 text-xs font-bold px-2.5 py-1.5 rounded-md bg-[#81b64c] hover:bg-[#90c75a] text-[#141311] transition-colors cursor-pointer"
                >
                  <BarChart2 className="w-3.5 h-3.5" />
                  Tam Analize Aktar
                </button>
              )}
              <button
                type="button"
                onClick={onExitSandbox}
                className="flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-md bg-white/10 hover:bg-white/15 text-neutral-200 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Ana Analize Dön
              </button>
            </div>
          </div>

          {/* Clickable Sandbox Move Strip */}
          {playedCount > 0 && (
            <div className="flex items-center gap-1 flex-wrap pt-1 border-t border-white/8">
              <button
                type="button"
                onClick={() => onSelectSandboxIndex(0)}
                className={`px-2 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                  sandboxIndex === 0
                    ? 'bg-sky-500/25 text-sky-200 ring-1 ring-sky-400/50'
                    : 'bg-[#1a1917] text-neutral-400 hover:text-neutral-200'
                }`}
              >
                Başlangıç
              </button>
              {sandboxSteps.slice(1).map((step, i) => {
                const idx = i + 1
                const active = sandboxIndex === idx
                const label = step.move?.san ?? step.pendingMove?.san ?? '...'
                const numPrefix =
                  step.move?.color === 'w' || step.pendingMove?.color === 'w'
                    ? `${step.move?.moveNumber ?? step.pendingMove?.moveNumber}.`
                    : `${step.move?.moveNumber ?? step.pendingMove?.moveNumber}...`
                return (
                  <button
                    key={`${idx}-${label}`}
                    type="button"
                    onClick={() => onSelectSandboxIndex(idx)}
                    className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-mono-chess transition-colors cursor-pointer ${
                      active
                        ? 'bg-sky-500/25 text-white ring-1 ring-sky-400/60 font-bold'
                        : 'bg-[#1a1917] text-neutral-300 hover:bg-white/10'
                    }`}
                  >
                    <span className="text-neutral-500">{numPrefix}</span>
                    <span>{label}</span>
                    {step.move && (
                      <ClassificationBadge
                        classification={step.move.classification}
                        size="xs"
                      />
                    )}
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {/* Coach Explanation for the Selected Sandbox Move */}
        {stepMove ? (
          <MoveReviewCard
            move={stepMove}
            showBestMoveArrow={showBestMoveArrow}
            onToggleBestMoveArrow={onToggleBestMoveArrow}
            onPlayBestContinuation={onPlayBestContinuation}
          />
        ) : activeStep?.pendingMove && isAnalyzingEngine ? (
          <div className="rounded-xl bg-[#262522] border border-white/10 p-4 flex items-center gap-2.5 text-xs text-neutral-300">
            <Loader2 className="w-4 h-4 text-[#81b64c] animate-spin shrink-0" />
            <span>
              <strong>{activeStep.pendingMove.san}</strong> hamlesi Stockfish 19 ile
              sınıflandırılıyor ve açıklanıyor...
            </span>
          </div>
        ) : stepEval ? (
          <div className="rounded-xl bg-[#262522] border border-white/10 p-4 space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold text-neutral-200">
                {formatScoreVerboseTr(stepEval.score)}
              </span>
              <span className="font-mono-chess font-bold px-2 py-0.5 rounded bg-black/30 text-white text-xs">
                {formatScore(stepEval.score)} (D{stepEval.depth})
              </span>
            </div>
            {stepEval.lines.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <p className="text-[11px] uppercase tracking-wider font-semibold text-neutral-400">
                  Bu Konumdaki En İyi Hamleler
                </p>
                {stepEval.lines.map((line) => (
                  <button
                    key={line.multipv}
                    type="button"
                    onClick={() => onPlayBestContinuation(stepEval.fen, line.pv)}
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
        ) : (
          <div className="rounded-xl bg-[#262522] border border-white/10 p-4 text-xs text-neutral-400">
            Tahtada taş oynattıkça her hamle anında sınıflandırılıp Türkçe açıklanacaktır.
          </div>
        )}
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
          Bir FEN dizilimi yapıştırıp &ldquo;Stockfish 19 ile Analiz Et&rdquo; butonuna
          tıklayın veya tahtadan taş oynatarak serbest incelemeye başlayın.
        </div>
      )
    }

    return (
      <div className="rounded-xl bg-[#262522] border border-white/10 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-lg bg-[#81b64c]/20 border border-[#81b64c]/40 flex items-center justify-center text-[#81b64c]">
              <Target className="w-5 h-5" />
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
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-[#81b64c]/15 border border-[#81b64c]/35 flex items-center justify-center text-[#81b64c]">
            <Swords className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">Başlangıç Pozisyonu</h3>
            <p className="text-xs text-neutral-400">
              Hamleleri görmek için sağ ok tuşuna basın, listeden bir hamle seçin
              veya tahtadan taş oynatarak serbest incelemeye geçin.
            </p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <MoveReviewCard
      move={currentMove}
      showBestMoveArrow={showBestMoveArrow}
      onToggleBestMoveArrow={onToggleBestMoveArrow}
      onPlayBestContinuation={onPlayBestContinuation}
    />
  )
}
