import { Award, BookOpen } from 'lucide-react'
import { countClassifications } from '../engine/gameAnalyzer'
import type { AnalyzedMove, GameMetadata } from '../types/chess'
import {
  CLASSIFICATION_META,
  CLASSIFICATION_ORDER,
} from '../utils/chessHelpers'

interface SummaryTabProps {
  moves: AnalyzedMove[]
  metadata: GameMetadata
  whiteAccuracy: number
  blackAccuracy: number
  detectedOpening?: string
}

export function SummaryTab({
  moves,
  metadata,
  whiteAccuracy,
  blackAccuracy,
  detectedOpening,
}: SummaryTabProps) {
  const whiteCounts = countClassifications(moves, 'w')
  const blackCounts = countClassifications(moves, 'b')

  return (
    <div className="space-y-4">
      {/* Accuracy Cards */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-[#262522] border border-white/10 p-3 text-center">
          <div className="text-xs font-semibold text-neutral-400 truncate">
            {metadata.white}
          </div>
          <div className="text-[11px] text-neutral-500 mb-2">Beyaz Doğruluk</div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#ecebe7] text-[#1b1a18] font-extrabold text-lg">
            <Award className="w-4 h-4 text-[#5e8f31]" />
            %{whiteAccuracy.toFixed(1)}
          </div>
        </div>

        <div className="rounded-xl bg-[#262522] border border-white/10 p-3 text-center">
          <div className="text-xs font-semibold text-neutral-400 truncate">
            {metadata.black}
          </div>
          <div className="text-[11px] text-neutral-500 mb-2">Siyah Doğruluk</div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#181715] border border-white/15 text-[#ecebe7] font-extrabold text-lg">
            <Award className="w-4 h-4 text-[#81b64c]" />
            %{blackAccuracy.toFixed(1)}
          </div>
        </div>
      </div>

      {/* Opening detected */}
      {detectedOpening && (
        <div className="rounded-xl bg-[#262522] border border-white/10 px-3 py-2.5 flex items-center gap-2.5 text-xs">
          <BookOpen className="w-4 h-4 text-[#a88865] shrink-0" />
          <div>
            <span className="text-neutral-400">Tespit Edilen Açılış: </span>
            <span className="font-semibold text-neutral-100">{detectedOpening}</span>
          </div>
        </div>
      )}

      {/* Breakdown Table */}
      <div className="rounded-xl bg-[#262522] border border-white/10 overflow-hidden">
        <div className="grid grid-cols-[1fr_56px_56px] px-3 py-2 bg-[#1e1d1a] border-b border-white/8 text-[11px] font-semibold text-neutral-400">
          <span>Hamle Kalitesi</span>
          <span className="text-center">Beyaz</span>
          <span className="text-center">Siyah</span>
        </div>

        <div className="divide-y divide-white/5">
          {CLASSIFICATION_ORDER.map((key) => {
            const meta = CLASSIFICATION_META[key]
            const wVal = whiteCounts[key]
            const bVal = blackCounts[key]
            return (
              <div
                key={key}
                className="grid grid-cols-[1fr_56px_56px] items-center px-3 py-2 text-xs hover:bg-white/[0.03]"
              >
                <div className="flex items-center gap-2">
                  <span
                    style={{ backgroundColor: meta.color }}
                    className="w-6 h-5 rounded flex items-center justify-center text-[10px] font-extrabold text-white shrink-0"
                  >
                    {meta.symbol}
                  </span>
                  <span className="font-medium text-neutral-200">{meta.label}</span>
                </div>
                <span
                  className={`text-center font-bold font-mono-chess ${
                    wVal > 0 ? 'text-white' : 'text-neutral-600'
                  }`}
                >
                  {wVal}
                </span>
                <span
                  className={`text-center font-bold font-mono-chess ${
                    bVal > 0 ? 'text-white' : 'text-neutral-600'
                  }`}
                >
                  {bVal}
                </span>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
