# Export sample outputs

This folder documents how to reproduce sample exports that demonstrate PatternSoft’s pattern-maker export options.

## How to generate samples

1. Open PatternSoft and load or create a pattern (e.g. from Parametric view or Visual view).
2. Open **Export** (e.g. from the Export button in the app bar).
3. Use the options below to match each sample type.

### A4 tiled with registration marks and test square

- **Format:** PDF  
- **Paper:** A4  
- **Tiled (multi-page):** on  
- **Registration marks:** on  
- **Page numbers:** on  
- **Measurement test square:** on  
- **Test square size:** 100 mm (or 10 cm)  
- **Seam allowance:** on or off as needed  
- Export and save as e.g. `a4-tiled-with-reg-marks-and-test-square.pdf`.

Result: A multi-page PDF where each tile has corner registration marks (L-shapes), “Page N of M” at the bottom centre, and the first page includes a 100 mm test square in the bottom-right for scale verification.

### A0 single sheet (copyshop)

- **Format:** PDF  
- **Paper:** A0 (single sheet / copyshop)  
- **Tiled:** off (automatically disabled for A0)  
- Export and save as e.g. `a0-single-sheet.pdf`.

Result: One A0-sized page with the pattern scaled to fit (with margin). Suitable for printing at a copy shop.

## Options reference

See [export-options-changelog.md](export-options-changelog.md) for the full list of export options and behaviour.
