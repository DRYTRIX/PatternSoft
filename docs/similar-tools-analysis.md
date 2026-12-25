# Similar Tools Analysis — PatternSoft vs. Competitors

How PatternSoft compares with other sewing-pattern tools, and what is still missing. Updated for
v0.5.0 (December 2026). The first version of this document was written before most of the features
below existed; the gaps it listed that have since been closed are summarised under
"Closed since the first analysis".

---

## Reference tools

| Tool                     | Type                  | Notes                                                       |
| ------------------------ | --------------------- | ----------------------------------------------------------- |
| **Seamly2D / Valentina** | Open-source desktop   | Parametric drafting with formulas, many measurement systems |
| **FreeSewing**           | Open-source web       | Patterns as code, design options per pattern                |
| **Gerber AccuMark**      | Professional CAD      | Industry standard: grading, marker making, 3D               |
| **Lectra Modaris**       | Professional CAD      | 2D/3D sync, grading, PLM                                    |
| **CLO 3D**               | Professional 3D       | Cloth simulation and virtual fitting                        |
| **PAD System**           | Mid-range             | Drafting, grading, digitizing, tutorials                    |
| **TUKA APM**             | Professional          | Spec-driven pattern generation, grade rules                 |

---

## What PatternSoft has today

- **Drafting**: Bézier curves and true arcs, points with numeric entry, snapping, measure tool,
  dimensions on the canvas, mirror and rotate, layers, darts (width, length, tilt, pivot to another
  edge), facings, button and zip openings, notches, grainlines, typed seam allowance per edge.
- **Patterns from measurements**: a garment library (skirts, trousers, dresses, tops, shirts,
  raglan tops, sweatshirts, hoodies, leggings…) drafted from your measurements, with zips, pockets
  (in-seam, patch, welt), waistbands, linings, a shirt collar on a stand, sleeve plackets and
  other details, and "Make a shape" for circle skirts, flounces, cuffs, collars, pockets and
  more. Change the measurements of a drafted pattern later and keep your hand edits.
- **Grading**: named grade rules, per-point deltas, a grade table, standard size charts and saved
  measurement sets, and printing several sizes nested on the same pages.
- **Parametric model**: pieces as a timeline of formula-driven features, including generated shapes
  (see [parametric-model.md](parametric-model.md)).
- **3D view**: the garment on a dress form made to the size on screen, exportable as OBJ.
- **Export and print**: PDF (single size or graded, tiled A4/Letter with a page map and a fabric
  layout), SVG, PNG, EPS, DXF (including a CLO 3D variant), HPGL plotter files, OBJ and a tech-pack
  PDF. Print preview with layer, label and grain toggles.
- **Layout**: a fabric layout view with automatic nesting, piece locking, rotation and mirroring,
  and fabric use.
- **Organisation**: folders, tags and search; version history; auto-save; backup and restore;
  pattern bundles to share with someone else.
- **Help**: in-app help, a first-pattern tutorial, command palette and keyboard shortcuts,
  validation before printing.
- **Languages**: English, Nederlands, Français and Deutsch.
- **Desktop**: Windows, macOS (Apple silicon and Intel) and Linux (x64 and ARM64), with update
  notices.

---

## Still missing

| Area                    | Others                                               | PatternSoft                                                                 |
| ----------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------- |
| **Cloth simulation**    | CLO 3D, Modaris 3D: real drape and fit               | The 3D view shapes the garment from the pattern; it does not simulate cloth |
| **Constraints**         | CAD tools: parallel, equal length, fixed angle       | Formulas and dimensions only                                                |
| **Measurement systems** | Seamly2D: dozens of historical and regional systems  | One body measurement scheme with standard size charts                      |
| **Spec-sheet drafting** | TUKA: pattern from a spec sheet                      | Patterns come from the garment library and measurements                     |
| **Cloud and teams**     | PLM and SaaS tools: sync, comments, several editors  | Local files only; patterns are shared as bundles                            |
| **Code signing**        | Commercial apps                                      | Ready in the release workflow; switched on once certificates are set up (see maintainers/code-signing.md) |
| **In-app updating**     | Most desktop apps                                    | The app announces updates; installing is done by hand (see auto-update setup) |

---

## Closed since the first analysis

Rule-based grading; size charts and measurement sets; PDF export to file with options; PNG, EPS,
HPGL and OBJ export; several DXF variants; marker making with automatic nesting and fabric use;
3D preview; folders, version history, bulk actions and thumbnail refresh; mirror, rotate and
layers; true arcs; auto-save; units shown consistently; print preview with page size, cut lines,
grain lines and piece labels on every tile; in-app help and a tutorial; translations; importing
and exporting body measurement files (Seamly2D and Valentina `.smis`/`.vit`, CSV), and importing
FreeSewing measurement sets.
