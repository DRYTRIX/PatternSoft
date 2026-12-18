import { describe, expect, it } from 'vitest'
import { BLOCKS, DEFAULT_BODY_MEASUREMENTS } from '../blocks'
import { buildBodyMesh, buildBodyModel, buildGarment3D, ellipseCircumference, ellipseFor, roleOf, shareNormals, torsoGirth, widthAtY, type Mesh3 } from '../garment3d'

const m = DEFAULT_BODY_MEASUREMENTS
const draft = (id: string) => BLOCKS.find((b) => b.id === id)!.draft(m, {} as never)
const body = buildBodyModel(m)

const tape = (y: number) => torsoGirth(body, y)

describe('garment3d', () => {
  it('sizes ellipses to a circumference', () => {
    const { a, b } = ellipseFor(920, 0.7)
    expect(ellipseCircumference(a, b)).toBeCloseTo(920, 3)
  })

  it('makes the mannequin to the tape measurements', () => {
    expect(tape(body.waistY)).toBeGreaterThan(m.waist * 0.97)
    expect(tape(body.waistY)).toBeLessThan(m.waist * 1.04)
    expect(tape(body.bustY)).toBeGreaterThan(m.bust * 0.96)
    expect(tape(body.bustY)).toBeLessThan(m.bust * 1.05)
    expect(tape(body.hipY)).toBeGreaterThan(m.hip * 0.96)
    expect(tape(body.hipY)).toBeLessThan(m.hip * 1.05)
  })

  it('meshes the mannequin', () => {
    const t0 = performance.now()
    const mesh = buildBodyMesh(body)
    const ms = performance.now() - t0
    expect(mesh.indices.length).toBeGreaterThan(30000)
    expect(ms).toBeLessThan(8000)
  })

  it('measures across a piece', () => {
    const sq = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 50 },
      { x: 0, y: 50 },
    ]
    expect(widthAtY(sq, 25)).toBeCloseTo(100, 5)
    expect(widthAtY(sq, 25, 60)).toBeCloseTo(60, 5)
    expect(widthAtY(sq, 60)).toBe(0)
  })

  it('recognises the pieces of the library garments', () => {
    const roles = draft('dress').map((p) => roleOf(p))
    expect(roles).toEqual(expect.arrayContaining(['bodice', 'skirt', 'sleeve']))
    expect(draft('trousers').map((p) => roleOf(p))).toEqual(expect.arrayContaining(['trouser', 'waistband', 'inside', 'beltLoops']))
    expect(draft('hoodie').map((p) => roleOf(p))).toEqual(expect.arrayContaining(['top', 'hood', 'cuff', 'hemband', 'kangaroo']))
  })

  // Builds every garment in 3D: about 13 s, so it gets its own time limit.
  it('every garment in the library builds, with finite geometry', () => {
    for (const b of BLOCKS) {
      const g = buildGarment3D(b.draft(m, {} as never), m, body)
      expect(g.cloth.length, b.id).toBeGreaterThan(0)
      for (const c of g.cloth) {
        expect(c.mesh.indices.length, `${b.id} ${c.name}`).toBeGreaterThan(0)
        expect(c.mesh.positions.every((v) => Number.isFinite(v)), `${b.id} ${c.name}`).toBe(true)
      }
      expect(g.used.length, b.id).toBeGreaterThan(1)
    }
  }, 60_000)

  it('shows the details: hood, pockets, cuffs, collar, buttons, belt loops', () => {
    const names = (id: string) => buildGarment3D(draft(id), m, body).cloth.map((c) => c.name)
    expect(names('hoodie')).toEqual(expect.arrayContaining(['Hood', 'Kangaroo pocket', 'Cuff', 'Hem band', 'Sleeve']))
    expect(names('shirt')).toEqual(expect.arrayContaining(['Collar', 'Chest pocket', 'Cuff']))
    expect(buildGarment3D(draft('shirt'), m, body).buttons.length).toBeGreaterThan(4)
    expect(names('trousers')).toEqual(expect.arrayContaining(['Waistband', 'Belt loop', 'Left leg', 'Right leg']))
    expect(names('tee')).toContain('Neckband')
  })

  it('shows the new details: a raglan sleeve, patch and welt pockets; a lining stays inside', () => {
    const raglan = draft('raglan-tee')
    expect(raglan.map((p) => roleOf(p))).toEqual(expect.arrayContaining(['top', 'sleeve', 'neckband']))
    expect(buildGarment3D(raglan, m, body).cloth.map((c) => c.name)).toEqual(expect.arrayContaining(['Sleeve', 'Neckband']))
    const with_ = (id: string, extras: Record<string, boolean>) => BLOCKS.find((b) => b.id === id)!.draft(m, { seamMm: 15, hemMm: 30, extras } as never)
    expect(buildGarment3D(with_('skirt-aline', { patchPockets: true }), m, body).cloth.filter((c) => c.name === 'Patch pocket')).toHaveLength(2)
    expect(buildGarment3D(with_('trousers', { weltPockets: true }), m, body).cloth.filter((c) => c.name === 'Welt')).toHaveLength(2)
    const lined = buildGarment3D(with_('dress', { lining: true }), m, body)
    expect(lined.inside).toEqual(expect.arrayContaining(['Skirt front lining', 'Bodice back lining']))
    // A collar on a stand still shows one collar; the placket is inside the cuff.
    const shirt = buildGarment3D(with_('shirt', { collarStand: true, placket: true }), m, body)
    expect(shirt.cloth.filter((c) => c.name === 'Collar')).toHaveLength(1)
    expect(shirt.inside).toContain('Sleeve placket')
  })

  it('a sleeveless top gets armholes; a top with sleeves does not', () => {
    expect(buildGarment3D(draft('tank'), m, body).cut.armhole).not.toBeNull()
    expect(buildGarment3D(draft('tee'), m, body).cut.armhole).toBeNull()
    expect(buildGarment3D(draft('tee'), m, body).cut.neck).not.toBeNull()
  })

  /** Mean distance from the centre line of the body cloth at about height y. */
  const radiusAt = (id: string, y: number) => {
    const P = buildGarment3D(draft(id), m, body).cloth.find((c) => c.name === 'Body')!.mesh.positions
    let sum = 0
    let n = 0
    for (let i = 0; i < P.length; i += 3)
      if (Math.abs(P[i + 1] - y) < 4) {
        sum += Math.hypot(P[i], P[i + 2])
        n++
      }
    return sum / n
  }

  it('keeps the hem full where the front is cut longer than the back', () => {
    // The shift dress front runs lower than the back; its hem must not pull in to half width.
    const P = buildGarment3D(draft('dress-shift'), m, body).cloth.find((c) => c.name === 'Body')!.mesh.positions
    let hem = Infinity
    for (let i = 1; i < P.length; i += 3) hem = Math.min(hem, P[i])
    expect(radiusAt('dress-shift', hem + 30)).toBeGreaterThan(radiusAt('dress-shift', body.hipY) * 0.85)
  })

  it("a dress's skirt is as wide as the skirt, not the skirt and the bodice together", () => {
    // The bodice ends at the waist seam; its width is not carried on down into the skirt.
    expect(radiusAt('dress', body.hipY - 100)).toBeLessThan(radiusAt('skirt-straight', body.hipY - 100) * 1.15)
  })

  it('a full circle skirt hangs, rather than standing straight out', () => {
    const hem = radiusAt('skirt-circle-full', body.waistY - 450)
    expect(hem).toBeLessThan(radiusAt('skirt-circle-full', body.hipY) + 0.4 * 450 + 60)
  })

  it('the hands rest beside wide skirts, not inside them', () => {
    for (const id of ['skirt-circle-full', 'skirt-circle', 'dress-swing', 'skirt-gathered'])
      expect(buildGarment3D(draft(id), m, body).handsCovered, id).toBe(0)
  })

  it('shares normals where two parts of the cloth meet', () => {
    // Two quads meeting along x = 0, one tilted: their shared edge gets one, averaged normal.
    const quad = (tilt: number): Mesh3 => ({
      positions: new Float32Array([0, 0, 0, 0, 10, 0, 10, 0, tilt, 10, 10, tilt].map((v, i) => (tilt < 0 && i % 3 === 0 ? -v : v))),
      // (Mirrored, the second quad winds the other way round to face the same side.)
      indices: new Uint32Array(tilt < 0 ? [0, 1, 2, 1, 3, 2] : [0, 2, 1, 1, 2, 3]),
    })
    const a = quad(0)
    const b = quad(-3)
    shareNormals([a, b])
    const na = Array.from(a.normals!.slice(0, 3))
    const nb = Array.from(b.normals!.slice(0, 3))
    na.forEach((v, i) => expect(v).toBeCloseTo(nb[i], 5))
  })
})
