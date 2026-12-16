import { useAppLayout } from '../../context/AppLayoutContext'
import { useInspectorSlots } from '../../context/InspectorSlotsContext'
import type { FeatureNode, PieceGraph } from '../../types/pieceGraph'
import { SHAPES } from '../../services/generators/catalog'
import { t } from '../../i18n'

/**
 * TimelinePanel — read-only preview of a piece's parametric feature timeline (see
 * docs/PARAMETRIC_MODEL.md), styled as a grading ruler per the "Draft Bench" mockup.
 *
 * Source data is `InspectorSlotsContext.liveGraphs` — VisualView.tsx live-migrates its current
 * `pieces`/`grading` on every edit (see the `setLiveGraphs` effect there), so this updates as you
 * draw, independent of the save-time parametric-upgrade opt-in (`services/parametricUpgrade.ts`),
 * which only governs what gets *written* to the saved file, not this read-only preview.
 *
 * Deliberately read-only for now: nothing here can select, reorder, suppress, or roll back a
 * node yet (that's Phase 6 UI work, once the graph becomes the live source of truth for editing
 * itself, not just a derived preview of it).
 */

function isSuppressed(
  node: FeatureNode
): node is Extract<FeatureNode, { kind: 'suppressed' }> {
  return node.kind === 'suppressed'
}

function truncate(s: string, max = 24): string {
  return s.length > max ? `${s.slice(0, max - 1)}…` : s
}

function describeNode(node: FeatureNode): { title: string; sub: string } {
  switch (node.kind) {
    case 'point':
      return {
        title: node.name || t('Point'),
        sub: `${truncate(node.xExpr)}, ${truncate(node.yExpr)}`,
      }
    case 'override':
      return {
        title: t('Manual adjustment'),
        sub: `dx ${truncate(node.dxExpr)}  dy ${truncate(node.dyExpr)}`,
      }
    case 'curveHandles':
      return { title: t('Curve handles'), sub: t('in / out') }
    case 'arc':
      return { title: t('Arc'), sub: `radius ${truncate(node.radiusExpr)}` }
    case 'segmentPath':
      return {
        title: t('Boundary'),
        sub: `${node.pointIds.length} points${node.closed ? ' · closed' : ''}`,
      }
    case 'seamAllowance':
      return {
        title: t('Seam allowance'),
        sub: `${truncate(node.defaultExpr)} mm`,
      }
    case 'grainline':
      return { title: t('Grainline'), sub: node.locked ? 'locked' : 'free' }
    case 'notch':
      return { title: t('Notch'), sub: `t=${truncate(node.tExpr)} · ${node.side}` }
    case 'dart':
      return {
        title: t('Dart'),
        sub: `w ${truncate(node.widthExpr)} · l ${truncate(node.lengthExpr)}`,
      }
    case 'internalPath':
      return { title: t('Internal path'), sub: `${node.pointIds.length} points` }
    case 'generator':
      return {
        title: t('Shape: {0}', SHAPES.find((sp) => sp.kind === node.generatorKind)?.label ?? node.generatorKind),
        sub: Object.entries({ ...node.params, ...node.options })
          .slice(0, 3)
          .map(([k, v]) => `${k} ${truncate(v)}`)
          .join(' · '),
      }
    case 'suppressed':
      return { title: t('Suppressed'), sub: '' }
  }
}

