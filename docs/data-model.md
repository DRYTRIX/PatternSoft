# PatternSoft data model

## Repository

- **Pattern entry**: `id`, `type` (visual | formula), `name`, `description`, `tags`, `sizes[]`, `thumbnailPath`, `projectPath`, `createdAt`, `updatedAt`.
- **Storage**: SQLite table(s) for entries; project files on disk referenced by path.

## Visual (drawn + grading)

- **Piece**: Closed path (points, Bézier), grain line, notches, name; JSON.
- **Grading**: Per-point deltas per size; grading table: size name → point deltas or rules.
- **Project file**: JSON: `pieces[]`, `gradingTable`, `sizes[]`, metadata.

## Export

- **Output**: SVG (single or multi-piece), PDF (tiled for print), plus DXF/HPGL/EPS/PS/OBJ/tech-pack — same pipeline for both visual and formula drafts.
