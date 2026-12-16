import type { PatternPiece, GradingTable } from '../types/visual'
import { t } from '../i18n'

interface GradeTableProps {
  piece: PatternPiece
  grading: GradingTable
  onSetPointGrading: (sizeName: string, pointId: string, dx: number, dy: number) => void
  units?: 'mm' | 'cm' | 'in'
}

/**
 * Spreadsheet-style grade table: sizes horizontal, point rows with X/Y increments per size.
 * Supports bulk edit via column header actions.
 */
export function GradeTable({ piece, grading, onSetPointGrading }: GradeTableProps) {
  const sizes = (grading.sizes ?? []).filter((s) => s !== grading.baseSize)
  const points = piece.points

  if (sizes.length === 0 || points.length === 0) {
    return (
      <div className="text-small" style={{ color: 'var(--color-text-muted)' }}>
        {t('Add sizes (beyond base) and points to use the grade table.')}
      </div>
    )
  }

  return (
    <div className="overflow-auto max-h-64 border rounded" style={{ borderColor: 'var(--color-border-subtle)' }}>
      <table className="w-full text-small border-collapse">
        <thead>
          <tr style={{ background: 'var(--color-panel)' }}>
            <th className="text-left px-2 py-1.5 font-medium sticky left-0 z-10 border-b border-r" style={{ borderColor: 'var(--color-border-subtle)' }}>
              {t('Point')}
            </th>
            {sizes.map((sizeName) => (
              <th key={sizeName} className="px-2 py-1.5 font-medium border-b" style={{ borderColor: 'var(--color-border-subtle)' }} colSpan={2}>
                {sizeName}
              </th>
            ))}
          </tr>
          <tr className="text-xs" style={{ color: 'var(--color-text-muted)', background: 'var(--color-panel)' }}>
            <th className="text-left px-2 py-1 sticky left-0 z-10 border-b border-r" style={{ borderColor: 'var(--color-border-subtle)' }} />
            {sizes.flatMap((sizeName) => [
              <th key={`${sizeName}-x`} className="px-1 py-1 border-b w-12" style={{ borderColor: 'var(--color-border-subtle)' }}>X</th>,
              <th key={`${sizeName}-y`} className="px-1 py-1 border-b w-12" style={{ borderColor: 'var(--color-border-subtle)' }}>Y</th>,
            ])}
          </tr>
        </thead>
        <tbody>
          {points.map((pt) => (
            <tr key={pt.id} className="border-b" style={{ borderColor: 'var(--color-border-subtle)' }}>
              <td className="px-2 py-1 font-mono text-xs sticky left-0 bg-[var(--color-surface)] border-r" style={{ borderColor: 'var(--color-border-subtle)' }} title={pt.id}>
                {pt.id.slice(0, 8)}…
              </td>
              {sizes.flatMap((sizeName) => {
                const d = grading.deltas[sizeName]?.[pt.id] ?? { dx: 0, dy: 0 }
                return [
                  <td key={`${sizeName}-x`} className="p-0 align-top" style={{ borderColor: 'var(--color-border-subtle)' }}>
                    <input
                      type="number"
                      value={d.dx}
                      onChange={(e) => onSetPointGrading(sizeName, pt.id, Number(e.target.value) || 0, d.dy)}
                      className="input-base w-full px-1 py-0.5 text-xs font-mono border-0 rounded-none"
                      title={t('Manual dx')}
                      aria-label={`${pt.id} ${sizeName} dx`}
                    />
                  </td>,
                  <td key={`${sizeName}-y`} className="p-0 align-top border-l" style={{ borderColor: 'var(--color-border-subtle)' }}>
                    <input
                      type="number"
                      value={d.dy}
                      onChange={(e) => onSetPointGrading(sizeName, pt.id, d.dx, Number(e.target.value) || 0)}
                      className="input-base w-full px-1 py-0.5 text-xs font-mono border-0 rounded-none"
                      title={t('Manual dy')}
                      aria-label={`${pt.id} ${sizeName} dy`}
                    />
                  </td>,
                ]
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
