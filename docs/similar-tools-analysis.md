# Similar Tools Analysis — PatternSoft vs. Competitors

This document compares PatternSoft to similar sewing/pattern design tools and lists functionalities or features that PatternSoft currently lacks or could strengthen.

> **Note:** This snapshot predates the removal of PatternSoft's FreeSewing-based Parametric view (the
> SVG output it produced didn't survive import back into pieces cleanly, and the product direction
> moved away from depending on FreeSewing). Section 5 ("Parametric & design options") and any other
> "Parametric" gap below describe that now-removed feature, not current PatternSoft — kept for
> historical context rather than rewritten line-by-line. See the published Feature Audit for the
> current gap analysis.

---

## Reference Tools

| Tool | Type | Notes |
|------|------|--------|
| **FreeSewing** (web/API) | Open-source parametric | No longer used by PatternSoft (removed); kept here as a reference point for parametric + editor UX |
| **Seamly2D / Valentina** | Open-source desktop | Parametric + formulas, multi-format export, measurement systems |
| **Gerber AccuMark** | Professional CAD | Industry standard: grading, marker making, 3D |
| **Lectra Modaris** | Professional CAD | 2D/3D sync, grading, PLM |
| **PAD System** | Mid-range SaaS | Pattern drafting, grading, digitizing, tutorials |
| **TUKA APM** | Professional | Spec-driven pattern generation, grade rules |
| **Adobe Illustrator** | General vector | Manual pattern drawing; no grading/parametric |

---

## What PatternSoft Has Today

- **Repository**: IndexedDB (or Tauri file) CRUD, list, search by name/description/notes/tags, add/remove, open into Visual/Formula.
- **Visual editor**: Points (drag), Bézier curves, grading panel, size selector, add point, grain line, notches, seam allowance (mm), measure tool, SVG import, save/load to repo.
- **Formula view**: Variable table + point table with expressions → piece from formulas.
- **Export**: SVG, Print/PDF (single and tiled), DXF (visual pieces).
- **Settings**: Theme (light/dark/system), units (mm/cm/in), paper size (A4/Letter).
- **UX**: Rulers, zoom/pan, snap, undo/redo, accessibility (aria, role="main"), keyboard shortcuts.
- **Template/fabric libraries**: Template manifest + load template SVG; fabric library (structure present).

---

## Missing or Weaker Functionality

### 1. **Grading & sizing**

| Feature | Others | PatternSoft |
|--------|--------|-------------|
| **Grade rules (rule-based grading)** | AccuMark, TUKA, Seamly2D: define rules (e.g. “shoulder width +4 mm per size”) | Per-point deltas only; no named grade rules or formula-based grading |
| **Grading from tables / spec sheets** | TUKA: auto pattern from spec sheet | Not present |
| **Multiple measurement systems** | Seamly2D: 50+ systems (e.g. Victorian, historical) | Single measurement set per parametric design; no “measurement system” abstraction |
| **Custom size charts** | Many tools: import/define size charts | Sizes are names (S/M/L) + deltas; no chart import or standard body tables |

**Gap**: No rule-based or formula-driven grading; no size-chart or measurement-system library.

---

### 2. **Export & file formats**

| Feature | Others | PatternSoft |
|--------|--------|-------------|
| **PDF export (file)** | Common | Print → PDF via browser; no “Export PDF” to file with options |
| **PNG/ raster export** | Seamly2D, many | Not present |
| **Multiple DXF variants** | Seamly2D: several AutoCAD DXF versions | Single DXF export path |
| **PostScript / EPS** | Seamly2D | Not present |
| **OBJ (3D)** | Seamly2D | Not present |
| **Export options** | Resolution, scale, layers, grain lines, notches | Limited (e.g. seam allowance on/off); no scale/resolution/layer toggles for export |

**Gap**: Fewer formats (no PNG, PS, EPS, OBJ); no dedicated “Export PDF” with layout/scale options; DXF could support more variants.

---

### 3. **Marker making & layout**

| Feature | Others | PatternSoft |
|--------|--------|-------------|
| **Marker making / nesting** | Gerber AccuNest, Lectra, VetiGraph: optimize fabric layout | Not present |
| **Utilization reports** | Pro tools: fabric usage % | Not present |
| **Manual layout of pieces** | FreeSewing editor: arrange for export | Parametric: no manual layout; visual: no multi-piece “layout view” for export |
| **Grain line on print/export** | Seamly2D, many | Grain line on piece; no explicit “show grain” option in print/export UI |

**Gap**: No marker making or nesting; no dedicated layout/arrangement view for multi-piece export; no utilization metrics.

---

### 4. **3D & visualization**

| Feature | Others | PatternSoft |
|--------|--------|-------------|
| **3D garment preview** | Modaris 3D, AccuMark 3D, CLO3D | Not present |
| **2D–3D sync** | Modaris: change 2D → update 3D | Not present |
| **Virtual try-on / fit check** | Pro tools | Not present |

**Gap**: No 3D or virtual fit (large scope; optional for a desktop drafting tool).

---

### 5. **Parametric & design options**

