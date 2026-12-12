import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { GradientButton } from '../../components/ui/GradientButton'

describe('GradientButton', () => {
  it('renders a type="button" by default and handles clicks', async () => {
    const onClick = vi.fn()
    render(<GradientButton onClick={onClick}>Save</GradientButton>)
    const button = screen.getByRole('button', { name: 'Save' })
    expect(button).toHaveAttribute('type', 'button')
    await userEvent.click(button)
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('supports submit type, variants and full width', () => {
    render(
      <GradientButton type="submit" variant="danger" fullWidth>
        Delete
      </GradientButton>,
    )
    const button = screen.getByRole('button', { name: 'Delete' })
    expect(button).toHaveAttribute('type', 'submit')
    expect(button.className).toContain('from-red-600')
    expect(button.className).toContain('w-full')
  })

  it('is disabled and busy while loading, and does not fire clicks', async () => {
    const onClick = vi.fn()
    render(
      <GradientButton loading onClick={onClick}>
        Sending
      </GradientButton>,
    )
    const button = screen.getByRole('button', { name: /sending/i })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument()
    await userEvent.click(button)
    expect(onClick).not.toHaveBeenCalled()
  })

  it('respects disabled', () => {
    render(<GradientButton disabled>Nope</GradientButton>)
    expect(screen.getByRole('button', { name: 'Nope' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Nope' })).not.toHaveAttribute('aria-busy')
  })
})
