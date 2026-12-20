import type { MoveClassification } from '../types/chess'
import { CLASSIFICATION_META } from '../utils/chessHelpers'

interface ClassificationBadgeProps {
  classification: MoveClassification
  size?: 'xs' | 'sm' | 'md' | 'lg'
  className?: string
  animated?: boolean
}

const SIZE_CLASSES = {
  xs: 'w-[18px] h-[18px]',
  sm: 'w-6 h-6',
  md: 'w-9 h-9',
  lg: 'w-12 h-12',
}

/**
 * Exciting Chess.com-style glossy SVG emblems for every move classification.
 */
export function ClassificationBadge({
  classification,
  size = 'md',
  className = '',
  animated = false,
}: ClassificationBadgeProps) {
  const meta = CLASSIFICATION_META[classification]
  const dim = SIZE_CLASSES[size]

  const renderGlyph = () => {
    switch (classification) {
      case 'brilliant':
        return (
          <g>
            {/* Outer sparkle rays */}
            <path
              d="M16 2.5L17.6 6.2L21.5 6.8L18.5 9.4L19.4 13.3L16 11.2L12.6 13.3L13.5 9.4L10.5 6.8L14.4 6.2Z"
              fill="#b8fffb"
              opacity="0.35"
            />
            {/* Bold !! */}
            <path
              d="M11.6 8.5h3.2l-.7 10.2h-1.8L11.6 8.5zm5.6 0h3.2l-.7 10.2h-1.8l-.7-10.2z"
              fill="#ffffff"
            />
            <circle cx="13.2" cy="22.3" r="1.65" fill="#ffffff" />
            <circle cx="18.8" cy="22.3" r="1.65" fill="#ffffff" />
          </g>
        )
      case 'great':
        return (
          <g>
            <path
              d="M14.2 7.5h3.6l-.8 12.2h-2l-.8-12.2z"
              fill="#ffffff"
            />
            <circle cx="16" cy="23.2" r="1.9" fill="#ffffff" />
          </g>
        )
      case 'best':
        return (
          <path
            d="M16 6.8l2.75 5.65 6.22.9-4.5 4.38 1.07 6.2L16 21l-5.54 2.93 1.07-6.2-4.5-4.38 6.22-.9L16 6.8z"
            fill="#ffffff"
          />
        )
      case 'excellent':
        return (
          <path
            d="M9.5 16.5l4.2 4.2 8.8-9.2"
            fill="none"
            stroke="#ffffff"
            strokeWidth="3.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )
      case 'good':
        return (
          <path
            d="M10.2 16.6l3.8 3.8 7.8-8.2"
            fill="none"
            stroke="#ffffff"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )
      case 'book':
        return (
          <g fill="none" stroke="#ffffff" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
            <path d="M16 10.5c-2.2-1.4-5-1.5-7.2-.4v11.6c2.2-1.1 5-1 7.2.4 2.2-1.4 5-1.5 7.2-.4V10.1c-2.2-1.1-5-1-7.2.4z" />
            <path d="M16 10.5v11.6" />
          </g>
        )
      case 'inaccuracy':
        return (
          <g>
            <path
              d="M9.5 12.2c0-2.5 1.9-4 4.4-4 2.4 0 4.1 1.4 4.1 3.5 0 1.6-.9 2.6-2.2 3.4-.9.6-1.2 1.1-1.2 2.2v.6h-2.5v-.8c0-1.6.6-2.5 1.8-3.3 1-.6 1.5-1.1 1.5-1.9 0-.9-.7-1.4-1.6-1.4-1 0-1.7.6-1.8 1.7H9.5zm2.4 8.5a1.55 1.55 0 1 1 3.1 0 1.55 1.55 0 0 1-3.1 0z"
              fill="#ffffff"
            />
            <path d="M19.8 8.3h2.8l-.6 9.6h-1.6l-.6-9.6z" fill="#ffffff" />
            <circle cx="21.2" cy="21" r="1.45" fill="#ffffff" />
          </g>
        )
      case 'mistake':
        return (
          <g>
            <path
              d="M11.1 12.1c.1-2.8 2.2-4.6 5.1-4.6 2.9 0 4.9 1.7 4.9 4.2 0 1.8-1 3-2.5 3.9-1.1.7-1.4 1.2-1.4 2.4v.8h-2.9v-1c0-1.8.7-2.8 2.1-3.7 1.1-.7 1.7-1.3 1.7-2.3 0-1.1-.8-1.8-2-1.8-1.2 0-2 .7-2.1 2.1h-2.9z"
              fill="#ffffff"
            />
            <circle cx="15.8" cy="22.4" r="1.8" fill="#ffffff" />
          </g>
        )
      case 'miss':
        return (
          <path
            d="M10.5 10.5l11 11M21.5 10.5l-11 11"
            fill="none"
            stroke="#ffffff"
            strokeWidth="3.4"
            strokeLinecap="round"
          />
        )
      case 'blunder':
        return (
          <g>
            <path
              d="M8.8 11.7c.1-2.3 1.6-3.7 3.8-3.7 2.1 0 3.6 1.3 3.6 3.3 0 1.5-.8 2.4-1.9 3.2-.8.5-1.1 1-1.1 2v.5h-2.3v-.7c0-1.4.5-2.3 1.6-3 .8-.6 1.3-1.1 1.3-1.9 0-.8-.6-1.4-1.4-1.4-.9 0-1.4.6-1.5 1.7H8.8zm8.6 0c.1-2.3 1.6-3.7 3.8-3.7 2.1 0 3.6 1.3 3.6 3.3 0 1.5-.8 2.4-1.9 3.2-.8.5-1.1 1-1.1 2v.5h-2.3v-.7c0-1.4.5-2.3 1.6-3 .8-.6 1.3-1.1 1.3-1.9 0-.8-.6-1.4-1.4-1.4-.9 0-1.4.6-1.5 1.7h-2.1z"
              fill="#ffffff"
            />
            <circle cx="12.1" cy="21.6" r="1.5" fill="#ffffff" />
            <circle cx="20.7" cy="21.6" r="1.5" fill="#ffffff" />
          </g>
        )
    }
  }

  return (
    <span
      title={`${meta.label} (${meta.symbol})`}
      className={`relative inline-flex items-center justify-center rounded-full shrink-0 select-none ${dim} ${
        animated && classification === 'brilliant' ? 'animate-pulse' : ''
      } ${className}`}
      style={{
        boxShadow:
          classification === 'brilliant'
            ? '0 0 16px rgba(27, 172, 166, 0.72), 0 3px 8px rgba(0,0,0,0.55)'
            : classification === 'blunder'
              ? '0 0 14px rgba(202, 52, 49, 0.62), 0 3px 8px rgba(0,0,0,0.55)'
              : '0 3px 8px rgba(0,0,0,0.5)',
      }}
    >
      <svg viewBox="0 0 32 32" className="w-full h-full">
        <defs>
          <radialGradient id={`shine-${classification}`} cx="32%" cy="24%" r="72%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.34" />
            <stop offset="55%" stopColor="#ffffff" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0.22" />
          </radialGradient>
        </defs>
        <circle cx="16" cy="16" r="15.2" fill={meta.color} />
        <circle cx="16" cy="16" r="15.2" fill={`url(#shine-${classification})`} />
        <circle
          cx="16"
          cy="16"
          r="14.5"
          fill="none"
          stroke="rgba(255,255,255,0.28)"
          strokeWidth="1.1"
        />
        {renderGlyph()}
      </svg>
    </span>
  )
}
