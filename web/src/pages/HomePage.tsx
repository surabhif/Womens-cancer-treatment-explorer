import { useMemo } from 'react'
import { NavLink } from 'react-router-dom'
import CellGemmaFlowSvg from '../components/landing/CellGemmaFlowSvg'
import DishCompareSvg from '../components/landing/DishCompareSvg'
import DishVsPatientSvg from '../components/landing/DishVsPatientSvg'
import GeneDimmerSvg from '../components/landing/GeneDimmerSvg'
import StatusPill from '../components/landing/StatusPill'
import GlossaryTip from '../components/GlossaryTip'
import ValidationHonestyNote from '../components/ValidationHonestyNote'
import { useResults } from '../hooks/useResults'
import { SITE } from '../lib/constants'
import { resultsArePending, summarizeValidation } from '../lib/results'

const CELL_LINES = [
  { id: 'HEC-1-A', label: 'endometrial (uterus) cancer' },
  { id: 'C-33 A', label: 'cervical cancer' },
  { id: 'BT-474', label: 'HER2+/ER+ breast cancer' },
  { id: 'HS-578T', label: 'triple-negative breast cancer' },
] as const

const DRUG_GROUPS = [
  { job: 'Hormone blocker', drugs: ['Fulvestrant'] },
  { job: 'Cell-cycle brake', drugs: ['Palbociclib'] },
  { job: 'DNA-repair blocker', drugs: ['Olaparib'] },
  { job: 'HER2 blockers', drugs: ['Lapatinib', 'Neratinib'] },
  { job: 'Growth-signal blocker', drugs: ['Alpelisib'] },
  { job: 'Classic chemotherapies', drugs: ['Paclitaxel', 'Doxorubicin'] },
] as const

const DOSES = [
  { value: '0.05 µM', label: 'low' },
  { value: '0.5 µM', label: 'medium' },
  { value: '5.0 µM', label: 'high' },
] as const

const EXPLORE_LINKS = [
  {
    to: '/explorer',
    title: 'Explorer',
    blurb: 'Pick one cell line, one medicine, and one dose — see which genes CellGemma predicts will turn up (+) or down (−).',
  },
  {
    to: '/compare',
    title: 'Compare',
    blurb: 'View Pearson Δ and top-gene overlap as a cell-line × drug heatmap (pick one dose) plus a scatter plot of the two scores.',
  },
  {
    to: '/results',
    title: 'Results & Failures',
    blurb: 'See the full score distribution vs Tahoe-100M measurements, plus the lowest-scoring conditions from this export.',
  },
  {
    to: '/glossary',
    title: 'Glossary & Model Card',
    blurb: 'Plain definitions for jargon, plus the honest model card for limits, licenses, and how the demo was built.',
    secondaryTo: '/model-card',
    secondaryLabel: 'Model card',
  },
] as const

