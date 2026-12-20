/**
 * Material/fabric panel for the Visual editor's Piece inspector — extracted out
 * of VisualView.tsx (see the project's code-health pass). Self-contained: reads
 * the active piece's `appearance` and writes back via `setPiece`, with no
 * dependency on drafting-tool state.
 */
import { useCallback, useMemo } from 'react'
import type { PatternPiece } from '../../types/visual'
import type { Fabric } from '../../services/fabricLibrary'
import { suggestFabricSubstitutes } from '../../services/fabricSubstitution'
import { t, tName } from '../../i18n'

type TextureType = NonNullable<NonNullable<PatternPiece['appearance']>['texture']>

export interface MaterialPanelProps {
  piece: PatternPiece
  setPiece: (updater: PatternPiece | ((prev: PatternPiece) => PatternPiece)) => void
  fabrics: Fabric[]
  fabricsError: string | null
}

export function MaterialPanel({ piece, setPiece, fabrics, fabricsError }: MaterialPanelProps) {
  const selectedFabricId = useMemo(() => {
    const mat = (piece.appearance?.material ?? '').trim()
    const col = (piece.appearance?.color ?? '').trim().toLowerCase()
    const tex = (piece.appearance?.texture ?? 'none') as TextureType
    if (!mat || !col) return ''
    const found = fabrics.find(
      (f) => f.name === mat && f.color.trim().toLowerCase() === col && ((f.texture ?? 'solid') as TextureType) === tex
    )
    return found?.id ?? ''
  }, [fabrics, piece.appearance?.material, piece.appearance?.color, piece.appearance?.texture])

  const fabricSubstitutes = useMemo(() => {
    const selected = fabrics.find((f) => f.id === selectedFabricId)
    if (!selected) return []
    return suggestFabricSubstitutes(selected, fabrics, { maxResults: 3 })
  }, [fabrics, selectedFabricId])

  const applyFabric = useCallback(
    (fabric: Fabric) => {
      setPiece((p) => ({
        ...p,
        appearance: {
          ...(p.appearance ?? {}),
          material: fabric.name,
          color: fabric.color,
          texture: (fabric.texture ?? 'solid') as TextureType,
        },
      }))
    },
    [setPiece]
  )

  return (
    <>
      <h3 className="text-panel-title mb-2">{t('Material')}</h3>
      <div className="panel-chrome p-3 mb-4 space-y-2">
        <label className="block text-small">
          <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>{t('Fabric')}</span>
          <select
            value={selectedFabricId}
            onChange={(e) => {
              const id = e.target.value
              if (!id) return
              const fabric = fabrics.find((f) => f.id === id)
              if (!fabric) return
              applyFabric(fabric)
            }}
            className="input-base w-full px-2 py-1.5 text-small"
            aria-label={t('Fabric')}
          >
            <option value="">{t('Custom')}</option>
            {fabrics.map((f) => (
              <option key={f.id} value={f.id}>
                {tName(f.name)}
              </option>
            ))}
          </select>
          {fabricsError && (
            <div className="text-xs mt-1" style={{ color: 'var(--color-error)' }}>
              {fabricsError}
            </div>
          )}
        </label>
        {fabricSubstitutes.length > 0 && (
          <div className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
            <div className="mb-1">{t('Similar fabrics:')}</div>
            <ul className="space-y-1">
              {fabricSubstitutes.map(({ fabric, reasons }) => (
                <li key={fabric.id} className="flex items-center justify-between gap-2">
                  <span className="truncate" title={reasons.join(', ') || undefined}>
                    <span style={{ color: 'var(--color-computed)' }}>{tName(fabric.name)}</span>
                    {reasons.length > 0 ? ` — ${reasons[0]}` : ''}
                  </span>
                  <button
                    type="button"
                    className="btn-secondary px-2 py-0.5 text-xs shrink-0"
                    onClick={() => applyFabric(fabric)}
                  >
                    {t('Use')}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <label className="block text-small">
          <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>{t('Type')}</span>
          <input
            type="text"
            value={piece.appearance?.material ?? ''}
            onChange={(e) => setPiece((p) => ({ ...p, appearance: { ...(p.appearance ?? {}), material: e.target.value } }))}
            className="input-base w-full px-2 py-1.5 text-small"
            placeholder={t('e.g. Cotton')}
          />
        </label>
        <div className="flex items-center gap-2">
          <label className="block text-small">
            <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>{t('Color')}</span>
            <input
              type="color"
              value={piece.appearance?.color ?? '#ffffff'}
              onChange={(e) => setPiece((p) => ({ ...p, appearance: { ...(p.appearance ?? {}), color: e.target.value } }))}
              className="h-9 w-14 p-1 rounded"
              aria-label={t('Material color')}
            />
          </label>
          <label className="block text-small flex-1">
            <span className="block mb-1" style={{ color: 'var(--color-text-muted)' }}>{t('Texture')}</span>
            <select
              value={piece.appearance?.texture ?? 'none'}
              onChange={(e) =>
                setPiece((p) => ({
                  ...p,
                  appearance: { ...(p.appearance ?? {}), texture: e.target.value as TextureType },
                }))
              }
              className="input-base w-full px-2 py-1.5 text-small"
              aria-label={t('Texture')}
            >
              <option value="none">{t('None')}</option>
              <option value="solid">{t('Solid fill')}</option>
              <option value="diagonal">{t('Diagonal')}</option>
              <option value="dots">{t('Dots')}</option>
            </select>
          </label>
        </div>
        <p className="text-xs" style={{ color: 'var(--color-text-muted)' }}>
          {t('Applied per-piece in the editor (visual preview).')}
        </p>
      </div>
    </>
  )
}
