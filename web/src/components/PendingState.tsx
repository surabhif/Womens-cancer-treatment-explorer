import { NavLink } from 'react-router-dom'
import { DISCLAIMER } from '../lib/constants'
import { PENDING_AWAITING, PENDING_MESSAGE, PENDING_TITLE } from './pendingCopy'

type Props = {
  title?: string
  message?: string
  awaiting?: string
}

export default function PendingState({
  title = PENDING_TITLE,
  message = PENDING_MESSAGE,
  awaiting = PENDING_AWAITING,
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
