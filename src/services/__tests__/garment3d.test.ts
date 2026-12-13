import { describe, expect, it } from 'vitest'
import { BLOCKS, DEFAULT_BODY_MEASUREMENTS } from '../blocks'
import { buildBodyMesh, buildBodyModel, buildGarment3D, ellipseCircumference, ellipseFor, roleOf, torsoGirth, widthAtY } from '../garment3d'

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
  })

  it('shows the details: hood, pockets, cuffs, collar, buttons, belt loops', () => {
    const names = (id: string) => buildGarment3D(draft(id), m, body).cloth.map((c) => c.name)
    expect(names('hoodie')).toEqual(expect.arrayContaining(['Hood', 'Kangaroo pocket', 'Cuff', 'Hem band', 'Sleeve']))
    expect(names('shirt')).toEqual(expect.arrayContaining(['Collar', 'Chest pocket', 'Cuff']))
    expect(buildGarment3D(draft('shirt'), m, body).buttons.length).toBeGreaterThan(4)
    expect(names('trousers')).toEqual(expect.arrayContaining(['Waistband', 'Belt loop', 'Left leg', 'Right leg']))
    expect(names('tee')).toContain('Neckband')
  })

  it('a sleeveless top gets armholes; a top with sleeves does not', () => {
    expect(buildGarment3D(draft('tank'), m, body).cut.armhole).not.toBeNull()
    expect(buildGarment3D(draft('tee'), m, body).cut.armhole).toBeNull()
    expect(buildGarment3D(draft('tee'), m, body).cut.neck).not.toBeNull()
  })
})
