import { NavLink } from 'react-router-dom'
import { DISCLAIMER } from '../lib/constants'

type Props = {
  title?: string
  message?: string
  awaiting?: string
}

export default function PendingState({
  title = 'Predictions pending',
  message = 'This view will fill in after the Colab BF16 precompute notebook exports results. Until then, public JSON stays empty on purpose — no invented scores.',
  awaiting,
}: Props) {
  return (
    <div className="panel pending-state fade-in" role="status">
      <p className="pending-kicker">Status: pending_precompute</p>
      <h2 className="section-title">{title}</h2>
      <p>{message}</p>
      {awaiting ? (
        <p className="muted">
          Awaiting: <code>{awaiting}</code>
        </p>
      ) : null}
      <p className="tiny muted">{DISCLAIMER}</p>
      <div className="hero-actions" style={{ marginTop: '1rem' }}>
        <NavLink className="btn secondary" to="/model-card">
          Model card
        </NavLink>
        <NavLink className="btn secondary" to="/about">
          About
        </NavLink>
      </div>
    </div>
  )
}