function PieceTimeline({ graph }: { graph: PieceGraph }) {
  const suppressedIds = new Set(
    graph.nodes.filter(isSuppressed).map((n) => n.wraps)
  )
  const visibleNodes = graph.nodes.filter((n) => !isSuppressed(n))

  return (
    <div style={{ marginBottom: 'var(--space-4)' }}>
      <div
        className="text-small font-medium truncate"
        style={{
          color: 'var(--color-text)',
          padding: '0 var(--space-3)',
          marginBottom: 'var(--space-2)',
        }}
        title={graph.name}
      >
        {graph.name}
      </div>
      <div style={{ position: 'relative' }}>
        <div
          aria-hidden
          style={{
            position: 'absolute',
            left: 20,
            top: 0,
            bottom: 0,
            width: 1,
            background: 'var(--color-border)',
          }}
        />
        {visibleNodes.map((node, i) => {
          const { title, sub } = describeNode(node)
          const suppressed = suppressedIds.has(node.id)
          return (
            <div
              key={node.id}
              className="flex items-start"
              style={{
                gap: 'var(--space-2)',
                padding: 'var(--space-1) var(--space-3)',
                marginLeft: 'var(--space-2)',
              }}
              title={sub}
            >
              <span
                className="font-mono text-xs shrink-0 flex items-center justify-center"
                style={{
                  width: 22,
                  height: 18,
                  border: '1px solid var(--color-border)',
                  borderRadius: 3,
                  background: 'var(--color-surface-elevated)',
                  color: 'var(--color-text-muted)',
                }}
              >
                {String(i + 1).padStart(2, '0')}
              </span>
              <span className="min-w-0 flex-1">
                <span
                  className="block truncate text-small"
                  style={{
                    color: suppressed
                      ? 'var(--color-text-muted)'
                      : 'var(--color-text)',
                    textDecoration: suppressed ? 'line-through' : undefined,
                    textDecorationColor: 'var(--color-border)',
                  }}
                >
                  {title}
                </span>
                <span
                  className="block truncate font-mono"
                  style={{ fontSize: 'var(--text-2xs)', color: 'var(--color-text-muted)' }}
                >
                  {suppressed ? t('suppressed') : sub}
                </span>
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function TimelinePanel({ embedded = false }: { embedded?: boolean } = {}) {
  const { activeDocument } = useAppLayout()
  const { liveGraphs } = useInspectorSlots()
  const graphs = liveGraphs?.filter((g) => g.nodes.length > 0)

  const body = (
    <div className="flex-1 overflow-y-auto" style={{ padding: 'var(--space-2) 0' }}>
      {!graphs || graphs.length === 0 ? (
        <p className="text-small" style={{ color: 'var(--color-text-muted)', padding: '0 var(--space-3)' }}>
          {activeDocument?.type === 'visual'
            ? t('Draw a point to start this piece’s feature timeline.')
            : t('Open a pattern to see its feature timeline.')}
        </p>
      ) : (
        graphs.map((g) => <PieceTimeline key={g.id} graph={g} />)
      )}
    </div>
  )
  if (embedded) return body

  return (
    <div
      className="flex flex-col shrink-0 overflow-hidden border-r border-[var(--color-border-subtle)] bg-[var(--color-surface)]"
      style={{ width: 'var(--panel-width)', minWidth: 'var(--panel-width)' }}
    >
      <div
        className="flex items-center justify-between shrink-0 border-b border-[var(--color-border-subtle)]"
        style={{ padding: 'var(--space-2) var(--space-3)' }}
      >
        <span
          className="text-xs font-semibold uppercase"
          style={{ color: 'var(--color-text-muted)', letterSpacing: '0.04em' }}
        >
          {t('Timeline')}
        </span>
        {graphs && graphs.length > 0 && (
          <span
            className="font-mono text-xs"
            style={{ color: 'var(--color-text-muted)' }}
          >
            {graphs.reduce(
              (n, g) =>
                n + g.nodes.filter((node) => !isSuppressed(node)).length,
              0
            )}{' '}
            {t('features')}
          </span>
        )}
      </div>
      <div
        className="flex-1 overflow-y-auto"
        style={{ padding: 'var(--space-2) 0' }}
      >
        {!graphs || graphs.length === 0 ? (
          <p
            className="text-small"
            style={{
              color: 'var(--color-text-muted)',
              padding: '0 var(--space-3)',
            }}
          >
            {activeDocument?.type === 'visual'
              ? t('Draw a point to start this piece’s feature timeline.')
              : t('Open a pattern to see its feature timeline.')}
          </p>
        ) : (
          graphs.map((g) => <PieceTimeline key={g.id} graph={g} />)
        )}
      </div>
    </div>
  )
}
