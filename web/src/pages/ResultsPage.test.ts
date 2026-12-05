import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ResultsPage from './ResultsPage'
import type { ResultsBundle } from '../lib/results'
import { bundleFromParts } from '../lib/results'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const fixtures = join(dirname(fileURLToPath(import.meta.url)), '../test/fixtures')

function load<T>(name: string): T {
  return JSON.parse(readFileSync(join(fixtures, name), 'utf8')) as T
}

const readyBundle: ResultsBundle = bundleFromParts({
  manifest: {
    ...load('manifest.pending.json'),
    status: 'ready',
    run_id: 'run_fixture_ready_0001',
    n_conditions: 6,
    awaiting: undefined,
  },
  cellLines: load('cell_lines.json'),
  drugs: load('drugs.json'),
  index: load('index.ready.json'),
  validation: load('validation.ready.json'),
  failures: load('failures.ready.json'),
})

vi.mock('../hooks/useResults', () => ({
  useResults: () => ({ status: 'ready' as const, bundle: readyBundle }),
}))

describe('ResultsPage ready failure display', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('lists known limitation failure cases from the ready bundle', () => {
    const html = renderToStaticMarkup(
      createElement(MemoryRouter, null, createElement(ResultsPage)),
    )
    expect(html).toContain('Known limitations')
    expect(html).toContain('BT-474')
    expect(html).toContain('Olaparib')
    expect(html).toMatch(/honest failure/i)
    expect(html).toContain('run_fixture_ready_0001')
    expect(html).not.toContain('pending_precompute')
  })
})
