import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')

describe('spa gh-pages fallback routes', () => {
  it('covers explorer/compare/results/model-card/about/glossary', () => {
    const src = readFileSync(join(root, 'scripts/spa-gh-pages-fallback.mjs'), 'utf8')
    for (const route of [
      'explorer',
      'compare',
      'results',
      'model-card',
      'about',
      'glossary',
    ]) {
      expect(src).toContain(`path: '${route}'`)
    }
  })
})
