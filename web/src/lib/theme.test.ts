import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const store = new Map<string, string>()

const docEl = {
  attrs: new Map<string, string>(),
  style: { colorScheme: '' } as { colorScheme: string },
  setAttribute(k: string, v: string) {
    this.attrs.set(k, v)
  },
  getAttribute(k: string) {
    return this.attrs.get(k) ?? null
  },
}

beforeEach(() => {
  store.clear()
  docEl.attrs.clear()
  docEl.style.colorScheme = ''
  vi.resetModules()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v)
    },
    removeItem: (k: string) => {
      store.delete(k)
    },
    clear: () => store.clear(),
  })
  vi.stubGlobal('document', {
    documentElement: docEl,
  })
  const matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: String(query).includes('dark'),
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))
  vi.stubGlobal('matchMedia', matchMedia)
  vi.stubGlobal('window', { matchMedia })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('theme helpers', () => {
  it('resolves system preference and persists choices', async () => {
    const theme = await import('./theme')
    expect(theme.resolveTheme('system')).toBe('dark')
    theme.setStoredTheme('light')
    expect(theme.getStoredTheme()).toBe('light')
    expect(theme.resolveTheme('light')).toBe('light')
  })

  it('applies data-theme on the document element', async () => {
    const theme = await import('./theme')
    theme.applyTheme('dark')
    expect(docEl.getAttribute('data-theme')).toBe('dark')
    expect(docEl.style.colorScheme).toBe('dark')
    theme.applyTheme('light')
    expect(docEl.getAttribute('data-theme')).toBe('light')
  })
})
