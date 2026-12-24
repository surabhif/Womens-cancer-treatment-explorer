/** Types, loader, and pure 3D orbit/projection helpers for the PCA scatter. */

import { RESULTS_BASE } from './constants'

export const EMBEDDING_SCHEMA_VERSION = '1.0.0'

export type Vec3 = readonly [number, number, number]

export interface EmbeddingPoint {
  cell_line: string
  drug: string
  dose_um: number
  pearson_delta: number
  top_gene_overlap: number
  xyz: Vec3
}

export interface VarianceExplained {
  pc1: number
  pc2: number
  pc3: number
  total: number
}

export interface Embedding3D {
  schema_version: string
  run_id: string
  n_conditions: number
  n_common_genes: number
  variance_explained: VarianceExplained
  points: EmbeddingPoint[]
}

export type ColorBy = 'cell_line' | 'drug' | 'dose' | 'pearson_delta'

export type CameraPreset = 'isometric' | 'pc12' | 'pc13' | 'pc23' | 'reset'

export interface OrbitState {
  yaw: number
  pitch: number
  distance: number
  target: Vec3
}

export const DEFAULT_ORBIT: OrbitState = {
  yaw: Math.PI / 4,
  pitch: Math.PI / 5.5,
  distance: 3.2,
  target: [0, 0, 0],
}

const PRESET_ORBITS: Record<CameraPreset, OrbitState> = {
  isometric: { ...DEFAULT_ORBIT },
  reset: { ...DEFAULT_ORBIT },
  pc12: { yaw: 0, pitch: Math.PI / 2 - 0.02, distance: 3.2, target: [0, 0, 0] },
  pc13: { yaw: 0, pitch: 0, distance: 3.2, target: [0, 0, 0] },
  pc23: { yaw: Math.PI / 2, pitch: 0, distance: 3.2, target: [0, 0, 0] },
}

export function orbitForPreset(preset: CameraPreset): OrbitState {
  const o = PRESET_ORBITS[preset]
  return {
    yaw: o.yaw,
    pitch: o.pitch,
    distance: o.distance,
    target: [...o.target] as Vec3,
  }
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function formatVariancePct(fraction: number, digits = 1): string {
  return `${(fraction * 100).toFixed(digits)}%`
}

export function axisLabels(ve: VarianceExplained): { pc1: string; pc2: string; pc3: string } {
  return {
    pc1: `PC1 (${formatVariancePct(ve.pc1)})`,
    pc2: `PC2 (${formatVariancePct(ve.pc2)})`,
    pc3: `PC3 (${formatVariancePct(ve.pc3)})`,
  }
}

export function isEmbedding3D(value: unknown): value is Embedding3D {
  if (!value || typeof value !== 'object') return false
  const v = value as Record<string, unknown>
  if (typeof v.schema_version !== 'string') return false
  if (typeof v.run_id !== 'string') return false
  if (typeof v.n_conditions !== 'number') return false
  if (typeof v.n_common_genes !== 'number') return false
  if (!v.variance_explained || typeof v.variance_explained !== 'object') return false
  const ve = v.variance_explained as Record<string, unknown>
  for (const key of ['pc1', 'pc2', 'pc3', 'total'] as const) {
    if (typeof ve[key] !== 'number') return false
  }
  if (!Array.isArray(v.points)) return false
  return v.points.every(isEmbeddingPoint)
}

function isEmbeddingPoint(value: unknown): value is EmbeddingPoint {
  if (!value || typeof value !== 'object') return false
  const p = value as Record<string, unknown>
  if (typeof p.cell_line !== 'string') return false
  if (typeof p.drug !== 'string') return false
  if (typeof p.dose_um !== 'number') return false
  if (typeof p.pearson_delta !== 'number') return false
  if (typeof p.top_gene_overlap !== 'number') return false
  if (!Array.isArray(p.xyz) || p.xyz.length !== 3) return false
  return p.xyz.every((n) => typeof n === 'number' && Number.isFinite(n))
}

/** Validate and normalize a parsed embedding payload. */
export function parseEmbedding3D(raw: unknown): Embedding3D {
  if (!isEmbedding3D(raw)) {
    throw new Error('Invalid embedding_3d.json schema')
  }
  if (raw.points.length !== raw.n_conditions) {
    throw new Error(
      `embedding_3d n_conditions (${raw.n_conditions}) ≠ points (${raw.points.length})`,
    )
  }
  return raw
}

export async function loadEmbedding3D(base = RESULTS_BASE): Promise<Embedding3D> {
  const url = `${base}embedding_3d.json`
  const res = await fetch(url)
  if (!res.ok) {
    throw new Error(`Failed to load embedding_3d.json: ${res.status}`)
  }
  return parseEmbedding3D(await res.json())
}

/** Fit points into roughly unit cube centered at origin for stable camera framing. */
export function normalizePoints(points: EmbeddingPoint[]): {
  positions: Float32Array
  scale: number
  center: Vec3
} {
  const n = points.length
  const positions = new Float32Array(n * 3)
  if (n === 0) {
    return { positions, scale: 1, center: [0, 0, 0] }
  }

  let minX = Infinity
  let minY = Infinity
  let minZ = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  let maxZ = -Infinity
  for (const p of points) {
    const [x, y, z] = p.xyz
    if (x < minX) minX = x
    if (y < minY) minY = y
    if (z < minZ) minZ = z
    if (x > maxX) maxX = x
    if (y > maxY) maxY = y
    if (z > maxZ) maxZ = z
  }

  const center: Vec3 = [(minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2]
  const extent = Math.max(maxX - minX, maxY - minY, maxZ - minZ, 1e-9)
  const scale = 2 / extent

  for (let i = 0; i < n; i++) {
    const [x, y, z] = points[i]!.xyz
    positions[i * 3] = (x - center[0]) * scale
    positions[i * 3 + 1] = (y - center[1]) * scale
    positions[i * 3 + 2] = (z - center[2]) * scale
  }

  return { positions, scale, center }
}

export function orbitEye(orbit: OrbitState): Vec3 {
  const cp = Math.cos(orbit.pitch)
  const sp = Math.sin(orbit.pitch)
  const cy = Math.cos(orbit.yaw)
  const sy = Math.sin(orbit.yaw)
  const [tx, ty, tz] = orbit.target
  return [
    tx + orbit.distance * cp * sy,
    ty + orbit.distance * sp,
    tz + orbit.distance * cp * cy,
  ]
}

function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}

function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / len, v[1] / len, v[2] / len]
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

