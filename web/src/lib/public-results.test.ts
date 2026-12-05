import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { summarizeValidation, type FailureCase, type ValidationMetric } from './results'

const publicResults = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../public/results',
)

describe('public results honesty (ready split layout)', () => {
  it('ships ready metadata with no combined predictions.json', () => {
    expect(existsSync(join(publicResults, 'predictions.json'))).toBe(false)

    const manifest = JSON.parse(readFileSync(join(publicResults, 'manifest.json'), 'utf8')) as {
      status: string
      run_id: string
      model_id: string
      dataset_id: string
      precision: string
      n_conditions: number
    }
    const index = JSON.parse(readFileSync(join(publicResults, 'index.json'), 'utf8')) as {
      status: string
      run_id: string
      n_conditions: number
      n_files: number
      files: Array<{ path: string; cell_line: string; drug: string; doses: number[] }>
    }
    const validation = JSON.parse(
      readFileSync(join(publicResults, 'validation.json'), 'utf8'),
    ) as { status: string; metrics: unknown[] }
    const failures = JSON.parse(
      readFileSync(join(publicResults, 'failures.json'), 'utf8'),
    ) as {
      status: string
      cases: Array<{ cell_line: string; drug: string; dose_um: number }>
    }

    expect(manifest.status).toBe('ready')
    expect(index.status).toBe('ready')
    expect(validation.status).toBe('ready')
    expect(failures.status).toBe('ready')
    expect(manifest.run_id).toBe('run_20261205T043411Z_deff3d09')
    expect(index.run_id).toBe(manifest.run_id)
    expect(manifest.model_id).toBe('google/cellgemma-e4b')
    expect(manifest.dataset_id).toBe('tahoebio/Tahoe-100M')
    expect(manifest.precision).toBe('bfloat16')
    expect(manifest.n_conditions).toBe(96)
    expect(index.n_conditions).toBe(96)
    expect(index.n_files).toBe(32)
    expect(index.files).toHaveLength(32)
    expect(validation.metrics).toHaveLength(96)
    expect(failures.cases).toHaveLength(9)
  })

  it('keeps 32 per-combo prediction files with three doses each and full lfc', () => {
    const predDir = join(publicResults, 'predictions')
    const files = readdirSync(predDir).filter((f) => f.endsWith('.json')).sort()
    expect(files).toHaveLength(32)

    let total = 0
    for (const name of files) {
      const payload = JSON.parse(readFileSync(join(predDir, name), 'utf8')) as {
        status: string
        conditions: Array<{
          status?: string
          dose_um: number
          top_up: unknown[]
          top_down: unknown[]
          lfc: Record<string, number>
        }>
      }
      expect(payload.status).toBe('ready')
      expect(payload.conditions).toHaveLength(3)
      for (const c of payload.conditions) {
        expect(c.status).toBe('ok')
        expect(c.top_up.length).toBeGreaterThan(0)
        expect(c.top_down.length).toBeGreaterThan(0)
        expect(Object.keys(c.lfc).length).toBeGreaterThan(1000)
      }
      total += payload.conditions.length
    }
    expect(total).toBe(96)
  })

  it('computes a site-wide summary from public validation data (no hardcoded scores)', () => {
    const validation = JSON.parse(
      readFileSync(join(publicResults, 'validation.json'), 'utf8'),
    ) as { metrics: ValidationMetric[] }
    const failures = JSON.parse(
      readFileSync(join(publicResults, 'failures.json'), 'utf8'),
    ) as { cases: FailureCase[] }
    const summary = summarizeValidation(validation.metrics, failures.cases)
    expect(summary.nMetrics).toBe(validation.metrics.length)
    expect(summary.flaggedCount).toBe(failures.cases.length)
    expect(summary.pearsonMin).toBeLessThanOrEqual(summary.pearsonMedian!)
    expect(summary.pearsonMedian).toBeLessThanOrEqual(summary.pearsonMax!)
    expect(summary.overlapZeroCount).toBe(
      validation.metrics.filter((m) => m.top_gene_overlap === 0).length,
    )
    expect(summary.bottomShareLabel).toContain(`lowest ${failures.cases.length} of`)
  })

  it('lists lowest-scoring export cases including Olaparib 0.05 µM on every grid line', () => {
    const failures = JSON.parse(
      readFileSync(join(publicResults, 'failures.json'), 'utf8'),
    ) as {
      cases: Array<{ cell_line: string; drug: string; dose_um: number }>
    }
    const olaparibLow = failures.cases.filter(
      (c) => c.drug === 'Olaparib' && c.dose_um === 0.05,
    )
    expect(olaparibLow.map((c) => c.cell_line).sort()).toEqual(
      ['BT-474', 'C-33 A', 'HEC-1-A', 'HS-578T'].sort(),
    )

    const cellLines = JSON.parse(
      readFileSync(join(publicResults, 'cell_lines.json'), 'utf8'),
    ) as { cell_lines: Array<{ id: string; in_default_grid?: boolean }> }
    const drugs = JSON.parse(readFileSync(join(publicResults, 'drugs.json'), 'utf8')) as {
      drugs: Array<{ name: string; in_default_grid?: boolean }>
    }
    expect(cellLines.cell_lines.some((c) => c.id === 'AN3 CA' && c.in_default_grid === false)).toBe(
      true,
    )
    expect(drugs.drugs.some((d) => d.name === 'Anastrozole' && d.in_default_grid === false)).toBe(
      true,
    )

    const index = JSON.parse(readFileSync(join(publicResults, 'index.json'), 'utf8')) as {
      files: Array<{ cell_line: string; drug: string }>
    }
    expect(index.files.some((f) => f.cell_line === 'AN3 CA')).toBe(false)
    expect(index.files.some((f) => f.drug === 'Anastrozole')).toBe(false)
  })

  it('ships an og-image.png so social meta tags do not 404', () => {
    const og = join(dirname(fileURLToPath(import.meta.url)), '../../public/og-image.png')
    expect(existsSync(og)).toBe(true)
    const bytes = readFileSync(og)
    expect(bytes.subarray(0, 8)).toEqual(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    )
  })
})
