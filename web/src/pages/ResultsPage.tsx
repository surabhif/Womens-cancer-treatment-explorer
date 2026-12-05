import PendingState from '../components/PendingState'
import GlossaryTip from '../components/GlossaryTip'
import { useResults } from '../hooks/useResults'
import { conditionCount, resultsArePending } from '../lib/results'

export default function ResultsPage() {
  const state = useResults()

  if (state.status === 'loading') return <p className="muted">Loading results…</p>
  if (state.status === 'error') return <p className="error-text">{state.error}</p>

  const { bundle } = state
  const pending = resultsArePending(bundle)
  const nConditions = conditionCount(bundle)

  return (
    <div className="fade-in">
      <header className="page-intro">
        <h1>Results</h1>
        <p>
          Manifest, coverage, and validation against{' '}
          <GlossaryTip term="Tahoe-100M">Tahoe-100M</GlossaryTip> ground truth — including
          honest failure cases.
        </p>
      </header>

      <div className="panel">
        <h2 className="section-title">Run manifest</h2>
        <dl className="meta-list">
          <div>
            <dt>Status</dt>
            <dd>
              <code>{bundle.manifest.status}</code>
            </dd>
          </div>
          <div>
            <dt>Run ID</dt>
            <dd>
              <code>{bundle.manifest.run_id}</code>
            </dd>
          </div>
          <div>
            <dt>Model</dt>
            <dd>
              <code>{bundle.manifest.model_id ?? '—'}</code>
            </dd>
          </div>
          <div>
            <dt>Dataset</dt>
            <dd>
              <code>{bundle.manifest.dataset_id ?? '—'}</code>
            </dd>
          </div>
          <div>
            <dt>Precision</dt>
            <dd>{bundle.manifest.precision ?? '—'}</dd>
          </div>
          <div>
            <dt>Hardware</dt>
            <dd>{bundle.manifest.target_hardware ?? '—'}</dd>
          </div>
          <div>
            <dt>Conditions</dt>
            <dd>
              <code>{nConditions || '—'}</code>
              {!pending && bundle.index.n_files
                ? ` across ${bundle.index.n_files} per-combo files`
                : ''}
            </dd>
          </div>
        </dl>
      </div>

      <div className="panel" style={{ marginTop: '1rem' }}>
        <h2 className="section-title">Cell-line coverage</h2>
        <ul className="plain-list">
          {bundle.cellLines.cell_lines.map((c) => (
            <li key={c.id}>
              <strong>{c.id}</strong> — {c.tissue}
              {c.in_default_grid ? ' (default grid)' : ''}
              {c.in_default_grid === false ? ' (catalog only)' : ''}
            </li>
          ))}
        </ul>
        {(bundle.cellLines.unavailable?.length ?? 0) > 0 ? (
          <>
            <h3 className="section-title" style={{ marginTop: '1rem' }}>
              Documented gaps
            </h3>
            <ul className="plain-list">
              {bundle.cellLines.unavailable!.map((c) => (
                <li key={c.id}>
                  <strong>{c.id}</strong>
                  {c.note ? ` — ${c.note}` : ''}
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </div>

      {pending ? (
        <div style={{ marginTop: '1rem' }}>
          <PendingState
            title="Metrics not ready"
            message={
              bundle.validation.message ??
              'No Pearson Delta / top-gene overlap scores yet — those require a completed Colab BF16 run.'
            }
            awaiting={bundle.manifest.awaiting}
          />
        </div>
      ) : (
        <>
          <div className="panel" style={{ marginTop: '1rem' }}>
            <h2 className="section-title">Known limitations (failure cases)</h2>
            <p className="muted">
              These {bundle.failures.cases.length} conditions completed decode with{' '}
              <code>status: ok</code> but show low correlation vs Tahoe{' '}
              <code>pseudobulk_differential_expression</code>. They are documented limitations,
              not missing runs.
            </p>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Cell line</th>
                    <th>Drug</th>
                    <th>Dose</th>
                    <th>Pearson Δ</th>
                    <th>Top-gene overlap</th>
                    <th>Note</th>
                  </tr>
                </thead>
                <tbody>
                  {bundle.failures.cases.map((c, i) => (
                    <tr key={i}>
                      <td>{c.cell_line ?? '—'}</td>
                      <td>{c.drug ?? '—'}</td>
                      <td>{c.dose_um ?? '—'}</td>
                      <td>
                        {typeof c.pearson_delta === 'number'
                          ? c.pearson_delta.toFixed(4)
                          : '—'}
                      </td>
                      <td>
                        {typeof c.top_gene_overlap === 'number'
                          ? c.top_gene_overlap.toFixed(3)
                          : '—'}
                      </td>
                      <td>{c.note ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="panel" style={{ marginTop: '1rem' }}>
            <h2 className="section-title">Validation metrics</h2>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Cell line</th>
                    <th>Drug</th>
                    <th>Dose</th>
                    <th>Pearson Δ</th>
                    <th>Top-gene overlap</th>
                  </tr>
                </thead>
                <tbody>
                  {bundle.validation.metrics.map((m, i) => (
                    <tr key={i}>
                      <td>{m.cell_line ?? '—'}</td>
                      <td>{m.drug ?? '—'}</td>
                      <td>{m.dose_um ?? '—'}</td>
                      <td>
                        {typeof m.pearson_delta === 'number'
                          ? m.pearson_delta.toFixed(3)
                          : '—'}
                      </td>
                      <td>
                        {typeof m.top_gene_overlap === 'number'
                          ? m.top_gene_overlap.toFixed(3)
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
