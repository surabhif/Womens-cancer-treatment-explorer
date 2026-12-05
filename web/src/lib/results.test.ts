import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  bundleFromParts,
  findCondition,
  findFailureCase,
  findIndexEntry,
  predictionRelativePath,
  resultsArePending,
  slugifyToken,
  topGenesForChart,
  type CellLinesFile,
  type DrugsFile,
  type FailuresFile,
  type ManifestFile,
  type PredictionsFile,
  type PredictionsIndexFile,
  type ValidationFile,
} from './results'

const fixtures = join(dirname(fileURLToPath(import.meta.url)), '../test/fixtures')

function load<T>(name: string): T {
  return JSON.parse(readFileSync(join(fixtures, name), 'utf8')) as T
}

describe('results helpers', () => {
  it('marks pending fixtures as pending and keeps empty index files', () => {
    const bundle = bundleFromParts({
      manifest: load<ManifestFile>('manifest.pending.json'),
      cellLines: load<CellLinesFile>('cell_lines.json'),
      drugs: load<DrugsFile>('drugs.json'),
      index: load<PredictionsIndexFile>('index.pending.json'),
      validation: load<ValidationFile>('validation.pending.json'),
      failures: load<FailuresFile>('failures.pending.json'),
    })
    expect(resultsArePending(bundle)).toBe(true)
    expect(bundle.index.files).toEqual([])
    expect(bundle.index.n_conditions).toBe(0)
    expect(bundle.validation.metrics).toEqual([])
    expect(bundle.index.status).toBe('pending_precompute')
  })

  it('finds ready conditions and chart genes from per-combo fixtures only', () => {
    const index = load<PredictionsIndexFile>('index.ready.json')
    const validation = load<ValidationFile>('validation.ready.json')
    expect(index.status).toBe('ready')
    expect(validation.metrics.length).toBeGreaterThan(0)

    const entry = findIndexEntry(index, 'BT-474', 'Fulvestrant')
    expect(entry?.path).toBe('predictions/BT_474__Fulvestrant.json')

    const predictions = load<PredictionsFile>('predictions/BT_474__Fulvestrant.json')
    const hit = findCondition(predictions.conditions, 'BT-474', 'Fulvestrant', 0.5)
    expect(hit?.top_up[0]?.gene).toBe('ESR1')
    const genes = topGenesForChart(hit!)
    expect(genes.some((g) => g.gene === 'MKI67')).toBe(true)
    expect(genes.every((g) => typeof g.score === 'number')).toBe(true)
  })

  it('never treats ready fixture data as the public pending contract', () => {
    const pending = load<PredictionsIndexFile>('index.pending.json')
    const ready = load<PredictionsIndexFile>('index.ready.json')
    expect(pending.files).toHaveLength(0)
    expect(ready.files.length).toBeGreaterThan(0)
    expect(pending.run_id).not.toEqual(ready.run_id)
  })

  it('slugifies cell-line and drug tokens for split prediction paths', () => {
    expect(slugifyToken('HEC-1-A')).toBe('HEC_1_A')
    expect(slugifyToken('C-33 A')).toBe('C_33_A')
    expect(slugifyToken('BT-474')).toBe('BT_474')
    expect(slugifyToken('HS-578T')).toBe('HS_578T')
    expect(predictionRelativePath('C-33 A', 'Olaparib')).toBe(
      'predictions/C_33_A__Olaparib.json',
    )
  })

  it('surfaces honest failure cases without inventing metrics', () => {
    const failures = load<FailuresFile>('failures.ready.json')
    expect(failures.status).toBe('ready')
    expect(failures.cases.length).toBeGreaterThan(0)
    const hit = findFailureCase(failures.cases, 'BT-474', 'Olaparib', 0.05)
    expect(hit?.note).toMatch(/honest failure/i)
    expect(typeof hit?.pearson_delta).toBe('number')
    expect(findFailureCase(failures.cases, 'BT-474', 'Fulvestrant', 0.5)).toBeUndefined()
  })
})