export default function HomePage() {
  const results = useResults()
  const summary = useMemo(() => {
    if (results.status !== 'ready' || resultsArePending(results.bundle)) return null
    return summarizeValidation(
      results.bundle.validation.metrics,
      results.bundle.failures.cases,
    )
  }, [results])

  return (
    <div className="fade-in landing-page">
      <section className="landing-hero" aria-labelledby="landing-hero-title">
        <p className="hero-kicker">High-school research demo · cell lines, not patients</p>
        <h1 id="landing-hero-title" className="hero-brand">
          {SITE.title}
        </h1>
        <p className="hero-lede">
          Pick a lab-grown women&apos;s-cancer cell, a real cancer medicine, and a dose. Then see
          which genes Google DeepMind&apos;s{' '}
          <GlossaryTip term="CellGemma">CellGemma</GlossaryTip> AI predicts will turn up{' '}
          <span className="sign-up">(+)</span> or down <span className="sign-down">(−)</span>.
        </p>
        <p className="hero-lede hero-lede-follow">
          Then score those predictions against real{' '}
          <GlossaryTip term="Tahoe-100M">Tahoe-100M</GlossaryTip> lab measurements — the public
          answer key this site never invents. In this run, agreement scores are low across the
          full condition set (details below and on Results).
        </p>
        <div className="hero-actions">
          <NavLink className="btn" to="/explorer">
            Explore the 96 Combinations
          </NavLink>
          <NavLink className="btn secondary" to="/results">
            See validation scores
          </NavLink>
        </div>
        <div className="hero-status-row">
          <StatusPill />
        </div>
      </section>

      {summary ? (
        <section className="landing-step" aria-labelledby="score-honesty">
          <p className="step-kicker">Scoring honesty</p>
          <h2 id="score-honesty" className="step-title">
            How this run scored vs Tahoe measurements
          </h2>
          <ValidationHonestyNote summary={summary} />
        </section>
      ) : null}

      {/* Step 1 */}
      <section className="landing-step" aria-labelledby="step-genes">
        <p className="step-kicker">Step 1</p>
        <h2 id="step-genes" className="step-title">
          Inside every cell: ~20,000 gene dimmer switches
        </h2>
        <p>
          A cell is a tiny living factory. Inside it, about <strong>20,000 genes</strong> act like
          an instruction book — or a wall of dimmer switches — for jobs such as{' '}
          <em>grow</em>, <em>copy</em>, <em>repair</em>, and <em>stop</em>.
        </p>
        <p>
          In a healthy cell those switches stay balanced. Cancer can happen when a{' '}
          <em>grow</em> switch gets stuck on loud and a <em>stop</em> switch breaks — so the cell
          keeps copying when it should pause.
        </p>
        <GeneDimmerSvg />
      </section>

      {/* Step 2 */}
      <section className="landing-step" aria-labelledby="step-dishes">
        <p className="step-kicker">Step 2</p>
        <h2 id="step-dishes" className="step-title">
          How scientists test a medicine (Dish A vs. Dish B)
        </h2>
        <p>
          Scientists grow special lab cells called{' '}
          <GlossaryTip term="cell line">cell lines</GlossaryTip> — for example{' '}
          <code>BT-474</code> (breast cancer) or <code>HEC-1-A</code> (endometrial cancer). These
          are not patient biopsies; they are standardized cells that live in plastic dishes.
        </p>
        <p>
          <strong>Dish A</strong> is the untreated control (no medicine). <strong>Dish B</strong>{' '}
          gets the same cells plus a medicine at a low, medium, or high{' '}
          <GlossaryTip term="dose">dose</GlossaryTip>. Scientists then measure which genes get
          louder <span className="sign-up">(+)</span> and which get quieter{' '}
          <span className="sign-down">(−)</span>. The public{' '}
          <GlossaryTip term="Tahoe-100M">Tahoe-100M</GlossaryTip> dataset holds millions of those
          real lab measurements.
        </p>
        <DishCompareSvg />
      </section>

      {/* Step 3 */}
      <section className="landing-step" aria-labelledby="step-ai">
        <p className="step-kicker">Step 3</p>
        <h2 id="step-ai" className="step-title">
          How CellGemma AI helps — and why we score it
        </h2>
        <p>
          Real lab testing cannot try every cell × medicine × dose overnight. Google DeepMind&apos;s
          open-source <GlossaryTip term="CellGemma">CellGemma</GlossaryTip> acts like a virtual
          simulator: it predicts which genes will turn <span className="sign-up">+</span> or{' '}
          <span className="sign-down">−</span> for each combo. Those 96 predictions are run once on
          a rented GPU (Google Colab L4) and saved as JSON, so this website loads instantly — it
          never downloads the giant AI model into your browser.
        </p>
        <p className="landing-punchline">
          <strong>Tahoe-100M</strong> is the real lab answer key.{' '}
          <strong>CellGemma</strong> is the AI making predictions. <strong>This site</strong>{' '}
          shows the scores — including that agreement with measured data is low for this run.
        </p>
        <CellGemmaFlowSvg />
      </section>

      {/* Step 4 */}
      <section className="landing-step" aria-labelledby="step-grid">
        <p className="step-kicker">Step 4</p>
        <h2 id="step-grid" className="step-title">
          What&apos;s inside the 96 combinations
        </h2>
        <p
          className="grid-equation"
          aria-label="4 cell lines times 8 medicines times 3 doses equals 96 model predictions"
        >
          <span className="grid-eq-part">
            <strong>4</strong> Cell Lines
          </span>
          <span className="grid-eq-op" aria-hidden="true">
            ×
          </span>
          <span className="grid-eq-part">
            <strong>8</strong> Medicines
          </span>
          <span className="grid-eq-op" aria-hidden="true">
            ×
          </span>
          <span className="grid-eq-part">
            <strong>3</strong> Doses
          </span>
          <span className="grid-eq-op" aria-hidden="true">
            =
          </span>
          <span className="grid-eq-part grid-eq-total">
            <strong>96</strong> Predictions
          </span>
        </p>

        <div className="grid-breakdown">
          <div className="grid-block">
            <h3 className="grid-block-title">4 cell lines</h3>
            <ul className="grid-list">
              {CELL_LINES.map((line) => (
                <li key={line.id}>
                  <code>{line.id}</code> — {line.label}
                </li>
              ))}
            </ul>
          </div>

          <div className="grid-block">
            <h3 className="grid-block-title">8 medicines (by job)</h3>
            <ul className="grid-list">
              {DRUG_GROUPS.map((group) => (
                <li key={group.job}>
                  <span className="grid-job">{group.job}:</span>{' '}
                  {group.drugs.map((d, i) => (
                    <span key={d}>
                      {i > 0 ? ', ' : ''}
                      <code>{d}</code>
                    </span>
                  ))}
                </li>
              ))}
            </ul>
          </div>

          <div className="grid-block">
            <h3 className="grid-block-title">3 doses</h3>
            <ul className="grid-list grid-doses">
              {DOSES.map((dose) => (
                <li key={dose.value}>
                  <code>{dose.value}</code> <span className="muted">({dose.label})</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <p className="landing-honesty muted">
          Honest coverage note: Tahoe-100M has <strong>no ovarian cancer line with data</strong>.{' '}
          <code>AN3 CA</code> (another endometrial line) and <code>Anastrozole</code> are optional
          toggles outside the default 96. Tamoxifen and MCF-7 are not in Tahoe-100M.
        </p>
      </section>

      {/* Step 5 */}
      <section className="landing-step" aria-labelledby="step-explore">
        <p className="step-kicker">Step 5</p>
        <h2 id="step-explore" className="step-title">
          What you can click &amp; explore
        </h2>
        <p>Four places to dig in — each one sentence, then go:</p>
        <div className="explore-grid">
          {EXPLORE_LINKS.map((link) => (
            <article key={link.to} className="explore-card">
              <h3 className="explore-card-title">
                <NavLink to={link.to}>{link.title}</NavLink>
                {'secondaryTo' in link && link.secondaryTo ? (
                  <>
                    {' · '}
                    <NavLink to={link.secondaryTo}>{link.secondaryLabel}</NavLink>
                  </>
                ) : null}
              </h3>
              <p>{link.blurb}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Step 6 */}
      <section className="landing-step landing-step-last" aria-labelledby="step-not-patient">
        <p className="step-kicker">Step 6</p>
        <h2 id="step-not-patient" className="step-title">
          Why a lab dish is not a real patient
        </h2>
        <p>
          A plastic dish holds a flat layer of one cell type. A real human body has blood vessels,
          an immune system, and whole organs talking to each other. Drug doses in media are not the
          same as medicine in a person. That is why this project is a{' '}
          <strong>science learning demo</strong> — never medical advice, never a treatment guide,
          never a claim about what would help a real patient.
        </p>
        <DishVsPatientSvg />
        <p className="landing-closing muted">
          Research only. Cell lines are not patients. The persistent banner at the top of every
          page exists for this reason.
        </p>
      </section>
    </div>
  )
}
