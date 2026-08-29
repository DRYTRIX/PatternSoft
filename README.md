# PatternSoft

A desktop app for drafting, grading, and exporting sewing patterns — for solo pattern makers and
small studios doing precision drafting and small-batch production.

- **Draw patterns visually**: points, Bézier curves, seam allowance, notches, and grainlines on a
  real CAD-style canvas (pan/zoom, snapping, heads-up numeric entry).
- **Draft from measurement formulas**: a Formula view where points can reference each other's
  resolved coordinates, so a design updates as your inputs change.
- **Grade across sizes**: formula-based grade rules bound to points, with a live breakdown of which
  rule drove which delta, and canvas highlighting for points that grade together.
- **Arrange for cutting**: a Layout mode nests pieces on a fabric width and reports utilization.
- **Export what a cutting room actually needs**: tiled PDF, SVG, AAMA/ASTM-flavored DXF, HPGL,
  OBJ/EPS/PS, and a real tech pack (BOM, point-of-measure chart, thumbnails).
- **Local-first**: patterns live in a local SQLite database (or your browser's storage in the web
  build), with autosave, version history, and one-click full-library backups. No account, no cloud
  dependency.

## Getting the app

Download the latest build for your platform from
[GitHub Releases](https://github.com/DRYTRIX/PatternSoft/releases). Windows builds are produced by
CI on every tagged release (see [docs/release-checklist.md](docs/release-checklist.md)).

## Development

### Prerequisites

- **Node.js** 20+ and npm
- **Rust** (for building the Tauri desktop app): [rustup](https://rustup.rs/)

### Run locally

```bash
npm install
npm run dev        # Vite only (browser, IndexedDB/localStorage persistence)
npm run tauri dev  # Tauri + Vite (desktop window with SQLite persistence; requires Rust)
```

### Build

```bash
npm run build
npm run tauri:build
```

On Windows, this produces:

- **Standalone executable**: `src-tauri/target/release/patternsoft.exe`
- **Installers**: `src-tauri/target/release/bundle/` (e.g. `msi/` and/or `nsis/`)

Tip: `npm run version:check` verifies `package.json`, `src-tauri/tauri.conf.json`, and `src-tauri/Cargo.toml` all share the same version.

### GitHub Actions builds

- **CI artifact build**: runs on PRs and pushes to `main` via `.github/workflows/build-windows.yml` and uploads the `.exe` + installers as workflow artifacts.
- **Release build**: push a tag like `v0.4.0` to trigger `.github/workflows/release.yml`, which builds and attaches the `.exe` + installers to a GitHub Release. See [docs/release-checklist.md](docs/release-checklist.md).
- **Auto-update**: not wired up yet — see [docs/auto-update-setup.md](docs/auto-update-setup.md) for the one-time setup.

### Tech stack

- **Desktop shell**: Tauri 2 (Rust + system WebView)
- **Frontend**: React, TypeScript, Vite, Tailwind CSS
- **Data**: SQLite (repository metadata + pattern JSON) in the desktop build; IndexedDB/localStorage fallback in the browser build

### Project layout

- `src/` — React frontend (UI, views, components, hooks)
- `src-tauri/` — Tauri Rust backend (commands, file I/O, local SQLite repository)
- `docs/` — Architecture and data model documentation

See [docs/architecture.md](docs/architecture.md) and [docs/data-model.md](docs/data-model.md) for design details.

## License

[MIT](LICENSE)
