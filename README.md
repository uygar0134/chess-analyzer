# Satranç Analiz — Stockfish 19 Türkçe Oyun İnceleme

Tamamen tarayıcı üzerinde çalışan, API anahtarı gerektirmeyen, Chess.com tarzı Türkçe satranç analiz ve taktik koç uygulaması.

## Özellikler

- **Stockfish 19 WASM Motoru:** Tarayıcı içinde Web Worker üzerinden çalışır (sunucusuz, GitHub Pages uyumlu).
- **PGN & FEN Desteği:** PGN oyunlarını baştan sona analiz eder veya tek bir FEN pozisyonu için en iyi 3 devam yolunu hesaplar.
- **Hamle Sınıflandırmaları:** Parlak (`!!`), Harika (`!`), En İyi (`★`), Mükemmel (`✓`), İyi (`✓`), Kitap (`📖`), Kusur (`?!`), Hata (`?`), Kaçırılan Fırsat (`✕`) ve Büyük Hata (`??`).
- **Türkçe Taktik Koç:** Her hamle için taş fedası, çatal, şah çekiş, boştaki taş veya mat tehdidi gibi taktik nedenleri açıklar.
- **En İyi Hamle Gösterimi:** Hatalı hamlelerde tahtada yeşil ok ile en iyi hamleyi gösterir ve **Devamını İzle** seçeneği ile önerilen varyantı tahta üzerinde oynatır.
- **Oyun Özeti & Grafik:** Beyaz/Siyah doğruluk yüzdesi, değerlendirme çubuğu (eval bar), oyun içi avantaj grafiği ve serbest inceleme modu.

## Yerel Geliştirme

```bash
npm install
npm run dev
```
