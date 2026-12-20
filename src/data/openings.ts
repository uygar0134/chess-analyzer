import ecoDataRaw from './ecoOpenings.json'

export interface OpeningEntry {
  moves: string
  eco: string
  name: string
}

interface EcoOpeningDataset {
  entries: Record<string, string[]>
  prefixes: string[]
  fens: string[]
  fenEntries: Record<string, string>
}

const ecoData: EcoOpeningDataset = ecoDataRaw

// Popüler ECO açılışları (en uzun eşleşme tercih edilir)
export const OPENINGS_TR: OpeningEntry[] = [
  { moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7', eco: 'C88', name: 'İspanyol Açılışı: Kapalı Varyant' },
  { moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Nxe4', eco: 'C80', name: 'İspanyol Açılışı: Açık Varyant' },
  { moves: 'e4 e5 Nf3 Nc6 Bb5 a6', eco: 'C70', name: 'İspanyol Açılışı (Ruy Lopez): Morphy Savunması' },
  { moves: 'e4 e5 Nf3 Nc6 Bb5 Nf6', eco: 'C65', name: 'İspanyol Açılışı: Berlin Savunması' },
  { moves: 'e4 e5 Nf3 Nc6 Bb5', eco: 'C60', name: 'İspanyol Açılışı (Ruy Lopez)' },
  { moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4', eco: 'C54', name: 'İtalyan Açılışı: Giuoco Piano Ana Varyant' },
  { moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 d3 Nf6', eco: 'C50', name: 'İtalyan Açılışı: Giuoco Pianissimo' },
  { moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3', eco: 'C50', name: 'İtalyan Açılışı: Giuoco Pianissimo' },
  { moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3', eco: 'C53', name: 'İtalyan Açılışı: Giuoco Piano' },
  { moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4', eco: 'C51', name: 'İtalyan Açılışı: Evans Gambiti' },
  { moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5', eco: 'C50', name: 'İtalyan Açılışı: Giuoco Piano' },
  { moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7', eco: 'C55', name: 'İtalyan Açılışı: İki At Savunması' },
  { moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5', eco: 'C50', name: 'İtalyan Açılışı: Giuoco Pianissimo' },
  { moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5', eco: 'C57', name: 'İtalyan Açılışı: İki At Savunması' },
  { moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6', eco: 'C55', name: 'İtalyan Açılışı: İki At Savunması' },
  { moves: 'e4 e5 Nf3 Nc6 Bc4', eco: 'C50', name: 'İtalyan Açılışı' },
  { moves: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4', eco: 'C45', name: 'İskoç Oyunu' },
  { moves: 'e4 e5 Nf3 Nc6 d4', eco: 'C44', name: 'İskoç Açılışı' },
  { moves: 'e4 e5 Nf3 Nc6 Nc3 Nf6', eco: 'C47', name: 'Dört At Oyunu' },
  { moves: 'e4 e5 Nf3 Nc6', eco: 'C44', name: 'Şah Piyonu: At Gelişimi' },
  { moves: 'e4 e5 Nf3 Nf6', eco: 'C42', name: 'Petrov (Rus) Savunması' },
  { moves: 'e4 e5 Nf3 d6', eco: 'C41', name: 'Philidor Savunması' },
  { moves: 'e4 e5 Nf3', eco: 'C40', name: 'Şah Kanadı At Açılışı' },
  { moves: 'e4 e5 Nc3 Nf6', eco: 'C26', name: 'Viyana Oyunu' },
  { moves: 'e4 e5 Nc3', eco: 'C25', name: 'Viyana Oyunu' },
  { moves: 'e4 e5 f4 exf4', eco: 'C33', name: 'Kral Gambiti (Kabul Edilmiş)' },
  { moves: 'e4 e5 f4 d5', eco: 'C31', name: 'Kral Gambiti: Falkbeer Karşı Gambiti' },
  { moves: 'e4 e5 f4', eco: 'C30', name: 'Kral Gambiti' },
  { moves: 'e4 e5 Bc4', eco: 'C23', name: 'Fil Açılışı' },
  { moves: 'e4 e5 d4 exd4 Qxd4 Nc6', eco: 'C22', name: 'Merkez Oyunu' },
  { moves: 'e4 e5', eco: 'C20', name: 'Açık Oyun (1.e4 e5)' },

  // Sicilya Savunması
  { moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', eco: 'B90', name: 'Sicilya Savunması: Najdorf Varyantı' },
  { moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6', eco: 'B70', name: 'Sicilya Savunması: Ejderha Varyantı' },
  { moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6', eco: 'B56', name: 'Sicilya Savunması: Klasik Varyant' },
  { moves: 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5', eco: 'B33', name: 'Sicilya Savunması: Sveshnikov Varyantı' },
  { moves: 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6', eco: 'B34', name: 'Sicilya Savunması: Hızlandırılmış Ejderha' },
  { moves: 'e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6', eco: 'B41', name: 'Sicilya Savunması: Kan Varyantı' },
  { moves: 'e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6', eco: 'B45', name: 'Sicilya Savunması: Taimanov Varyantı' },
  { moves: 'e4 c5 c3 d5', eco: 'B22', name: 'Sicilya Savunması: Alapin Varyantı' },
  { moves: 'e4 c5 c3', eco: 'B22', name: 'Sicilya Savunması: Alapin Varyantı' },
  { moves: 'e4 c5 Nc3 Nc6 g3', eco: 'B23', name: 'Sicilya Savunması: Kapalı Varyant' },
  { moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4', eco: 'B54', name: 'Sicilya Savunması: Açık Varyant' },
  { moves: 'e4 c5 Nf3', eco: 'B27', name: 'Sicilya Savunması' },
  { moves: 'e4 c5', eco: 'B20', name: 'Sicilya Savunması' },

  // Fransız & Caro-Kann & Diğer 1.e4 cevapları
  { moves: 'e4 e6 d4 d5 Nc3 Bb4', eco: 'C15', name: 'Fransız Savunması: Winawer Varyantı' },
  { moves: 'e4 e6 d4 d5 Nc3 Nf6', eco: 'C11', name: 'Fransız Savunması: Klasik Varyant' },
  { moves: 'e4 e6 d4 d5 Nd2', eco: 'C03', name: 'Fransız Savunması: Tarrasch Varyantı' },
  { moves: 'e4 e6 d4 d5 e5', eco: 'C02', name: 'Fransız Savunması: İlerleme Varyantı' },
  { moves: 'e4 e6 d4 d5 exd5 exd5', eco: 'C01', name: 'Fransız Savunması: Değişim Varyantı' },
  { moves: 'e4 e6 d4 d5', eco: 'C00', name: 'Fransız Savunması' },
  { moves: 'e4 e6', eco: 'C00', name: 'Fransız Savunması' },

  { moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5', eco: 'B18', name: 'Caro-Kann Savunması: Klasik Varyant' },
  { moves: 'e4 c6 d4 d5 e5 Bf5', eco: 'B12', name: 'Caro-Kann Savunması: İlerleme Varyantı' },
  { moves: 'e4 c6 d4 d5 exd5 cxd5', eco: 'B13', name: 'Caro-Kann Savunması: Değişim Varyantı' },
  { moves: 'e4 c6 d4 d5', eco: 'B12', name: 'Caro-Kann Savunması' },
  { moves: 'e4 c6', eco: 'B10', name: 'Caro-Kann Savunması' },

  { moves: 'e4 d5 exd5 Qxd5 Nc3 Qa5', eco: 'B01', name: 'İskandinav Savunması' },
  { moves: 'e4 d5 exd5 Nf6', eco: 'B01', name: 'İskandinav Savunması: Modern Varyant' },
  { moves: 'e4 d5', eco: 'B01', name: 'İskandinav Savunması' },
  { moves: 'e4 d6 d4 Nf6 Nc3 g6', eco: 'B07', name: 'Pirc Savunması' },
  { moves: 'e4 g6 d4 Bg7', eco: 'B06', name: 'Modern Savunma' },
  { moves: 'e4 Nf6 e5 Nd5', eco: 'B03', name: 'Alekhine Savunması' },
  { moves: 'e4 Nf6', eco: 'B02', name: 'Alekhine Savunması' },

  // 1.d4 Açılışları
  { moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5', eco: 'D53', name: 'Vezir Gambiti Reddedilmiş: Klasik Varyant' },
  { moves: 'd4 d5 c4 e6 Nc3 Nf6', eco: 'D35', name: 'Vezir Gambiti Reddedilmiş' },
  { moves: 'd4 d5 c4 e6', eco: 'D30', name: 'Vezir Gambiti Reddedilmiş' },
  { moves: 'd4 d5 c4 c6', eco: 'D10', name: 'Slav Savunması' },
  { moves: 'd4 d5 c4 dxc4', eco: 'D20', name: 'Vezir Gambiti Kabul Edilmiş' },
  { moves: 'd4 d5 c4 e5', eco: 'D08', name: 'Albin Karşı Gambiti' },
  { moves: 'd4 d5 c4', eco: 'D06', name: 'Vezir Gambiti' },
  { moves: 'd4 d5 Bf4 Nf6 e3', eco: 'D02', name: 'Londra Sistemi' },
  { moves: 'd4 Nf6 Bf4', eco: 'A45', name: 'Londra Sistemi' },
  { moves: 'd4 d5 Bf4', eco: 'D00', name: 'Londra Sistemi' },

  { moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6', eco: 'E60', name: 'Şah Hint Savunması' },
  { moves: 'd4 Nf6 c4 g6 Nc3 d5', eco: 'D80', name: 'Grünfeld Savunması' },
  { moves: 'd4 Nf6 c4 e6 Nc3 Bb4', eco: 'E20', name: 'Nimzo-Hint Savunması' },
  { moves: 'd4 Nf6 c4 e6 Nf3 b6', eco: 'E12', name: 'Vezir Hint Savunması' },
  { moves: 'd4 Nf6 c4 e6 g3 d5 Bg2', eco: 'E01', name: 'Katalan Açılışı' },
  { moves: 'd4 Nf6 c4 c5 d5 b5', eco: 'A57', name: 'Benko Gambiti' },
  { moves: 'd4 Nf6 c4 c5 d5 e6', eco: 'A60', name: 'Modern Benoni Savunması' },
  { moves: 'd4 Nf6 c4 e5', eco: 'A51', name: 'Budapeşte Gambiti' },
  { moves: 'd4 Nf6 c4', eco: 'A50', name: 'Hint Savunması' },
  { moves: 'd4 f5', eco: 'A80', name: 'Hollanda Savunması' },
  { moves: 'd4 d5', eco: 'D00', name: 'Kapalı Oyun (1.d4 d5)' },

  // Kanat Açılışları
  { moves: 'c4 e5', eco: 'A20', name: 'İngiliz Açılışı: Ters Sicilya' },
  { moves: 'c4 c5', eco: 'A30', name: 'İngiliz Açılışı: Simetrik Varyant' },
  { moves: 'c4 Nf6', eco: 'A15', name: 'İngiliz Açılışı' },
  { moves: 'c4', eco: 'A10', name: 'İngiliz Açılışı' },
  { moves: 'Nf3 d5', eco: 'A06', name: 'Réti Açılışı' },
  { moves: 'Nf3 Nf6', eco: 'A04', name: 'Zukertort / Réti Açılışı' },
  { moves: 'b3', eco: 'A01', name: 'Larsen Açılışı' },
  { moves: 'f4', eco: 'A02', name: 'Bird Açılışı' },
  { moves: 'e4', eco: 'B00', name: 'Şah Piyonu Açılışı' },
  { moves: 'd4', eco: 'A40', name: 'Vezir Piyonu Açılışı' },
]

const ECO_ENTRY_MAP = new Map<string, OpeningEntry>()
for (const [moves, pair] of Object.entries(ecoData.entries)) {
  if (pair.length >= 2) {
    ECO_ENTRY_MAP.set(moves, { moves, eco: pair[0], name: pair[1] })
  }
}
// Yerelleştirilmiş temel Türkçe açılış adlarını koru
for (const entry of OPENINGS_TR) {
  ECO_ENTRY_MAP.set(entry.moves, entry)
}

const BOOK_PREFIX_SET = new Set<string>(ecoData.prefixes)
for (const entry of OPENINGS_TR) {
  const parts = entry.moves.split(' ')
  for (let len = 1; len <= parts.length; len++) {
    BOOK_PREFIX_SET.add(parts.slice(0, len).join(' '))
  }
}

const BOOK_FEN_SET = new Set<string>(ecoData.fens)
const FEN_ENTRY_MAP = new Map<string, OpeningEntry>()
for (const [nf, sanKey] of Object.entries(ecoData.fenEntries)) {
  const mapped = ECO_ENTRY_MAP.get(sanKey)
  if (mapped) {
    FEN_ENTRY_MAP.set(nf, mapped)
  }
}

function normFen(fen?: string): string {
  return fen ? fen.split(' ').slice(0, 4).join(' ') : ''
}

export function detectOpeningBySanHistory(
  sanList: string[],
  currentFen?: string
): OpeningEntry | null {
  const exactJoined = sanList.join(' ')
  const exactMatch = exactJoined ? ECO_ENTRY_MAP.get(exactJoined) : undefined
  if (exactMatch) return exactMatch

  if (currentFen) {
    const fenMatch = FEN_ENTRY_MAP.get(normFen(currentFen))
    if (fenMatch) return fenMatch
  }

  for (let len = sanList.length - 1; len >= 1; len--) {
    const candidate = sanList.slice(0, len).join(' ')
    const match = ECO_ENTRY_MAP.get(candidate)
    if (match) return match
  }
  return null
}

/**
 * Returns true when the current move sequence OR transposed board position matches
 * a known opening book line, preventing missed book tags across different move orders.
 */
export function isMoveInOpeningBook(
  sanList: string[],
  fenAfter?: string
): boolean {
  const joined = sanList.join(' ')
  if (!joined) return false
  if (BOOK_PREFIX_SET.has(joined) || ECO_ENTRY_MAP.has(joined)) {
    return true
  }
  if (fenAfter && BOOK_FEN_SET.has(normFen(fenAfter))) {
    return true
  }
  return false
}

export interface SamplePreset {
  id: string
  title: string
  subtitle: string
  mode: 'pgn' | 'fen'
  content: string
}

export const SAMPLE_PRESETS: SamplePreset[] = [
  {
    id: 'opera-game',
    title: 'Opera Oyunu (Morphy, 1858)',
    subtitle: 'Harika fedalar ve klasik mat hücumu içeren efsanevi PGN',
    mode: 'pgn',
    content: `[Event "Paris Opera"]
[Site "Paris FRA"]
[Date "1858.11.02"]
[White "Paul Morphy"]
[Black "Dük Karl / Kont Isouard"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`,
  },
  {
    id: 'blunder-tactic',
    title: 'Hata ve Kaçırılan Taktik Örneği',
    subtitle: 'Hatalı hamlede en iyi hamleyi ve nedeni görmek için kısa oyun',
    mode: 'pgn',
    content: `[Event "Örnek İnceleme"]
[White "Beyaz Oyuncu"]
[Black "Siyah Oyuncu"]
[Result "1-0"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Nxd5 6. Nxf7 Kxf7 7. Qf3+ Ke6 8. Nc3 Nb4 9. Qe4 c6 10. a3 Na6 11. d4 Nc7 12. Qxe5+ Kf7 13. Nxd5 cxd5 14. Bxd5+ Nxd5 15. Qxd5+ Qxd5 1-0`,
  },
  {
    id: 'fen-mate-tactic',
    title: 'Taktik FEN: Siyah Oynar, Vezir Kazancı',
    subtitle: 'Şah çekerek rakip veziri düşüren taktik pozisyon',
    mode: 'fen',
    content: '3r2k1/p4ppp/8/8/3n4/2P5/PP2QPPP/4R1K1 b - - 0 1',
  },
  {
    id: 'fen-brilliant-sac',
    title: 'Pozisyon FEN: Vezir Fedası Teması',
    subtitle: 'Keskin orta oyun taktiği (Beyaz oynar)',
    mode: 'fen',
    content: 'r2qkb1r/pp2nppp/3p4/2pNN1B1/2BnP3/3P4/PPP2PPP/R2bK2R w KQkq - 0 10',
  },
]
