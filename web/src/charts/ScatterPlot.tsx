import { scatterLayout, type ScatterPoint } from '../lib/charts'

type Props = {
  points: ScatterPoint[]
  width?: number
  height?: number
  title?: string
  xLabel?: string
  yLabel?: string
}

/** Inline SVG scatter plot for validation / compare views. */
export default function ScatterPlot({
  points,
  width = 360,
  height = 280,
  title = 'Predicted vs measured',
  xLabel = 'Predicted',
  yLabel = 'Measured',
}: Props) {
  if (points.length === 0) {
    return <p className="muted">No points to chart.</p>
  }

  const layout = scatterLayout(points, width, height)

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
          x1={layout.padding.left}
          y1={layout.height - layout.padding.bottom}
          x2={layout.width - layout.padding.right}
          y2={layout.height - layout.padding.bottom}
          className="chart-axis"
        />
        <line
          x1={layout.padding.left}
          y1={layout.padding.top}
          x2={layout.padding.left}
          y2={layout.height - layout.padding.bottom}
          className="chart-axis"
        />
        <text
          x={(layout.padding.left + layout.width - layout.padding.right) / 2}
          y={layout.height - 8}
          textAnchor="middle"
          className="chart-label"
        >
          {xLabel}
        </text>
        <text
          x={14}
          y={(layout.padding.top + layout.height - layout.padding.bottom) / 2}
          textAnchor="middle"
          className="chart-label"
          transform={`rotate(-90 14 ${(layout.padding.top + layout.height - layout.padding.bottom) / 2})`}
        >
          {yLabel}
        </text>
        {layout.mapped.map((p, i) => (
          <circle key={p.label ?? i} cx={p.cx} cy={p.cy} r={4} className="scatter-point">
            <title>
              {`${p.label ?? `point ${i + 1}`}: (${p.x.toFixed(3)}, ${p.y.toFixed(3)})`}
            </title>
          </circle>
        ))}
      </svg>
    </figure>
  )
}
