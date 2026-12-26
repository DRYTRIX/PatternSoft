// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { importSeamlyPattern, readSeamlyMeasurements, readSeamlyPatternInfo, SeamlyImportError } from '../patternImport'
import { fileStem, resolveNextTo, seamlyDocument } from '../openSeamly'
import type { PathPoint } from '../../../types/visual'

const pattern = (body: string, pieces: string, extra = '') => `<?xml version="1.0" encoding="UTF-8"?>
<pattern>
  <version>0.6.0</version>
  <unit>cm</unit>
  <measurements>../measurements/me.smis</measurements>
  ${extra}
  <draftBlock name="Block 1">
    <calculation>${body}</calculation>
    <modeling/>
    <pieces>${pieces}</pieces>
  </draftBlock>
</pattern>`

const piece = (name: string, nodes: string, attrs = '') =>
  `<piece id="900" name="${name}" seamAllowance="true" width="1" version="2" ${attrs}><data quantity="2" onFold="false"/><nodes>${nodes}</nodes></piece>`
const node = (id: number, type = 'NodePoint', reverse = 0) => `<node idObject="${id}" type="${type}" reverse="${reverse}"/>`

const near = (p: { x: number; y: number }, x: number, y: number) => {
  expect(p.x).toBeCloseTo(x, 3)
  expect(p.y).toBeCloseTo(y, 3)
}
const xy = (pts: PathPoint[]) => pts.map((p) => [Math.round(p.x * 1000) / 1000, Math.round(p.y * 1000) / 1000])

// A rectangle drafted from two measurements: width waist_circ/4, length height/2.
const RECT = pattern(
  `<point id="1" name="A" type="single" x="0" y="0"/>
   <point id="2" name="B" type="endLine" basePoint="1" length="waist_circ/4" angle="0"/>
   <point id="3" name="C" type="endLine" basePoint="2" length="#len" angle="270"/>
   <point id="4" name="D" type="intersectXY" firstPoint="1" secondPoint="3"/>`,
  piece('Panel', node(1) + node(2) + node(3) + node(4)),
  `<variables><variable name="#len" formula="height/2"/></variables>`,
)

describe('readSeamlyMeasurements', () => {
  it('reads an individual file and works out formulas in any order', () => {
    const m = readSeamlyMeasurements(`<smis><version>0.3.3</version><unit>cm</unit><body-measurements>
      <m name="hip_circ" value="waist_circ + 20"/>
      <m name="waist_circ" value="80"/>
      <m name="@ease" value="2,5"/>
    </body-measurements></smis>`)
    expect(m.unit).toBe('cm')
    expect(m.multisize).toBe(false)
    expect(m.values.get('hip_circ')).toBe(100)
    expect(m.values.get('@ease')).toBe(2.5)
  })

  it('takes the base size of a multisize file', () => {
    const m = readSeamlyMeasurements(`<vst><unit>mm</unit><size base="50"/><height base="176"/><body-measurements>
      <m name="waist_circ" base="800" size_increase="20" height_increase="0"/>
    </body-measurements></vst>`)
    expect(m.multisize).toBe(true)
    expect(m.unit).toBe('mm')
    expect(m.values.get('waist_circ')).toBe(800)
    expect(m.values.get('size')).toBe(50)
  })

  it('refuses other files', () => {
    expect(() => readSeamlyMeasurements('<pattern/>')).toThrow(SeamlyImportError)
    expect(() => readSeamlyMeasurements('not xml <')).toThrow(SeamlyImportError)
  })
})

describe('readSeamlyPatternInfo', () => {
  it('names the unit, the measurement file and the measurements the formulas use', () => {
    const info = readSeamlyPatternInfo(RECT)
    expect(info.unit).toBe('cm')
    expect(info.measurementsPath).toBe('../measurements/me.smis')
    expect(info.measurementNames).toEqual(['height', 'waist_circ'])
  })

  it('refuses files that are not patterns', () => {
    expect(() => readSeamlyPatternInfo('<smis/>')).toThrow(SeamlyImportError)
  })
})

