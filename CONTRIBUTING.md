# Contributing to PatternSoft

Thanks for wanting to help! Everyone taking part is expected to follow the
[code of conduct](CODE_OF_CONDUCT.md).

## Ways to help

- **Report a bug or ask for a garment**: [open an issue](https://github.com/DRYTRIX/PatternSoft/issues/new/choose).
  Pattern makers' feedback on how a block is drafted is just as valuable as code.
- **Translate**: the English text is its own key, and each language is one file in
  `src/i18n/locales/`. Fix a translation there, or add a language: add it to `LANGUAGES` in
  `src/i18n/index.ts`, copy a locale file, and run `node scripts/i18n-keys.mjs` to see what is
  missing.
- **Add a garment block**: blocks are small drafting functions in `src/services/blocks/`, with tests
  that draft every garment in every standard size. Copying a similar block is the quickest start.
- **Fix a bug or build a feature**: issues labelled `good first issue` are a good start; for
  anything bigger, say in the issue what you plan first, so work doesn't overlap.

## Getting set up

See the [README's Development section](README.md#development) for prerequisites and how to run
the app locally (`npm run dev` or `npm run tauri dev`).

## Branches (git flow)

| Branch      | What it holds                                        | Branches from | Merges into          |
| ----------- | ---------------------------------------------------- | ------------- | -------------------- |
| `main`      | What is released. Every commit is a tagged version.  | —             | —                    |
| `develop`   | The next release: finished work comes together here. | `main` (once) | —                    |
| `feature/*` | One new feature                                      | `develop`     | `develop` (PR)       |
| `bugfix/*`  | A fix for something not yet released                 | `develop`     | `develop` (PR)       |
| `release/*` | A release being prepared (`release/0.5.0`)           | `develop`     | `main` and `develop` |
| `hotfix/*`  | An urgent fix to a released version (`hotfix/0.4.2`) | `main`        | `main` and `develop` |

Nobody commits to `main` directly, and day-to-day work doesn't go straight to `develop` either:
open a pull request from a `feature/` or `bugfix/` branch. Releases and hotfixes are described in
[docs/maintainers/release-checklist.md](docs/maintainers/release-checklist.md). Version tags are `vX.Y.Z` and only ever
point at `main` (the release workflow refuses others).

With [git-flow](https://github.com/petervanderdoes/gitflow-avh) installed, run this once per clone:

```bash
git flow init -d                       # main / develop, feature/ bugfix/ release/ hotfix/
git config gitflow.prefix.versiontag v # tags are vX.Y.Z
```

```bash
git flow feature start sleeve-flare    # feature/sleeve-flare from develop
git push -u origin feature/sleeve-flare  # then open a PR into develop
```

Without git-flow it is the same with plain git: `git switch -c feature/sleeve-flare develop`.

## Before opening a PR

Run these locally — CI runs the same checks on every PR:

```bash
npm run lint          # ESLint
npm test              # Vitest
npm run format:check  # Prettier (informational in CI for now — see note below)
```

`npm run test:coverage` prints a coverage summary if you want to see how a change affects it; it's
informational only, not a required threshold yet.

A note on formatting: `.prettierrc` exists, but the codebase predates enforcement and hasn't had a
repo-wide reformat pass, so `format:check` doesn't fail CI yet. Please don't run `npm run format`
across the whole tree in an unrelated PR — a repo-wide reformat is a deliberate, separate change.
It's fine (encouraged, even) to run `npx prettier --write <files you touched>` on files you're
already editing.

## Changelog

This repo keeps a real [CHANGELOG.md](CHANGELOG.md) in [Keep a
Changelog](https://keepachangelog.com/en/1.0.0/) format. When your PR changes user-visible
behavior — a fix, a new feature, a removal — add an entry under `## [Unreleased]` in the
appropriate section (`Added` / `Changed` / `Fixed` / `Removed`). Look at existing entries for the
level of detail expected: what broke or was missing, what changed, and (for fixes) how it was
found/verified. Pure internal refactors with no user-visible effect don't need an entry.

## Larger changes

Before starting anything that touches core geometry, the data model, or a major feature area, skim
`docs/`:

- [docs/architecture.md](docs/architecture.md) and [docs/data-model.md](docs/data-model.md) — how
  the app is put together and how patterns/pieces are represented.
- [docs/design/ux-roadmap.md](docs/design/ux-roadmap.md) / [docs/design/ux-strategy.md](docs/design/ux-strategy.md) — planned
  direction, so new work doesn't conflict with it.
- [docs/design/design-system.md](docs/design/design-system.md) / [docs/design/ui-spec.md](docs/design/ui-spec.md) — design
  tokens and UI conventions. The full list of docs is in [docs/README.md](docs/README.md).

`src/views/VisualView.tsx` is in the middle of an incremental decomposition into
`src/components/Panels/` (see recent `CHANGELOG.md` entries) — if you're touching it, prefer
following that pattern (extract a self-contained panel/hook with its own tests) over adding more to
the file.

## Code style

TypeScript is strict (`strict`, `noUnusedLocals`, `noUnusedParameters` all on) — fix type errors
rather than widening types or adding `any`. Match the existing code: no default-exported
components, small pure functions in `src/services/` for business logic kept separate from
`src/views/`/`src/components/` for rendering, and tests colocated in `__tests__/` next to the code
they cover.