/** Column-major 4×4 look-at matrix. */
export function lookAt(eye: Vec3, target: Vec3, up: Vec3 = [0, 1, 0]): Float32Array {
  const z = normalize(sub(eye, target))
  const x = normalize(cross(up, z))
  const y = cross(z, x)
  const m = new Float32Array(16)
  m[0] = x[0]
  m[1] = y[0]
  m[2] = z[0]
  m[3] = 0
  m[4] = x[1]
  m[5] = y[1]
  m[6] = z[1]
  m[7] = 0
  m[8] = x[2]
  m[9] = y[2]
  m[10] = z[2]
  m[11] = 0
  m[12] = -dot(x, eye)
  m[13] = -dot(y, eye)
  m[14] = -dot(z, eye)
  m[15] = 1
  return m
}

/** Column-major perspective projection. */
export function perspective(fovyRad: number, aspect: number, near: number, far: number): Float32Array {
  const f = 1 / Math.tan(fovyRad / 2)
  const nf = 1 / (near - far)
  const m = new Float32Array(16)
  m[0] = f / Math.max(aspect, 1e-6)
  m[5] = f
  m[10] = (far + near) * nf
  m[11] = -1
  m[14] = 2 * far * near * nf
  return m
}

/** Multiply two column-major 4×4 matrices: out = a * b. */
export function mul4(a: Float32Array, b: Float32Array): Float32Array {
  const out = new Float32Array(16)
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] =
        a[0 * 4 + r] * b[c * 4 + 0] +
        a[1 * 4 + r] * b[c * 4 + 1] +
        a[2 * 4 + r] * b[c * 4 + 2] +
        a[3 * 4 + r] * b[c * 4 + 3]
    }
  }
  return out
}

