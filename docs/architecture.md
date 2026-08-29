# PatternSoft architecture

## High-level

- **Desktop shell**: Tauri 2 (single window; UI served from Vite dev server or bundled `dist/`).
- **UI**: React app with shell (layout, nav), Repository view, Visual editor, Formula view, Export.
- **Core**: Repository service (CRUD, metadata), Vector/grading engine, Export service.
- **Data**: Local store (SQLite or IndexedDB) for repository metadata; project files (JSON) for visual and formula patterns.

## Layers

1. **Shell / Layout** — Menu, sidebar, pattern list, active view.
2. **Repository** — List, search, add, remove patterns; open a visual or formula draft.
3. **Visual** — Canvas for pieces (points, curves), grading table, generate sizes, save to repo.
4. **Export** — SVG/PDF from a visual or formula pattern; print layout.

## Key files (to create)

- Frontend: `src/App.tsx`, `src/views/`, `src/components/`, `src/hooks/`, `src/services/`
- Tauri: `src-tauri/src/lib.rs` (commands), `src-tauri/capabilities/`
- Data: SQL schema, JSON schema for visual project file

See the main plan for the full diagram and phase breakdown.
