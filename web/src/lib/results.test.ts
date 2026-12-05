import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  bundleFromParts,
  conditionKey,
  filterMetricsByDose,
  findCondition,
  findFailureCase,
  findIndexEntry,
  plainLanguageNote,
  predictionRelativePath,
  resultsArePending,
  slugifyToken,
  summarizeValidation,
  topGenesForChart,
  type CellLinesFile,
  type DrugsFile,
  type FailuresFile,
  type ManifestFile,
  type PredictionsFile,
  type PredictionsIndexFile,
  type ValidationFile,
  type ValidationMetric,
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

  it('computes validation summary only from provided metrics', () => {
    const metrics: ValidationMetric[] = [
      { pearson_delta: 0.01, top_gene_overlap: 0 },
      { pearson_delta: 0.05, top_gene_overlap: 0 },
      { pearson_delta: 0.09, top_gene_overlap: 0.01 },
    ]
    const failures = [{ pearson_delta: 0.01 }]
    const summary = summarizeValidation(metrics, failures)
    expect(summary.nMetrics).toBe(3)
    expect(summary.pearsonMin).toBe(0.01)
    expect(summary.pearsonMedian).toBe(0.05)
    expect(summary.pearsonMax).toBe(0.09)
    expect(summary.overlapZeroCount).toBe(2)
    expect(summary.flaggedCount).toBe(1)
    expect(summary.bottomShareLabel).toContain('lowest 1 of 3')
    expect(summary.bottomShareLabel).toContain('max(5, len//10)')
  })

  it('filters metrics by dose and builds unique condition keys including dose', () => {
    const metrics: ValidationMetric[] = [
      { cell_line: 'BT-474', drug: 'Fulvestrant', dose_um: 0.05, pearson_delta: 0.1 },
      { cell_line: 'BT-474', drug: 'Fulvestrant', dose_um: 0.5, pearson_delta: 0.2 },
      { cell_line: 'BT-474', drug: 'Fulvestrant', dose_um: 5.0, pearson_delta: 0.3 },
      { cell_line: 'HS-578T', drug: 'Olaparib', dose_um: 0.5, pearson_delta: 0.05 },
    ]
    const atHalf = filterMetricsByDose(metrics, 0.5)
    expect(atHalf).toHaveLength(2)
    expect(atHalf.every((m) => m.dose_um === 0.5)).toBe(true)

    const keys = metrics.map((m) =>
      conditionKey(String(m.cell_line), String(m.drug), m.dose_um),
    )
    expect(new Set(keys).size).toBe(keys.length)
    expect(keys[0]).toBe('BT-474__Fulvestrant__0.05')
    expect(keys[1]).toBe('BT-474__Fulvestrant__0.5')
  })

  it('rewrites raw pseudobulk note strings into plain language', () => {
    expect(
      plainLanguageNote(
        'Low correlation vs Tahoe pseudobulk_differential_expression — honest failure case',
      ),
    ).toMatch(/averaged single-cell measurements/i)
    expect(plainLanguageNote(null)).toBeUndefined()
  })
})
