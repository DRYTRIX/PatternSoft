import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import earcut from 'earcut'
import type { PatternPiece, Seam } from '../types/visual'
import { isTauri, writeProjectFile } from '../services/repository'
import { markUsed } from '../services/census'

type V3 = { x: number; y: number; z: number }

type PieceSim = {
  id: string
  name: string
  n: number
  indices: number[]
  restEdges: Array<{ i: number; j: number; rest: number }>
  pos: Float32Array // xyz packed
  pos0: Float32Array
}

type SeamConstraint = { a: { pieceIdx: number; v0: number; v1: number }; b: { pieceIdx: number; v0: number; v1: number } }

function safeFilename(name: string): string {
  const base = (name || 'pattern').trim() || 'pattern'
  return base.replace(/[<>:"/\\\\|?*\\u0000-\\u001F]/g, '_').slice(0, 80) || 'pattern'
}

function idx3(i: number) {
  return i * 3
}

function dist3(a: Float32Array, ai: number, b: Float32Array, bi: number): number {
  const ax = a[ai]
  const ay = a[ai + 1]
  const az = a[ai + 2]
  const bx = b[bi]
  const by = b[bi + 1]
  const bz = b[bi + 2]
  const dx = bx - ax
  const dy = by - ay
  const dz = bz - az
  return Math.hypot(dx, dy, dz)
}

function addObjFromPieces(pieces: PieceSim[]): string {
  let out = '# PatternSoft OBJ (3D preview)\n'
  let offset = 1
  for (const p of pieces) {
    out += `o ${p.name || p.id}\n`
    for (let i = 0; i < p.n; i++) {
      const k = idx3(i)
      const x = p.pos[k + 0]
      const y = p.pos[k + 1]
      const z = p.pos[k + 2]
      out += `v ${x.toFixed(6)} ${y.toFixed(6)} ${z.toFixed(6)}\n`
    }
    for (let t = 0; t < p.indices.length; t += 3) {
      const a = p.indices[t + 0] + offset
      const b = p.indices[t + 1] + offset
      const c = p.indices[t + 2] + offset
      out += `f ${a} ${b} ${c}\n`
    }
    offset += p.n
  }
  return out
}

function pieceToSim(piece: PatternPiece, zOffset: number): PieceSim | null {
  const pts = piece.points ?? []
  if (pts.length < 3) return null
  const n = pts.length
  const coords: number[] = []
  for (const p of pts) {
    // Pieces lie flat (y up); pattern y runs toward the camera so they read the right way up.
    coords.push(p.x, p.y)
  }
  const triangulated = earcut(coords)
  if (!triangulated?.length) return null

  const pos = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    pos[i * 3 + 0] = coords[i * 2 + 0]
    pos[i * 3 + 1] = 0
    pos[i * 3 + 2] = coords[i * 2 + 1] + zOffset
  }
  const pos0 = new Float32Array(pos)

  const restEdges: PieceSim['restEdges'] = []
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    const ai = idx3(i)
    const bj = idx3(j)
    restEdges.push({ i, j, rest: dist3(pos, ai, pos, bj) })
  }

  return {
    id: piece.id,
    name: piece.name,
    n,
    indices: triangulated as number[],
    restEdges,
    pos,
    pos0,
  }
}

function buildSeamConstraints(pieces: PieceSim[], sourcePieces: PatternPiece[], seams: Seam[]): SeamConstraint[] {
  const idxById = new Map(pieces.map((p, idx) => [p.id, idx]))
  const sourceById = new Map(sourcePieces.map((p) => [p.id, p]))
  const out: SeamConstraint[] = []
  for (const s of seams) {
    const aIdx = idxById.get(s.a.pieceId)
    const bIdx = idxById.get(s.b.pieceId)
    if (aIdx == null || bIdx == null) continue
    const aSrc = sourceById.get(s.a.pieceId)
    const bSrc = sourceById.get(s.b.pieceId)
    if (!aSrc || !bSrc) continue
    const an = aSrc.points.length
    const bn = bSrc.points.length
    if (an < 2 || bn < 2) continue
    const a0 = ((s.a.segmentIndex % an) + an) % an
    const a1 = (a0 + 1) % an
    const b0raw = ((s.b.segmentIndex % bn) + bn) % bn
    const b1raw = (b0raw + 1) % bn
    const b0 = s.reversed ? b1raw : b0raw
    const b1 = s.reversed ? b0raw : b1raw
    out.push({ a: { pieceIdx: aIdx, v0: a0, v1: a1 }, b: { pieceIdx: bIdx, v0: b0, v1: b1 } })
  }
  return out
}