describe('importSeamlyPattern', () => {
  const me = { unit: 'cm' as const, multisize: false, values: new Map([['waist_circ', 80], ['height', 120]]) }

  it('drafts the pieces with the measurements, in mm', () => {
    const r = importSeamlyPattern(RECT, me)
    expect(r.skippedPieces).toEqual([])
    expect(r.pieces).toHaveLength(1)
    const p = r.pieces[0]
    expect(p.name).toBe('Panel')
    // 270° points down the page.
    expect(xy(p.points)).toEqual([[0, 0], [200, 0], [200, 600], [0, 600]])
    expect(p.closed).toBe(true)
    expect(p.cutCount).toBe(2)
    expect(p.seamAllowance?.defaultMm).toBe(10)
    expect(p.grainLine).toBeTruthy()
  })

  it('converts measurements from their own unit', () => {
    const mm = { unit: 'mm' as const, multisize: false, values: new Map([['waist_circ', 800], ['height', 1200]]) }
    expect(xy(importSeamlyPattern(RECT, mm).pieces[0].points)[2]).toEqual([200, 600])
  })

  it('leaves out pieces it cannot draft and names the missing measurements', () => {
    const r = importSeamlyPattern(RECT, null)
    expect(r.pieces).toEqual([])
    expect(r.skippedPieces.map((s) => s.name)).toEqual(['Panel'])
    expect(r.missingMeasurements).toEqual(['height', 'waist_circ'])
  })

  it('reports tools it does not know', () => {
    const r = importSeamlyPattern(
      pattern(`<point id="1" name="A" type="single" x="0" y="0"/><point id="2" name="B" type="mystery" basePoint="1"/>`, piece('P', node(1) + node(2))),
      null,
    )
    expect(r.unsupportedTools).toEqual(['point:mystery'])
    expect(r.skippedPieces[0].name).toBe('P')
  })

  it('places points along, normal to and between lines', () => {
    const r = importSeamlyPattern(
      pattern(
        `<point id="1" name="A" type="single" x="0" y="0"/>
         <point id="2" name="B" type="single" x="10" y="0"/>
         <point id="3" name="C" type="alongLine" firstPoint="1" secondPoint="2" length="CurrentLength/2"/>
         <point id="4" name="D" type="normal" firstPoint="1" secondPoint="2" length="Line_A_C" angle="0"/>
         <point id="5" name="E" type="lineIntersect" p1Line1="1" p2Line1="2" p1Line2="4" p2Line2="3"/>
         <point id="6" name="F" type="bisector" firstPoint="2" secondPoint="1" thirdPoint="4" length="1"/>`,
        piece('P', node(1) + node(2) + node(4)),
      ),
      null,
    )
    expect(xy(r.pieces[0].points)).toEqual([[0, 0], [100, 0], [0, -50]])
  })

  it('draws curves with their handles and cuts them where neighbouring points lie', () => {
    const r = importSeamlyPattern(
      pattern(
        `<point id="1" name="A" type="single" x="0" y="0"/>
         <point id="2" name="B" type="single" x="10" y="0"/>
         <spline id="3" type="simpleInteractive" point1="1" point4="2" angle1="90" length1="4" angle2="90" length2="4"/>
         <point id="4" name="M" type="cutSpline" spline="3" length="Spl_A_B/2"/>
         <point id="5" name="L" type="alongLine" firstPoint="1" secondPoint="4" length="Spl_A_M"/>`,
        // From M along the curve to B, then straight back to A.
        piece('Half', node(1) + node(4) + node(3, 'NodeSpline') + node(2)),
      ),
      null,
    )
    expect(r.skippedPieces).toEqual([])
    const pts = r.pieces[0].points
    expect(pts).toHaveLength(3)
    near(pts[1], 50, -30)
    near(pts[2], 100, 0)
    // The half curve from M to B keeps a curved handle at each end.
    expect(pts[1].curve?.out.x).toBeGreaterThan(50)
    expect(pts[2].curve?.in.y).toBeLessThan(0)
  })

  it('runs a reversed curve between its neighbours either way', () => {
    const body = `<point id="1" name="A" type="single" x="0" y="0"/>
      <point id="2" name="B" type="single" x="10" y="0"/>
      <spline id="3" type="cubicBezier" point1="1" point2="1" point3="2" point4="2"/>
      <point id="4" name="P" type="cutSpline" spline="3" length="2"/>
      <point id="5" name="Q" type="cutSpline" spline="3" length="8"/>
      <point id="6" name="T" type="single" x="5" y="5"/>`
    for (const reverse of [0, 1]) {
      const r = importSeamlyPattern(pattern(body, piece('P', node(5) + node(3, 'NodeSpline', reverse) + node(4) + node(6))), null)
      const x = xy(r.pieces[0].points).map((p) => p[0])
      expect(x[0]).toBeCloseTo(80, 0)
      expect(x[1]).toBeCloseTo(20, 0)
      expect(x).toHaveLength(3)
    }
  })

  it('makes arcs and picks the right crossing of two circles', () => {
    const r = importSeamlyPattern(
      pattern(
        `<point id="1" name="A" type="single" x="0" y="0"/>
         <point id="2" name="B" type="single" x="6" y="0"/>
         <point id="3" name="Up" type="pointOfIntersectionCircles" c1Center="1" c2Center="2" c1Radius="5" c2Radius="5" crossPoint="1"/>
         <point id="4" name="Down" type="pointOfIntersectionCircles" c1Center="1" c2Center="2" c1Radius="5" c2Radius="5" crossPoint="2"/>
         <arc id="5" type="simple" center="1" radius="5" angle1="0" angle2="90"/>
         <point id="6" name="R" type="cutArc" arc="5" length="Arc_A_5"/>`,
        piece('P', node(3) + node(4) + node(6)),
      ),
      null,
    )
    const [up, down, end] = r.pieces[0].points
    near(up, 30, -40)
    near(down, 30, 40)
    near(end, 0, -50)
  })

  it('takes rotated and mirrored copies from operations', () => {
    const r = importSeamlyPattern(
      pattern(
        `<point id="1" name="A" type="single" x="0" y="0"/>
         <point id="2" name="B" type="single" x="10" y="0"/>
         <point id="3" name="C" type="single" x="0" y="10"/>
         <operation id="4" type="rotation" center="1" angle="90" suffix="r">
           <source><item idObject="2"/></source><destination><item idObject="5"/></destination>
         </operation>
         <operation id="6" type="flippingByAxis" center="1" axisType="1" suffix="m">
           <source><item idObject="2"/></source><destination><item idObject="7"/></destination>
         </operation>`,
        piece('P', node(5) + node(7) + node(3)),
      ),
      null,
    )
    const [rot, flip] = r.pieces[0].points
    near(rot, 0, -100)
    near(flip, -100, 0)
  })

  it('reads old Valentina details through the modeling section', () => {
    const xml = `<pattern><unit>mm</unit><draw name="x">
      <calculation>
        <point id="1" name="A" type="single" x="0" y="0"/>
        <point id="2" name="B" type="single" x="10" y="0"/>
        <point id="3" name="C" type="single" x="10" y="10"/>
      </calculation>
      <modeling>
        <point id="11" type="modeling" idObject="1"/>
        <point id="12" type="modeling" idObject="2"/>
        <point id="13" type="modeling" idObject="3"/>
      </modeling>
      <details><detail id="20" name="Old" supplement="0" closed="1">
        <node type="NodePoint" nodeType="Contour" idObject="11"/>
        <node type="NodePoint" nodeType="Contour" idObject="12"/>
        <node type="NodePoint" nodeType="Contour" idObject="13"/>
      </detail></details>
    </draw></pattern>`
    const r = importSeamlyPattern(xml, null)
    expect(r.pieces[0].name).toBe('Old')
    expect(xy(r.pieces[0].points)).toEqual([[0, 0], [10, 0], [10, 10]])
    expect(r.pieces[0].seamAllowance).toBeUndefined()
  })
})

