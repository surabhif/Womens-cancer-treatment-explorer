import { useMemo, useState } from 'react'
import Embedding3DScatter from '../charts/Embedding3DScatter'
import HeatmapChart from '../charts/HeatmapChart'
import ScatterPlot from '../charts/ScatterPlot'
import PendingState from '../components/PendingState'
import { useResults } from '../hooks/useResults'
import { filterMetricsByDose, resultsArePending } from '../lib/results'

export default function ComparePage() {
  const state = useResults()
  const [metric, setMetric] = useState<'pearson_delta' | 'top_gene_overlap'>('pearson_delta')
  const [dose, setDose] = useState(0.5)

  const doses = useMemo(() => {
    if (state.status !== 'ready') return [0.05, 0.5, 5.0]
    return state.bundle.drugs.doses_um ?? [0.05, 0.5, 5.0]
  }, [state])

  const heatmapCells = useMemo(() => {
    if (state.status !== 'ready') return []
    return filterMetricsByDose(state.bundle.validation.metrics, dose)
      .filter((m) => m.cell_line && m.drug)
      .map((m) => ({
        row: String(m.cell_line),
        col: String(m.drug),
        doseUm: typeof m.dose_um === 'number' ? m.dose_um : dose,
        value: typeof m[metric] === 'number' ? (m[metric] as number) : null,
      }))
  }, [state, metric, dose])

  const scatterPoints = useMemo(() => {
    if (state.status !== 'ready') return []
    return filterMetricsByDose(state.bundle.validation.metrics, dose)
      .filter(
        (m) =>
          typeof m.pearson_delta === 'number' && typeof m.top_gene_overlap === 'number',
      )
      .map((m) => ({
        x: m.pearson_delta as number,
        y: m.top_gene_overlap as number,
        label: `${m.cell_line ?? '?'}·${m.drug ?? '?'}·${m.dose_um ?? dose}`,
      }))
  }, [state, dose])

  if (state.status === 'loading') return <p className="muted">Loading results…</p>
  if (state.status === 'error') return <p className="error-text">{state.error}</p>

  const pending = resultsArePending(state.bundle)

  return (
    <div className="fade-in">
      <header className="page-intro">
        <h1>Compare</h1>
        <p>
          Browse validation scores as a cell-line × drug heatmap (one dose at a time) and a
          scatter of Pearson Δ vs top-gene overlap for that dose. Below, explore CellGemma&apos;s
          predicted perturbation space as a 3D PCA embedding of all 96 conditions.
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
            <label>
              Dose (<span className="unit-micro">µM</span>)
              <select value={dose} onChange={(e) => setDose(Number(e.target.value))}>
                {doses.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="chart-grid">
            <div className="panel">
              <HeatmapChart
                cells={heatmapCells}
                title={`Heatmap · ${metric} · ${dose} µM`}
                emptyNote={
                  metric === 'top_gene_overlap'
                    ? 'Almost every condition in this run has top-gene overlap of 0, so this heatmap looks nearly blank/uniform. That is a real result from the validation file, not a missing chart.'
                    : undefined
                }
              />
            </div>
            <div className="panel">
              <ScatterPlot
                points={scatterPoints}
                title={`Pearson Delta vs top-gene overlap · ${dose} µM`}
                xLabel="Pearson Delta"
                yLabel="Top-gene overlap"
              />
            </div>
          </div>

          <section
            className="panel embedding-3d-section"
            aria-labelledby="embedding-3d-title"
          >
            <h2 id="embedding-3d-title" className="section-title">
              CellGemma&apos;s predicted perturbation space (3D PCA)
            </h2>
            <div className="honesty-callout" role="note">
              <p className="honesty-kicker">What this plot is — and is not</p>
              <p>
                Each point is one of the 96 CellGemma <em>predicted</em> conditions (cell line ×
                drug × dose), placed by PCA on the shared predicted gene log-fold-change vector —
                not Tahoe-100M measured biology. Model-vs-observed Pearson Δ is low in this run,
                and predicted responses across drugs are often highly correlated, so nearby points
                reflect similarity in the model&apos;s output space, not proven clinical efficacy.
                Research demo on cell lines — not for clinical use or personal treatment advice.
              </p>
            </div>

            <details className="embedding-how-to">
              <summary>How to read this 3D PCA</summary>
              <div className="embedding-how-to-body">
                <p>
                  <strong>PCA</strong> (principal component analysis) finds a few axes that
                  capture as much variation as possible across many genes. Here we keep the top
                  three axes (PC1, PC2, PC3) so 96 high-dimensional predictions can be viewed in
                  3D.
                </p>
                <p>
                  <strong>Variance explained</strong> on each axis label (for example{' '}
                  <code>PC1 (7.5%)</code>) is the share of total predicted-gene variation that
                  axis accounts for. The three axes together explain only a modest fraction of
                  the full gene space — that is expected and means a lot of structure is still
                  “off-screen.”
                </p>
                <p>
                  <strong>Clusters do not mean a treatment works.</strong> Points that sit near
                  each other have similar <em>predicted</em> gene-change patterns. That can happen
                  because drugs look alike to the model, doses move along a trajectory, or cell
                  lines share background response — none of which equals clinical benefit. Use
                  Explorer to inspect a condition; treat this view as a research map of
                  predictions only.
                </p>
              </div>
            </details>

            <Embedding3DScatter />
          </section>
        </>
      )}
    </div>
  )
}
