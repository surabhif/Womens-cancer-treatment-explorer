import { NavLink } from 'react-router-dom'
import { CITATION, SITE } from '../lib/constants'

export default function AboutPage() {
  const apa = `${CITATION.author} (${CITATION.year}). ${CITATION.title} (Version ${CITATION.version}) [Computer software]. ${CITATION.url}`

  const cellgemmaCite =
    'CellGemma (google/cellgemma-e4b), Google DeepMind. Apache License 2.0. Model card: https://gemma.ai/models/cellgemma/model-card/'

  const tahoeCite =
    'Zhang, J., et al. (2025). Tahoe-100M: A Giga-Scale Single-Cell Perturbation Atlas for Context-Dependent Gene Function and Cellular Modeling. bioRxiv. Dataset: https://huggingface.co/datasets/tahoebio/Tahoe-100M (CC0).'

  return (
    <div className="fade-in">
      <header className="page-intro">
        <h1>About</h1>
        <p>Project context for {SITE.title}.</p>
      </header>

      <section className="panel todo-scaffold">
        <h2 className="section-title">Why this project</h2>
        <p className="todo-banner">[TODO: Surabhi to write in her own words]</p>
      </section>

      <section className="panel todo-scaffold" style={{ marginTop: '1rem' }}>
        <h2 className="section-title">What I learned</h2>
        <p className="todo-banner">[TODO: Surabhi to write in her own words]</p>
      </section>

      <section className="panel" style={{ marginTop: '1rem' }} id="cite">
        <h2 className="section-title">How to cite</h2>
        <div className="cite-box">
          <textarea className="cite-block" readOnly rows={4} value={apa} />
        </div>
        <h3 className="section-title" style={{ marginTop: '1rem' }}>
          Upstream sources
        </h3>
        <div className="cite-box">
          <textarea className="cite-block" readOnly rows={3} value={cellgemmaCite} />
        </div>
        <div className="cite-box" style={{ marginTop: '0.75rem' }}>
          <textarea className="cite-block" readOnly rows={4} value={tahoeCite} />
        </div>
        <p className="muted tiny">
          Tahoe-100M citation text follows the dataset card on Hugging Face (bioRxiv preprint;
          no DOI listed on the card at the time of writing). GitHub:{' '}
          <a href={SITE.githubUrl} target="_blank" rel="noreferrer">
            {SITE.githubUrl}
          </a>
        </p>
      </section>

      <section className="panel" style={{ marginTop: '1rem' }}>
        <h2 className="section-title">Upstream licenses</h2>
        <ul className="plain-list">
          <li>
            CellGemma (<code>google/cellgemma-e4b</code>) — Google DeepMind, Apache 2.0 ·{' '}
            <a
              href="https://gemma.ai/models/cellgemma/model-card/"
              target="_blank"
              rel="noreferrer"
            >
              model card
            </a>
          </li>
          <li>
            Tahoe-100M (<code>tahoebio/Tahoe-100M</code>) — CC0 ·{' '}
            <a
              href="https://huggingface.co/datasets/tahoebio/Tahoe-100M"
              target="_blank"
              rel="noreferrer"
            >
              Hugging Face
            </a>
          </li>
          <li>This repository — MIT</li>
        </ul>
      </section>

      <section className="panel" style={{ marginTop: '1rem' }}>
        <h2 className="section-title">Cursor-assisted disclosure</h2>
        <p>
          Repository scaffolding (pipeline helpers, React shell, CI, pending JSON schema) was
          prepared with Cursor Cloud Agent assistance. Colab runs, scientific interpretation,
          and personal write-ups marked{' '}
          <code>[TODO: Surabhi to write in her own words]</code> are Surabhi&apos;s
          responsibility.
        </p>
      </section>

      <p style={{ marginTop: '1rem' }}>
        <NavLink className="btn secondary" to="/model-card">
          Model card
        </NavLink>
      </p>
    </div>
  )
}
