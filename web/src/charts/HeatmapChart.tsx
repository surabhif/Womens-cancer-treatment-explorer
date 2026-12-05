import { divergingFill, heatmapLayout, type HeatmapCell } from '../lib/charts'

type Props = {
  cells: HeatmapCell[]
  cellSize?: number
  title?: string
  emptyNote?: string
}

/** Inline SVG heatmap for condition × metric grids. */
export default function HeatmapChart({
  cells,
  cellSize = 28,
  title = 'Condition heatmap',
  emptyNote,
}: Props) {
  if (cells.length === 0) {
    return <p className="muted">No heatmap cells to chart.</p>
  }

  const layout = heatmapLayout(cells, cellSize)
  const allNearZero = cells.every(
    (c) => c.value == null || Math.abs(c.value) < 1e-9,
  )

  return (
    <figure className="chart-figure">
      <figcaption className="chart-caption">{title}</figcaption>
      {emptyNote && allNearZero ? (
        <p className="chart-subtitle muted tiny" role="note">
          {emptyNote}
        </p>
      ) : null}
      <svg
        className="chart-svg"
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        role="img"
        aria-label={title}
      >
        {layout.cols.map((col, i) => (
          <text
            key={col}
            x={layout.padding.left + i * layout.cellSize + layout.cellSize / 2}
            y={layout.padding.top - 10}
            textAnchor="middle"
            className="chart-label chart-label-sm"
            transform={`rotate(-35 ${layout.padding.left + i * layout.cellSize + layout.cellSize / 2} ${layout.padding.top - 10})`}
          >
            {col}
          </text>
        ))}
        {layout.rows.map((row, i) => (
          <text
            key={row}
            x={layout.padding.left - 8}
            y={layout.padding.top + i * layout.cellSize + layout.cellSize * 0.65}
            textAnchor="end"
            className="chart-label"
          >
            {row}
          </text>
        ))}
        {layout.rects.map((r) => {
          const dosePart =
            typeof r.doseUm === 'number' ? ` · ${r.doseUm} µM` : ''
          const tip = `${r.row} × ${r.col}${dosePart}: ${
            r.value == null ? 'n/a' : r.value.toFixed(3)
          }`
          return (
            <rect
              key={`${r.row}-${r.col}-${r.doseUm ?? 'na'}`}
              x={r.x}
              y={r.y}
              width={r.size}
              height={r.size}
              fill={divergingFill(r.norm)}
              className="heatmap-cell"
            >
              <title>{tip}</title>
            </rect>
          )
        })}
      </svg>
    </figure>
  )
}
