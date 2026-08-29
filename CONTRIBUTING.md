# Contributing to PatternSoft

## Getting set up

See the [README's Development section](README.md#development) for prerequisites and how to run
the app locally (`npm run dev` or `npm run tauri dev`).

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
- [docs/UX_ROADMAP.md](docs/UX_ROADMAP.md) / [docs/UX_STRATEGY.md](docs/UX_STRATEGY.md) — planned
  direction, so new work doesn't conflict with it.
- [docs/UI_SPEC.md](docs/UI_SPEC.md) / [docs/UI_STYLE_GUIDE.md](docs/UI_STYLE_GUIDE.md) — UI
  conventions and design tokens.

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
