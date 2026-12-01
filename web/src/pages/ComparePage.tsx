import { useMemo, useState } from 'react'
import HeatmapChart from '../charts/HeatmapChart'
import ScatterPlot from '../charts/ScatterPlot'
import PendingState from '../components/PendingState'
import { useResults } from '../hooks/useResults'
import { resultsArePending } from '../lib/results'

export default function ComparePage() {
  const state = useResults()
  const [metric, setMetric] = useState<'pearson_delta' | 'top_gene_overlap'>('pearson_delta')

  const heatmapCells = useMemo(() => {
    if (state.status !== 'ready') return []
    return state.bundle.validation.metrics
      .filter((m) => m.cell_line && m.drug)
      .map((m) => ({
        row: String(m.cell_line),
        col: String(m.drug),
        value:
          typeof m[metric] === 'number'
            ? (m[metric] as number)
            : null,
      }))
  }, [state, metric])

  const scatterPoints = useMemo(() => {
    if (state.status !== 'ready') return []
    return state.bundle.validation.metrics
      .filter(
        (m) =>
          typeof m.pearson_delta === 'number' && typeof m.top_gene_overlap === 'number',
      )
      .map((m, i) => ({
        x: m.pearson_delta as number,
        y: m.top_gene_overlap as number,
        label: `${m.cell_line ?? '?'}·${m.drug ?? '?'}-${i}`,
      }))
  }, [state])

  if (state.status === 'loading') return <p className="muted">Loading results…</p>
  if (state.status === 'error') return <p className="error-text">{state.error}</p>

  const pending = resultsArePending(state.bundle)

  return (
    <div className="fade-in">
      <header className="page-intro">
        <h1>Compare</h1>
        <p>
          Side-by-side views of validation scores across cell lines and drugs once metrics
          are exported.
        </p>
      </header>

      {pending ? (
        <PendingState
          title="Compare waiting on validation"
          message={
            state.bundle.validation.message ??
            'Metrics stay empty until ground-truth comparison against Tahoe-100M finishes.'
          }
          awaiting={state.bundle.manifest.awaiting}
        />
      ) : (
        <>
          <div className="controls-row panel">
            <label>
              Heatmap metric
              <select
                value={metric}
                onChange={(e) =>
                  setMetric(e.target.value as 'pearson_delta' | 'top_gene_overlap')
                }
              >
                <option value="pearson_delta">Pearson Delta</option>
                <option value="top_gene_overlap">Top-gene overlap</option>
              </select>
            </label>
          </div>
          <div className="chart-grid">
            <div className="panel">
              <HeatmapChart cells={heatmapCells} title={`Heatmap · ${metric}`} />
            </div>
            <div className="panel">
              <ScatterPlot
                points={scatterPoints}
                title="Pearson Delta vs top-gene overlap"
                xLabel="Pearson Delta"
                yLabel="Top-gene overlap"
              />
            </div>
          </div>
        </>
      )}
    </div>
  )
}