export function mvpFromOrbit(
  orbit: OrbitState,
  aspect: number,
  fovyRad = Math.PI / 4,
): { mvp: Float32Array; eye: Vec3 } {
  const eye = orbitEye(orbit)
  const view = lookAt(eye, orbit.target)
  const proj = perspective(fovyRad, aspect, 0.05, 100)
  return { mvp: mul4(proj, view), eye }
}

/** Project a model-space point to canvas pixels (origin top-left). */
export function projectToScreen(
  x: number,
  y: number,
  z: number,
  mvp: Float32Array,
  width: number,
  height: number,
): { sx: number; sy: number; depth: number; clipW: number } {
  const clipX = mvp[0]! * x + mvp[4]! * y + mvp[8]! * z + mvp[12]!
  const clipY = mvp[1]! * x + mvp[5]! * y + mvp[9]! * z + mvp[13]!
  const clipZ = mvp[2]! * x + mvp[6]! * y + mvp[10]! * z + mvp[14]!
  const clipW = mvp[3]! * x + mvp[7]! * y + mvp[11]! * z + mvp[15]!
  const invW = clipW !== 0 ? 1 / clipW : 0
  const ndcX = clipX * invW
  const ndcY = clipY * invW
  const ndcZ = clipZ * invW
  return {
    sx: (ndcX * 0.5 + 0.5) * width,
    sy: (1 - (ndcY * 0.5 + 0.5)) * height,
    depth: ndcZ,
    clipW,
  }
}

/** Apply orbit drag deltas (radians scale already applied by caller). */
export function applyOrbitDrag(orbit: OrbitState, dYaw: number, dPitch: number): OrbitState {
  return {
    ...orbit,
    yaw: orbit.yaw + dYaw,
    pitch: clamp(orbit.pitch + dPitch, -Math.PI / 2 + 0.05, Math.PI / 2 - 0.05),
  }
}

export function applyOrbitZoom(orbit: OrbitState, factor: number): OrbitState {
  return {
    ...orbit,
    distance: clamp(orbit.distance * factor, 1.2, 12),
  }
}

/** Categorical / continuous colors as opaque RGB 0–1 triples. */
const CELL_PALETTE: Vec3[] = [
  [0.482, 0.247, 0.38], // plum
  [0.145, 0.455, 0.455], // teal
  [0.72, 0.45, 0.22], // amber
  [0.28, 0.4, 0.62], // slate blue
]

const DRUG_PALETTE: Vec3[] = [
  [0.482, 0.247, 0.38],
  [0.145, 0.455, 0.455],
  [0.72, 0.45, 0.22],
  [0.28, 0.4, 0.62],
  [0.55, 0.32, 0.55],
  [0.2, 0.55, 0.35],
  [0.65, 0.35, 0.28],
  [0.35, 0.35, 0.55],
]

const DOSE_COLORS: Record<string, Vec3> = {
  '0.05': [0.55, 0.7, 0.85],
  '0.5': [0.35, 0.55, 0.75],
  '5': [0.15, 0.35, 0.6],
  '5.0': [0.15, 0.35, 0.6],
}

function indexColor(palette: Vec3[], key: string, keys: string[]): Vec3 {
  const i = Math.max(0, keys.indexOf(key))
  return palette[i % palette.length]!
}

function pearsonColor(value: number, min: number, max: number): Vec3 {
  const t = max > min ? clamp((value - min) / (max - min), 0, 1) : 0.5
  // low → muted gray-plum, high → teal
  return [0.48 * (1 - t) + 0.145 * t, 0.3 * (1 - t) + 0.455 * t, 0.38 * (1 - t) + 0.455 * t]
}

