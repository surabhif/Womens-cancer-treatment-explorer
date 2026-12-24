import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  applyOrbitDrag,
  applyOrbitZoom,
  axisLabels,
  buildColorBuffer,
  doseTrajectorySegments,
  explorerHref,
  loadEmbedding3D,
  mvpFromOrbit,
  normalizePoints,
  orbitForPreset,
  pickPoint,
  projectToScreen,
  rgbCss,
  type CameraPreset,
  type ColorBy,
  type Embedding3D,
  type EmbeddingPoint,
  type OrbitState,
  DEFAULT_ORBIT,
} from '../lib/embedding3d'
import { formatPearson } from '../lib/results'

type Props = {
  /** Optional preloaded data (tests / Storybook). When omitted, loads public JSON. */
  data?: Embedding3D
}

const VERT_SRC = `
attribute vec3 aPosition;
attribute vec3 aColor;
uniform mat4 uMVP;
uniform float uPointSize;
varying vec3 vColor;
void main() {
  vColor = aColor;
  gl_Position = uMVP * vec4(aPosition, 1.0);
  gl_PointSize = uPointSize;
}
`

const FRAG_SRC = `
precision mediump float;
varying vec3 vColor;
void main() {
  vec2 c = gl_PointCoord - vec2(0.5);
  float d = dot(c, c);
  if (d > 0.25) discard;
  float alpha = smoothstep(0.25, 0.08, d);
  gl_FragColor = vec4(vColor, alpha);
}
`

const LINE_VERT = `
attribute vec3 aPosition;
uniform mat4 uMVP;
void main() {
  gl_Position = uMVP * vec4(aPosition, 1.0);
}
`

const LINE_FRAG = `
precision mediump float;
uniform vec4 uColor;
void main() {
  gl_FragColor = uColor;
}
`

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, src)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader)
    return null
  }
  return shader
}

function makeProgram(
  gl: WebGLRenderingContext,
  vertSrc: string,
  fragSrc: string,
): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertSrc)
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc)
  if (!vs || !fs) return null
  const prog = gl.createProgram()
  if (!prog) return null
  gl.attachShader(prog, vs)
  gl.attachShader(prog, fs)
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog)
    return null
  }
  return prog
}

type GLResources = {
  gl: WebGLRenderingContext
  pointProg: WebGLProgram
  lineProg: WebGLProgram
  posBuf: WebGLBuffer
  colorBuf: WebGLBuffer
  lineBuf: WebGLBuffer
  aPos: number
  aColor: number
  uMVP: WebGLUniformLocation
  uPointSize: WebGLUniformLocation
  lineAPos: number
  lineUMVP: WebGLUniformLocation
  lineUColor: WebGLUniformLocation
}

function initGL(canvas: HTMLCanvasElement): GLResources | null {
  const gl = canvas.getContext('webgl', {
    antialias: true,
    alpha: true,
    premultipliedAlpha: false,
  })
  if (!gl) return null

  const pointProg = makeProgram(gl, VERT_SRC, FRAG_SRC)
  const lineProg = makeProgram(gl, LINE_VERT, LINE_FRAG)
  if (!pointProg || !lineProg) return null

  const posBuf = gl.createBuffer()
  const colorBuf = gl.createBuffer()
  const lineBuf = gl.createBuffer()
  if (!posBuf || !colorBuf || !lineBuf) return null

  const aPos = gl.getAttribLocation(pointProg, 'aPosition')
  const aColor = gl.getAttribLocation(pointProg, 'aColor')
  const uMVP = gl.getUniformLocation(pointProg, 'uMVP')
  const uPointSize = gl.getUniformLocation(pointProg, 'uPointSize')
  const lineAPos = gl.getAttribLocation(lineProg, 'aPosition')
  const lineUMVP = gl.getUniformLocation(lineProg, 'uMVP')
  const lineUColor = gl.getUniformLocation(lineProg, 'uColor')
  if (aPos < 0 || aColor < 0 || !uMVP || !uPointSize || lineAPos < 0 || !lineUMVP || !lineUColor) {
    return null
  }

  gl.enable(gl.BLEND)
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
  gl.enable(gl.DEPTH_TEST)
  gl.depthFunc(gl.LEQUAL)

  return {
    gl,
    pointProg,
    lineProg,
    posBuf,
    colorBuf,
    lineBuf,
    aPos,
    aColor,
    uMVP,
    uPointSize,
    lineAPos,
    lineUMVP,
    lineUColor,
  }
}

