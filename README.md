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
- **Anonymous usage statistics**: the desktop app sends a small anonymous census once a day
  (on by default, off under Settings → Privacy). See [docs/privacy.md](docs/privacy.md) for exactly
  what is and isn't sent.
- **New version notice**: the desktop app checks GitHub once a day and tells you when a new
  version is out, with its release notes and the right download for your computer (off under
  Settings → About).

## Getting the app

Download the latest build for your platform from
[GitHub Releases](https://github.com/DRYTRIX/PatternSoft/releases):

| Platform | Download |
| --- | --- |
| Windows 10/11 | `PatternSoft_X.Y.Z_x64-setup.exe` (or the `.msi`, or the portable `.exe`) |
| macOS, Apple silicon | `PatternSoft_X.Y.Z_aarch64.dmg` |
| macOS, Intel | `PatternSoft_X.Y.Z_x64.dmg` |
| Linux, x64 | `_amd64.AppImage` (any distribution), `_amd64.deb` (Debian/Ubuntu) or `.x86_64.rpm` (Fedora/openSUSE) |
| Linux, ARM64 | `_aarch64.AppImage`, `_arm64.deb` or `.aarch64.rpm` |

Until the builds are code-signed (see [Code signing policy](#code-signing-policy)): on macOS,
right-click the app and choose **Open** the first time; on Windows, choose **More info → Run
anyway** in SmartScreen. Each release lists SHA-256 checksums of every file in
`patternsoft-X.Y.Z-checksums.txt`.

## Code signing policy

Windows releases are signed through SignPath: free code signing provided by
[SignPath.io](https://about.signpath.io), certificate by [SignPath Foundation](https://signpath.org).
macOS releases are signed and notarized with the maintainer's Apple Developer ID.

Only files built by this repository's GitHub Actions release workflow from a tagged commit on
`main` are signed, and every release is approved by hand before signing.

| Role | Who |
| --- | --- |
| Authors (committers) | [Dries Peeters](https://github.com/DRYTRIX) |
| Reviewers (review every change from outside contributors) | [Dries Peeters](https://github.com/DRYTRIX) |
| Approvers (approve every signing request) | [Dries Peeters](https://github.com/DRYTRIX) |

**Privacy:** the desktop app sends an anonymous usage census once a day and checks GitHub for new
versions. It says so on first start, before anything is sent, and both can be turned off there or in
Settings. [docs/privacy.md](docs/privacy.md) lists exactly what is sent; nothing else leaves your
computer unless you ask for it.

How signing is set up: [docs/code-signing.md](docs/code-signing.md).

## Development

### Prerequisites

- **Node.js** 22.22+ or 24.15+ (see `.nvmrc`) and npm
- **Rust** (for building the Tauri desktop app): [rustup](https://rustup.rs/)
- **Linux only**: `sudo apt install libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf`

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

This produces installers for the platform you build on in `src-tauri/target/release/bundle/`
(`msi/` and `nsis/` on Windows, `dmg/` and `macos/` on macOS, `deb/`, `rpm/` and `appimage/` on
Linux). On Windows there is also a standalone `src-tauri/target/release/patternsoft.exe`.

Tip: `npm run version:check` verifies `package.json`, `src-tauri/tauri.conf.json`, and `src-tauri/Cargo.toml` all share the same version.

### GitHub Actions builds

- **CI** (`.github/workflows/ci.yml`): on pull requests and pushes to `main`, lints, type-checks
  and tests, then builds Windows, macOS (Apple silicon and Intel) and Linux (x64 and ARM64) and keeps the
  installers as workflow artifacts.
- **Release** (`.github/workflows/release.yml`): pushing a tag like `v0.4.0` checks the tag matches
  the version, drafts a GitHub Release with the CHANGELOG notes, builds every platform, attaches the
  installers and a checksum file, and then publishes the release. Running it by hand from the
  Actions tab is a dry run that publishes nothing. See [docs/release-checklist.md](docs/release-checklist.md).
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
