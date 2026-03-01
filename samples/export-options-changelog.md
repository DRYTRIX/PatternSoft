# Export options changelog (pattern-maker features)

Summary of export options added or clarified for pattern makers.

## A4 / Letter tiling

- **Page numbers:** When tiled PDF is selected, each page can show “Page N of M” (bottom centre). Toggle: **Page numbers** in the Export dialog (default on when tiled).
- **Registration marks:** Corner L-shaped registration marks on each tile for alignment when assembling printed pages. Toggle: **Registration marks** (default on when tiled).

## A0 / copyshop export

- **Paper A0:** Choosing paper **A0 (single sheet / copyshop)** disables tiling and exports one A0-sized page with the pattern scaled to fit (with margin). Intended for large-format or copy-shop printing.

## Layer toggles per size

- **Sizes to include:** For **PDF (graded — one page per size)**, when the pattern has multiple sizes, a “Sizes to include” section lists each size with a checkbox. Only selected sizes are exported (e.g. print only size 38). Default: all sizes selected.

## Seam allowance

- **Seam allowance:** Existing toggle; include or exclude seam allowance on piece outlines in the export. Optional and already available in the Export dialog.

## Measurement test square

- **Measurement test square:** When tiled PDF is selected, an option adds a square of configurable size (default 100 mm) on the first page (bottom-right, inside margin) with a label (e.g. “10 cm”) so users can verify print scale.
- **Test square size (mm):** Number input, 10–200 mm (default 100).

## Presets

- All of the above options (registration marks, page numbers, test square, test square size, sizes to include) can be saved and loaded via **Save current…** / **Apply preset…** in the Export dialog.

## Files changed (summary)

- `src/services/export/pdf.ts`: `includePageNumbers`, `includeTestSquare`, `testSquareSizeMm`, page “Page N of M” and test square drawing; `sizesToExport` for graded export.
- `src/components/ExportDialog.tsx`: UI for registration marks, page numbers, test square and size, sizes-to-include checkboxes; A0 disables tiling; pass-through of new options to PDF export.
- `src/services/exportPresets.ts`: Preset data extended with the new options.
