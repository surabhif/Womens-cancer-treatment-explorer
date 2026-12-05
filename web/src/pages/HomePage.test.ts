import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import HomePage from './HomePage'

function renderHome(): string {
  return renderToStaticMarkup(
    createElement(MemoryRouter, { initialEntries: ['/'] }, createElement(HomePage)),
  )
}

describe('HomePage landing story', () => {
  it('renders the hero brand, plain-English lede, and primary CTAs', () => {
    const html = renderHome()
    expect(html).toContain('Women&#x27;s Cancer Virtual Treatment Explorer')
    expect(html).toContain('Explore the 96 Combinations')
    expect(html).toContain('See validation scores')
    expect(html).toContain('href="/explorer"')
    expect(html).toContain('href="/results"')
    expect(html).toMatch(/lab-grown women/i)
    expect(html).toMatch(/CellGemma/i)
    expect(html).toMatch(/Tahoe-100M/i)
  })

  it('renders all six story step headings', () => {
    const html = renderHome()
    expect(html).toContain('Inside every cell: ~20,000 gene dimmer switches')
    expect(html).toContain('How scientists test a medicine (Dish A vs. Dish B)')
    expect(html).toContain('How CellGemma AI helps — and why we score it')
    expect(html).toContain('What&#x27;s inside the 96 combinations')
    expect(html).toContain('What you can click &amp; explore')
    expect(html).toContain('Why a lab dish is not a real patient')
  })

  it('includes accessible SVG diagrams with conceptual captions', () => {
    const html = renderHome()
    expect(html).toContain('role="img"')
    expect(html).toContain('Normal cell')
    expect(html).toContain('Cancer cell')
    expect(html).toContain('Dish A')
    expect(html).toContain('Dish B')
    expect(html).toContain('CellGemma AI')
    expect(html).toContain('Plastic lab dish')
    expect(html).toContain('Real human body')
    expect(html).toMatch(/Conceptual illustration/i)
    // No fabricated gene/LFC/Pearson numbers in illustrative diagrams
    expect(html).not.toMatch(/Pearson\s*0\.\d/)
    expect(html).not.toMatch(/LFC\s*[+-]?\d/)
  })

  it('shows the 96-combination breakdown with real cell lines, drugs, and doses', () => {
    const html = renderHome()
    expect(html).toContain('96')
    expect(html).toContain('HEC-1-A')
    expect(html).toContain('C-33 A')
    expect(html).toContain('BT-474')
    expect(html).toContain('HS-578T')
    expect(html).toContain('Fulvestrant')
    expect(html).toContain('Palbociclib')
    expect(html).toContain('Olaparib')
    expect(html).toContain('Lapatinib')
    expect(html).toContain('Neratinib')
    expect(html).toContain('Alpelisib')
    expect(html).toContain('Paclitaxel')
    expect(html).toContain('Doxorubicin')
    expect(html).toContain('0.05 µM')
    expect(html).toContain('0.5 µM')
    expect(html).toContain('5.0 µM')
    expect(html).toMatch(/no ovarian cancer line with data/i)
  })

  it('links to Explorer, Compare, Results, Glossary, and Model Card', () => {
    const html = renderHome()
    expect(html).toContain('href="/explorer"')
    expect(html).toContain('href="/compare"')
    expect(html).toContain('href="/results"')
    expect(html).toContain('href="/glossary"')
    expect(html).toContain('href="/model-card"')
    expect(html).toContain('Explorer')
    expect(html).toContain('Compare')
    expect(html).toContain('Results &amp; Failures')
    expect(html).toContain('Glossary &amp; Model Card')
  })

  it('states the scoring punchline and cell-line ≠ patient disclaimer', () => {
    const html = renderHome()
    expect(html).toMatch(/real lab answer key/i)
    expect(html).toMatch(/AI making predictions/i)
    expect(html).toMatch(/validation scores/i)
    expect(html).toMatch(/never medical advice/i)
    expect(html).toMatch(/science learning demo/i)
    expect(html).not.toMatch(/Lab Tests/)
    expect(html).toMatch(/96.*Predictions|Predictions/i)
  })

  it('describes Compare as heatmap/scatter, not side-by-side combos', () => {
    const html = renderHome()
    expect(html).toMatch(/heatmap/i)
    expect(html).not.toMatch(/side by side/i)
  })

  it('shows a live status pill (loading until manifest fetch in the browser)', () => {
    const html = renderHome()
    // useEffect does not run under renderToStaticMarkup — expect loading state
    expect(html).toContain('status-pill')
    expect(html).toContain('Checking results')
  })
})
