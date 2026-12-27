<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/logo-dark.svg">
  <img src="docs/assets/logo-light.svg" alt="PatternSoft" width="380">
</picture>

**Sewing patterns drafted to your measurements: draw, grade, check in 3D, lay out, and print at home.**

A free, open-source desktop app for home sewists, pattern makers and small studios.

[![CI](https://github.com/DRYTRIX/PatternSoft/actions/workflows/ci.yml/badge.svg?branch=develop)](https://github.com/DRYTRIX/PatternSoft/actions/workflows/ci.yml)
[![Latest release](https://img.shields.io/github/v/release/DRYTRIX/PatternSoft?label=release&color=0f9488)](https://github.com/DRYTRIX/PatternSoft/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/DRYTRIX/PatternSoft/total?color=0f9488)](https://github.com/DRYTRIX/PatternSoft/releases)
[![License: MIT](https://img.shields.io/github/license/DRYTRIX/PatternSoft?color=0f9488)](LICENSE)
<br>
![Windows](https://img.shields.io/badge/Windows-10%20%7C%2011-555?logo=windows)
![macOS](https://img.shields.io/badge/macOS-Apple%20silicon%20%7C%20Intel-555?logo=apple)
![Linux](https://img.shields.io/badge/Linux-x64%20%7C%20ARM64-555?logo=linux&logoColor=white)
![Languages](https://img.shields.io/badge/languages-EN%20%7C%20NL%20%7C%20FR%20%7C%20DE%20%7C%20ES-555)

<a href="https://drytrix.github.io/PatternSoft/"><img src="https://img.shields.io/badge/Try_it_in_your_browser-no_install-0f9488?style=for-the-badge" alt="Try it in your browser, no install"></a>
<a href="https://github.com/DRYTRIX/PatternSoft/releases/latest"><img src="https://img.shields.io/badge/Download-Windows_%7C_macOS_%7C_Linux-555?style=for-the-badge" alt="Download for Windows, macOS and Linux"></a>

[**Web demo**](https://drytrix.github.io/PatternSoft/) ·
[**Download**](https://github.com/DRYTRIX/PatternSoft/releases/latest) ·
[Features](#features) ·
[Tutorial](docs/tutorial-first-skirt.md) ·
[Screenshots](#screenshots) ·
[Roadmap](docs/design/ux-roadmap.md) ·
[Changelog](CHANGELOG.md) ·
[Contributing](CONTRIBUTING.md)

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/editor-dark.png">
  <img src="docs/screenshots/editor.png" alt="The PatternSoft editor with a darted dress drafted to the wearer's measurements: bodice, sleeve and skirt pieces with seam allowance, darts, notches and grainlines" width="900">
</picture>

</div>

## Why PatternSoft?

- **It drafts for a body, not a size chart.** Enter a few measurements once, pick one of 30
  garments, and get a pattern drafted to fit you, with darts, notches, grainlines and seam
  allowance already marked.
- **It's a real pattern CAD under the hood.** Bézier curves, numeric entry, snapping, darts you can
  pivot, facings, openings, formulas and grade rules: the tools a pattern maker expects.
- **It goes all the way to the cutting table.** Tiled home printing with a test square and a
  tape-together map, a fabric layout that tells you how much to buy, and exports for plotters and
  CAD programs.
- **It's yours.** Local-first, no account, no cloud. Patterns live in a database on your own
  computer, with autosave, version history and one-click backups. MIT licensed.

## Features

<table>
<tr>
<td width="50%" valign="top">

### Draft from your measurements

Skirts, trousers, shorts, leggings, dresses, T-shirts, raglan tops, shirts with a collar on a
stand, sweatshirts, hoodies and more, with a live preview as you type. Add pockets, zips,
linings, plackets and facings, or lengthen, flare and gather a piece in one step.

</td>
<td width="50%" valign="top">

<img src="docs/screenshots/draft-dialog.png" alt="The Draft from your measurements dialog: a list of garments, measurement fields with hints, and a live preview of the pattern pieces">

</td>
</tr>
<tr>
<td valign="top">

<img src="docs/screenshots/3d.png" alt="3D preview of a long-sleeved dress in teal fabric on a dress form">

</td>
<td valign="top">

### See it in 3D

Check the garment on a dress form made to the same measurements before cutting into fabric.
Change the fabric colour, turn the form, and export the model as OBJ.

</td>
</tr>
<tr>
<td valign="top">

### Grade across sizes

Standard EU sizes or your own, with formula-based grade rules bound to points. The Sizes view
nests every size so you can see exactly how the pattern grows.

</td>
<td valign="top">

<img src="docs/screenshots/sizes.png" alt="The Sizes view showing an A-line skirt graded from size 36 to 46, each size in its own colour">

</td>
</tr>
<tr>
<td valign="top">

<img src="docs/screenshots/layout.png" alt="The cutting layout: pattern pieces nested on 150 cm fabric folded in half, using 1.8 m">

</td>
<td valign="top">

### Lay out the fabric

Pieces are nested on your fabric width, folded or single layer, with grainlines kept straight.
It tells you how much fabric you need and how much of it is used.

</td>
</tr>
<tr>
<td valign="top">

### Print at home, or send it out

Tiled A4 or Letter pages with a test square, cutting list and a map of how the pages tape
together, or A0 for the copy shop. Also exports SVG, AAMA/ASTM-flavoured DXF, HPGL, EPS/PS and a
tech pack with a bill of materials and point-of-measure chart.

</td>
<td valign="top">

<img src="docs/screenshots/print.png" alt="Print dialog: A4 pages tiled over the pattern, with options for seam allowance, notches, a test square and help pages">

</td>
</tr>
</table>

**And also:** a pattern check that compares seam lengths before you sew, tracing a photo or PDF,
templates for collars, cuffs, pockets and facings, opening Seamly2D and Valentina patterns
(`.sm2d`, `.val`) drafted to your measurements, importing and exporting Seamly2D/Valentina and
CSV measurement files (and importing FreeSewing measurement sets), light and dark themes, and the
whole app (printouts included) in English, Dutch, French, German and Spanish.

What's new in each version is in the [changelog](CHANGELOG.md).

## Screenshots

| Home | Dark theme |
| --- | --- |
| <img src="docs/screenshots/home.png" alt="Home screen: pick a garment to draft, measurements, templates and your saved patterns"> | <img src="docs/screenshots/3d-dark.png" alt="The 3D preview in the dark theme"> |

## Getting the app

**Just curious?** [Try PatternSoft in your browser](https://drytrix.github.io/PatternSoft/), with
nothing to install. The web demo is the same app; your work is kept in that browser only, and
project folders and native file dialogs need the desktop app. It also works offline once opened,
and you can install it like an app: **Install in browser** in Chrome or Edge (also on Chromebooks
and Android), or **Share → Add to Home Screen** on an iPad.

Download the latest build for your platform from
[GitHub Releases](https://github.com/DRYTRIX/PatternSoft/releases/latest):

| Platform | Download |
| --- | --- |
| Windows 10/11 | `PatternSoft_X.Y.Z_x64-setup.exe` (or the `.msi`, or the portable `.exe`) |
| Windows 11 on ARM (Snapdragon) | `PatternSoft_X.Y.Z_arm64-setup.exe` (or the portable `_arm64_portable.exe`) |
| macOS, Apple silicon | `PatternSoft_X.Y.Z_aarch64.dmg` |
| macOS, Intel | `PatternSoft_X.Y.Z_x64.dmg` |
| Linux, x64 | `_amd64.AppImage` (any distribution), `_amd64.deb` (Debian/Ubuntu) or `.x86_64.rpm` (Fedora/openSUSE) |
| Linux, ARM64 | `_aarch64.AppImage`, `_arm64.deb` or `.aarch64.rpm` |

**Opening it the first time.** The builds are not yet signed with a certificate that Windows and
macOS recognise (see [Code signing policy](#code-signing-policy)), so both ask before the first
start:

- **macOS**: open PatternSoft once and close the message that it can't be checked. Then go to
  **System Settings → Privacy & Security**, scroll down and click **Open Anyway** next to
  PatternSoft. From then on it opens normally. (On macOS 14 and older, right-clicking the app and
  choosing **Open** also works.) Or, in Terminal:
  `xattr -dr com.apple.quarantine /Applications/PatternSoft.app`
- **Windows**: in the SmartScreen message, choose **More info → Run anyway**.

**With a package manager.** On Windows, through [Scoop](https://scoop.sh):
`scoop bucket add drytrix https://github.com/DRYTRIX/scoop-bucket` then
`scoop install drytrix/patternsoft`. On macOS, through [Homebrew](https://brew.sh):
`brew install --cask drytrix/tap/patternsoft`. Both update themselves to new releases, and the
first-start steps above still apply.

Rather not? The [web demo](https://drytrix.github.io/PatternSoft/) runs on any Mac or PC without
installing anything. Each release lists SHA-256 checksums of every file in
`patternsoft-X.Y.Z-checksums.txt`.

**New to pattern making?** [Your first pattern](docs/tutorial-first-skirt.md) walks you through an
A-line skirt, from taking your measurements to taping the printed pages together.

## Get involved

- **Found a bug or missing a garment?** [Open an issue](https://github.com/DRYTRIX/PatternSoft/issues/new/choose).
- **Want to contribute?** Read [CONTRIBUTING.md](CONTRIBUTING.md); translations, garment blocks
  and bug fixes are all welcome.
- **Security issue?** See [SECURITY.md](SECURITY.md) and please report it privately.
- **Like it?** A ⭐ helps other sewists find it.
- **Saves you time?** PatternSoft stays free; you can [buy me a coffee](https://buymeacoffee.com/drytrix) to support new garments and fixes.

## Code signing policy

Windows releases are not code-signed yet. The project plans to sign them through
[SignPath Foundation](https://signpath.org), which offers free code signing to open-source projects
once they have enough users. macOS releases are signed ad hoc (a signature without a certificate) and are not notarized yet;
they will be signed and notarized with an Apple Developer ID once the project has one.

Once signing is in place, only files built by this repository's GitHub Actions release workflow
from a tagged commit on `main` are signed, and every release is approved by hand before signing.

| Role | Who |
| --- | --- |
| Authors (committers) | [Dries Peeters](https://github.com/DRYTRIX) |
| Reviewers (review every change from outside contributors) | [Dries Peeters](https://github.com/DRYTRIX) |
| Approvers (approve every signing request) | [Dries Peeters](https://github.com/DRYTRIX) |

**Privacy:** the desktop app sends an anonymous usage census once a day and checks GitHub for new
versions. It says so on first start, before anything is sent, and both can be turned off there or in
Settings. [docs/privacy.md](docs/privacy.md) lists exactly what is sent; nothing else leaves your
computer unless you ask for it.

How signing is set up: [docs/maintainers/code-signing.md](docs/maintainers/code-signing.md).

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

- **CI** (`.github/workflows/ci.yml`): on pull requests and pushes to `main` and `develop`, lints, type-checks
  and tests, then builds Windows, macOS (Apple silicon and Intel) and Linux (x64 and ARM64) and keeps the
  installers as workflow artifacts.
- **Release** (`.github/workflows/release.yml`): pushing a tag like `v0.4.0` checks the tag matches
  the version, drafts a GitHub Release with the CHANGELOG notes, builds every platform, attaches the
  installers and a checksum file, and then publishes the release. Running it by hand from the
  Actions tab is a dry run that publishes nothing. See [docs/maintainers/release-checklist.md](docs/maintainers/release-checklist.md).
- **In-app updates**: with the update key set (see [docs/maintainers/auto-update-setup.md](docs/maintainers/auto-update-setup.md)),
  releases carry update signatures and a `latest.json`, and PatternSoft installs new versions itself.

### Tech stack

- **Desktop shell**: Tauri 2 (Rust + system WebView)
- **Frontend**: React, TypeScript, Vite, Tailwind CSS
- **Data**: SQLite (repository metadata + pattern JSON) in the desktop build; IndexedDB/localStorage fallback in the browser build

### Project layout

- `src/` — React frontend (UI, views, components, hooks)
- `src-tauri/` — Tauri Rust backend (commands, file I/O, local SQLite repository)
- `docs/` — Architecture, data model, privacy, release and design documents ([index](docs/README.md))

See [docs/architecture.md](docs/architecture.md) and [docs/data-model.md](docs/data-model.md) for design details.

## License

[MIT](LICENSE) © Dries Peeters and contributors

---

<p align="center">
  <a href="https://drytrix.com/?utm_source=github&amp;utm_medium=readme&amp;utm_campaign=patternsoft">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://drytrix.com/assets/images/drytrix-logo-dark.svg?v=2">
      <img src="https://drytrix.com/assets/images/drytrix-logo.svg?v=2" alt="DryTrix" height="32">
    </picture>
  </a>
  <br>
  <sub>Made in Belgium by <a href="https://drytrix.com/?utm_source=github&amp;utm_medium=readme&amp;utm_campaign=patternsoft">DryTrix</a>: free, open-source software.</sub>
</p>
