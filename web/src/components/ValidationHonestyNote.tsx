import type { ValidationSummary } from '../lib/results'
import { formatPearson } from '../lib/results'

type Props = {
  summary: ValidationSummary
  /** Compact one-liner for Explorer condition panels. */
  variant?: 'panel' | 'inline'
}

/**
 * Neutral, data-driven caveat. Numbers come only from summarizeValidation().
 * Does not interpret *why* scores are low.
 */
export default function ValidationHonestyNote({ summary, variant = 'panel' }: Props) {
  if (summary.nMetrics === 0) return null

  const range = (
    <>
      Pearson Δ min {formatPearson(summary.pearsonMin)}, median{' '}
      {formatPearson(summary.pearsonMedian)}, max {formatPearson(summary.pearsonMax)}
    </>
  )

  const body = (
    <>
      Across all {summary.nMetrics} conditions in this run, agreement with Tahoe measured
      data is low ({range}
      {summary.overlapZeroCount > 0
        ? `; top-gene overlap is 0 in ${summary.overlapZeroCount} of ${summary.nMetrics}`
        : ''}
      ). Possible factors (dose matching, decoder setup, gene-space alignment, and others) are
      not yet investigated. This is a research demo on cell lines — not clinical or treatment
      advice.
    </>
  )

  if (variant === 'inline') {
    return (
      <p className="honesty-inline muted" role="note">
        {body}
      </p>
    )
  }

  return (
    <div className="honesty-callout" role="note">
      <p className="honesty-kicker">Scoring note for this run</p>
      <p>{body}</p>
    </div>
  )
}
