import { useEffect, useState } from 'react'
import { loadResultsBundle, type ResultsBundle } from '../lib/results'

type State =
  | { status: 'loading' }
  | { status: 'error'; error: string }
  | { status: 'ready'; bundle: ResultsBundle }

export function useResults(): State {
  const [state, setState] = useState<State>({ status: 'loading' })

  useEffect(() => {
    let cancelled = false
    loadResultsBundle()
      .then((bundle) => {
        if (!cancelled) setState({ status: 'ready', bundle })
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setState({
            status: 'error',
            error: err instanceof Error ? err.message : 'Failed to load results',
          })
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  return state
}
