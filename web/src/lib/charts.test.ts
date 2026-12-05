import { describe, expect, it } from 'vitest'
import {
  divergingBarLayout,
  divergingFill,
  heatmapLayout,
  maxAbs,
  scatterLayout,
} from './charts'

describe('chart geometry', () => {
  it('scales diverging bars around a midpoint and exposes axis ticks', () => {
    const layout = divergingBarLayout(
      [
        { label: 'ESR1', value: 1 },
        { label: 'MKI67', value: -0.5 },
      ],
      400,
      24,
    )
    expect(layout.bars).toHaveLength(2)
    expect(layout.bars[0]!.x).toBeGreaterThanOrEqual(layout.midX)
    expect(layout.bars[1]!.x).toBeLessThan(layout.midX)
    expect(layout.scale).toBe(1)
    expect(layout.tickValues).toEqual([-1, -0.5, 0, 0.5, 1])
  })

  it('builds heatmap cells and diverging fills, preserving dose on rects', () => {
    const layout = heatmapLayout([
      { row: 'BT-474', col: 'Fulvestrant', value: 0.6, doseUm: 0.5 },
      { row: 'BT-474', col: 'Lapatinib', value: -0.3, doseUm: 0.5 },
      { row: 'HS-578T', col: 'Fulvestrant', value: null, doseUm: 5 },
    ])
    expect(layout.rows).toEqual(['BT-474', 'HS-578T'])
    expect(layout.cols).toEqual(['Fulvestrant', 'Lapatinib'])
    expect(layout.rects).toHaveLength(3)
    expect(layout.rects[0]!.doseUm).toBe(0.5)
    expect(divergingFill(null)).toBe('var(--line)')
    expect(divergingFill(1)).toContain('123, 63, 97')
    expect(divergingFill(-1)).toContain('41, 115, 115')
  })

  it('maps scatter points into the plot area', () => {
    expect(maxAbs([])).toBe(1)
    const layout = scatterLayout([
      { x: 0, y: 0, label: 'a' },
      { x: 1, y: 1, label: 'b' },
    ])
    expect(layout.mapped[0]!.cx).toBe(layout.padding.left)
    expect(layout.mapped[1]!.cy).toBe(layout.padding.top)
  })
})
