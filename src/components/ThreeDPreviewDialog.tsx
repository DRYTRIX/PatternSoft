import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import type { PatternPiece } from '../types/visual'
import type { BodyMeasurements } from '../services/blocks/bodyMeasurements'
import { buildBodyMesh, buildBodyModel, dressGarment, garmentObj, type CutShape, type Mesh3 } from '../services/garment3d'
import { isTauri, writeProjectFile } from '../services/repository'
import { markUsed } from '../services/census'
import { safeFileStem } from '../utils/fileName'
import { t } from '../i18n'

const FABRICS: { name: string; color: string }[] = [
  { name: t('Teal'), color: '#2f8f86' },
  { name: t('Navy'), color: '#2c3e66' },
  { name: t('Rust'), color: '#b5582f' },
  { name: t('Mustard'), color: '#d1a23a' },
  { name: t('Rose'), color: '#d48a96' },
  { name: t('Sage'), color: '#8fa889' },
  { name: t('Denim'), color: '#4a6d93' },
  { name: t('Black'), color: '#2a2a2a' },
  { name: t('Linen'), color: '#e6dcc8' },
]

const VIEWS: { name: string; angle: number }[] = [
  { name: t('Front'), angle: 0 },
  { name: t('Side'), angle: Math.PI / 2 },
  { name: t('Back'), angle: Math.PI },
]

function toGeometry(m: Mesh3): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(m.positions, 3))
  if (m.colors) g.setAttribute('color', new THREE.BufferAttribute(m.colors, 3))
  g.setIndex(new THREE.BufferAttribute(m.indices, 1))
  if (m.normals) g.setAttribute('normal', new THREE.BufferAttribute(m.normals, 3))
  else g.computeVertexNormals()
  return g
}

/** Clip a material to the neckline and armholes (and darken the cut edge a little). */
function applyCut(mat: THREE.Material, cut: CutShape, shade: boolean) {
  const neck = cut.neck
  const arm = cut.armhole
  const uNeck = new THREE.Vector4(neck?.baseY ?? 0, neck?.halfW ?? 0, neck?.front ?? 0, neck?.back ?? 0)
  const uArm = new THREE.Vector4(arm?.bottomY ?? 0, arm?.topY ?? 0, arm?.innerX ?? 0, arm?.outerX ?? 0)
  const uArm2 = new THREE.Vector2(arm?.zc ?? 0, arm?.rz ?? 1)
  const keep = `
    float keep = 1e5;
    if (uNeck.y > 0.0) {
      float depth = mix(uNeck.w, uNeck.z, smoothstep(-25.0, 25.0, vWorldP.z));
      float ax = abs(vWorldP.x);
      float s = pow(max(0.0, 1.0 - (ax * ax) / (uNeck.y * uNeck.y)), 0.75);
      keep = min(keep, max(uNeck.x - depth * s - vWorldP.y, ax - uNeck.y));
      // Nothing of the bodice rises above the neckline's highest point (at the shoulder seams).
      keep = min(keep, uNeck.x + 1.0 - vWorldP.y);
    }
    if (uArm.x > 0.0) {
      // Front view: the armhole curve; side view: an oval. Cut what is outside the curve and
      // inside the oval (above the shoulder point the oval opens up: shoulders past the seam go).
      float u = clamp((vWorldP.y - uArm.x) / (uArm.y - uArm.x), 0.0, 1.0);
      float xe = uArm.z + (uArm.w - uArm.z) * sqrt(u * (2.0 - u));
      float ry = (uArm.y - uArm.x) * 0.5;
      float yc = uArm.x + ry;
      float dz = (vWorldP.z - uArm2.x) / uArm2.y;
      float dy = vWorldP.y > yc ? 0.0 : (vWorldP.y - yc) / ry;
      float oval = (sqrt(dz * dz + dy * dy) - 1.0) * min(uArm2.y, ry);
      keep = min(keep, max(oval, xe - abs(vWorldP.x)));
    }
    if (keep < 0.0) discard;
  `
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uNeck = { value: uNeck }
    sh.uniforms.uArm = { value: uArm }
    sh.uniforms.uArm2 = { value: uArm2 }
    sh.vertexShader = sh.vertexShader
      .replace('void main() {', 'varying vec3 vWorldP;\nvoid main() {')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vWorldP = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform vec4 uNeck;\nuniform vec4 uArm;\nuniform vec2 uArm2;\nvarying vec3 vWorldP;\nvoid main() {\n' + keep)
    if (shade) sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= mix(0.72, 1.0, smoothstep(0.0, 3.0, keep));')
  }
  mat.customProgramCacheKey = () => `cut-${uNeck.toArray().join(',')}-${uArm.toArray().join(',')}-${uArm2.toArray().join(',')}-${shade}`
}

