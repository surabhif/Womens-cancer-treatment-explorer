import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ResultsPage from './ResultsPage'
import type { ResultsBundle } from '../lib/results'
import { bundleFromParts, summarizeValidation } from '../lib/results'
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

  it('lists lowest-scoring cases from the ready bundle without implying others passed', () => {
    const html = renderToStaticMarkup(
      createElement(MemoryRouter, null, createElement(ResultsPage)),
    )
    const summary = summarizeValidation(
      readyBundle.validation.metrics,
      readyBundle.failures.cases,
    )
    expect(html).toContain(`Lowest ${summary.flaggedCount} of ${summary.nMetrics}`)
    expect(html).toContain('BT-474')
    expect(html).toContain('Olaparib')
    expect(html).toMatch(/averaged single-cell measurements/i)
    expect(html).not.toContain('pseudobulk_differential_expression')
    expect(html).toContain('All-conditions score summary')
    expect(html).toContain('run_fixture_ready_0001')
    expect(html).not.toContain('pending_precompute')
    expect(html).not.toMatch(/Known limitations \(failure cases\)/)
  })
})
