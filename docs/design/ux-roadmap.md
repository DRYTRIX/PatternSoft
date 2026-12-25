# 12-Month UX Roadmap

This roadmap maps the UI/UX Master Plan to quarters and deliverables.

## Status (v0.5.0, December 2026)

Quarters 1–3 have shipped: the editor shell with the ribbon, inspector, mode indicator, selection
filters, status bar and heads-up numeric input; seam allowance per edge; Grade mode with the size
overlay, grade rules and grade table; the Layout view with fabric setup, automatic nesting, locking
and rotation; the Validation panel and "Validate for production"; measurement sets with formulas
and impact highlighting; and the export and print work (tiled PDF, page map, print preview).

From Quarter 4, high contrast, snap sensitivity, toasts, cursor-centred zoom and translations
(English, Dutch, French, German) have shipped. Still open:

- **Collaboration and review comments**: patterns are shared as bundles; there is no shared
  editing or commenting.
- **UI scaling** beyond the system/browser zoom, and the optional snap sound.
- **UX validation**: run the five tasks in [ux-validation.md](ux-validation.md) with real users and iterate.

The sections below are the original plan, kept for reference.

## Differentiation (UX angle)

- **Cleaner than industrial CAD** — Focus on pattern semantics, not generic drawing.
- **More precise than vector tools** — Millimeter-accurate, snap, numeric input.
- **More reliable exports than hobby tools** — Validation, production-ready PDF/SVG/DXF.
- **Transparent formulas** — No black-box behavior; formulas and grading rules and their impact are visible.

---

## Quarter 1

**Focus:** Draft Mode polished; seam allowance perfect; stable Inspector.

- Menu bar and IA (File, Edit, View, Draft, Detail, Grade, Layout, Export, Tools, Help).
- Tool Stack in left panel when editing a pattern; Inspector (right) contextual.
- Mode indicator on canvas (Draft Mode / Detail Mode / Grade Mode).
- Visual language: pattern semantics (boundary, seam, grainline, notch, construction) via CSS variables.
- Selection filters (Vertices, Segments, Notches, Internal only); extended selection state.
- Status bar: cursor, tool, zoom, snap, active measurement.
- Offset / seam allowance tool and Inspector controls; heads-up numeric input for line tool.
- Documentation: [ux-strategy.md](ux-strategy.md).

---

## Quarter 2

**Focus:** Grade Mode intuitive; Layout Mode usable; Validation panel.

- Grade Mode: overlay (base black, other sizes semi-transparent colored); Grade rules in Inspector.
- Layout: Fabric setup (width, buffer, rotation allowed, mirror allowed); Auto Place; lock piece; rotate in 1° steps.
- Persistent Validation Panel in Inspector (errors / warnings); “Validate for Production” flow.
- Grade table (spreadsheet-style) and grade point UI improvements as needed.

---

## Quarter 3

**Focus:** Measurement Manager; dependency visualization; export polish.

- Measurement Manager: reusable body measurement sets, derived formulas, validation warnings.
- Impact visualization when editing a measurement or formula reference (highlight impacted points/segments).
- Export polish: clarity of format options, tiled PDF, and production readiness.
- Error handling: formula/intersection errors surfaced with clear messages.

---

## Quarter 4

**Focus:** Collaboration features; review comments; performance + micro-interactions.

- Collaboration features and review comments (scope TBD).
- Performance: ensure dragging many segments and undo/redo stay responsive.
- Micro-interactions: smooth zoom (cursor-centered), optional undo/redo toast, optional snap sound.
- Accessibility: snap sensitivity, high contrast mode, UI scaling where applicable.
- UX validation: run 5 real-user tasks (see [ux-validation.md](ux-validation.md)) and iterate.

---

## References

- Implementation plan: see project UX Master Plan (IA, modes, tools, selection, precision, visual language, formulas, grading, layout, validation, accessibility, roadmap).
- UX strategy: [ux-strategy.md](ux-strategy.md)
- UX validation: [ux-validation.md](ux-validation.md)
