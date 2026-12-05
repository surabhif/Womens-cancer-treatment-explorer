import { divergingBarLayout, type DivergingBar } from '../lib/charts'

type Props = {
  items: DivergingBar[]
  width?: number
  rowHeight?: number
  title?: string
  /** Extra caption under the title (e.g. chart composition). */
  subtitle?: string
}

function signedLabel(label: string, value: number): string {
  const trimmed = label.replace(/^[±+\-]\s*/, '')
  if (value > 0) return `+${trimmed}`
  if (value < 0) return `−${trimmed}`
  return trimmed
}

/** Inline SVG diverging bar chart for up/down gene scores (log fold change). */
export default function DivergingBarChart({
  items,
  width = 440,
  rowHeight = 26,
  title = 'Gene response (log fold change)',
  subtitle,
}: Props) {
  if (items.length === 0) {
    return <p className="muted">No gene scores to chart.</p>
  }

  const layout = divergingBarLayout(items, width, rowHeight)
  const axisY = layout.height - layout.padding.bottom + 4

  return (
    <figure className="chart-figure">
      <figcaption className="chart-caption">{title}</figcaption>
      {subtitle ? <p className="chart-subtitle muted tiny">{subtitle}</p> : null}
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
        <line
          x1={layout.padding.left}
          y1={layout.height - layout.padding.bottom}
          x2={layout.width - layout.padding.right}
          y2={layout.height - layout.padding.bottom}
          className="chart-axis"
        />
        {layout.tickValues.map((tick) => {
          const x =
            layout.midX + (tick / layout.scale) * ((layout.width - layout.padding.left - layout.padding.right) / 2)
          return (
            <g key={`tick-${tick}`}>
              <line
                x1={x}
                y1={layout.height - layout.padding.bottom}
                x2={x}
                y2={layout.height - layout.padding.bottom + 4}
                className="chart-axis"
              />
              <text x={x} y={axisY + 12} textAnchor="middle" className="chart-label chart-label-sm">
                {tick === 0 ? '0' : tick.toFixed(2)}
              </text>
            </g>
          )
        })}
        {layout.bars.map((bar) => {
          const label = signedLabel(bar.label, bar.value)
          const valueX =
            bar.value >= 0 ? bar.x + bar.width + 4 : Math.max(bar.x - 4, layout.padding.left - 4)
          return (
            <g key={label}>
              <text
                x={layout.padding.left - 8}
                y={bar.y + bar.height * 0.75}
                textAnchor="end"
                className="chart-label"
              >
                {label}
              </text>
              <rect
                x={bar.x}
                y={bar.y}
                width={Math.max(bar.width, 0)}
                height={bar.height}
                className={bar.value >= 0 ? 'bar-up' : 'bar-down'}
              >
                <title>
                  {label}: {bar.value.toFixed(3)} log fold change
                </title>
              </rect>
              <text
                x={valueX}
                y={bar.y + bar.height * 0.75}
                textAnchor={bar.value >= 0 ? 'start' : 'end'}
                className="chart-label chart-label-sm"
              >
                {bar.value >= 0 ? '+' : ''}
                {bar.value.toFixed(3)}
              </text>
            </g>
          )
        })}
      </svg>
    </figure>
  )
}
