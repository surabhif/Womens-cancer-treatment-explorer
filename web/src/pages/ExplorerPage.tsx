import { useMemo, useState } from 'react'
import DivergingBarChart from '../charts/DivergingBarChart'
import GlossaryTip from '../components/GlossaryTip'
import PendingState from '../components/PendingState'
import ValidationHonestyNote from '../components/ValidationHonestyNote'
import { usePredictionCombo } from '../hooks/usePredictionCombo'
import { useResults } from '../hooks/useResults'
import {
  findCondition,
  findFailureCase,
  formatPearson,
  plainLanguageNote,
  resultsArePending,
  summarizeValidation,
  topGenesForChart,
} from '../lib/results'

export default function ExplorerPage() {
  const state = useResults()
  const [cellLine, setCellLine] = useState('BT-474')
  const [drug, setDrug] = useState('Fulvestrant')
  const [dose, setDose] = useState(0.5)

  const pending = state.status === 'ready' ? resultsArePending(state.bundle) : true
  const combo = usePredictionCombo(
    cellLine,
    drug,
    state.status === 'ready' ? state.bundle.index : undefined,
    state.status === 'ready' && !pending,
  )

  const condition = useMemo(() => {
    if (combo.status !== 'ready') return undefined
    return findCondition(combo.file.conditions, cellLine, drug, dose)
  }, [combo, cellLine, drug, dose])

  const failure = useMemo(() => {
    if (state.status !== 'ready') return undefined
    return findFailureCase(state.bundle.failures.cases, cellLine, drug, dose)
  }, [state, cellLine, drug, dose])

  const summary = useMemo(() => {
    if (state.status !== 'ready') return null
    return summarizeValidation(
      state.bundle.validation.metrics,
      state.bundle.failures.cases,
    )
  }, [state])

  if (state.status === 'loading') return <p className="muted">Loading results…</p>
  if (state.status === 'error') return <p className="error-text">{state.error}</p>

  const { bundle } = state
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
          (log fold change). Only the selected cell-line × drug file is downloaded.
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

      {pending ? (
        <PendingState
          title="Explorer waiting on precompute"
          message={
            bundle.index.message ??
            'No conditions exported yet. Public prediction combo files stay empty until Colab finishes.'
          }
          awaiting={bundle.manifest.awaiting}
        />
      ) : combo.status === 'loading' ? (
        <p className="muted" style={{ marginTop: '1rem' }}>
          Loading {cellLine} · {drug} predictions…
        </p>
      ) : combo.status === 'error' ? (
        <p className="error-text" style={{ marginTop: '1rem' }}>
          {combo.error}
        </p>
      ) : condition ? (
        <div className="panel" style={{ marginTop: '1rem' }}>
          <h2 className="section-title">
            {condition.cell_line} · {condition.drug} · {condition.dose_um}{' '}
            <span className="unit-micro">µM</span>
          </h2>

          {summary ? <ValidationHonestyNote summary={summary} /> : null}

          {failure && summary ? (
            <div className="failure-callout" role="status">
              <p className="failure-kicker">Lowest-scoring highlight</p>
              <p>
                This condition is among the {summary.bottomShareLabel} by Pearson Δ vs Tahoe
                measured data
                {typeof failure.pearson_delta === 'number'
                  ? ` (Pearson Δ ${formatPearson(failure.pearson_delta)}`
                  : ''}
                {typeof failure.pearson_delta === 'number' &&
                typeof failure.top_gene_overlap === 'number'
                  ? `, top-gene overlap ${failure.top_gene_overlap.toFixed(3)})`
                  : typeof failure.pearson_delta === 'number'
                    ? ')'
                    : ''}
                . Predictions still display so the low score is visible — not a missing run.
              </p>
              {plainLanguageNote(failure.note) ? (
                <p className="muted tiny">{plainLanguageNote(failure.note)}</p>
              ) : null}
            </div>
          ) : null}

          <dl className="meta-list condition-meta">
            {typeof condition.pearson_delta === 'number' ? (
              <div>
                <dt>Pearson Δ</dt>
                <dd>
                  <code>{formatPearson(condition.pearson_delta)}</code>
                </dd>
              </div>
            ) : null}
            {typeof condition.top_gene_overlap === 'number' ? (
              <div>
                <dt>Top-gene overlap</dt>
                <dd>
                  <code>{condition.top_gene_overlap.toFixed(3)}</code>
                </dd>
              </div>
            ) : null}
            {condition.status ? (
              <div>
                <dt>Decode status</dt>
                <dd>
                  <code>{condition.status}</code>
                </dd>
              </div>
            ) : null}
          </dl>

          <DivergingBarChart
            items={topGenesForChart(condition).map((g) => ({
              label: g.gene,
              value: g.score,
            }))}
            title="Gene response (log fold change)"
            subtitle="Shows the 6 largest up and 6 largest down genes by signed log fold change. Axis values are the numeric LFC scores from the prediction file."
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
