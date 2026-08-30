# PatternSoft UI Style Guide

> **Superseded.** Token _values_ here are v2 ("Minimal Pro CAD") and no longer match
> `src/index.css` — see [UI_STYLE_GUIDE_V2.md](UI_STYLE_GUIDE_V2.md) for the current "Draft Bench"
> palette/type/layout tokens. The token _architecture_ described below (CSS variables, semantic
> naming) is unchanged and still accurate. Kept for historical context.

This guide defines the design tokens, component standards, and canvas UI rules for PatternSoft. Implementation lives in `src/index.css` (CSS variables) and shared components.

See also: [PatternSoft Design System v2](../patternsoft_style_guide_v2.md) for brand direction and tone.

---

## 1. Design tokens

All tokens are defined in `src/index.css` under `:root` and overridden for `.dark`, `[data-theme="dark"]`, `[data-theme="dark-dim"]`, and `[data-high-contrast="true"]`.

### Spacing scale (base 8px)

| Token       | Value | Use                                 |
| ----------- | ----- | ----------------------------------- |
| `--space-1` | 4px   | Tight gaps, icon padding            |
| `--space-2` | 8px   | Inline gaps, small padding          |
| `--space-3` | 12px  | Control padding, list spacing       |
| `--space-4` | 16px  | Section padding, dialog padding     |
| `--space-5` | 24px  | Panel body padding                  |
| `--space-6` | 32px  | Dialog padding, large gaps          |
| `--space-7` | 40px  | Panel header height, tab bar height |
| `--space-8` | 48px  | Collapsed panel width               |

Also: `--spacing-unit: 8px`, `--panel-padding-tight`, `--panel-padding`, `--dialog-padding` (aliases into the scale).

### Typography scale

| Token         | Value | Use                    |
| ------------- | ----- | ---------------------- |
| `--text-xs`   | 12px  | Captions, small labels |
| `--text-sm`   | 14px  | Body, form fields      |
| `--text-base` | 16px  | Panel titles, emphasis |
| `--text-lg`   | 18px  | Window title           |
| `--text-xl`   | 20px  | Large headings         |

Classes: `.text-window-title`, `.text-panel-title`, `.text-body`, `.text-small`, `.font-mono` (see `index.css`).

### Radii

| Token            | Value  | Use                               |
| ---------------- | ------ | --------------------------------- |
| `--radius-sm`    | 4px    | Chips, badges, small buttons      |
| `--input-radius` | 8px    | Inputs, primary/secondary buttons |
| `--panel-radius` | 12px   | Panels, dialogs                   |
| `--radius-full`  | 9999px | Pills, avatars                    |

### Borders

| Token                   | Use                   |
| ----------------------- | --------------------- |
| `--border-width`        | 1px default border    |
| `--color-border`        | Default border color  |
| `--color-border-subtle` | Dividers, panel edges |

### Shadows

Use sparingly (dropdowns, dialogs only). No heavy shadows.

| Token         | Use                          |
| ------------- | ---------------------------- |
| `--shadow-sm` | Mode badge, subtle elevation |
| `--shadow-md` | Dialog panel                 |
| `--shadow-lg` | Dropdowns, menus             |

### Semantic colors

| Token                      | Use                                     |
| -------------------------- | --------------------------------------- |
| `--color-app-bg`           | App background                          |
| `--color-surface`          | Cards, inputs, dialogs                  |
| `--color-surface-elevated` | Floating UI, badges                     |
| `--color-panel`            | Side panels, tabs                       |
| `--color-text`             | Primary text                            |
| `--color-text-muted`       | Secondary text                          |
| `--color-accent`           | Primary actions, active tool, selection |
| `--color-accent-hover`     | Primary button hover                    |
| `--color-accent-subtle`    | Active tool background, tab pill        |
| `--color-focus-ring`       | Focus outline (alias to accent)         |
| `--color-success`          | Success state                           |
| `--color-warning`          | Warning state                           |
| `--color-error`            | Error state, destructive actions        |
| `--color-info`             | Info state                              |
| `--color-disabled`         | Disabled controls                       |

---

## 2. Component standards

### Toolbar

- One row or column; height from spacing scale (e.g. `--space-7`).
- Use `role="toolbar"` and `aria-label`.
- Group related actions with separators (vertical rule using `--color-border`).

### Tool button

- Icon (20px) + optional label.
- Active: accent underline or background `--color-accent-subtle`, text `--color-accent`.
- Use `aria-pressed` for toggle state.
- **Tooltip:** always include shortcut when available, e.g. `"Select (V)"`, `"Add point (A)"`. If no shortcut, e.g. `"Perpendicular — select segment first (no shortcut)"`.

