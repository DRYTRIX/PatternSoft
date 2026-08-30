# PatternSoft Design System v3 — "Draft Bench"

Status: **Tokens landed** (`src/index.css`). Component-level work (CommandBar, Ribbon, Timeline,
Inspector — see `docs/UI_SPEC_V2.md`) is next. Supersedes `patternsoft_style_guide_v2.md` (kept for
history) and `docs/UI_STYLE_GUIDE.md` (documented the v2/"Minimal Pro CAD" token values, now stale).

## Design plan

**Color** — warm graphite + pattern paper, with teal kept as the established brand accent and one
new accent reserved for a single purpose:

| Token                                     | Light                 | Dark                  | Use                                                                               |
| ----------------------------------------- | --------------------- | --------------------- | --------------------------------------------------------------------------------- |
| `--color-ink` / `--color-text`            | `#14181B`             | `#EEECE6`             | Primary text, piece boundary stroke                                               |
| `--color-app-bg`                          | `#F2EFE8`             | `#15181A`             | App background — warm, not cold gray                                              |
| `--color-surface` / `--color-panel`       | `#FFFFFF` / `#FAF8F4` | `#1B1F21`             | Cards, panels                                                                     |
| `--color-accent`                          | `#0C9C90`             | `#0C9C90` (unchanged) | Active tool, selection, focus, primary button                                     |
| `--color-mark`                            | `#E1592E`             | `#FF7A4D`             | **Reserved** — the parametric timeline's rollback bar and canvas notch marks only |
| `--color-gray-500` / `--color-text-muted` | `#6B675E`             | `#ACA79C`             | Secondary text — warm stone, not slate                                            |

Why keep teal: it's the one part of the prior identity that isn't a generic AI-design default and
already reads as "PatternSoft" — discarding it would trade real brand equity for novelty with
nothing gained. The new element is `--color-mark`, a tailor's-chalk coral used _only_ for the
timeline/rollback UI and canvas notch marks (`--pattern-notch`) — never as a general second accent —
so that when it appears, it means one specific thing: a parametric-timeline concept, not decoration.

**Accent contrast note**: `--color-accent` (#0C9C90) against white button text measures ~3.4:1 —
below WCAG AA's 4.5:1 for normal-size text. This is a pre-existing condition (the prior teal
`#0EA5A4` measured ~3.0:1; the refined value is a slight improvement, not a fix) inherited rather
than introduced here. A real fix means either darkening the accent enough to lose its vividness or
moving `.btn-primary` off pure white text — both are component-level decisions for whoever tackles
buttons directly, not a token-only change. Dark mode deliberately keeps the accent identical to
light mode rather than brightening it (a brighter dark-mode teal was tried and measured ~2.6:1
against white — worse, not better).

**Type**:

- **UI / body**: Inter (kept — the established brand face, and genuinely correct for a dense data
  tool rather than a marketing page needing personality-carrying display type).
- **Numeric / data**: IBM Plex Mono, replacing the generic system-monospace stack
  (`Consolas, Menlo, ui-monospace`) everywhere a measurement, coordinate, or grading delta is
  shown — inputs, canvas rulers, dimension labels, the future Inspector/Parameters and Timeline
  panels. This is where the redesign spends its typographic distinctiveness: PatternSoft is a tool
  about numbers (measurements, grading, coordinates), so the numbers themselves get a considered,
  technical-feeling face instead of inheriting whatever monospace the OS ships.

**Layout**: tighter radii than v2 (`--panel-radius` 12→6px, `--input-radius` 8→5px, `--radius-sm`
4→3px) — reads as a precision instrument rather than a rounded consumer app. Spacing scale, shadow
philosophy (hairline borders over heavy shadows), and the 8px base unit are unchanged from v2.

**Signature element** (component-level, not yet built): the parametric feature timeline rendered as
a dressmaker's grading ruler — tick marks, numbered feature cards, a draggable `--color-mark`
rollback bar — the one deliberate visual risk this direction takes. See the "Draft Bench" mockup
artifact referenced in `docs/UI_SPEC_V2.md` for the reviewed/approved concept.

## Where the tokens live

All in `src/index.css`'s `:root` (light) and `.dark`/`[data-theme="dark"]`/`[data-theme="dark-dim"]`
blocks — the existing token architecture from v2 is unchanged structurally, only values changed, so
every component already styled through `var(--color-*)` picked up the new palette automatically
with no component-level edits required. `src/ui/tokens.css` (sizing/elevation tokens, not color) is
untouched. Fonts load via the existing Google Fonts `@import` in `index.css`
(`Inter` + `IBM Plex Mono`).

Also updated for consistency: the hardcoded hex colors baked into generated export output
(`services/export/svg.ts`, `services/printPattern.ts` grainline stroke; `services/thumbnail.ts`
piece-boundary stroke) — these can't reference CSS variables since they're raw SVG strings generated
outside the DOM, so they're kept in sync by hand.

## Contrast

Verified via the WCAG relative-luminance formula (not just eyeballed) for every text-on-background
pairing this change touches:

- `--color-text-muted` on `--color-surface`/`--color-panel` (light): ~5.3–5.6:1 ✓
- `--color-text-muted` on `--color-surface` (dark, `#ACA79C` on `#1B1F21`): ~7.0:1 ✓ (this is the
  exact pairing a prior bug got wrong — see CHANGELOG's "Dark theme text-muted contrast" fix — so
  it's checked explicitly here rather than assumed)
- `--color-text` on any surface/panel/app-bg token, either theme: near-maximum contrast (near-black
  on near-white or the reverse) ✓
- `--color-accent` as white button text or as text-on-light: ~3.4:1 (see the accent contrast note
  above — a known, inherited gap, not a regression)
