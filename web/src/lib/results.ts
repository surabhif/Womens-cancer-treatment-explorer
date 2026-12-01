import { RESULTS_BASE } from './constants'

export type RunStatus = 'pending_precompute' | 'ready' | string

export interface StampedMeta {
  schema_version: string
  run_id: string
  status: RunStatus
  disclaimer: string
  generated_at?: string
  message?: string
}

export interface CellLine {
  id: string
  tissue: string
  approx_cells: number
  in_default_grid?: boolean
  has_tahoe_cells?: boolean
  note?: string
}

export interface Drug {
  name: string
  in_default_grid?: boolean
  in_tahoe?: boolean
  note?: string
}

export interface GeneScore {
  gene: string
  score: number
}

export interface Condition {
  cell_line: string
  drug: string
  dose_um: number
  top_up: GeneScore[]
  top_down: GeneScore[]
  lfc: Record<string, number>
  status?: string
}

export interface ValidationMetric {
  cell_line?: string
  drug?: string
  dose_um?: number
  pearson_delta?: number
  top_gene_overlap?: number
  [key: string]: unknown
}

export interface FailureCase {
  cell_line?: string
  drug?: string
  dose_um?: number
  note?: string
  [key: string]: unknown
}

export interface CellLinesFile extends StampedMeta {
  cell_lines: CellLine[]
  unavailable?: CellLine[]
  coverage_notes?: string[]
}

export interface DrugsFile extends StampedMeta {
  drugs: Drug[]
  not_in_tahoe?: Drug[]
  doses_um?: number[]
  default_grid?: {
    cell_lines: string[]
    drugs: string[]
    doses_um: number[]
    n_conditions: number
  }
}

export interface PredictionsFile extends StampedMeta {
  conditions: Condition[]
}

export interface ValidationFile extends StampedMeta {
  metrics: ValidationMetric[]
}

export interface FailuresFile extends StampedMeta {
  cases: FailureCase[]
}

export interface ManifestFile extends StampedMeta {
  model_id?: string
  dataset_id?: string
  precision?: string
  target_hardware?: string
  files?: string[]
  awaiting?: string
  n_conditions?: number
}

export interface ResultsBundle {
  manifest: ManifestFile
  cellLines: CellLinesFile
  drugs: DrugsFile
  predictions: PredictionsFile
  validation: ValidationFile
  failures: FailuresFile
}

export function isPendingStatus(status: string | undefined): boolean {
  return status === 'pending_precompute' || !status
}

export function resultsArePending(bundle: Pick<ResultsBundle, 'predictions' | 'validation' | 'manifest'>): boolean {
  return (
    isPendingStatus(bundle.manifest.status) ||
    isPendingStatus(bundle.predictions.status) ||
    (bundle.predictions.conditions?.length ?? 0) === 0
  )
}

async function fetchJson<T>(path: string): Promise<T> {
  const url = `${RESULTS_BASE}${path}`
  const res = await fetch(url)
  if (!res.ok) {
    throw new Error(`Failed to load ${path}: ${res.status}`)
  }
  return (await res.json()) as T
}

/** Load the public results bundle. Never invents predictions or metrics. */
export async function loadResultsBundle(): Promise<ResultsBundle> {
  const [manifest, cellLines, drugs, predictions, validation, failures] = await Promise.all([
    fetchJson<ManifestFile>('manifest.json'),
    fetchJson<CellLinesFile>('cell_lines.json'),
    fetchJson<DrugsFile>('drugs.json'),
    fetchJson<PredictionsFile>('predictions.json'),
    fetchJson<ValidationFile>('validation.json'),
    fetchJson<FailuresFile>('failures.json'),
  ])
  return { manifest, cellLines, drugs, predictions, validation, failures }
}

/** Parse a fixture object into a typed bundle (tests only — never write to public/). */
export function bundleFromParts(parts: {
  manifest: ManifestFile
  cellLines: CellLinesFile
  drugs: DrugsFile
  predictions: PredictionsFile
  validation: ValidationFile
  failures: FailuresFile
}): ResultsBundle {
  return {
    manifest: parts.manifest,
    cellLines: parts.cellLines,
    drugs: parts.drugs,
    predictions: parts.predictions,
    validation: parts.validation,
    failures: parts.failures,
  }
}

export function findCondition(
  conditions: Condition[],
  cellLine: string,
  drug: string,
  doseUm: number,
): Condition | undefined {
  return conditions.find(
    (c) => c.cell_line === cellLine && c.drug === drug && c.dose_um === doseUm,
  )
}

export function topGenesForChart(condition: Condition, limit = 12): GeneScore[] {
  const up = condition.top_up.slice(0, Math.ceil(limit / 2))
  const down = condition.top_down.slice(0, Math.floor(limit / 2))
  return [...up, ...down]
}
