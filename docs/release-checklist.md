# Release checklist

Releases are built by `.github/workflows/release.yml` for:

| Platform            | Runner                          | Files attached to the release              |
| ------------------- | ------------------------------- | ------------------------------------------ |
| Windows x64         | `windows-latest`                | NSIS `-setup.exe`, `.msi`, portable `.exe` |
| macOS Apple silicon | `macos-latest`                  | `.dmg`, `.app.tar.gz`                      |
| macOS Intel         | `macos-latest` (cross-compiled) | `.dmg`, `.app.tar.gz`                      |
| Linux x64           | `ubuntu-22.04`                  | `.AppImage`, `.deb`, `.rpm`                |

Plus `patternsoft-X.Y.Z-checksums.txt` with the SHA-256 of every file.

## 1. Before you start

- `main` is green in CI (`.github/workflows/ci.yml` builds all four platforms on every push).
- Optional: run **Actions → Release → Run workflow** on `main` for a full dry run. It runs every
  check and build and keeps the installers as workflow artifacts, but publishes nothing.
- Everything that changed is listed under `## [Unreleased]` in `CHANGELOG.md`.

## 2. Prepare

```bash
npm run release:prepare -- X.Y.Z          # add --dry-run to preview
```

This moves the Unreleased notes into `## [X.Y.Z] – <today>`, leaves an empty Unreleased section,
and sets the version in `package.json`, `package-lock.json`, `src-tauri/tauri.conf.json` and
`src-tauri/Cargo.toml`. Use a pre-release version such as `0.5.0-beta.1` to publish a GitHub
pre-release.

Then check it locally:

```bash
npm run version:check && npm run lint && npm test && npm run build
```

## 3. Commit, tag, push

```bash
git add -A && git commit -m "chore(release): vX.Y.Z"
git tag -a vX.Y.Z -m "Release vX.Y.Z"
git push && git push origin vX.Y.Z
```

## 4. What the workflow does

1. **Check and draft**: fails if the tag doesn't match `package.json` or the version files disagree,
   if CHANGELOG has no `## [X.Y.Z]` section, or if lint, type-check or tests fail. Then it creates
   a _draft_ release with the CHANGELOG section as notes.
2. **Build**: the four platforms build in parallel and attach their installers to the draft.
3. **Publish**: once every build succeeded, it adds the checksum file and publishes the release.

If a build fails, the release stays a draft and nobody sees it. Fix the problem and either re-run
the failed jobs, or delete the tag (`git push --delete origin vX.Y.Z && git tag -d vX.Y.Z`), commit
the fix, and tag again: the workflow re-uses the existing draft. A release that is already
published is never overwritten; bump the version instead.

## Not set up yet

- **Code signing.** Windows SmartScreen and macOS Gatekeeper warn on first launch. For macOS,
  add the `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, `APPLE_ID`,
  `APPLE_PASSWORD` and `APPLE_TEAM_ID` secrets and pass them as `env` to the tauri-action step
  (see the Tauri "macOS code signing" guide). For Windows, set `certificateThumbprint` in
  `tauri.conf.json` or use Azure Trusted Signing.
- **Auto-update**: see [auto-update-setup.md](auto-update-setup.md).
- **Linux ARM64**: add `ubuntu-22.04-arm` to the build matrix if the repository can use GitHub's
  ARM runners.
