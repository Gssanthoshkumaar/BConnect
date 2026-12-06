// @vitest-environment jsdom
// The launcher is in the main bundle; the panel module must not be loaded
// until the assistant is first opened.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import LanguageProvider from '../components/LanguageProvider.jsx'
import ChatBot from '../components/ChatBot.jsx'

const loads = vi.hoisted(() => ({ count: 0 }))

vi.mock('../components/chat/ChatPanel.jsx', () => {
  loads.count += 1
  return { default: ({ id, open }) => <section id={id} hidden={!open}>Panel content</section> }
})

afterEach(cleanup)

const renderAt = (route = '/') => render(
  <LanguageProvider>
    <MemoryRouter initialEntries={[route]}>
      <ChatBot />
    </MemoryRouter>
  </LanguageProvider>,
)

describe('assistant launcher', () => {
  it('loads the panel module only when first opened, then keeps it', async () => {
    renderAt()
    const launcher = screen.getByRole('button', { name: /open b connect assist/i })
    expect(loads.count).toBe(0)
    expect(screen.queryByText('Panel content')).toBeNull()

    fireEvent.click(launcher)
    expect(await screen.findByText('Panel content')).toBeTruthy()
    expect(loads.count).toBe(1)

    // Closing hides the panel but keeps it (and its state) mounted.
    fireEvent.click(screen.getByRole('button', { name: /close b connect assist/i }))
    expect(screen.getByText('Panel content').closest('section').hidden).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: /open b connect assist/i }))
    expect(screen.getByText('Panel content').closest('section').hidden).toBe(false)
    expect(loads.count).toBe(1)
  })

  it('is a 56px button that sits above the mobile bottom nav', () => {
    renderAt()
    const launcher = screen.getByRole('button', { name: /open b connect assist/i })
    expect(launcher.className).toContain('h-14 w-14')
    expect(launcher.className).not.toContain('animate-ping')
    const wrapper = launcher.parentElement
    expect(wrapper.className).toMatch(/bottom-\[calc\(4\.25rem\+max\(1rem,env\(safe-area-inset-bottom\)\)\)\]/)
    expect(wrapper.className).toContain('md:bottom-6')
  })

  it('steps aside on phones where the page has its own bottom action bar', () => {
    renderAt('/messages/person-1')
    const wrapper = screen.getByRole('button', { name: /open b connect assist/i, hidden: true }).parentElement
    expect(wrapper.className).toContain('hidden md:flex')
    cleanup()
    // "Request selected donors" spans the full width until lg (768–1023px too).
    renderAt('/request-blood')
    const onRequest = screen.getByRole('button', { name: /open b connect assist/i, hidden: true }).parentElement.className
    expect(onRequest).toContain('hidden lg:flex')
    expect(onRequest).not.toContain('md:flex')
    cleanup()
    renderAt('/find-blood')
    expect(screen.getByRole('button', { name: /open b connect assist/i }).parentElement.className).not.toContain('hidden')
  })
})