function drawScene(args: {
  mode: 'webgl' | 'canvas2d'
  glRes: GLResources | null
  ctx2d: CanvasRenderingContext2D | null
  canvas: HTMLCanvasElement
  positions: Float32Array
  colors: Float32Array
  lineVerts: Float32Array
  showTrajectories: boolean
  nPoints: number
  orbit: OrbitState
  hoverIndex: number | null
  selectedIndex: number | null
  ink: string
  muted: string
  labels: { pc1: string; pc2: string; pc3: string }
}) {
  const {
    mode,
    glRes,
    ctx2d,
    canvas,
    positions,
    colors,
    lineVerts,
    showTrajectories,
    nPoints,
    orbit,
    hoverIndex,
    selectedIndex,
    ink,
    muted,
    labels,
  } = args

  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const cssW = canvas.clientWidth || 640
  const cssH = canvas.clientHeight || 420
  const width = Math.max(1, Math.round(cssW * dpr))
  const height = Math.max(1, Math.round(cssH * dpr))
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }

  const aspect = width / height
  const { mvp } = mvpFromOrbit(orbit, aspect)

  if (mode === 'webgl' && glRes) {
    const { gl } = glRes
    gl.viewport(0, 0, width, height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)

    if (showTrajectories && lineVerts.length >= 6) {
      gl.useProgram(glRes.lineProg)
      gl.bindBuffer(gl.ARRAY_BUFFER, glRes.lineBuf)
      gl.bufferData(gl.ARRAY_BUFFER, lineVerts, gl.DYNAMIC_DRAW)
      gl.enableVertexAttribArray(glRes.lineAPos)
      gl.vertexAttribPointer(glRes.lineAPos, 3, gl.FLOAT, false, 0, 0)
      gl.uniformMatrix4fv(glRes.lineUMVP, false, mvp)
      gl.uniform4f(glRes.lineUColor, 0.45, 0.45, 0.5, 0.35)
      gl.drawArrays(gl.LINES, 0, lineVerts.length / 3)
    }

    gl.useProgram(glRes.pointProg)
    gl.bindBuffer(gl.ARRAY_BUFFER, glRes.posBuf)
    gl.bufferData(gl.ARRAY_BUFFER, positions, gl.DYNAMIC_DRAW)
    gl.enableVertexAttribArray(glRes.aPos)
    gl.vertexAttribPointer(glRes.aPos, 3, gl.FLOAT, false, 0, 0)

    gl.bindBuffer(gl.ARRAY_BUFFER, glRes.colorBuf)
    gl.bufferData(gl.ARRAY_BUFFER, colors, gl.DYNAMIC_DRAW)
    gl.enableVertexAttribArray(glRes.aColor)
    gl.vertexAttribPointer(glRes.aColor, 3, gl.FLOAT, false, 0, 0)

    gl.uniformMatrix4fv(glRes.uMVP, false, mvp)
    gl.uniform1f(glRes.uPointSize, 9 * dpr)
    gl.drawArrays(gl.POINTS, 0, nPoints)

    // Highlight selected / hover with a second larger pass (tint toward white)
    const highlight = selectedIndex ?? hoverIndex
    if (highlight != null && highlight >= 0 && highlight < nPoints) {
      const hx = positions[highlight * 3]!
      const hy = positions[highlight * 3 + 1]!
      const hz = positions[highlight * 3 + 2]!
      const hr = colors[highlight * 3]!
      const hg = colors[highlight * 3 + 1]!
      const hb = colors[highlight * 3 + 2]!
      const hiPos = new Float32Array([hx, hy, hz])
      const hiCol = new Float32Array([
        Math.min(1, hr + 0.35),
        Math.min(1, hg + 0.35),
        Math.min(1, hb + 0.35),
      ])
      gl.bindBuffer(gl.ARRAY_BUFFER, glRes.posBuf)
      gl.bufferData(gl.ARRAY_BUFFER, hiPos, gl.DYNAMIC_DRAW)
      gl.vertexAttribPointer(glRes.aPos, 3, gl.FLOAT, false, 0, 0)
      gl.bindBuffer(gl.ARRAY_BUFFER, glRes.colorBuf)
      gl.bufferData(gl.ARRAY_BUFFER, hiCol, gl.DYNAMIC_DRAW)
      gl.vertexAttribPointer(glRes.aColor, 3, gl.FLOAT, false, 0, 0)
      gl.uniform1f(glRes.uPointSize, 16 * dpr)
      gl.drawArrays(gl.POINTS, 0, 1)
    }
  } else if (ctx2d) {
    const ctx = ctx2d
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, width, height)

    if (showTrajectories && lineVerts.length >= 6) {
      ctx.strokeStyle = 'rgba(120,120,130,0.4)'
      ctx.lineWidth = 1 * dpr
      ctx.beginPath()
      for (let i = 0; i < lineVerts.length; i += 6) {
        const a = projectToScreen(
          lineVerts[i]!,
          lineVerts[i + 1]!,
          lineVerts[i + 2]!,
          mvp,
          width,
          height,
        )
        const b = projectToScreen(
          lineVerts[i + 3]!,
          lineVerts[i + 4]!,
          lineVerts[i + 5]!,
          mvp,
          width,
          height,
        )
        if (a.clipW <= 0 || b.clipW <= 0) continue
        ctx.moveTo(a.sx, a.sy)
        ctx.lineTo(b.sx, b.sy)
      }
      ctx.stroke()
    }

    const order = Array.from({ length: nPoints }, (_, i) => i)
    order.sort((i, j) => {
      const zi = projectToScreen(
        positions[i * 3]!,
        positions[i * 3 + 1]!,
        positions[i * 3 + 2]!,
        mvp,
        width,
        height,
      ).depth
      const zj = projectToScreen(
        positions[j * 3]!,
        positions[j * 3 + 1]!,
        positions[j * 3 + 2]!,
        mvp,
        width,
        height,
      ).depth
      return zi - zj
    })

    for (const i of order) {
      const proj = projectToScreen(
        positions[i * 3]!,
        positions[i * 3 + 1]!,
        positions[i * 3 + 2]!,
        mvp,
        width,
        height,
      )
      if (proj.clipW <= 0) continue
      const r = colors[i * 3]!
      const g = colors[i * 3 + 1]!
      const b = colors[i * 3 + 2]!
      const isHi = i === selectedIndex || i === hoverIndex
      const radius = (isHi ? 7 : 4.5) * dpr
      ctx.beginPath()
      ctx.fillStyle = `rgb(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)})`
      ctx.arc(proj.sx, proj.sy, radius, 0, Math.PI * 2)
      ctx.fill()
      if (isHi) {
        ctx.strokeStyle = ink
        ctx.lineWidth = 1.5 * dpr
        ctx.stroke()
      }
    }
  }

  // Axis labels overlaid via CSS; also stamp small labels on 2D for a11y context
  void muted
  void labels
  void ink
}