export function buildColorBuffer(
  points: EmbeddingPoint[],
  colorBy: ColorBy,
): { colors: Float32Array; legend: { label: string; rgb: Vec3 }[] } {
  const colors = new Float32Array(points.length * 3)
  const cellKeys = [...new Set(points.map((p) => p.cell_line))].sort()
  const drugKeys = [...new Set(points.map((p) => p.drug))].sort()
  const pearsons = points.map((p) => p.pearson_delta)
  const pMin = pearsons.length ? Math.min(...pearsons) : 0
  const pMax = pearsons.length ? Math.max(...pearsons) : 1

  for (let i = 0; i < points.length; i++) {
    const p = points[i]!
    let rgb: Vec3
    if (colorBy === 'cell_line') rgb = indexColor(CELL_PALETTE, p.cell_line, cellKeys)
    else if (colorBy === 'drug') rgb = indexColor(DRUG_PALETTE, p.drug, drugKeys)
    else if (colorBy === 'dose') {
      const key = String(p.dose_um)
      rgb = DOSE_COLORS[key] ?? DOSE_COLORS[String(Number(p.dose_um))] ?? [0.4, 0.4, 0.45]
    } else rgb = pearsonColor(p.pearson_delta, pMin, pMax)

    colors[i * 3] = rgb[0]
    colors[i * 3 + 1] = rgb[1]
    colors[i * 3 + 2] = rgb[2]
  }

  let legend: { label: string; rgb: Vec3 }[] = []
  if (colorBy === 'cell_line') {
    legend = cellKeys.map((k) => ({ label: k, rgb: indexColor(CELL_PALETTE, k, cellKeys) }))
  } else if (colorBy === 'drug') {
    legend = drugKeys.map((k) => ({ label: k, rgb: indexColor(DRUG_PALETTE, k, drugKeys) }))
  } else if (colorBy === 'dose') {
    legend = [
      { label: '0.05 µM', rgb: DOSE_COLORS['0.05']! },
      { label: '0.5 µM', rgb: DOSE_COLORS['0.5']! },
      { label: '5 µM', rgb: DOSE_COLORS['5']! },
    ]
  } else {
    legend = [
      { label: `low (${pMin.toFixed(3)})`, rgb: pearsonColor(pMin, pMin, pMax) },
      { label: `high (${pMax.toFixed(3)})`, rgb: pearsonColor(pMax, pMin, pMax) },
    ]
  }

  return { colors, legend }
}

/** Dose trajectory segments: for each cell×drug, connect sorted doses 0.05→0.5→5. */
export function doseTrajectorySegments(
  points: EmbeddingPoint[],
  positions: Float32Array,
): Float32Array {
  const groups = new Map<string, number[]>()
  points.forEach((p, i) => {
    const key = `${p.cell_line}__${p.drug}`
    const list = groups.get(key) ?? []
    list.push(i)
    groups.set(key, list)
  })

  const verts: number[] = []
  for (const indices of groups.values()) {
    indices.sort((a, b) => points[a]!.dose_um - points[b]!.dose_um)
    for (let k = 0; k < indices.length - 1; k++) {
      const a = indices[k]!
      const b = indices[k + 1]!
      verts.push(
        positions[a * 3]!,
        positions[a * 3 + 1]!,
        positions[a * 3 + 2]!,
        positions[b * 3]!,
        positions[b * 3 + 1]!,
        positions[b * 3 + 2]!,
      )
    }
  }
  return new Float32Array(verts)
}

/** Nearest point under cursor within hitRadiusPx (screen space). */
export function pickPoint(
  points: EmbeddingPoint[],
  positions: Float32Array,
  mvp: Float32Array,
  width: number,
  height: number,
  sx: number,
  sy: number,
  hitRadiusPx = 14,
): number | null {
  let best: number | null = null
  let bestDist = hitRadiusPx * hitRadiusPx
  for (let i = 0; i < points.length; i++) {
    const proj = projectToScreen(
      positions[i * 3]!,
      positions[i * 3 + 1]!,
      positions[i * 3 + 2]!,
      mvp,
      width,
      height,
    )
    if (proj.clipW <= 0) continue
    const dx = proj.sx - sx
    const dy = proj.sy - sy
    const d2 = dx * dx + dy * dy
    if (d2 <= bestDist) {
      bestDist = d2
      best = i
    }
  }
  return best
}

export function explorerHref(point: Pick<EmbeddingPoint, 'cell_line' | 'drug' | 'dose_um'>): string {
  const params = new URLSearchParams({
    cell_line: point.cell_line,
    drug: point.drug,
    dose_um: String(point.dose_um),
  })
  return `/explorer?${params.toString()}`
}

export function rgbCss(rgb: Vec3): string {
  const r = Math.round(rgb[0] * 255)
  const g = Math.round(rgb[1] * 255)
  const b = Math.round(rgb[2] * 255)
  return `rgb(${r}, ${g}, ${b})`
}
