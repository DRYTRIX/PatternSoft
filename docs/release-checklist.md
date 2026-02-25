# Release checklist

Use this checklist when cutting a new release so the package and GitHub release stay consistent.

1. **Update CHANGELOG.md**
   - Move everything under `## [Unreleased]` into a new section `## [X.Y.Z] – YYYY-MM-DD` (use today’s date).
   - Leave an empty `## [Unreleased]` section at the top for future entries.

2. **Bump version**
   - Set `version` in `package.json` to the new `X.Y.Z`.
   - Run `npm run version:sync` so `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml` stay in sync.
   - Run `npm run version:check` to confirm all three match.

3. **Commit and tag**
   - Commit the version and changelog changes.
   - Create an annotated tag: `git tag -a vX.Y.Z -m "Release vX.Y.Z"`.
   - Push the branch and the tag: `git push && git push origin vX.Y.Z`.

4. **GitHub Release**
   - Pushing a tag matching `v*.*.*` triggers `.github/workflows/release.yml`.
   - The workflow builds the Windows app, extracts release notes from CHANGELOG for that version, generates SHA256 checksums, and creates a GitHub Release with the exe, installers, and checksum file attached.
