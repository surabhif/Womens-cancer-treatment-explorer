import { MODEL, SITE } from '../lib/constants'

export default function ModelCardPage() {
  return (
    <div className="fade-in">
      <header className="page-intro">
        <h1>Model card</h1>
        <p>Structured facts for this educational demo. Narrative sections are placeholders.</p>
      </header>

      <section className="panel" id="current-model">
        <h2 className="section-title">Current served artifact</h2>
        <dl className="meta-list">
          <div>
            <dt>Model ID</dt>
            <dd>
              <code>{MODEL.id}</code>
            </dd>
          </div>
          <div>
            <dt>Dataset</dt>
            <dd>
              <code>{MODEL.datasetId}</code>
            </dd>
          </div>
          <div>
            <dt>Precision</dt>
            <dd>{MODEL.precision}</dd>
          </div>
          <div>
            <dt>Target hardware</dt>
            <dd>{MODEL.targetHardware}</dd>
          </div>
          <div>
            <dt>Delivery</dt>
            <dd>Precomputed JSON under <code>web/public/results/</code> (browser does not run the LLM)</dd>
          </div>
        </dl>
      </section>

      <section className="panel" style={{ marginTop: '1rem' }}>
        <h2 className="section-title">Technical pipeline (facts)</h2>
        <ol className="plain-list">
          <li>
            Stage 1: CellGemma residual <code>+GENE</code>/<code>-GENE</code> shifts with the
            official prompt order (instruction → drug/SMILES/dose → Source → Mean Global
            prediction → Target), BF16 on Colab L4.
          </li>
          <li>
            Stage 2: official Tahoe <code>ExpressionDecoder</code> → predicted expression + LFC.
          </li>
          <li>
            Validation: Pearson Delta and top-gene overlap vs Tahoe{' '}
            <code>pseudobulk_differential_expression</code>.
          </li>
        </ol>
        <p className="muted tiny">
          Docs:{' '}
          <a href="https://gemma.ai/models/cellgemma/inference/" target="_blank" rel="noreferrer">
            inference
          </a>{' '}
          ·{' '}
          <a href="https://gemma.ai/models/cellgemma/model-card/" target="_blank" rel="noreferrer">
            model card
          </a>
        </p>
      </section>

      <section className="panel todo-scaffold" style={{ marginTop: '1rem' }}>
        <h2 className="section-title">Intended use</h2>
        <p className="todo-banner">[TODO: Surabhi to write in her own words]</p>
      </section>

      <section className="panel todo-scaffold" style={{ marginTop: '1rem' }}>
        <h2 className="section-title">Out-of-scope / limitations</h2>
        <p className="todo-banner">[TODO: Surabhi to write in her own words]</p>
        <ul className="plain-list muted">
          <li>Scaffold reminder only: no ovarian coverage; MCF-7 not in Tahoe-100M; Tamoxifen excluded.</li>
          <li>Cell lines ≠ patients. Not for diagnosis or treatment advice.</li>
        </ul>
      </section>

      <section className="panel todo-scaffold" style={{ marginTop: '1rem' }}>
        <h2 className="section-title">Ethical considerations</h2>
        <p className="todo-banner">[TODO: Surabhi to write in her own words]</p>
      </section>

      <p className="muted tiny" style={{ marginTop: '1rem' }}>
        Site: {SITE.pagesUrl}
      </p>
    </div>
  )
}
