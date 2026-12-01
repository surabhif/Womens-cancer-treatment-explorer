import { useMemo, useState } from 'react'
import DivergingBarChart from '../charts/DivergingBarChart'
import GlossaryTip from '../components/GlossaryTip'
import PendingState from '../components/PendingState'
import { useResults } from '../hooks/useResults'
import { findCondition, resultsArePending, topGenesForChart } from '../lib/results'

export default function ExplorerPage() {
  const state = useResults()
  const [cellLine, setCellLine] = useState('BT-474')
  const [drug, setDrug] = useState('Fulvestrant')
  const [dose, setDose] = useState(0.5)

  const condition = useMemo(() => {
    if (state.status !== 'ready') return undefined
    return findCondition(state.bundle.predictions.conditions, cellLine, drug, dose)
  }, [state, cellLine, drug, dose])

  if (state.status === 'loading') return <p className="muted">Loading results…</p>
  if (state.status === 'error') return <p className="error-text">{state.error}</p>

  const { bundle } = state
  const pending = resultsArePending(bundle)
  const lines = bundle.cellLines.cell_lines.filter((c) => c.in_default_grid !== false)
  const drugs = bundle.drugs.drugs.filter((d) => d.in_default_grid !== false)
  const doses = bundle.drugs.doses_um ?? [0.05, 0.5, 5.0]

  return (
    <div className="fade-in">
      <header className="page-intro">
        <h1>Explorer</h1>
        <p>
          Pick a <GlossaryTip term="cell line">cell line</GlossaryTip>, drug, and{' '}
          <GlossaryTip term="dose">dose</GlossaryTip> to inspect predicted up/down genes
          (log fold change).
        </p>
      </header>

      <div className="controls-row panel">
        <label>
          Cell line
          <select value={cellLine} onChange={(e) => setCellLine(e.target.value)}>
            {lines.map((c) => (
              <option key={c.id} value={c.id}>
                {c.id} — {c.tissue}
              </option>
            ))}
          </select>
        </label>
        <label>
          Drug
          <select value={drug} onChange={(e) => setDrug(e.target.value)}>
            {drugs.map((d) => (
              <option key={d.name} value={d.name}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Dose (µM)
          <select value={dose} onChange={(e) => setDose(Number(e.target.value))}>
            {doses.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </label>
      </div>

      {pending ? (
        <PendingState
          title="Explorer waiting on precompute"
          message={
            bundle.predictions.message ??
            'No conditions exported yet. Public predictions.json stays empty until Colab finishes.'
          }
          awaiting={bundle.manifest.awaiting}
        />
      ) : condition ? (
        <div className="panel" style={{ marginTop: '1rem' }}>
          <h2 className="section-title">
            {condition.cell_line} · {condition.drug} · {condition.dose_um} µM
          </h2>
          <DivergingBarChart
            items={topGenesForChart(condition).map((g) => ({
              label: g.gene,
              value: g.score,
            }))}
          />
        </div>
      ) : (
        <p className="muted" style={{ marginTop: '1rem' }}>
          No exported condition for this selection.
        </p>
      )}
    </div>
  )
}
