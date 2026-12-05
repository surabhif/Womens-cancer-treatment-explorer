import { useEffect, useState } from 'react'
import {
  loadPredictionCombo,
  type PredictionsFile,
  type PredictionsIndexFile,
} from '../lib/results'

type State =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; error: string }
  | { status: 'ready'; file: PredictionsFile }

/**
 * Lazy-load the single predictions JSON for the selected cell line + drug.
 * Cached in-memory per key so revisiting a combo does not re-download.
 */
const cache = new Map<string, PredictionsFile>()

export function usePredictionCombo(
  cellLine: string,
  drug: string,
  index: PredictionsIndexFile | undefined,
  enabled: boolean,
): State {
  const [state, setState] = useState<State>({ status: enabled ? 'loading' : 'idle' })

  useEffect(() => {
    if (!enabled || !index) {
      setState({ status: 'idle' })
      return
    }

    const key = `${cellLine}::${drug}`
    const cached = cache.get(key)
    if (cached) {
      setState({ status: 'ready', file: cached })
      return
    }

    let cancelled = false
    setState({ status: 'loading' })
    loadPredictionCombo(cellLine, drug, index)
      .then((file) => {
        cache.set(key, file)
        if (!cancelled) setState({ status: 'ready', file })
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setState({
            status: 'error',
            error: err instanceof Error ? err.message : 'Failed to load prediction combo',
          })
        }
      })

    return () => {
      cancelled = true
    }
  }, [cellLine, drug, index, enabled])

  return state
}

/** Test helper — clears the in-memory combo cache. */
export function clearPredictionComboCache(): void {
  cache.clear()
}