### Inspector field row

- Label left (or above); control right.
- Vertical rhythm: `--space-3` between rows.
- Label color: `--color-text-muted` for secondary, `--color-text` for primary.
- Use `.input-base`, `.checkbox-ds`, and tokens for padding/gap.

### Panel

- Use class `panel-chrome` (background, border, radius).
- Header: height `--space-7`, padding horizontal `--space-3`, border-bottom `--color-border-subtle`.
- Body: padding `--panel-padding` (`--space-5`).
- Title: class `text-panel-title`, color `--color-text`.

### Dialog

- Use `DialogShell`: backdrop, focus trap, Escape to close.
- Panel: `panel-chrome`, padding `--dialog-padding`, `--shadow-md`, `--panel-radius`.
- Header: optional; when present, use `text-panel-title` and spacing tokens.

### Toast

- Current pattern: single status message in StatusBar (footer). No toast stack yet.
- If adding toasts: small `panel-chrome` message, optional action, auto-dismiss; `aria-live="polite"`.

### Dropdown / menu

- Trigger + popover with class `panel-chrome dropdown-menu` (padding `--space-2`, `--shadow-lg`).
- Keyboard: Escape to close; optional arrow-key navigation.
- Menu items: padding `--space-2` `--space-3`, hover `--color-gray-200` (light) / `white/10` (dark).

### Tabs

- Tab list: underline or pill for active; active tab uses `--color-accent` (border or background).
- Use `aria-selected` on tab elements.
- Spacing between tabs: `--space-1` or `--space-2`.

### Empty state

- Use `EmptyState` component for “no document”, “select an object”, etc.
- **Compact** variant: panel/inline (message + optional actions).
- **Default** variant: centered, title + description + optional actions, min height 280px.
- Use tokens for gap and padding.

---

## 3. Canvas UI rules

- **Minimal chrome:** Toolstrip compact; icon-first where possible. No decorative borders or heavy shadows on the canvas container.
- **High clarity:** Mode badge readable (use `--color-surface-elevated`, `--shadow-sm`). Rulers and measurements in monospace. Snap and selection in accent.
- **Non-distracting:** Avoid motion and bright accents outside selection/active tool. Use `--color-text-muted` for secondary info (e.g. canvas hint text).

---

## 4. Do's and don'ts

### Do

- Use design tokens for spacing, color, radius, and shadow (e.g. `var(--space-4)`, `var(--color-text-muted)`).
- Use shared classes: `btn-primary`, `btn-secondary`, `btn-destructive`, `input-base`, `panel-chrome`, `focus-outline`, `text-panel-title`, `text-small`.
- Show keyboard shortcut in tooltip for tools and primary actions, e.g. `"Select (V)"`, `"Undo (Ctrl+Z)"`.
- Use `EmptyState` for empty and “select something” states instead of raw paragraph text.
- Keep panel header height and padding consistent (`--space-7`, `--space-3`).
- Use 20px icon size for tool buttons in toolstrip and left Tools panel.

### Don't

- Use arbitrary pixel values for spacing when a token exists (prefer `var(--space-*)`).
- Use heavy shadows; prefer subtle borders and `--shadow-sm` / `--shadow-md` / `--shadow-lg` only where needed.
- Omit shortcut from tooltip when the action has a keyboard shortcut.
- Use playful or craft-store aesthetics; keep tone professional and precise.

---

## 5. Rollout checklist

- [x] Tokens in `index.css`; dark/dark-dim and high-contrast overrides.
- [x] Replace ad-hoc `--color-accent-subtle` / `--color-surface-elevated` with tokens.
- [x] Refactor ToolStackPanel, Panel, DocumentTabs, DialogShell, QuickAccessBar, ConfirmDialog, NewDocumentModal to use tokens.
- [x] Editor shell: consistent spacing, panel headers, icon sizes; EmptyState for no-document and inspector empty; VisualView toolstrip uses ToolButton.
- [x] Shortcut hints on toolstrip and ToolStackPanel.
- [x] RepositoryView: tokens, EmptyState (empty + no search match), loading role="status", error role="alert", focus-outline and aria labels.
- [x] ExportDialog: tokens, checkbox-ds, focus-outline, aria-label on inputs/selects, error role="alert".
- [x] Apply token-based spacing and EmptyState to remaining views (Layout, Parametric, Formula, Generator, Settings, Welcome). TemplatePickerModal and PrintPreviewDialog updated.
- [ ] Optional: shared Toast component; document StatusBar as single-message standard.
- [x] Accessibility: focus-outline and aria-label on controls across views; checkbox-ds; loading/error role="status" and role="alert"; StatusBar (aria-live). Contrast and keyboard nav as needed.
