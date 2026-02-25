# Changelog

All notable changes to PatternSoft will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

## [Unreleased]

### Added

- Phase 0: Tauri 2 + React + TypeScript + Vite + Tailwind CSS, ESLint, Prettier, docs
- Phase 1: Pattern repository (IndexedDB CRUD, list, search, add, remove, Open)
- Phase 1: FreeSewing parametric (Florence design, measurement form, generate one/all sizes, save to repo, export SVG, print/PDF)
- Phase 2: Visual canvas editor (piece with points, drag points, grading panel, size selector, add point)
- Phase 2: Visual pattern save/load to repository, Open from repo into Visual view
- Phase 3: Visual export SVG and Print/PDF; SVG import (file) for visual; Escape to clear selection; aria-labels and role="main" for accessibility
- Formula view: Export and Print use shared ExportDialog and PrintPreviewDialog (all formats and print).
- Shared single-size grading constant; LayoutView uses visualEngine getBounds; shared curve/notch/expandBounds in pieceRendering; shared export/print options defaults.
- Unsaved changes indicator: dirty state in SaveContext and "Unsaved changes" in the app bar; Formula, Visual, and Parametric views mark dirty on edit.
- CI: Release notes from CHANGELOG.md; SHA256 checksums on release assets; Rust cache and concurrency in workflows; release checklist in docs.

## [0.1.0] – 2025-02-22

- Initial implementation per plan (Phases 0–3).
