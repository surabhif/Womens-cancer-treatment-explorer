import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  applyOrbitDrag,
  applyOrbitZoom,
  axisLabels,
  buildColorBuffer,
  doseTrajectorySegments,
  explorerHref,
  formatVariancePct,
  isEmbedding3D,
  mvpFromOrbit,
  normalizePoints,
  orbitEye,
  orbitForPreset,
  parseEmbedding3D,
  pickPoint,
  projectToScreen,
  type Embedding3D,
} from './embedding3d'

const fixtures = join(dirname(fileURLToPath(import.meta.url)), '../test/fixtures')
const publicResults = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../public/results/embedding_3d.json',
)

function loadFixture(): Embedding3D {
  return JSON.parse(readFileSync(join(fixtures, 'embedding_3d.json'), 'utf8')) as Embedding3D
}

describe('embedding_3d schema', () => {
  it('accepts the fixture and the committed public artifact', () => {
    const fixture = loadFixture()
    expect(isEmbedding3D(fixture)).toBe(true)
    const parsed = parseEmbedding3D(fixture)
    expect(parsed.n_conditions).toBe(parsed.points.length)
    expect(parsed.variance_explained.total).toBeCloseTo(0.183, 5)

    const publicRaw = JSON.parse(readFileSync(publicResults, 'utf8')) as unknown
    const publicEmb = parseEmbedding3D(publicRaw)
    expect(publicEmb.n_conditions).toBe(96)
    expect(publicEmb.points).toHaveLength(96)
    expect(publicEmb.n_common_genes).toBeGreaterThan(1000)
    expect(publicEmb.variance_explained.pc1).toBeGreaterThan(0)
    expect(publicEmb.variance_explained.total).toBeLessThan(1)
  })

  it('rejects malformed payloads', () => {
    expect(isEmbedding3D({})).toBe(false)
    expect(isEmbedding3D({ ...loadFixture(), points: [] })).toBe(true)
    expect(() =>
      parseEmbedding3D({ ...loadFixture(), n_conditions: 99, points: loadFixture().points }),
    ).toThrow(/n_conditions/)
  })

  it('formats axis labels from variance explained', () => {
    const labels = axisLabels(loadFixture().variance_explained)
    expect(labels.pc1).toBe('PC1 (7.5%)')
    expect(labels.pc2).toBe('PC2 (6.2%)')
    expect(labels.pc3).toBe('PC3 (4.6%)')
    expect(formatVariancePct(0.0746)).toBe('7.5%')
  })
})

describe('orbit / projection math', () => {
  it('builds a finite MVP and projects points into screen space', () => {
    const orbit = orbitForPreset('isometric')
    const eye = orbitEye(orbit)
    expect(eye.every(Number.isFinite)).toBe(true)

    const { mvp } = mvpFromOrbit(orbit, 16 / 9)
    expect(mvp).toHaveLength(16)
    expect([...mvp].every(Number.isFinite)).toBe(true)

    const projected = projectToScreen(0, 0, 0, mvp, 800, 450)
    expect(projected.sx).toBeGreaterThan(0)
    expect(projected.sx).toBeLessThan(800)
    expect(projected.sy).toBeGreaterThan(0)
    expect(projected.sy).toBeLessThan(450)
  })

  it('clamps pitch on drag and distance on zoom', () => {
    const base = orbitForPreset('reset')
    const dragged = applyOrbitDrag(base, 0.5, 10)
    expect(dragged.pitch).toBeLessThan(Math.PI / 2)
    expect(dragged.yaw).toBeGreaterThan(base.yaw)

    const zoomedIn = applyOrbitZoom(base, 0.5)
    const zoomedOut = applyOrbitZoom(base, 20)
    expect(zoomedIn.distance).toBeLessThan(base.distance)
    expect(zoomedOut.distance).toBeLessThanOrEqual(12)
  })

  it('camera presets differ for planar views', () => {
    const iso = orbitForPreset('isometric')
    const pc12 = orbitForPreset('pc12')
    const pc13 = orbitForPreset('pc13')
    const pc23 = orbitForPreset('pc23')
    expect(pc12.pitch).toBeGreaterThan(iso.pitch)
    expect(pc13.pitch).toBeCloseTo(0, 5)
    expect(pc23.yaw).toBeCloseTo(Math.PI / 2, 5)
  })
})

describe('colors, trajectories, pick, explorer link', () => {
  it('builds dose trajectories 0.05→0.5→5 for each cell×drug pair', () => {
    const data = loadFixture()
    const { positions } = normalizePoints(data.points)
    const segs = doseTrajectorySegments(data.points, positions)
    // 2 pairs × 2 segments × 2 endpoints × 3 coords = 24
    expect(segs.length).toBe(24)
  })

  it('colors by cell line and pearson without NaNs', () => {
    const data = loadFixture()
    const byCell = buildColorBuffer(data.points, 'cell_line')
    expect(byCell.colors).toHaveLength(data.points.length * 3)
    expect(byCell.legend.map((l) => l.label)).toEqual(['BT-474', 'HS-578T'])
    const byP = buildColorBuffer(data.points, 'pearson_delta')
    expect([...byP.colors].every(Number.isFinite)).toBe(true)
  })

  it('picks the nearest projected point and builds an explorer href', () => {
    const data = loadFixture()
    const { positions } = normalizePoints(data.points)
    const { mvp } = mvpFromOrbit(orbitForPreset('pc12'), 1)
    const target = projectToScreen(positions[0]!, positions[1]!, positions[2]!, mvp, 400, 400)
    const idx = pickPoint(data.points, positions, mvp, 400, 400, target.sx, target.sy, 20)
    expect(idx).toBe(0)
    expect(explorerHref(data.points[0]!)).toBe(
      '/explorer?cell_line=BT-474&drug=Fulvestrant&dose_um=0.05',
    )
  })
})
