import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import Embedding3DScatter from './Embedding3DScatter'
import type { Embedding3D } from '../lib/embedding3d'

const fixtures = join(dirname(fileURLToPath(import.meta.url)), '../test/fixtures')

function loadFixture(): Embedding3D {
  return JSON.parse(readFileSync(join(fixtures, 'embedding_3d.json'), 'utf8')) as Embedding3D
}

describe('Embedding3DScatter', () => {
  it('renders controls with dose trajectories off by default when data is provided', () => {
    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(Embedding3DScatter, { data: loadFixture() }),
      ),
    )

    expect(html).toMatch(/Isometric/)
    expect(html).toMatch(/PC1–PC2/)
    expect(html).toMatch(/Color by/)
    expect(html).toMatch(/Dose trajectories/)
    expect(html).toMatch(/type="checkbox"/)
    // Default: trajectories OFF (no checked attribute on the dose-trajectory input)
    expect(html).not.toMatch(/type="checkbox"[^>]*checked/)
    expect(html).toMatch(/PC1 \(7\.5%\)/)
    expect(html).toMatch(/PC2 \(6\.2%\)/)
    expect(html).toMatch(/PC3 \(4\.6%\)/)
  })
})
