import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const publicResults = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../public/results',
)

describe('public results honesty', () => {
  it('keeps predictions/validation empty with pending_precompute', () => {
    const predictions = JSON.parse(
      readFileSync(join(publicResults, 'predictions.json'), 'utf8'),
    ) as { status: string; conditions: unknown[] }
    const validation = JSON.parse(
      readFileSync(join(publicResults, 'validation.json'), 'utf8'),
    ) as { status: string; metrics: unknown[] }
    const failures = JSON.parse(
      readFileSync(join(publicResults, 'failures.json'), 'utf8'),
    ) as { status: string; cases: unknown[] }

    expect(predictions.status).toBe('pending_precompute')
    expect(validation.status).toBe('pending_precompute')
    expect(failures.status).toBe('pending_precompute')
    expect(predictions.conditions).toEqual([])
    expect(validation.metrics).toEqual([])
    expect(failures.cases).toEqual([])
  })
})
