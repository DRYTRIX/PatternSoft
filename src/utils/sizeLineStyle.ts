const COLORS = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)']
/** Solid, then dashed, then dotted: with up to 15 graded sizes no two look the same. */
const DASHES = ['', '6 3', '1.5 2.5']

/**
 * How the i-th graded size (not counting the base size) is drawn in the nested size view and its
 * legend. Five colours alone repeat from the sixth size on (a multi-size pattern has eleven), so
 * every round of colours gets its own line style.
 */
export function sizeLineStyle(i: number): { color: string; dash: string } {
  const n = Math.max(0, Math.floor(i))
  return { color: COLORS[n % COLORS.length], dash: DASHES[Math.floor(n / COLORS.length) % DASHES.length] }
}
