import { describe, expect, it } from 'vitest'
import { GLOSSARY, glossaryEntries } from './glossary'
import family from './family.json'

describe('glossary and family data', () => {
  it('exposes sorted glossary entries with CellGemma and Tahoe terms', () => {
    const entries = glossaryEntries()
    expect(entries.length).toBeGreaterThan(5)
    expect(GLOSSARY.CellGemma).toMatch(/DeepMind/i)
    expect(GLOSSARY['Tahoe-100M']).toMatch(/dataset/i)
    expect(GLOSSARY['top-gene overlap']).toMatch(/Jaccard/i)
    const terms = entries.map((e) => e.term)
    expect([...terms].sort((a, b) => a.localeCompare(b))).toEqual(terms)
  })

  it('marks this explorer current with plum accent and sister accents', () => {
    const current = family.filter((p) => p.current)
    expect(current).toHaveLength(1)
    expect(current[0]?.accent.toUpperCase()).toBe('#7B3F61')
    const byId = Object.fromEntries(family.map((p) => [p.id, p]))
    expect(byId.lnm?.accent.toUpperCase()).toBe('#9B5654')
    expect(byId.bus?.accent.toUpperCase()).toBe('#297373')
    expect(byId.pre?.name.toLowerCase()).toContain('pathology')
  })
})
