import { useState, useCallback, type ReactNode } from 'react'

export interface TooltipProps {
  content: ReactNode
  children: ReactNode
  /** Preferred side (flip if no space) */
  side?: 'top' | 'right' | 'bottom' | 'left'
  /** Delay before show (ms) */
  delayMs?: number
}

export function Tooltip({
  content,
  children,
  side = 'top',
  delayMs = 300,
}: TooltipProps) {
  const [visible, setVisible] = useState(false)
  const [timeoutId, setTimeoutId] = useState<ReturnType<typeof setTimeout> | null>(null)

  const show = useCallback(() => {
    const id = setTimeout(() => setVisible(true), delayMs)
    setTimeoutId(id)
  }, [delayMs])

  const hide = useCallback(() => {
    if (timeoutId) {
      clearTimeout(timeoutId)
      setTimeoutId(null)
    }
    setVisible(false)
  }, [timeoutId])

  return (
    <div
      className="relative inline-flex"
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocusCapture={show}
      onBlurCapture={hide}
    >
      {children}
      {visible && (
        <span
          role="tooltip"
          className="absolute z-[var(--elevation-4)] pointer-events-none rounded-[var(--radius-sm)] px-2 py-1 text-[var(--text-xs)] font-medium text-white bg-[var(--color-gray-900)] shadow-[var(--shadow-lg)] whitespace-nowrap"
          style={{
            [side]: '100%',
            ...(side === 'top' ? { bottom: '100%', marginBottom: 4 } : {}),
            ...(side === 'bottom' ? { top: '100%', marginTop: 4 } : {}),
            ...(side === 'left' ? { right: '100%', marginRight: 4 } : {}),
            ...(side === 'right' ? { left: '100%', marginLeft: 4 } : {}),
          }}
        >
          {content}
        </span>
      )}
    </div>
  )
}
