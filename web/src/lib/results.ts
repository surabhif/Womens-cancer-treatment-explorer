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
  pearson_delta?: number
  top_gene_overlap?: number
  smiles?: string
  elapsed_s?: number
  tahoe_drug?: string
  [key: string]: unknown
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
  pearson_delta?: number
  top_gene_overlap?: number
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

/** One cell-line × drug file with the three dose records (full lfc kept). */
export interface PredictionsFile extends StampedMeta {
  cell_line?: string
  drug?: string
  conditions: Condition[]
}

export interface PredictionsIndexEntry {
  path: string
  cell_line: string
  drug: string
  doses: number[]
  bytes: number
}

export interface PredictionsIndexFile extends StampedMeta {
  source_generated_at?: string
  n_conditions: number
  n_files: number
  files: PredictionsIndexEntry[]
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

/** Metadata bundle loaded on every page — predictions stay lazy per combo. */
export interface ResultsBundle {
  manifest: ManifestFile
  cellLines: CellLinesFile
  drugs: DrugsFile
  index: PredictionsIndexFile
  validation: ValidationFile
  failures: FailuresFile
}

export function isPendingStatus(status: string | undefined): boolean {
  return status === 'pending_precompute' || !status
}

export function resultsArePending(
  bundle: Pick<ResultsBundle, 'index' | 'validation' | 'manifest'>,
): boolean {
  return (
    isPendingStatus(bundle.manifest.status) ||
    isPendingStatus(bundle.index.status) ||
    (bundle.index.n_conditions ?? 0) === 0 ||
    (bundle.index.files?.length ?? 0) === 0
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

/** Non-alphanumeric runs → `_` (HEC-1-A → HEC_1_A, C-33 A → C_33_A). */
export function slugifyToken(value: string): string {
  return value.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
}

export function predictionRelativePath(cellLine: string, drug: string): string {
  return `predictions/${slugifyToken(cellLine)}__${slugifyToken(drug)}.json`
}

export function findIndexEntry(
  index: PredictionsIndexFile,
  cellLine: string,
  drug: string,
): PredictionsIndexEntry | undefined {
  return index.files.find((f) => f.cell_line === cellLine && f.drug === drug)
}

/** Load the public metadata bundle. Never invents predictions or metrics. */
export async function loadResultsBundle(): Promise<ResultsBundle> {
  const [manifest, cellLines, drugs, index, validation, failures] = await Promise.all([
    fetchJson<ManifestFile>('manifest.json'),
    fetchJson<CellLinesFile>('cell_lines.json'),
    fetchJson<DrugsFile>('drugs.json'),
    fetchJson<PredictionsIndexFile>('index.json'),
    fetchJson<ValidationFile>('validation.json'),
    fetchJson<FailuresFile>('failures.json'),
  ])
  return { manifest, cellLines, drugs, index, validation, failures }
}

/**
 * Lazy-load one cell-line × drug predictions file (~1.6 MB with full lfc).
 * Prefer the path listed in index.json when available.
 */
export async function loadPredictionCombo(
  cellLine: string,
  drug: string,
  index?: PredictionsIndexFile,
): Promise<PredictionsFile> {
  const entry = index ? findIndexEntry(index, cellLine, drug) : undefined
  const path = entry?.path ?? predictionRelativePath(cellLine, drug)
  return fetchJson<PredictionsFile>(path)
}

/** Parse a fixture object into a typed bundle (tests only — never write to public/). */
export function bundleFromParts(parts: {
  manifest: ManifestFile
  cellLines: CellLinesFile
  drugs: DrugsFile
  index: PredictionsIndexFile
  validation: ValidationFile
  failures: FailuresFile
}): ResultsBundle {
  return {
    manifest: parts.manifest,
    cellLines: parts.cellLines,
    drugs: parts.drugs,
    index: parts.index,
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

export function findFailureCase(
  cases: FailureCase[],
  cellLine: string,
  drug: string,
  doseUm: number,
): FailureCase | undefined {
  return cases.find(
    (c) => c.cell_line === cellLine && c.drug === drug && c.dose_um === doseUm,
  )
}

export function topGenesForChart(condition: Condition, limit = 12): GeneScore[] {
  const half = Math.floor(limit / 2)
  const up = condition.top_up.slice(0, half)
  const down = condition.top_down.slice(0, half)
  return [...up, ...down]
}

export function conditionCount(bundle: Pick<ResultsBundle, 'manifest' | 'index'>): number {
  return bundle.index.n_conditions ?? bundle.manifest.n_conditions ?? 0
}

/** Site-wide validation summary — every number comes from the loaded metrics/failures. */
export interface ValidationSummary {
  nMetrics: number
  pearsonMin: number | null
  pearsonMedian: number | null
  pearsonMax: number | null
  overlapZeroCount: number
  flaggedCount: number
  /** Notebook rule: bottom ~10% via scored[:max(5, len//10)]. */
  bottomShareLabel: string
}

function medianOf(sorted: number[]): number | null {
  if (sorted.length === 0) return null
  const mid = Math.floor(sorted.length / 2)
  if (sorted.length % 2 === 1) return sorted[mid]!
  return (sorted[mid - 1]! + sorted[mid]!) / 2
}

export function summarizeValidation(
  metrics: ValidationMetric[],
  failures: FailureCase[] = [],
): ValidationSummary {
  const pearsons = metrics
    .map((m) => m.pearson_delta)
    .filter((v): v is number => typeof v === 'number')
    .sort((a, b) => a - b)
  const overlapZeroCount = metrics.filter(
    (m) => typeof m.top_gene_overlap === 'number' && m.top_gene_overlap === 0,
  ).length
  const n = metrics.length
  const expectedBottom = n > 0 ? Math.max(5, Math.floor(n / 10)) : 0
  const flaggedCount = failures.length
  const bottomShareLabel =
    n > 0
      ? `lowest ${flaggedCount} of ${n} (bottom ~10%; notebook rule scored[:max(5, len//10)] → ${expectedBottom})`
      : 'no scored conditions yet'

  return {
    nMetrics: n,
    pearsonMin: pearsons.length ? pearsons[0]! : null,
    pearsonMedian: medianOf(pearsons),
    pearsonMax: pearsons.length ? pearsons[pearsons.length - 1]! : null,
    overlapZeroCount,
    flaggedCount,
    bottomShareLabel,
  }
}

/** Turn raw export notes into readable copy (never invents scores). */
export function plainLanguageNote(note: string | undefined | null): string | undefined {
  if (!note) return undefined
  return note
    .replaceAll(
      'pseudobulk_differential_expression',
      'averaged single-cell measurements (pseudobulk differential expression)',
    )
    .replaceAll('honest failure case', 'lowest-scoring case in this export')
}

export function formatPearson(value: number | null | undefined, digits = 4): string {
  return typeof value === 'number' ? value.toFixed(digits) : '—'
}

/** Heatmap / compare cell identity — always include dose so keys stay unique. */
export function conditionKey(
  cellLine: string,
  drug: string,
  doseUm: number | string | undefined,
): string {
  return `${cellLine}__${drug}__${doseUm ?? 'na'}`
}

export function filterMetricsByDose(
  metrics: ValidationMetric[],
  doseUm: number,
): ValidationMetric[] {
  return metrics.filter((m) => m.dose_um === doseUm)
}