describe('opening a Seamly2D file', () => {
  it('finds the measurement file next to the pattern', () => {
    expect(resolveNextTo('/home/me/patterns/skirt.sm2d', '../measurements/me.smis')).toBe('/home/me/measurements/me.smis')
    expect(resolveNextTo('/home/me/skirt.sm2d', 'me.vit')).toBe('/home/me/me.vit')
    expect(resolveNextTo('C:\\Users\\me\\skirt.val', '..\\m\\me.vit')).toBe('C:\\Users\\m\\me.vit')
    expect(resolveNextTo('/home/me/skirt.sm2d', '/abs/me.smis')).toBe('/abs/me.smis')
  })

  it('names the document after the file', () => {
    expect(fileStem('/home/me/Pencil skirt.sm2d')).toBe('Pencil skirt')
    const me = { unit: 'cm' as const, multisize: false, values: new Map([['waist_circ', 80], ['height', 120]]) }
    const { record, result } = seamlyDocument(RECT, 'C:\\x\\Skirt.val', me, 'id1', '2026-01-01T00:00:00.000Z')
    expect(record.name).toBe('Skirt')
    expect(record.type).toBe('visual')
    expect((record.visual as { pieces: unknown[] }).pieces).toHaveLength(1)
    expect(result.pieces).toHaveLength(1)
  })
})
