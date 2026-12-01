import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  bundleFromParts,
  findCondition,
  resultsArePending,
  topGenesForChart,
  type CellLinesFile,
  type DrugsFile,
  type FailuresFile,
  type ManifestFile,
  type PredictionsFile,
  type ValidationFile,
} from './results'

const fixtures = join(dirname(fileURLToPath(import.meta.url)), '../test/fixtures')

function load<T>(name: string): T {
  return JSON.parse(readFileSync(join(fixtures, name), 'utf8')) as T
}

describe('results helpers', () => {
  it('marks pending fixtures as pending and keeps empty conditions', () => {
    const bundle = bundleFromParts({
      manifest: load<ManifestFile>('manifest.pending.json'),
      cellLines: load<CellLinesFile>('cell_lines.json'),
      drugs: load<DrugsFile>('drugs.json'),
      predictions: load<PredictionsFile>('predictions.pending.json'),
      validation: load<ValidationFile>('validation.pending.json'),
      failures: load<FailuresFile>('failures.pending.json'),
    })
    expect(resultsArePending(bundle)).toBe(true)
    expect(bundle.predictions.conditions).toEqual([])
    expect(bundle.validation.metrics).toEqual([])
    expect(bundle.predictions.status).toBe('pending_precompute')
  })

  it('finds ready conditions and chart genes from fixtures only', () => {
    const predictions = load<PredictionsFile>('predictions.ready.json')
    const validation = load<ValidationFile>('validation.ready.json')
    expect(predictions.status).toBe('ready')
    expect(validation.metrics.length).toBeGreaterThan(0)

    const hit = findCondition(predictions.conditions, 'BT-474', 'Fulvestrant', 0.5)
    expect(hit?.top_up[0]?.gene).toBe('ESR1')
    const genes = topGenesForChart(hit!)
    expect(genes.some((g) => g.gene === 'MKI67')).toBe(true)
    expect(genes.every((g) => typeof g.score === 'number')).toBe(true)
  })

  it('never treats ready fixture data as the public pending contract', () => {
    const pending = load<PredictionsFile>('predictions.pending.json')
    const ready = load<PredictionsFile>('predictions.ready.json')
    expect(pending.conditions).toHaveLength(0)
    expect(ready.conditions.length).toBeGreaterThan(0)
    expect(pending.run_id).not.toEqual(ready.run_id)
  })
})
