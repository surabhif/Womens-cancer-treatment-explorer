/** Pure chart geometry helpers — used by inline SVG components and unit tests. */

export interface DivergingBar {
  label: string
  value: number
}

export interface HeatmapCell {
  row: string
  col: string
  value: number | null
  /** Included so React keys / tooltips stay unique when multiple doses exist. */
  doseUm?: number
}

export interface ScatterPoint {
  x: number
  y: number
  label?: string
}

export function maxAbs(values: number[]): number {
  if (values.length === 0) return 1
  return Math.max(...values.map((v) => Math.abs(v)), 1e-9)
}

export function divergingBarLayout(
  items: DivergingBar[],
  width: number,
  rowHeight: number,
  padding = { top: 8, right: 48, bottom: 28, left: 108 },
) {
  const innerW = Math.max(width - padding.left - padding.right, 1)
  const midX = padding.left + innerW / 2
  const scale = maxAbs(items.map((i) => i.value))
  const height = padding.top + padding.bottom + items.length * rowHeight

  const bars = items.map((item, i) => {
    const y = padding.top + i * rowHeight + rowHeight * 0.15
    const h = rowHeight * 0.7
    const w = (Math.abs(item.value) / scale) * (innerW / 2)
    const x = item.value >= 0 ? midX : midX - w
    return { ...item, x, y, width: w, height: h, midX }
  })

  const tickValues = [-scale, -scale / 2, 0, scale / 2, scale]

  return { width, height, midX, padding, bars, scale, tickValues }
}

export function heatmapLayout(
  cells: HeatmapCell[],
  cellSize = 28,
  padding = { top: 48, right: 16, bottom: 16, left: 96 },
) {
  const rows = [...new Set(cells.map((c) => c.row))]
  const cols = [...new Set(cells.map((c) => c.col))]
  const width = padding.left + padding.right + cols.length * cellSize
  const height = padding.top + padding.bottom + rows.length * cellSize
  const values = cells.map((c) => c.value).filter((v): v is number => v != null)
  const absMax = maxAbs(values)

  const rects = cells.map((cell) => {
    const ri = rows.indexOf(cell.row)
    const ci = cols.indexOf(cell.col)
    return {
      ...cell,
      x: padding.left + ci * cellSize,
      y: padding.top + ri * cellSize,
      size: cellSize - 1,
      norm: cell.value == null ? null : cell.value / absMax,
    }
  })

  return { width, height, rows, cols, cellSize, padding, rects, absMax }
}

/** Map normalized [-1,1] to a diverging plum↔teal fill (SVG-friendly hex). */
export function divergingFill(norm: number | null): string {
  if (norm == null) return 'var(--line)'
  const t = Math.max(-1, Math.min(1, norm))
  if (t >= 0) {
    // plum accent strength
    const a = Math.round(40 + t * 180)
    return `rgba(123, 63, 97, ${a / 255})`
  }
  const a = Math.round(40 + Math.abs(t) * 180)
  return `rgba(41, 115, 115, ${a / 255})`
}

export function scatterLayout(
  points: ScatterPoint[],
  width = 360,
  height = 280,
  padding = { top: 16, right: 16, bottom: 40, left: 48 },
) {
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  const minX = xs.length ? Math.min(...xs) : 0
  const maxX = xs.length ? Math.max(...xs) : 1
  const minY = ys.length ? Math.min(...ys) : 0
  const maxY = ys.length ? Math.max(...ys) : 1
  const dx = maxX - minX || 1
  const dy = maxY - minY || 1
  const innerW = width - padding.left - padding.right
  const innerH = height - padding.top - padding.bottom

  const mapped = points.map((p) => ({
    ...p,
    cx: padding.left + ((p.x - minX) / dx) * innerW,
    cy: padding.top + innerH - ((p.y - minY) / dy) * innerH,
  }))

  return { width, height, padding, mapped, minX, maxX, minY, maxY }
}
