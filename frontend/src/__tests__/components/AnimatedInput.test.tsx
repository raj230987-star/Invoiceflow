import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { AnimatedInput } from '../../components/ui/AnimatedInput'

describe('AnimatedInput', () => {
  it('associates the label with the input', () => {
    render(<AnimatedInput label="Email" />)
    const input = screen.getByLabelText('Email')
    expect(input.tagName).toBe('INPUT')
    expect(input).not.toHaveAttribute('aria-invalid')
    expect(input).not.toHaveAttribute('aria-describedby')
  })

  it('uses a provided id', () => {
    render(<AnimatedInput label="Name" id="custom-id" />)
    expect(screen.getByLabelText('Name')).toHaveAttribute('id', 'custom-id')
  })

  it('exposes the error accessibly', () => {
    render(<AnimatedInput label="Email" id="email" error="Email is required" />)
    const input = screen.getByLabelText('Email')
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Email is required')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAttribute('aria-describedby', 'email-error')
    expect(alert).toHaveAttribute('id', 'email-error')
    expect(input).toHaveAccessibleDescription('Email is required')
  })

  it('forwards the ref and change events', async () => {
    const ref = createRef<HTMLInputElement>()
    const onChange = vi.fn()
    render(<AnimatedInput label="City" ref={ref} onChange={onChange} />)
    await userEvent.type(screen.getByLabelText('City'), 'Oslo')
    expect(onChange).toHaveBeenCalledTimes(4)
    expect(ref.current?.value).toBe('Oslo')
  })

  it('renders without a label', () => {
    render(<AnimatedInput aria-label="Search" />)
    expect(screen.getByRole('textbox', { name: 'Search' })).toBeInTheDocument()
  })
})
