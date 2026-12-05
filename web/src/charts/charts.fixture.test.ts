import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { divergingBarLayout, heatmapLayout, scatterLayout } from '../lib/charts'
import { findCondition, topGenesForChart, type PredictionsFile, type ValidationFile } from '../lib/results'

const fixtures = join(dirname(fileURLToPath(import.meta.url)), '../test/fixtures')

describe('charts wired to ready schema fixtures', () => {
  it('builds diverging bars from ready predictions', () => {
    const predictions = JSON.parse(
      readFileSync(join(fixtures, 'predictions/BT_474__Fulvestrant.json'), 'utf8'),
    ) as PredictionsFile
    const cond = findCondition(predictions.conditions, 'BT-474', 'Fulvestrant', 0.5)
    expect(cond).toBeTruthy()
    const genes = topGenesForChart(cond!)
    const layout = divergingBarLayout(
      genes.map((g) => ({ label: g.gene, value: g.score })),
      400,
      24,
    )
    expect(layout.bars.length).toBe(genes.length)
    expect(layout.bars.some((b) => b.value > 0)).toBe(true)
    expect(layout.bars.some((b) => b.value < 0)).toBe(true)
  })

  it('builds heatmap + scatter from ready validation-style values', () => {
    const validation = JSON.parse(
      readFileSync(join(fixtures, 'validation.ready.json'), 'utf8'),
    ) as ValidationFile
    const heat = heatmapLayout(
      validation.metrics.map((m) => ({
        row: m.cell_line,
        col: `${m.drug} @ ${m.dose_um}`,
        value: m.pearson_delta ?? null,
      })),
    )
    expect(heat.rects.length).toBe(validation.metrics.length)

    const scatter = scatterLayout(
      validation.metrics
        .filter((m) => typeof m.pearson_delta === 'number')
        .map((m) => ({
          x: m.pearson_delta as number,
          y: m.top_gene_overlap ?? 0,
          label: `${m.cell_line}:${m.drug}`,
        })),
    )
    expect(scatter.mapped.length).toBeGreaterThan(0)
  })
})