/** Native WebGL (Canvas2D fallback) 3D PCA scatter — zero chart deps. */
export default function Embedding3DScatter({ data: dataProp }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const glResRef = useRef<GLResources | null>(null)
  const ctx2dRef = useRef<CanvasRenderingContext2D | null>(null)
  const modeRef = useRef<'webgl' | 'canvas2d'>('canvas2d')
  const orbitRef = useRef<OrbitState>({ ...DEFAULT_ORBIT, target: [0, 0, 0] })
  const positionsRef = useRef<Float32Array>(new Float32Array())
  const colorsRef = useRef<Float32Array>(new Float32Array())
  const linesRef = useRef<Float32Array>(new Float32Array())
  const pointsRef = useRef<EmbeddingPoint[]>([])
  const showTrajRef = useRef(false)
  const hoverRef = useRef<number | null>(null)
  const selectedRef = useRef<number | null>(null)
  const labelsRef = useRef({ pc1: 'PC1', pc2: 'PC2', pc3: 'PC3' })
  const rafRef = useRef(0)
  const draggingRef = useRef(false)
  const movedRef = useRef(false)
  const lastPtrRef = useRef<{ x: number; y: number; id: number } | null>(null)
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map())
  const pinchDistRef = useRef<number | null>(null)

  const [data, setData] = useState<Embedding3D | null>(dataProp ?? null)
  const [error, setError] = useState<string | null>(null)
  const [colorBy, setColorBy] = useState<ColorBy>('cell_line')
  const [showTrajectories, setShowTrajectories] = useState(false)
  const [hoverIndex, setHoverIndex] = useState<number | null>(null)
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null)
  const [tooltip, setTooltip] = useState<{ x: number; y: number; point: EmbeddingPoint } | null>(
    null,
  )
  const [legend, setLegend] = useState<{ label: string; rgb: readonly [number, number, number] }[]>(
    [],
  )
  const [renderer, setRenderer] = useState<'webgl' | 'canvas2d'>('canvas2d')

  // Load embedding when not provided
  useEffect(() => {
    if (dataProp) {
      setData(dataProp)
      return
    }
    let cancelled = false
    loadEmbedding3D()
      .then((emb) => {
        if (!cancelled) setData(emb)
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err))
      })
    return () => {
      cancelled = true
    }
  }, [dataProp])

  // Prepare geometry when data / color mode changes
  useEffect(() => {
    if (!data) return
    const { positions } = normalizePoints(data.points)
    positionsRef.current = positions
    pointsRef.current = data.points
    linesRef.current = doseTrajectorySegments(data.points, positions)
    const built = buildColorBuffer(data.points, colorBy)
    colorsRef.current = built.colors
    setLegend(built.legend)
    labelsRef.current = axisLabels(data.variance_explained)
  }, [data, colorBy])

  useEffect(() => {
    showTrajRef.current = showTrajectories
  }, [showTrajectories])

  useEffect(() => {
    hoverRef.current = hoverIndex
  }, [hoverIndex])

  useEffect(() => {
    selectedRef.current = selectedIndex
  }, [selectedIndex])

  // Init renderer + animation loop
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !data) return

    const glRes = initGL(canvas)
    if (glRes) {
      glResRef.current = glRes
      modeRef.current = 'webgl'
      setRenderer('webgl')
      ctx2dRef.current = null
    } else {
      glResRef.current = null
      modeRef.current = 'canvas2d'
      setRenderer('canvas2d')
      ctx2dRef.current = canvas.getContext('2d')
    }

    const styles = getComputedStyle(document.documentElement)
    const ink = styles.getPropertyValue('--ink').trim() || '#1a1a1a'
    const muted = styles.getPropertyValue('--muted').trim() || '#666'

    let alive = true
    const tick = () => {
      if (!alive) return
      drawScene({
        mode: modeRef.current,
        glRes: glResRef.current,
        ctx2d: ctx2dRef.current,
        canvas,
        positions: positionsRef.current,
        colors: colorsRef.current,
        lineVerts: linesRef.current,
        showTrajectories: showTrajRef.current,
        nPoints: pointsRef.current.length,
        orbit: orbitRef.current,
        hoverIndex: hoverRef.current,
        selectedIndex: selectedRef.current,
        ink,
        muted,
        labels: labelsRef.current,
      })
      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)

    return () => {
      alive = false
      cancelAnimationFrame(rafRef.current)
    }
  }, [data])

  const localPoint = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current
    if (!canvas) return { x: 0, y: 0, cssW: 1, cssH: 1 }
    const rect = canvas.getBoundingClientRect()
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
      cssW: rect.width,
      cssH: rect.height,
    }
  }

  const updateHover = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current
    if (!canvas || !data) return
    const { x, y, cssW, cssH } = localPoint(clientX, clientY)
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const { mvp } = mvpFromOrbit(orbitRef.current, cssW / Math.max(cssH, 1))
    const idx = pickPoint(
      pointsRef.current,
      positionsRef.current,
      mvp,
      cssW * dpr,
      cssH * dpr,
      x * dpr,
      y * dpr,
    )
    setHoverIndex(idx)
    if (idx != null) {
      const point = pointsRef.current[idx]!
      setTooltip({ x, y, point })
    } else if (!draggingRef.current) {
      setTooltip(null)
    }
  }

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = e.currentTarget
    canvas.setPointerCapture(e.pointerId)
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointersRef.current.size === 1) {
      draggingRef.current = true
      movedRef.current = false
      lastPtrRef.current = { x: e.clientX, y: e.clientY, id: e.pointerId }
    } else if (pointersRef.current.size === 2) {
      const pts = [...pointersRef.current.values()]
      pinchDistRef.current = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y)
      draggingRef.current = false
    }
  }

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    }

    if (pointersRef.current.size === 2 && pinchDistRef.current != null) {
      const pts = [...pointersRef.current.values()]
      const dist = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y)
      if (dist > 0 && pinchDistRef.current > 0) {
        const factor = pinchDistRef.current / dist
        orbitRef.current = applyOrbitZoom(orbitRef.current, factor)
        pinchDistRef.current = dist
      }
      return
    }

    if (draggingRef.current && lastPtrRef.current && lastPtrRef.current.id === e.pointerId) {
      const dx = e.clientX - lastPtrRef.current.x
      const dy = e.clientY - lastPtrRef.current.y
      if (Math.abs(dx) + Math.abs(dy) > 2) movedRef.current = true
      lastPtrRef.current = { x: e.clientX, y: e.clientY, id: e.pointerId }
      orbitRef.current = applyOrbitDrag(orbitRef.current, dx * 0.008, -dy * 0.008)
      return
    }

    if (!draggingRef.current) updateHover(e.clientX, e.clientY)
  }

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointersRef.current.delete(e.pointerId)
    if (pointersRef.current.size < 2) pinchDistRef.current = null
    if (pointersRef.current.size === 0) {
      const moved = movedRef.current
      draggingRef.current = false
      lastPtrRef.current = null
      if (!moved) {
        // Tap / click pick (ignore after a drag/orbit)
        const { x, y, cssW, cssH } = localPoint(e.clientX, e.clientY)
        const dpr = Math.min(window.devicePixelRatio || 1, 2)
        const { mvp } = mvpFromOrbit(orbitRef.current, cssW / Math.max(cssH, 1))
        const idx = pickPoint(
          pointsRef.current,
          positionsRef.current,
          mvp,
          cssW * dpr,
          cssH * dpr,
          x * dpr,
          y * dpr,
          e.pointerType === 'touch' ? 22 : 14,
        )
        if (idx != null) {
          setSelectedIndex(idx)
          setHoverIndex(idx)
          setTooltip({ x, y, point: pointsRef.current[idx]! })
        }
      }
      movedRef.current = false
    }
  }

  const onWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault()
    const factor = e.deltaY > 0 ? 1.08 : 1 / 1.08
    orbitRef.current = applyOrbitZoom(orbitRef.current, factor)
  }

  const setPreset = (preset: CameraPreset) => {
    orbitRef.current = orbitForPreset(preset)
  }

  const selected =
    selectedIndex != null && data ? data.points[selectedIndex] ?? null : null
  const labels = data ? axisLabels(data.variance_explained) : { pc1: 'PC1', pc2: 'PC2', pc3: 'PC3' }

  if (error) {
    return <p className="error-text">Could not load 3D embedding: {error}</p>
  }

  if (!data) {
    return <p className="muted">Loading 3D PCA embedding…</p>
  }

  return (
    <div className="embedding-3d" ref={wrapRef}>
      <div className="embedding-3d-controls controls-row">
        <div className="embedding-3d-presets" role="group" aria-label="Camera presets">
          {(
            [
              ['isometric', 'Isometric'],
              ['pc12', 'PC1–PC2'],
              ['pc13', 'PC1–PC3'],
              ['pc23', 'PC2–PC3'],
              ['reset', 'Reset'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className="btn secondary embedding-preset-btn"
              onClick={() => setPreset(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <label>
          Color by
          <select
            value={colorBy}
            onChange={(e) => setColorBy(e.target.value as ColorBy)}
            aria-label="Color points by"
          >
            <option value="cell_line">Cell line</option>
            <option value="drug">Drug</option>
            <option value="dose">Dose</option>
            <option value="pearson_delta">Pearson Δ</option>
          </select>
        </label>
        <label className="embedding-traj-toggle">
          <input
            type="checkbox"
            checked={showTrajectories}
            onChange={(e) => setShowTrajectories(e.target.checked)}
          />
          Dose trajectories (0.05 → 0.5 → 5 µM)
        </label>
      </div>

      <div className="embedding-3d-stage">
        <canvas
          ref={canvasRef}
          className="embedding-3d-canvas"
          role="img"
          aria-label={`3D PCA scatter of ${data.n_conditions} predicted conditions. Axes: ${labels.pc1}, ${labels.pc2}, ${labels.pc3}.`}
          style={{ touchAction: 'none' }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onPointerLeave={() => {
            if (!draggingRef.current) {
              setHoverIndex(null)
              setTooltip(null)
            }
          }}
          onWheel={onWheel}
        />
        <div className="embedding-3d-axis-labels" aria-hidden="true">
          <span className="axis-pc1">{labels.pc1}</span>
          <span className="axis-pc2">{labels.pc2}</span>
          <span className="axis-pc3">{labels.pc3}</span>
        </div>
        {tooltip ? (
          <div
            className="embedding-3d-tooltip"
            style={{ left: tooltip.x + 12, top: tooltip.y + 12 }}
            role="status"
          >
            <strong>
              {tooltip.point.cell_line} · {tooltip.point.drug} · {tooltip.point.dose_um} µM
            </strong>
            <span>Pearson Δ {formatPearson(tooltip.point.pearson_delta)}</span>
          </div>
        ) : null}
      </div>

      <div className="embedding-3d-meta">
        <p className="muted tiny">
          Drag to rotate · scroll / pinch to zoom · renderer: {renderer}
          {' · '}
          {data.n_conditions} conditions · {data.n_common_genes.toLocaleString()} common genes
        </p>
        {legend.length > 0 ? (
          <ul className="embedding-3d-legend">
            {legend.map((item) => (
              <li key={item.label}>
                <span
                  className="embedding-swatch"
                  style={{ background: rgbCss(item.rgb) }}
                  aria-hidden="true"
                />
                {item.label}
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      {selected ? (
        <div className="embedding-3d-selected panel" role="region" aria-label="Selected condition">
          <h3 className="section-title">
            {selected.cell_line} · {selected.drug} · {selected.dose_um}{' '}
            <span className="unit-micro">µM</span>
          </h3>
          <dl className="meta-list condition-meta">
            <div>
              <dt>Pearson Δ</dt>
              <dd>
                <code>{formatPearson(selected.pearson_delta)}</code>
              </dd>
            </div>
            <div>
              <dt>Top-gene overlap</dt>
              <dd>
                <code>{selected.top_gene_overlap.toFixed(3)}</code>
              </dd>
            </div>
          </dl>
          <Link className="btn" to={explorerHref(selected)}>
            Open in Explorer
          </Link>
        </div>
      ) : (
        <p className="muted tiny">Click or tap a point to pin details and open it in Explorer.</p>
      )}
    </div>
  )
}