/**
 * The garment on a dress form made to the pattern's measurements: turn it round to see how the
 * pieces go together, how full a skirt falls, how long the sleeves are.
 */
export function ThreeDPreviewDialog({
  open,
  onClose,
  title,
  pieces,
  measurements,
  sizeName,
}: {
  open: boolean
  onClose: () => void
  title: string
  pieces: PatternPiece[]
  /** The body the pattern was drafted for (the size shown); standard EU 40 when unknown. */
  measurements: BodyMeasurements
  sizeName: string
}) {
  const mountRef = useRef<HTMLDivElement | null>(null)
  const dialogRef = useRef<HTMLDivElement | null>(null)
  const previousActiveRef = useRef<HTMLElement | null>(null)
  const viewRef = useRef<(angle?: number) => void>(() => {})
  const [framing, setFraming] = useState<'close' | 'whole'>('close')
  const framingRef = useRef(framing)
  const [error, setError] = useState<string | null>(null)
  const [fabric, setFabric] = useState(FABRICS[0].color)
  const [showBody, setShowBody] = useState(true)

  const dressed = useMemo(() => {
    try {
      return dressGarment(pieces, measurements)
    } catch (e) {
      console.error(e)
      return null
    }
  }, [pieces, measurements])
  const garment = dressed?.garment ?? null
  const armSpread = dressed?.armSpreadDeg ?? 15
  // The mannequin takes a moment to build: once per body (and pose), not on every change to
  // the pieces.
  const bodyModel = useMemo(() => buildBodyModel(measurements, { armSpreadDeg: armSpread }), [measurements, armSpread])
  const bodyMesh = useMemo(() => {
    try {
      return buildBodyMesh(bodyModel)
    } catch {
      return null
    }
  }, [bodyModel])
  const recognised = (garment?.used.length ?? 0) > 0

  const exportObj = useCallback(async () => {
    if (!garment) return
    setError(null)
    try {
      const content = garmentObj(garment)
      const filename = `${safeFileStem(title)}.3d-preview.obj`
      if (isTauri()) {
        const { save } = await import('@tauri-apps/plugin-dialog')
        const path = await save({ filters: [{ name: 'OBJ', extensions: ['obj'] }], defaultPath: filename })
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
      setError(e instanceof Error ? e.message : t('Could not export the OBJ file'))
    }
  }, [garment, title])

  useEffect(() => {
    if (!open) return
    previousActiveRef.current = document.activeElement as HTMLElement | null
    markUsed('features', 'preview_3d')
  }, [open])

  // Latest onClose in a ref, so the key listener is registered once per open.
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onCloseRef.current()
      }
    }
    window.addEventListener('keydown', onKey)
    dialogRef.current?.focus()
    const previous = previousActiveRef.current
    return () => {
      window.removeEventListener('keydown', onKey)
      previous?.focus?.()
    }
  }, [open])

  const fabricRef = useRef(fabric)
  const showBodyRef = useRef(showBody)
  const clothMatsRef = useRef<THREE.MeshPhysicalMaterial[]>([])
  const redrawRef = useRef<(shadows?: boolean) => void>(() => {})
  const bodyGroupRef = useRef<THREE.Group | null>(null)
  useEffect(() => {
    if (!open || !garment) return
    const mount = mountRef.current
    if (!mount) return
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
    } catch {
      setError(t('3D needs WebGL, which is not available here.'))
      return
    }
    const w = Math.max(1, mount.clientWidth)
    const h = Math.max(1, mount.clientHeight)
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
    renderer.setSize(w, h)
    renderer.setClearColor(0x000000, 0)
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 0.95
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.VSMShadowMap
    mount.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const pmrem = new THREE.PMREMGenerator(renderer)
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environment = envTex
    scene.environmentIntensity = 0.32
    const camera = new THREE.PerspectiveCamera(28, w / h, 50, 30000)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.minDistance = 500
    controls.maxDistance = 9000
    controls.maxPolarAngle = Math.PI * 0.53

    const key = new THREE.DirectionalLight(0xfff4e6, 2.1)
    key.position.set(1300, 2800, 2100)
    key.castShadow = true
    key.shadow.mapSize.set(2048, 2048)
    key.shadow.camera.left = -1600
    key.shadow.camera.right = 1600
    key.shadow.camera.top = 2200
    key.shadow.camera.bottom = -900
    key.shadow.camera.near = 500
    key.shadow.camera.far = 7000
    key.shadow.bias = -0.0004
    key.shadow.normalBias = 2.5
    key.shadow.radius = 6
    key.shadow.blurSamples = 16
    scene.add(key)
    const fill = new THREE.DirectionalLight(0xe6eeff, 0.6)
    fill.position.set(-2200, 1200, 1200)
    scene.add(fill)
    const rim = new THREE.DirectionalLight(0xffffff, 0.9)
    rim.position.set(-600, 2200, -2600)
    scene.add(rim)

    const floorGeom = new THREE.CircleGeometry(1400, 96)
    const floorMat = new THREE.ShadowMaterial({ opacity: 0.22 })
    const floor = new THREE.Mesh(floorGeom, floorMat)
    floor.rotation.x = -Math.PI / 2
    floor.receiveShadow = true
    scene.add(floor)

    const disposables: { dispose: () => void }[] = [floorGeom, floorMat, envTex, pmrem]
    const bodyGroup = new THREE.Group()
    if (bodyMesh) {
      const g = toGeometry(bodyMesh)
      const mat = new THREE.MeshPhysicalMaterial({ color: 0xeae5dc, roughness: 0.48, clearcoat: 0.3, clearcoatRoughness: 0.35 })
      disposables.push(g, mat)
      const mesh = new THREE.Mesh(g, mat)
      mesh.castShadow = true
      mesh.receiveShadow = true
      bodyGroup.add(mesh)
    }
    bodyGroup.visible = showBodyRef.current
    bodyGroupRef.current = bodyGroup
    scene.add(bodyGroup)

    const colour = new THREE.Color(fabricRef.current)
    const mats: THREE.MeshPhysicalMaterial[] = []
    const clothMat = (cut: boolean) => {
      const mat = new THREE.MeshPhysicalMaterial({
        color: colour,
        roughness: 0.86,
        metalness: 0,
        specularIntensity: 0.3,
        sheen: 0.45,
        sheenRoughness: 0.6,
        sheenColor: colour.clone().lerp(new THREE.Color(0xffffff), 0.2),
        vertexColors: true,
        side: THREE.FrontSide,
      })
      if (cut) applyCut(mat, garment.cut, true)
      mats.push(mat)
      disposables.push(mat)
      return mat
    }
    const plain = clothMat(false)
    for (const part of garment.cloth) {
      const g = toGeometry(part.mesh)
      disposables.push(g)
      const mesh = new THREE.Mesh(g, part.cut ? clothMat(true) : plain)
      mesh.castShadow = true
      mesh.receiveShadow = true
      if (part.cut) {
        const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
        applyCut(depth, garment.cut, false)
        mesh.customDepthMaterial = depth
        disposables.push(depth)
      }
      scene.add(mesh)
    }
    clothMatsRef.current = mats
    if (garment.buttons.length) {
      const g = new THREE.CylinderGeometry(1, 1, 1, 24)
      const mat = new THREE.MeshPhysicalMaterial({ color: 0xf2efe8, roughness: 0.3, clearcoat: 0.8 })
      disposables.push(g, mat)
      for (const b of garment.buttons) {
        const mesh = new THREE.Mesh(g, mat)
        mesh.scale.set(b.r, 2.4, b.r)
        mesh.position.set(b.p.x, b.p.y, b.p.z)
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(b.n.x, b.n.y, b.n.z))
        mesh.castShadow = true
        scene.add(mesh)
      }
    }

    // Close-up: the garment fills the view. Whole figure: head to toe.
    let angle = 0.42
    const setView = (a: number = angle) => {
      angle = a
      const close = framingRef.current === 'close'
      const top = close ? garment.span.top : garment.heightMm
      const bottom = close ? garment.span.bottom : 0
      const half = Math.max(250, (top - bottom) / 2) * (close ? 1.18 : 1.08)
      const aspect = Math.max(0.5, camera.aspect)
      const dist = half / Math.tan((camera.fov * Math.PI) / 360) / Math.min(1, aspect)
      const cy = (top + bottom) / 2
      controls.target.set(0, cy, 0)
      camera.position.set(Math.sin(a) * dist, cy + dist * 0.1, Math.cos(a) * dist)
      controls.update()
    }
    setView()
    viewRef.current = setView

    // Draw only when something changed (turning, zooming, a new colour): a still scene costs
    // nothing. The shadows are worked out once; the scene itself does not move.
    renderer.shadowMap.autoUpdate = false
    renderer.shadowMap.needsUpdate = true
    let dirty = true
    let anim = 0
    controls.addEventListener('change', () => {
      dirty = true
    })
    redrawRef.current = (shadows = false) => {
      if (shadows) renderer.shadowMap.needsUpdate = true
      dirty = true
    }
    const render = () => {
      controls.update()
      if (dirty) {
        dirty = false
        renderer.render(scene, camera)
      }
      anim = requestAnimationFrame(render)
    }
    anim = requestAnimationFrame(render)
    const ro = new ResizeObserver(() => {
      const cw = mount.clientWidth
      const ch = mount.clientHeight
      if (cw <= 0 || ch <= 0) return
      camera.aspect = cw / ch
      camera.updateProjectionMatrix()
      renderer.setSize(cw, ch)
      dirty = true
    })
    ro.observe(mount)
    return () => {
      cancelAnimationFrame(anim)
      ro.disconnect()
      controls.dispose()
      for (const d of disposables) d.dispose()
      renderer.dispose()
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement)
      clothMatsRef.current = []
      bodyGroupRef.current = null
      redrawRef.current = () => {}
    }
  }, [open, garment, bodyMesh])

  useEffect(() => {
    framingRef.current = framing
    viewRef.current()
  }, [framing])

  // Fabric colour and the mannequin change without rebuilding the scene.
  useEffect(() => {
    fabricRef.current = fabric
    const c = new THREE.Color(fabric)
    for (const m of clothMatsRef.current) {
      m.color.copy(c)
      m.sheenColor.copy(c.clone().lerp(new THREE.Color(0xffffff), 0.2))
    }
    redrawRef.current()
  }, [fabric])
  useEffect(() => {
    showBodyRef.current = showBody
    if (bodyGroupRef.current) bodyGroupRef.current.visible = showBody
    redrawRef.current(true)
  }, [showBody])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={t('3D preview')}>
      <div className="absolute inset-0 bg-black/50" onClick={() => onClose()} aria-hidden />
      <div ref={dialogRef} tabIndex={-1} className="relative w-[min(1100px,95vw)] h-[min(780px,92vh)] panel-chrome overflow-hidden flex flex-col">
        <div className="flex items-center justify-between gap-3 p-3 border-b" style={{ borderColor: 'var(--color-border-subtle)' }}>
          <div className="min-w-0">
            <div className="text-panel-title truncate">{t('3D preview')}</div>
            <div className="text-xs truncate" style={{ color: 'var(--color-text-muted)' }}>
              {t('{0} · on a dress form for {1}', title, sizeName)}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" className="btn-secondary px-3 py-1.5 text-small" disabled={!recognised} onClick={() => void exportObj()}>
              {t('Export OBJ')}
            </button>
            <button type="button" className="btn-secondary px-3 py-1.5 text-small" onClick={() => onClose()} aria-label={t('Close 3D preview')}>
              {t('Close')}
            </button>
          </div>
        </div>
        <div className="flex-1 min-h-0 grid" style={{ gridTemplateColumns: 'minmax(0,1fr) 230px' }}>
          <div className="relative min-h-0">
            <div ref={mountRef} className="absolute inset-0" data-testid="three-mount" />
            {!recognised && (
              <div
                className="absolute inset-x-0 top-4 mx-auto text-small text-center"
                style={{ maxWidth: 420, padding: 12, background: 'var(--color-surface)', borderRadius: 'var(--input-radius)', boxShadow: 'var(--shadow-md)' }}
              >
                {t('These pieces aren’t recognised as a garment yet. Garments drafted from measurements show on the dress form; for your own pieces, name their edges (Side seam, Waist, Hem, Armhole…) by clicking an edge.')}
              </div>
            )}
          </div>
          <aside className="flex flex-col p-3 border-l overflow-auto" style={{ gap: 'var(--space-4)', borderColor: 'var(--color-border-subtle)' }}>
            <section>
              <h3 className="section-label" style={{ marginBottom: 6 }}>
                {t('Turn to')}
              </h3>
              <div className="flex flex-wrap" style={{ gap: 6 }}>
                {VIEWS.map((v) => (
                  <button key={v.name} type="button" className="toggle-chip" onClick={() => viewRef.current(v.angle)}>
                    {v.name}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap" style={{ gap: 6, marginTop: 8 }} role="group" aria-label={t('Framing')}>
                {(
                  [
                    ['close', 'Close-up'],
                    ['whole', t('Whole figure')],
                  ] as const
                ).map(([id, label]) => (
                  <button key={id} type="button" aria-pressed={framing === id} className="toggle-chip" onClick={() => setFraming(id)}>
                    {label}
                  </button>
                ))}
              </div>
              <p className="text-xs" style={{ color: 'var(--color-text-muted)', marginTop: 6 }}>
                {t('Drag to turn, scroll to zoom, right-drag to move.')}
              </p>
            </section>
            <section>
              <h3 className="section-label" style={{ marginBottom: 6 }}>
                {t('Fabric')}
              </h3>
              <div className="flex flex-wrap" style={{ gap: 6 }} role="radiogroup" aria-label={t('Fabric colour')}>
                {FABRICS.map((f) => (
                  <button
                    key={f.color}
                    type="button"
                    role="radio"
                    aria-checked={fabric === f.color}
                    aria-label={f.name}
                    title={f.name}
                    onClick={() => setFabric(f.color)}
                    style={{
                      width: 26,
                      height: 26,
                      borderRadius: 999,
                      background: f.color,
                      border: fabric === f.color ? '2px solid var(--color-text)' : '1px solid var(--color-border)',
                    }}
                  />
                ))}
              </div>
            </section>
            <label className="flex items-center text-small cursor-pointer" style={{ gap: 'var(--space-2)' }}>
              <input type="checkbox" className="checkbox-ds" checked={showBody} onChange={(e) => setShowBody(e.target.checked)} />
              {t('Show the dress form')}
            </label>
            {garment && garment.used.length > 0 && (
              <section className="text-xs" style={{ color: 'var(--color-text-muted)', lineHeight: 1.5 }}>
                <h3 className="section-label" style={{ marginBottom: 4 }}>
                  {t('Shown')}
                </h3>
                {[...new Set(garment.used)].join(', ')}
                {garment.skipped.length > 0 && (
                  <>
                    <h3 className="section-label" style={{ margin: '8px 0 4px' }}>
                      {t('Not shown')}
                    </h3>
                    {[...new Set(garment.skipped)].join(', ')}
                  </>
                )}
                <p style={{ marginTop: 8 }}>{t('A quick look, not a fitting: the garment is wrapped round the form from the pattern’s widths. Extra width falls in folds.')}</p>
              </section>
            )}
            {error && (
              <p className="text-small" role="alert" style={{ color: 'var(--color-error)' }}>
                {error}
              </p>
            )}
          </aside>
        </div>
      </div>
    </div>
  )
}
