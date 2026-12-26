# PatternSoft documentation

## Using the app

- [Your first pattern: an A-line skirt](tutorial-first-skirt.md): from a tape measure to a printed
  pattern, step by step, with screenshots.
- [Privacy and install census](privacy.md): exactly what the app sends, and how to turn it off.
- [Comparison with similar tools](similar-tools-analysis.md): Seamly2D, FreeSewing, CLO 3D and
  others, and what PatternSoft still misses.

## How it works

- [Architecture](architecture.md): the Tauri shell, the React front end and how they talk.
- [Data model](data-model.md): patterns, pieces, points and how they are stored.
- [Parametric model](parametric-model.md): formulas, timelines and grading.

## Design ([design/](design/))

- [UX roadmap](design/ux-roadmap.md): what has shipped and what is still open.
- [UX strategy](design/ux-strategy.md) and [UX validation plan](design/ux-validation.md).
- [Design system, "Draft Bench"](design/design-system.md): colours, type and spacing tokens.
- [UI spec](design/ui-spec.md): the editor shell's layout and behaviour.

## For maintainers ([maintainers/](maintainers/))

- [Release checklist](maintainers/release-checklist.md): git flow, versions and the release workflow.
- [Code signing](maintainers/code-signing.md): setting up Apple Developer ID and SignPath signing.
- [In-app updates](maintainers/auto-update-setup.md): the update key that lets PatternSoft install new versions itself.

Earlier design and planning documents that no longer match the app (the first UI specs, the
redesign PR plan and its migration checklist) were removed; they are in the git history.

Screenshots for the README are in [screenshots/](screenshots/); the logo and social preview image
are in [assets/](assets/): `logo-light.svg` and `logo-dark.svg` (icon and name), `mark-light.svg`
and `mark-dark.svg` (the icon without its tile). The app icon is `public/patternsoft-icon.svg`;
the desktop icon set is generated from `src-tauri/icon.svg` (render it to a 1024 px PNG, then
`npx tauri icon <that png>`).
