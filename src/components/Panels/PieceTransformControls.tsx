/**
 * Rotate/flip controls for the active piece in the Visual editor — extracted
 * out of VisualView.tsx (see the project's code-health pass). Purely
 * presentational: the actual transforms (`rotateActivePiece`/`flipActivePiece`,
 * backed by `visualEngine.ts`'s `mirrorPiece`) stay owned by the parent.
 */
import { t } from '../../i18n'
export interface PieceTransformControlsProps {
  isEditingBase: boolean
  onRotate: (angleDeg: number) => void
  onFlip: (axis: 'h' | 'v') => void
}

export function PieceTransformControls({ isEditingBase, onRotate, onFlip }: PieceTransformControlsProps) {
  return (
    <div className="flex flex-wrap items-center gap-1 pt-1">
      <button
        type="button"
        className="btn-secondary px-2 py-1 text-small"
        onClick={() => onRotate(-90)}
        disabled={!isEditingBase}
        title={t('Rotate piece -90°')}
      >
        ⟲ 90°
      </button>
      <button
        type="button"
        className="btn-secondary px-2 py-1 text-small"
        onClick={() => onRotate(90)}
        disabled={!isEditingBase}
        title={t('Rotate piece +90°')}
      >
        ⟳ 90°
      </button>
      <button
        type="button"
        className="btn-secondary px-2 py-1 text-small"
        onClick={() => onRotate(180)}
        disabled={!isEditingBase}
        title={t('Rotate piece 180°')}
      >
        180°
      </button>
      <button
        type="button"
        className="btn-secondary px-2 py-1 text-small"
        onClick={() => onFlip('h')}
        disabled={!isEditingBase}
        title={t('Flip piece horizontally')}
      >
        {t('Flip ↔')}
      </button>
      <button
        type="button"
        className="btn-secondary px-2 py-1 text-small"
        onClick={() => onFlip('v')}
        disabled={!isEditingBase}
        title={t('Flip piece vertically')}
      >
        {t('Flip ↕')}
      </button>
    </div>
  )
}