function relaxOnce(pieces: PieceSim[], seamConstraints: SeamConstraint[], iterations: number) {
  // Naive position-based dynamics: keep edge lengths, pull seam endpoints together, add a bit of gravity on the Z axis.
  const gravity = -0.35
  const edgeStiffness = 0.8
  const seamStiffness = 1.0

  // Pin the first vertex of the first piece (if any).
  const pin = pieces[0] && pieces[0].n > 0 ? { pieceIdx: 0, v: 0 } : null

  for (let it = 0; it < iterations; it++) {
    for (let pi = 0; pi < pieces.length; pi++) {
      const p = pieces[pi]
      for (let i = 0; i < p.n; i++) {
        if (pin && pin.pieceIdx === pi && pin.v === i) continue
        const k = idx3(i)
        p.pos[k + 1] += gravity // y axis is "up" here
      }
    }

    for (const s of seamConstraints) {
      const pa = pieces[s.a.pieceIdx]
      const pb = pieces[s.b.pieceIdx]
      const a0 = idx3(s.a.v0)
      const a1 = idx3(s.a.v1)
      const b0 = idx3(s.b.v0)
      const b1 = idx3(s.b.v1)

      const avg0 = {
        x: (pa.pos[a0 + 0] + pb.pos[b0 + 0]) / 2,
        y: (pa.pos[a0 + 1] + pb.pos[b0 + 1]) / 2,
        z: (pa.pos[a0 + 2] + pb.pos[b0 + 2]) / 2,
      }
      const avg1 = {
        x: (pa.pos[a1 + 0] + pb.pos[b1 + 0]) / 2,
        y: (pa.pos[a1 + 1] + pb.pos[b1 + 1]) / 2,
        z: (pa.pos[a1 + 2] + pb.pos[b1 + 2]) / 2,
      }

      const apply = (p: PieceSim, vi: number, t: V3) => {
        const k = idx3(vi)
        p.pos[k + 0] = THREE.MathUtils.lerp(p.pos[k + 0], t.x, seamStiffness)
        p.pos[k + 1] = THREE.MathUtils.lerp(p.pos[k + 1], t.y, seamStiffness)
        p.pos[k + 2] = THREE.MathUtils.lerp(p.pos[k + 2], t.z, seamStiffness)
      }
      apply(pa, s.a.v0, avg0)
      apply(pb, s.b.v0, avg0)
      apply(pa, s.a.v1, avg1)
      apply(pb, s.b.v1, avg1)
    }

    for (let pi = 0; pi < pieces.length; pi++) {
      const p = pieces[pi]
      for (const e of p.restEdges) {
        const ai = idx3(e.i)
        const bj = idx3(e.j)
        const ax = p.pos[ai + 0]
        const ay = p.pos[ai + 1]
        const az = p.pos[ai + 2]
        const bx = p.pos[bj + 0]
        const by = p.pos[bj + 1]
        const bz = p.pos[bj + 2]
        const dx = bx - ax
        const dy = by - ay
        const dz = bz - az
        const d = Math.hypot(dx, dy, dz)
        if (d <= 1e-6) continue
        const diff = (d - e.rest) / d
        const cx = dx * 0.5 * edgeStiffness * diff
        const cy = dy * 0.5 * edgeStiffness * diff
        const cz = dz * 0.5 * edgeStiffness * diff

        const pinA = pin && pin.pieceIdx === pi && pin.v === e.i
        const pinB = pin && pin.pieceIdx === pi && pin.v === e.j
        if (!pinA) {
          p.pos[ai + 0] += cx
          p.pos[ai + 1] += cy
          p.pos[ai + 2] += cz
        }
        if (!pinB) {
          p.pos[bj + 0] -= cx
          p.pos[bj + 1] -= cy
          p.pos[bj + 2] -= cz
        }
      }
    }
  }
}

