import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PENDING_AWAITING, PENDING_MESSAGE, PENDING_TITLE } from './pendingCopy'

describe('pending copy', () => {
  it('uses the required awaiting-Colab headline', () => {
    expect(PENDING_TITLE).toBe('Awaiting Colab BF16 precompute run')
    expect(PENDING_MESSAGE).toContain('notebooks/01_cellgemma_precompute.ipynb')
    expect(PENDING_AWAITING).toContain('01_cellgemma_precompute.ipynb')
  })

  it('keeps public predictions empty while pending', () => {
    const predictions = JSON.parse(
      readFileSync(resolve(__dirname, '../../public/results/predictions.json'), 'utf8'),
    ) as { status: string; conditions: unknown[] }
    expect(predictions.status).toBe('pending_precompute')
    expect(predictions.conditions).toEqual([])
  })
})
