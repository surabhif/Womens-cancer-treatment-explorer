import { useResults } from '../../hooks/useResults'
import { conditionCount, resultsArePending } from '../../lib/results'

/**
 * Live status chip driven by public/results/manifest.json.
 * Never invents readiness — pending until the Colab export lands.
 */
export default function StatusPill() {
  const state = useResults()

  if (state.status === 'loading') {
    return (
      <span className="status-pill is-loading" role="status" aria-live="polite">
        Checking results…
      </span>
    )
  }

  if (state.status === 'error') {
    return (
      <span className="status-pill is-error" role="status">
        Results unavailable
      </span>
    )
  }

  const pending = resultsArePending(state.bundle)
  const status = state.bundle.manifest.status

  if (pending) {
    return (
      <span className="status-pill is-pending" role="status" title={state.bundle.manifest.awaiting}>
        Status: <code>{status || 'pending_precompute'}</code>
      </span>
    )
  }

  return (
    <span className="status-pill is-ready" role="status">
      Status: <code>{status}</code> · {conditionCount(state.bundle)} conditions indexed
    </span>
  )
}
