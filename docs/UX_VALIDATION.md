# UX Validation & Testing Plan

## Pre-release validation: 5 real-user tasks

Before release, run at least **5 real users** through the following flow. Observe and note: mode confusion, Inspector discoverability, snap reliability, export clarity.

### Task 1: Draft bodice block

- Open or create a visual pattern.
- Use Draft mode and tools (line, add point, curve) to draft a simple bodice block outline.
- **Observe:** Do users find the Tools panel (left) and understand Draft vs Detail? Do they use the heads-up input when drawing lines?

### Task 2: Add seam allowance

- With a piece selected, add seam allowance (Offset tool or Inspector).
- **Observe:** Do users find the seam allowance control in the Inspector? Do they understand the dashed preview?

### Task 3: Export tiled PDF

- Use Export (menu or toolbar) and choose PDF (tiled for home printing).
- **Observe:** Is the export flow clear? Do users understand tiled vs single-page?

### Task 4: Grade 3 sizes

- Add at least 3 sizes in grading; assign grade rules to points.
- Switch to Grade mode and check the overlay.
- **Observe:** Is the grade overlay understandable? Is the Grade rules section in the Inspector discoverable?

### Task 5: Layout on 140 cm fabric

- Open Layout for the pattern. Set fabric width to 140 cm (or equivalent).
- Use Auto Place, then lock/unlock pieces and adjust rotation (e.g. ±1°).
- **Observe:** Is the Fabric setup panel clear? Is “Auto Place” and “Lock” discoverable?

## Checklist (release)

- [ ] No mode confusion (Draft / Detail / Grade labels and behavior clear).
- [ ] Inspector (right panel) discoverable for seam allowance, grading, validation.
- [ ] Snap reliability (cursor snaps as expected; sensitivity setting works).
- [ ] Export clarity (format options and tiled PDF understood).
- [ ] Validation panel: users can run “Validate for Production” and fix errors/warnings.

## Test script (optional)

A one-page test script can be derived from the 5 tasks above and handed to a facilitator for moderated usability sessions.
