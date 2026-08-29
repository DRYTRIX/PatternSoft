# PatternSoft UX Strategy & Design Principles

## Primary User

Advanced sewist / indie designer who:

- Thinks in millimeters
- Needs professional export
- Wants speed + clarity
- Hates clutter but needs power

## UX Goals

1. **Precision without intimidation** — CAD-grade accuracy without overwhelming complexity.
2. **Power without complexity overload** — Expose advanced features when needed; keep the default path simple.
3. **Semantic clarity over drawing freedom** — Pattern semantics (boundary, seam allowance, grainline, notches) are first-class; the system understands what the user is editing.
4. **No destructive operations** — All transformations follow Select → Preview → Commit; no silent overwrites.
5. **Trust in exports** — Exported files (PDF, SVG, DXF, etc.) are reliable and production-ready; validation supports this.

## Core Interaction Model

- **Select → Preview → Commit**: Every transformation must show a preview and allow commit (click/Enter) or cancel (Escape).
- **Numeric override**: Where a transformation has a magnitude (offset, length, angle), the Inspector or heads-up input must allow typing a value.
- **Keyboard = truth, mouse = intent**: Precision comes from keyboard input; mouse guides intent.

## Differentiation (UX Angle)

- Cleaner than industrial CAD
- More precise than generic vector tools
- More reliable exports than hobby tools
- Transparent formulas and grading (no black-box behavior)
