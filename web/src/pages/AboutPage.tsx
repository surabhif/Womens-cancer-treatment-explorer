import { NavLink } from 'react-router-dom'
import { CITATION, SITE } from '../lib/constants'

export default function AboutPage() {
  const apa = `${CITATION.author} (${CITATION.year}). ${CITATION.title} (Version ${CITATION.version}) [Computer software]. ${CITATION.url}`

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
        <p className="muted tiny">
          GitHub:{' '}
          <a href={SITE.githubUrl} target="_blank" rel="noreferrer">
            {SITE.githubUrl}
          </a>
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
