import { afterEach, describe, it, expect, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MaterialPanel } from '../MaterialPanel'
import { setDictionary } from '../../../i18n'
import type { PatternPiece } from '../../../types/visual'
import type { Fabric } from '../../../services/fabricLibrary'

function piece(overrides: Partial<PatternPiece> = {}): PatternPiece {
  return { id: 'p1', name: 'Front', points: [], closed: false, notches: [], ...overrides }
}

function fabric(overrides: Partial<Fabric> = {}): Fabric {
  return {
    id: 'f1',
    name: 'Cotton white',
    color: '#ffffff',
    texture: 'solid',
    weightGsm: 150,
    stretch: 0,
    fiberContent: 'cotton',
    costPerMeter: 5,
    ...overrides,
  }
}

describe('MaterialPanel', () => {
  afterEach(() => setDictionary('en', null))

  it('renders the fabric select with "Custom" plus each fabric', () => {
    render(<MaterialPanel piece={piece()} setPiece={vi.fn()} fabrics={[fabric()]} fabricsError={null} />)
    expect(screen.getByLabelText('Fabric')).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Custom' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Cotton white' })).toBeInTheDocument()
  })

  it('translates library names in both lists and keeps custom and saved names intact', async () => {
    setDictionary('nl', { 'Cotton (white)': 'Katoen (wit)', 'Cotton (black)': 'Katoen (zwart)' })
    const user = userEvent.setup()
    const setPiece = vi.fn()
    const applied = piece({ appearance: { material: 'Cotton (white)', color: '#ffffff', texture: 'solid' } })
    const fabrics = [
      fabric({ name: 'Cotton (white)' }),
      fabric({ id: 'f2', name: 'Cotton (black)', color: '#000000' }),
      fabric({ id: 'f3', name: 'My swatch' }),
    ]
    render(<MaterialPanel piece={applied} setPiece={setPiece} fabrics={fabrics} fabricsError={null} />)

    expect(screen.getByRole('option', { name: 'Katoen (wit)', selected: true })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'My swatch' })).toBeInTheDocument()
    const similar = within(screen.getByRole('list'))
    expect(similar.getByText('Katoen (zwart)')).toBeInTheDocument()
    expect(similar.getByText('My swatch')).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Fabric'), 'Katoen (zwart)')
    const update = setPiece.mock.calls[0][0] as (p: PatternPiece) => PatternPiece
    expect(update(applied).appearance?.material).toBe('Cotton (black)')
  })

  it('shows the fabrics load error when given one', () => {
    render(<MaterialPanel piece={piece()} setPiece={vi.fn()} fabrics={[]} fabricsError="Could not load fabrics" />)
    expect(screen.getByText('Could not load fabrics')).toBeInTheDocument()
  })

  it('applies the selected fabric to the piece appearance', async () => {
    const user = userEvent.setup()
    const setPiece = vi.fn()
    render(<MaterialPanel piece={piece()} setPiece={setPiece} fabrics={[fabric()]} fabricsError={null} />)
    await user.selectOptions(screen.getByLabelText('Fabric'), 'f1')
    expect(setPiece).toHaveBeenCalledOnce()
    const updater = setPiece.mock.calls[0][0] as (p: PatternPiece) => PatternPiece
    const updated = updater(piece())
    expect(updated.appearance).toEqual({ material: 'Cotton white', color: '#ffffff', texture: 'solid' })
  })

  it('shows similar-fabric suggestions once a fabric is applied, matching by material/color/texture', () => {
    const applied = piece({ appearance: { material: 'Cotton white', color: '#ffffff', texture: 'solid' } })
    const fabrics = [fabric(), fabric({ id: 'f2', name: 'Cotton black', color: '#000000' })]
    render(<MaterialPanel piece={applied} setPiece={vi.fn()} fabrics={fabrics} fabricsError={null} />)
    expect(screen.getByText(/Similar fabrics/)).toBeInTheDocument()
  })

  it('updates material type/color/texture fields directly', async () => {
    const user = userEvent.setup()
    const setPiece = vi.fn()
    render(<MaterialPanel piece={piece()} setPiece={setPiece} fabrics={[]} fabricsError={null} />)
    await user.type(screen.getByPlaceholderText('e.g. Cotton'), 'Linen')
    expect(setPiece).toHaveBeenCalled()
  })
})
