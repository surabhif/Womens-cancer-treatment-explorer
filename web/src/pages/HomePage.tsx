import { NavLink } from 'react-router-dom'
import GlossaryTip from '../components/GlossaryTip'
import { MODEL, SITE } from '../lib/constants'

export default function HomePage() {
  return (
    <div className="fade-in">
      <section className="landing-hero">
        <p className="hero-kicker">High-school research demo</p>
        <h1 className="hero-brand">{SITE.title}</h1>
        <p className="hero-lede">
          Explore how <GlossaryTip term="CellGemma">CellGemma</GlossaryTip> predicts gene
          responses when women&apos;s-cancer{' '}
          <GlossaryTip term="cell line">cell lines</GlossaryTip> from{' '}
          <GlossaryTip term="Tahoe-100M">Tahoe-100M</GlossaryTip> are treated with real drugs —
          in the browser, after a Colab precompute.
        </p>
        <div className="hero-actions">
          <NavLink className="btn" to="/explorer">
            Open explorer
          </NavLink>
          <NavLink className="btn secondary" to="/results">
            Results
          </NavLink>
        </div>
        <p className="hero-note">
          Research only. Cell lines are not patients. Never use this for treatment decisions.
        </p>
      </section>

      <section className="panel" style={{ marginTop: '1.5rem' }}>
        <h2 className="section-title">What this site shows</h2>
        <ul className="plain-list">
          <li>
            Model: <code>{MODEL.id}</code> ({MODEL.precision} on {MODEL.targetHardware})
          </li>
          <li>
            Dataset: <code>{MODEL.datasetId}</code> — only lines with real Tahoe cell counts
          </li>
          <li>Default grid: 4 cell lines × 8 drugs × 3 doses = 96 conditions</li>
          <li>
            Honest pending state until notebooks/01_cellgemma_precompute.ipynb exports JSON
          </li>
        </ul>
      </section>
    </div>
  )
}
