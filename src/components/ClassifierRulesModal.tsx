import { RotateCcw, SlidersHorizontal, X } from 'lucide-react'
import {
  CLASSIFICATION_PROFILES,
  type ClassificationRules,
  DEFAULT_CLASSIFICATION_RULES,
  getProfileLabel,
} from '../engine/classifierConfig'

interface ClassifierRulesModalProps {
  open: boolean
  rules: ClassificationRules
  onChangeRules: (next: ClassificationRules) => void
  onClose: () => void
}

interface RuleFieldMeta {
  key: keyof Omit<ClassificationRules, 'profileId'>
  label: string
  hint: string
  min: number
  max: number
  step: number
}

const RULE_FIELDS: RuleFieldMeta[] = [
  {
    key: 'bestMaxLoss',
    label: 'En İyi (★) maks. kayıp (%)',
    hint: '1. öneriye denk sayılan maksimum kazanma olasılığı düşüşü',
    min: 0.1,
    max: 2.0,
    step: 0.05,
  },
  {
    key: 'excellentMaxLoss',
    label: 'Mükemmel (✓) maks. kayıp (%)',
    hint: 'Konumu en iyi seviyeye yakın tutan hamle sınırı',
    min: 0.8,
    max: 5.0,
    step: 0.1,
  },
  {
    key: 'goodMaxLoss',
    label: 'İyi (✓) maks. kayıp (%)',
    hint: 'Oynanabilir sağlam tercih sınırı',
    min: 2.5,
    max: 10.0,
    step: 0.5,
  },
  {
    key: 'inaccuracyMaxLoss',
    label: 'Kusur (?!) maks. kayıp (%)',
    hint: 'Küçük avantaj veya denge kaybı aralığı',
    min: 6.0,
    max: 18.0,
    step: 0.5,
  },
  {
    key: 'mistakeMaxLoss',
    label: 'Hata (?) maks. kayıp (%)',
    hint: 'Bunun üzerindeki düşüşler Büyük Hata (??) olur',
    min: 12.0,
    max: 35.0,
    step: 0.5,
  },
  {
    key: 'greatMinSecondGap',
    label: 'Çok iyi (!) 2. hamle farkı (%)',
    hint: 'En iyi hamlenin 2. seçenekten ne kadar önde olması gerektiği',
    min: 6.0,
    max: 30.0,
    step: 0.5,
  },
  {
    key: 'missMinLoss',
    label: 'Kaçırılan hamle (✕) eşiği (%)',
    hint: 'Rakip hatası/taktik şans sonrası kaçırılan kazanç düşüşü',
    min: 5.0,
    max: 20.0,
    step: 0.5,
  },
  {
    key: 'brilliantMaxLoss',
    label: 'Harika (!!) feda toleransı (%)',
    hint: 'Gerçek taş fedası sırasında izin verilen maks. kayıp',
    min: 0.5,
    max: 6.0,
    step: 0.1,
  },
  {
    key: 'bookMaxLoss',
    label: 'Kitap (📖) açılış toleransı (%)',
    hint: 'ECO teorisindeki keskin gambitler için esneklik',
    min: 4.0,
    max: 20.0,
    step: 0.5,
  },
]

export function ClassifierRulesModal({
  open,
  rules,
  onChangeRules,
  onClose,
}: ClassifierRulesModalProps) {
  if (!open) return null

  const updateField = (
    key: keyof Omit<ClassificationRules, 'profileId'>,
    val: number
  ) => {
    onChangeRules({
      ...rules,
      profileId: 'ozel',
      [key]: val,
    })
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#262421] border border-white/12 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between px-4 py-3 bg-[#211f1d] border-b border-white/10">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#81b64c]" />
            <h2 className="text-sm sm:text-base font-extrabold text-white">
              Sınıflandırma Kurallarımız
            </h2>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#81b64c]/20 text-[#9fd468]">
              {getProfileLabel(rules.profileId)}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="p-1.5 rounded-lg hover:bg-white/10 text-neutral-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          <div className="rounded-xl bg-[#1c1b18] border border-white/8 px-3 py-2.5 text-xs text-neutral-300 leading-relaxed">
            Hamle etiketleri, doğruluk ve <strong className="text-white">Oyun Puanı</strong>{' '}
            yalnızca objektif Stockfish değerlendirmesi ve taktik analizle hesaplanır (oyuncu
            ELO&apos;suna bakılmaz). Değişiklikler açık oyuna anında yansır.
          </div>

          {/* Preset selector */}
          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
              Hazır Profiller
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {CLASSIFICATION_PROFILES.map((preset) => {
                const active = rules.profileId === preset.id
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onChangeRules({ ...preset.rules })}
                    className={`text-left p-2.5 rounded-xl border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#81b64c]/18 border-[#81b64c] text-white'
                        : 'bg-[#1e1d1a] border-white/10 text-neutral-300 hover:border-white/25'
                    }`}
                  >
                    <div className="text-xs font-extrabold">{preset.label}</div>
                    <div className="text-[11px] text-neutral-400 mt-0.5 leading-snug">
                      {preset.subtitle}
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Custom threshold sliders */}
          <div className="space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
              Özel Eşik Değerleri
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {RULE_FIELDS.map((field) => {
                const val = rules[field.key]
                return (
                  <div
                    key={field.key}
                    className="rounded-lg bg-[#1e1d1a] border border-white/8 p-2.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-neutral-200">
                        {field.label}
                      </span>
                      <span className="font-mono-chess font-bold text-[#9fd468]">
                        %{val.toFixed(field.step < 0.1 ? 2 : 1)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={field.min}
                      max={field.max}
                      step={field.step}
                      value={val}
                      onChange={(e) =>
                        updateField(field.key, parseFloat(e.target.value))
                      }
                      className="w-full accent-[#81b64c] cursor-pointer"
                    />
                    <div className="text-[10px] text-neutral-500 leading-snug">
                      {field.hint}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={() => onChangeRules({ ...DEFAULT_CLASSIFICATION_RULES })}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/8 hover:bg-white/14 text-xs font-semibold text-neutral-200 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Varsayılana Sıfırla
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-[#81b64c] hover:bg-[#91c75b] text-[#141311] text-xs font-extrabold transition-colors cursor-pointer"
            >
              Tamam
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