| Feature | Others | PatternSoft |
|--------|--------|-------------|
| **Design options in UI** | FreeSewing: options per design (e.g. length, ease) | Uses FreeSewing core but no design-specific options UI; only measurements |
| **Paperless / scale** | FreeSewing: scale, paperless | Not exposed in Parametric view |
| **Mix-and-match parts** | FreeSewing: patterns as code | Not exposed; single design at a time |
| **Parametric formula language** | Seamly2D/Valentina: full formula language | Formula view: expression-based points; not integrated with visual grading |

**Gap**: No design options (e.g. length, ease) in Parametric UI; no scale/paperless control; formula view is separate from grading.

---

### 6. **Repository & organization**

| Feature | Others | PatternSoft |
|--------|--------|-------------|
| **Folders / categories** | Many: tree or categories | Flat list; tags only |
| **Cloud sync / backup** | Pro/SaaS tools | Local only (IndexedDB / Tauri file) |
| **Version history** | Some tools | No versioning |
| **Thumbnail refresh** | — | Thumbnails stored; no “refresh thumbnail” or re-generate |
| **Bulk operations** | — | No bulk delete, bulk tag, bulk export |

**Gap**: No folders; no cloud or versioning; no bulk actions.

---

### 7. **Visual editor**

| Feature | Others | PatternSoft |
|--------|--------|-------------|
| **Multiple pieces in one project** | Standard | Yes |
| **Copy/paste piece** | Common | Present (implied by pieces array) |
| **Symmetry / mirror** | Many | Not clearly present |
| **Rotate / flip piece** | Common | Not clearly present |
| **Layers** | Some | No layers; group on piece only |
| **Dimensions / constraints** | CAD tools | Measure tool only; no persistent dimensions or constraints |
| **True curves (arcs)** | Seamly2D, DXF | SVG import approximates arcs with Bézier; no native arc entity |
| **Auto-save** | Seamly2D: configurable | Save on demand; no auto-save |
| **Rulers + units in UI** | Many | mm in status bar; settings have mm/cm/in but display is mm |

**Gap**: Mirror/symmetry, rotate/flip, layers, dimensions/constraints, native arcs, auto-save, unit display consistency (mm/cm/in).

---

### 8. **Print & export UX**

| Feature | Others | PatternSoft |
|--------|--------|-------------|
| **Print preview** | Common | New window with SVG; no “preview before print” dialog |
| **Page size in preview** | — | Tiled uses A4/Letter; not always visible in UI before print |
| **Cut/trim lines** | Some | Not separate from outline |
| **Grain line on print** | Seamly2D | Grain line on piece; no explicit print option for it |
| **Piece labels on print** | Some | Optional via title; no per-piece label on each tile |

**Gap**: Dedicated print preview dialog, cut lines, clearer grain/labels on tiled print.

---

### 9. **Collaboration & sharing**

| Feature | Others | PatternSoft |
|--------|--------|-------------|
| **Share / export for others** | FreeSewing: share link | Local only |
| **Comments / annotations** | Some PLM tools | Notes on pattern record only |
| **Multi-user** | Pro/cloud tools | Single user |

**Gap**: No sharing, no annotations on canvas (only repo notes).

---

### 10. **Accessibility & localization**

| Feature | Others | PatternSoft |
|--------|--------|-------------|
| **Multi-language** | Seamly2D/Valentina, many | English only |
| **Screen reader / a11y** | — | Started (aria, role="main"); not full audit |
| **Keyboard-only workflow** | Pro CAD | Partial (shortcuts exist; not complete) |

**Gap**: No i18n; a11y and keyboard navigation could be completed.

---

### 11. **Measurement & body data**

| Feature | Others | PatternSoft |
|--------|--------|-------------|
| **Import measurements** | FreeSewing: optional | Parametric: manual entry; no CSV/JSON import for measurements |
| **Measurement presets** | Many: “standard sizes” | Defaults in code (e.g. S/M/L factors); no user-editable presets |
| **Body model / avatar** | Some 3D tools | Not applicable (no 3D) |

**Gap**: Import measurement file; user-defined measurement presets.

---

### 12. **Documentation & onboarding**

| Feature | Others | PatternSoft |
|--------|--------|-------------|
| **In-app help / tooltips** | PAD, many | Minimal |
| **Tutorials / guided flow** | PAD, FreeSewing | None |
| **Template library** | — | Template manifest + load; not documented in UI |

**Gap**: In-app help, tooltips, tutorials, visible template/fabric library docs.

---

## Summary: Priority Gaps

**High impact (core drafting workflow)**  
- Grade rules or formula-based grading (not only point deltas).  
- Design options in Parametric view (FreeSewing options + scale/paperless).  
- Mirror/symmetry and rotate/flip in Visual editor.  
- Export PDF to file with options (scale, layout).  
- Auto-save and/or “unsaved changes” indicator.

**Medium impact (professional parity)**  
- Multiple export formats (PNG, more DXF/PS/EPS if needed).  
- Size chart or measurement-system abstraction; measurement import.  
- Folders or categories in repository.  
- Print preview dialog; grain/labels on tiled print.  
- Units (mm/cm/in) shown consistently in UI.

**Lower priority / larger scope**  
- Marker making / nesting.  
- 3D / virtual try-on.  
- Cloud sync, versioning, sharing.  
- Multi-language and full a11y/keyboard audit.

---

*Last updated from codebase and changelog (Phase 0–3) and comparison with FreeSewing, Seamly2D/Valentina, Gerber, Lectra, PAD, TUKA.*
