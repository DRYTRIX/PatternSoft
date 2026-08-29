import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PieceTransformControls } from '../PieceTransformControls'

describe('PieceTransformControls', () => {
  it('calls onRotate/onFlip with the right arguments for each button', async () => {
    const user = userEvent.setup()
    const onRotate = vi.fn()
    const onFlip = vi.fn()
    render(<PieceTransformControls isEditingBase onRotate={onRotate} onFlip={onFlip} />)

    await user.click(screen.getByRole('button', { name: '⟲ 90°' }))
    expect(onRotate).toHaveBeenLastCalledWith(-90)
    await user.click(screen.getByRole('button', { name: '⟳ 90°' }))
    expect(onRotate).toHaveBeenLastCalledWith(90)
    await user.click(screen.getByRole('button', { name: '180°' }))
    expect(onRotate).toHaveBeenLastCalledWith(180)
    await user.click(screen.getByRole('button', { name: 'Flip ↔' }))
    expect(onFlip).toHaveBeenLastCalledWith('h')
    await user.click(screen.getByRole('button', { name: 'Flip ↕' }))
    expect(onFlip).toHaveBeenLastCalledWith('v')
  })

  it('disables every button when not editing the base size', () => {
    render(<PieceTransformControls isEditingBase={false} onRotate={vi.fn()} onFlip={vi.fn()} />)
    for (const button of screen.getAllByRole('button')) {
      expect(button).toBeDisabled()
    }
  })
})
