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

export type ChessSoundType = 'move' | 'capture' | 'check' | 'castle' | 'brilliant' | 'blunder'

export function playChessSound(type: ChessSoundType, enabled: boolean): void {
  if (!enabled) return
  const ctx = getCtx()
  if (!ctx) return

  const now = ctx.currentTime
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.connect(gain)
  gain.connect(ctx.destination)

  if (type === 'move' || type === 'castle') {
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(220, now)
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.065)
    gain.gain.setValueAtTime(0.14, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07)
    osc.start(now)
    osc.stop(now + 0.075)
  } else if (type === 'capture') {
    osc.type = 'sawtooth'
    osc.frequency.setValueAtTime(310, now)
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.085)
    gain.gain.setValueAtTime(0.16, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09)
    osc.start(now)
    osc.stop(now + 0.095)
  } else if (type === 'check') {
    osc.type = 'sine'
    osc.frequency.setValueAtTime(520, now)
    osc.frequency.exponentialRampToValueAtTime(390, now + 0.14)
    gain.gain.setValueAtTime(0.15, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15)
    osc.start(now)
    osc.stop(now + 0.16)
  } else if (type === 'brilliant') {
    osc.type = 'sine'
    osc.frequency.setValueAtTime(587.33, now)
    osc.frequency.setValueAtTime(880, now + 0.07)
    gain.gain.setValueAtTime(0.14, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24)
    osc.start(now)
    osc.stop(now + 0.25)
  } else if (type === 'blunder') {
    osc.type = 'square'
    osc.frequency.setValueAtTime(185, now)
    osc.frequency.linearRampToValueAtTime(125, now + 0.18)
    gain.gain.setValueAtTime(0.08, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19)
    osc.start(now)
    osc.stop(now + 0.2)
  }
}