export function ThreeDPreviewDialog({
  open,
  onClose,
  title,
  pieces,
  seams,
}: {
  open: boolean
  onClose: () => void
  title: string
  pieces: PatternPiece[]
  seams: Seam[]
}) {
  const mountRef = useRef<HTMLDivElement | null>(null)
  const dialogRef = useRef<HTMLDivElement | null>(null)
  const previousActiveRef = useRef<HTMLElement | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const simPieces = useMemo(() => {
    const usable = pieces.filter((p) => (p.points?.length ?? 0) >= 3)
    const sims = usable
      .map((p, idx) => pieceToSim(p, idx * 40))
      .filter((x): x is PieceSim => Boolean(x))
    const seamConstraints = buildSeamConstraints(sims, usable, seams ?? [])
    return { usable, sims, seamConstraints }
  }, [pieces, seams])

  const resetSim = useCallback(() => {
    for (const p of simPieces.sims) {
      p.pos.set(p.pos0)
    }
  }, [simPieces.sims])

  const exportObj = useCallback(async () => {
    setError(null)
    try {
      const content = addObjFromPieces(simPieces.sims)
      const filename = `${safeFilename(title)}.3d-preview.obj`
      if (isTauri()) {
        const { save } = await import('@tauri-apps/plugin-dialog')
        const path = await save({
          filters: [{ name: 'OBJ', extensions: ['obj'] }],
          defaultPath: filename,
        })
        if (!path) return
        await writeProjectFile(String(path), content)
      } else {
        const blob = new Blob([content], { type: 'text/plain' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = filename
        a.click()
        URL.revokeObjectURL(url)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to export OBJ')
    }
  }, [simPieces.sims, title])

  const runRelax = useCallback(() => {
    setError(null)
    setBusy(true)
    try {
      relaxOnce(simPieces.sims, simPieces.seamConstraints, 180)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Relax failed')
    } finally {
      setBusy(false)
    }
  }, [simPieces.seamConstraints, simPieces.sims])

  useEffect(() => {
    if (!open) return
    previousActiveRef.current = document.activeElement as HTMLElement | null
    markUsed('features', 'preview_3d')
  }, [open])

  // Latest onClose in a ref, so the key listener is registered once per open (re-registering
  // on every render dropped Escape presses — see DialogShell).
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current()
        previousActiveRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    const raf = requestAnimationFrame(() => {
      const firstFocusable = dialogRef.current?.querySelector<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      )
      firstFocusable?.focus()
    })
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('keydown', onKeyDown)
      previousActiveRef.current?.focus()
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    resetSim()
  }, [open, resetSim])

  useEffect(() => {
    if (!open) return
    const mount = mountRef.current
    if (!mount) return

    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#0b1020')

    const camera = new THREE.PerspectiveCamera(45, 1, 1, 50000)
    camera.position.set(0, 800, 900)

    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(mount.clientWidth, mount.clientHeight)
    mount.appendChild(renderer.domElement)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.target.set(0, 0, 0)
    controls.update()

    const hemi = new THREE.HemisphereLight(0xffffff, 0x223344, 0.9)
    scene.add(hemi)
    const dir = new THREE.DirectionalLight(0xffffff, 0.8)
    dir.position.set(400, 800, 300)
    scene.add(dir)

    const grid = new THREE.GridHelper(2000, 20, 0x335, 0x223)
    ;(grid.material as THREE.Material).transparent = true
    ;(grid.material as THREE.Material).opacity = 0.35
    scene.add(grid)

    const meshes: Array<{ geom: THREE.BufferGeometry; posAttr: THREE.BufferAttribute; mesh: THREE.Mesh }> = []
    // three.js needs resolved color strings, not CSS var() — read the shared --chart-* tokens
    // once so this palette stays in sync with VisualView's grade-size overlay instead of a
    // second hardcoded array.
    const rootStyles = getComputedStyle(document.documentElement)
    const palette = ['--chart-1', '--chart-2', '--chart-3', '--chart-4', '--chart-5'].map(
      (name) => rootStyles.getPropertyValue(name).trim() || '#38bdf8'
    )
    for (let i = 0; i < simPieces.sims.length; i++) {
      const sim = simPieces.sims[i]
      const geom = new THREE.BufferGeometry()
      const posAttr = new THREE.BufferAttribute(sim.pos, 3)
      geom.setAttribute('position', posAttr)
      geom.setIndex(sim.indices)
      geom.computeVertexNormals()
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(palette[i % palette.length]),
        metalness: 0.05,
        roughness: 0.75,
        side: THREE.DoubleSide,
      })
      const mesh = new THREE.Mesh(geom, mat)
      scene.add(mesh)
      meshes.push({ geom, posAttr, mesh })
    }

    // Frame the pieces: look at their middle from far enough away to see them all.
    const box = new THREE.Box3()
    for (const m of meshes) {
      m.geom.computeBoundingBox()
      if (m.geom.boundingBox) box.union(m.geom.boundingBox)
    }
    if (!box.isEmpty()) {
      const centre = box.getCenter(new THREE.Vector3())
      const size = box.getSize(new THREE.Vector3())
      const radius = Math.max(size.x, size.y, size.z, 100) * 0.6
      const dist = radius / Math.tan((camera.fov * Math.PI) / 360) + radius * 0.3
      controls.target.copy(centre)
      camera.position.set(centre.x, centre.y + dist * 0.65, centre.z + dist * 0.8)
      camera.near = Math.max(1, dist / 100)
      camera.far = dist * 20
      camera.updateProjectionMatrix()
      grid.position.set(centre.x, box.min.y - 1, centre.z)
      controls.update()
    }

    let anim = 0
    const render = () => {
      controls.update()
      for (const m of meshes) {
        m.posAttr.needsUpdate = true
        m.geom.computeVertexNormals()
      }
      renderer.render(scene, camera)
      anim = requestAnimationFrame(render)
    }
    anim = requestAnimationFrame(render)

    const ro = new ResizeObserver(() => {
      const w = mount.clientWidth
      const h = mount.clientHeight
      if (w <= 0 || h <= 0) return
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
    })
    ro.observe(mount)

    return () => {
      cancelAnimationFrame(anim)
      ro.disconnect()
      controls.dispose()
      renderer.dispose()
      mount.removeChild(renderer.domElement)
      for (const m of meshes) {
        scene.remove(m.mesh)
        m.geom.dispose()
        const mat = m.mesh.material
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose())
        else mat.dispose()
      }
    }
  }, [open, resetSim, simPieces.sims])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/50" onClick={() => onClose()} aria-hidden />
      <div ref={dialogRef} className="relative w-[min(1100px,95vw)] h-[min(760px,90vh)] panel-chrome overflow-hidden">
        <div className="flex items-center justify-between gap-3 p-3 border-b" style={{ borderColor: 'var(--color-border-subtle)' }}>
          <div className="min-w-0">
            <div className="text-panel-title truncate">3D preview (experimental)</div>
            <div className="text-xs truncate" style={{ color: 'var(--color-text-muted)' }}>
              {title} • pieces: {simPieces.sims.length} • seams: {simPieces.seamConstraints.length}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" className="btn-secondary px-3 py-1.5 text-small" disabled={busy} onClick={() => { resetSim() }}>
              Reset
            </button>
            <button type="button" className="btn-primary px-3 py-1.5 text-small" disabled={busy || simPieces.sims.length === 0} onClick={() => runRelax()}>
              {busy ? 'Relaxing…' : 'Relax'}
            </button>
            <button type="button" className="btn-secondary px-3 py-1.5 text-small" disabled={simPieces.sims.length === 0} onClick={() => void exportObj()}>
              Export OBJ
            </button>
            <button type="button" className="btn-secondary px-3 py-1.5 text-small" onClick={() => onClose()} aria-label="Close 3D preview">
              Close
            </button>
          </div>
        </div>

        {error && (
          <div className="px-3 py-2 text-small" style={{ background: 'var(--color-warning)', color: 'var(--color-ink)' }}>
            {error}
          </div>
        )}

        <div ref={mountRef} className="w-full h-full" />
      </div>
    </div>
  )
}

