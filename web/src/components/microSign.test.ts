import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import ExplorerPage from '../pages/ExplorerPage'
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
    n_conditions: 3,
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

vi.mock('../hooks/usePredictionCombo', () => ({
  usePredictionCombo: () => ({ status: 'loading' as const }),
}))

describe('micro sign rendering', () => {
  it('wraps µM in a unit-micro span so uppercase CSS cannot turn µ into Μ', () => {
    const html = renderToStaticMarkup(
      createElement(MemoryRouter, null, createElement(ExplorerPage)),
    )
    expect(html).toContain('class="unit-micro"')
    expect(html).toMatch(/unit-micro[^>]*>µM</)
  })
})
