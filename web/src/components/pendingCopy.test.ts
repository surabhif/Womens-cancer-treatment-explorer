import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { PENDING_AWAITING, PENDING_MESSAGE, PENDING_TITLE } from './pendingCopy'

describe('pending copy', () => {
  it('uses the required awaiting-Colab headline', () => {
    expect(PENDING_TITLE).toBe('Awaiting Colab BF16 precompute run')
    expect(PENDING_MESSAGE).toContain('notebooks/01_cellgemma_precompute.ipynb')
    expect(PENDING_AWAITING).toContain('01_cellgemma_precompute.ipynb')
  })

  it('does not keep a combined public predictions.json after the ready export', () => {
    expect(existsSync(resolve(__dirname, '../../public/results/predictions.json'))).toBe(false)
    const index = JSON.parse(
      readFileSync(resolve(__dirname, '../../public/results/index.json'), 'utf8'),
    ) as { status: string; n_files: number }
    expect(index.status).toBe('ready')
    expect(index.n_files).toBe(32)
  })
})
