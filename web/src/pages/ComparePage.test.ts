import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import ComparePage from './ComparePage'
import type { ResultsBundle } from '../lib/results'
import { bundleFromParts, conditionKey, filterMetricsByDose } from '../lib/results'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const fixtures = join(dirname(fileURLToPath(import.meta.url)), '../test/fixtures')

function load<T>(name: string): T {
  return JSON.parse(readFileSync(join(fixtures, name), 'utf8')) as T
}

const multiDoseValidation = {
  ...load('validation.ready.json'),
  metrics: [
    {
      cell_line: 'BT-474',
      drug: 'Fulvestrant',
      dose_um: 0.05,
      pearson_delta: 0.1,
      top_gene_overlap: 0,
    },
    {
      cell_line: 'BT-474',
      drug: 'Fulvestrant',
      dose_um: 0.5,
      pearson_delta: 0.2,
      top_gene_overlap: 0,
    },
    {
      cell_line: 'BT-474',
      drug: 'Fulvestrant',
      dose_um: 5.0,
      pearson_delta: 0.3,
      top_gene_overlap: 0,
    },
    {
      cell_line: 'HS-578T',
      drug: 'Paclitaxel',
      dose_um: 0.5,
      pearson_delta: 0.15,
      top_gene_overlap: 0,
    },
  ],
}

const readyBundle: ResultsBundle = bundleFromParts({
  manifest: {
    ...load('manifest.pending.json'),
    status: 'ready',
    run_id: 'run_fixture_ready_0001',
    n_conditions: 4,
    awaiting: undefined,
  },
  cellLines: load('cell_lines.json'),
  drugs: load('drugs.json'),
  index: load('index.ready.json'),
  validation: multiDoseValidation,
  failures: load('failures.ready.json'),
})

vi.mock('../hooks/useResults', () => ({
  useResults: () => ({ status: 'ready' as const, bundle: readyBundle }),
}))

describe('ComparePage dose handling', () => {
  it('renders a dose selector and unique keys per dose in filtered cells', () => {
    const html = renderToStaticMarkup(
      createElement(MemoryRouter, null, createElement(ComparePage)),
    )
    expect(html).toMatch(/Dose/)
    expect(html).toContain('unit-micro')
    expect(html).toContain('µM')
    expect(html).toMatch(/heatmap/i)
    expect(html).not.toMatch(/once metrics are exported/i)

    const atHalf = filterMetricsByDose(readyBundle.validation.metrics, 0.5)
    expect(atHalf).toHaveLength(2)
    const keys = atHalf.map((m) =>
      conditionKey(String(m.cell_line), String(m.drug), m.dose_um),
    )
    expect(keys).toEqual([
      'BT-474__Fulvestrant__0.5',
      'HS-578T__Paclitaxel__0.5',
    ])
    expect(new Set(keys).size).toBe(2)

    // All three doses for the same cell×drug must not collide
    const allKeys = readyBundle.validation.metrics.map((m) =>
      conditionKey(String(m.cell_line), String(m.drug), m.dose_um),
    )
    expect(new Set(allKeys).size).toBe(allKeys.length)
  })
})

describe('ComparePage 3D PCA embedding section', () => {
  it('renders predicted perturbation space framing alongside the heatmap', () => {
    const html = renderToStaticMarkup(
      createElement(MemoryRouter, null, createElement(ComparePage)),
    )

    expect(html).toMatch(/heatmap/i)
    expect(html).toMatch(/CellGemma(&#x27;|'|’)s predicted perturbation space/i)
    expect(html).toMatch(/How to read this 3D PCA/)
    expect(html).toMatch(/not Tahoe-100M measured biology/i)
    expect(html).toMatch(/not for clinical use or personal treatment advice/i)
    // Scatter fetches embedding_3d.json in useEffect; SSR shows the loading shell
    expect(html).toMatch(/Loading 3D PCA embedding/)
  })
})
