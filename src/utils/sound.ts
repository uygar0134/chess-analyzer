import type { MoveClassification } from '../types/chess'

let audioCtx: AudioContext | null = null

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (!audioCtx) {
    const AudioContextCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext
    if (AudioContextCtor) {
      audioCtx = new AudioContextCtor()
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {})
  }
  return audioCtx
}

export type ChessSoundType = 'move' | 'capture' | 'check' | 'castle'

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  type: OscillatorType,
  peakGain: number,
  endFreq?: number
) {
  const now = ctx.currentTime + startOffset
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, now)
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + duration)
  }
  gain.gain.setValueAtTime(0.001, now)
  gain.gain.linearRampToValueAtTime(peakGain, now + 0.012)
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration)
  osc.connect(gain)
  gain.connect(ctx.destination)
  osc.start(now)
  osc.stop(now + duration + 0.02)
}

export function playChessSound(type: ChessSoundType, enabled: boolean): void {
  if (!enabled) return
  const ctx = getCtx()
  if (!ctx) return

  if (type === 'move' || type === 'castle') {
    playTone(ctx, 240, 0, 0.065, 'triangle', 0.14, 105)
    if (type === 'castle') {
      playTone(ctx, 260, 0.08, 0.065, 'triangle', 0.12, 115)
    }
  } else if (type === 'capture') {
    playTone(ctx, 340, 0, 0.085, 'sawtooth', 0.14, 92)
  } else if (type === 'check') {
    playTone(ctx, 560, 0, 0.13, 'sine', 0.15, 410)
  }
}

/**
 * Distinct Chess.com-inspired audio cue for each move classification.
 */
export function playClassificationSound(
  classification: MoveClassification,
  enabled: boolean
): void {
  if (!enabled) return
  const ctx = getCtx()
  if (!ctx) return

  switch (classification) {
    case 'brilliant': {
      // Sparkling ascending arpeggio chime (C5 -> E5 -> G5 -> C6)
      playTone(ctx, 523.25, 0.0, 0.14, 'sine', 0.14)
      playTone(ctx, 659.25, 0.055, 0.14, 'sine', 0.14)
      playTone(ctx, 783.99, 0.11, 0.16, 'sine', 0.15)
      playTone(ctx, 1046.5, 0.17, 0.28, 'triangle', 0.16)
      break
    }
    case 'great': {
      // Heroic rising two-note chime (G5 -> D6)
      playTone(ctx, 783.99, 0.0, 0.12, 'triangle', 0.13)
      playTone(ctx, 1174.66, 0.08, 0.22, 'sine', 0.15)
      break
    }
    case 'best': {
      // Bright clean confirmation bell (E5 -> A5)
      playTone(ctx, 659.25, 0.0, 0.09, 'sine', 0.11)
      playTone(ctx, 880.0, 0.055, 0.16, 'sine', 0.12)
      break
    }
    case 'excellent': {
      // Soft crisp positive chime
      playTone(ctx, 587.33, 0.0, 0.11, 'sine', 0.09, 659.25)
      break
    }
    case 'good': {
      // Neutral wooden tap
      playTone(ctx, 250, 0.0, 0.06, 'triangle', 0.11, 120)
      break
    }
    case 'book': {
      // Warm soft opening-book double tap
      playTone(ctx, 320, 0.0, 0.055, 'triangle', 0.09, 220)
      playTone(ctx, 420, 0.05, 0.075, 'triangle', 0.08, 330)
      break
    }
    case 'inaccuracy': {
      // Gentle downward nudge (E4 -> D4)
      playTone(ctx, 329.63, 0.0, 0.1, 'triangle', 0.1)
      playTone(ctx, 293.66, 0.07, 0.14, 'triangle', 0.1)
      break
    }
    case 'mistake': {
      // Noticeable minor descending alert (D4 -> B3)
      playTone(ctx, 293.66, 0.0, 0.11, 'sawtooth', 0.08)
      playTone(ctx, 246.94, 0.08, 0.17, 'triangle', 0.11)
      break
    }
    case 'miss': {
      // Hollow missed-chance drop (F4 -> C4)
      playTone(ctx, 349.23, 0.0, 0.11, 'sine', 0.11)
      playTone(ctx, 261.63, 0.09, 0.18, 'sine', 0.12)
      break
    }
    case 'blunder': {
      // Dramatic low warning descent (G3 -> Eb3 -> C3)
      playTone(ctx, 196.0, 0.0, 0.12, 'sawtooth', 0.09)
      playTone(ctx, 155.56, 0.09, 0.12, 'sawtooth', 0.09)
      playTone(ctx, 130.81, 0.18, 0.24, 'square', 0.07)
      break
    }
  }
}
