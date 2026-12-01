import { divergingBarLayout, type DivergingBar } from '../lib/charts'

type Props = {
  items: DivergingBar[]
  width?: number
  rowHeight?: number
  title?: string
}

/** Inline SVG diverging bar chart for up/down gene scores. */
export default function DivergingBarChart({
  items,
  width = 420,
  rowHeight = 26,
  title = 'Gene response (LFC)',
}: Props) {
  if (items.length === 0) {
    return <p className="muted">No gene scores to chart.</p>
  }

  const layout = divergingBarLayout(items, width, rowHeight)

  return (
    <figure className="chart-figure">
      <figcaption className="chart-caption">{title}</figcaption>
      <svg
        className="chart-svg"
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        role="img"
        aria-label={title}
      >
        <line
          x1={layout.midX}
          y1={layout.padding.top}
          x2={layout.midX}
          y2={layout.height - layout.padding.bottom}
          className="chart-axis"
        />
        {layout.bars.map((bar) => (
          <g key={bar.label}>
            <text
              x={layout.padding.left - 8}
              y={bar.y + bar.height * 0.75}
              textAnchor="end"
              className="chart-label"
            >
              {bar.label}
            </text>
            <rect
              x={bar.x}
              y={bar.y}
              width={Math.max(bar.width, 0)}
              height={bar.height}
              className={bar.value >= 0 ? 'bar-up' : 'bar-down'}
            >
              <title>
                {bar.label}: {bar.value.toFixed(3)}
              </title>
            </rect>
          </g>
        ))}
      </svg>
    </figure>
  )
}
