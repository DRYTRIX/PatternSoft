# Release checklist

Releases are built by `.github/workflows/release.yml` for:

| Platform            | Runner                                    | Files attached to the release              |
| ------------------- | ----------------------------------------- | ------------------------------------------ |
| Windows x64         | `windows-latest`                          | NSIS `-setup.exe`, `.msi`, portable `.exe` |
| Windows ARM64       | `windows-11-arm`                          | NSIS `-setup.exe`, portable `.exe`         |
| macOS Apple silicon | `macos-latest`                            | `.dmg`, `.app.tar.gz`                      |
| macOS Intel         | `macos-latest` (same job, cross-compiled) | `.dmg`, `.app.tar.gz`                      |
| Linux x64           | `ubuntu-22.04`                            | `.AppImage`, `.deb`, `.rpm`                |
| Linux ARM64         | `ubuntu-22.04-arm`                        | `.AppImage`, `.deb`, `.rpm`                |

Both Macs are built one after the other in one job: GitHub often has no second macOS runner free,
and a job that waits too long for a runner fails without running ("The job was not acquired by
Runner"). If that still happens, re-run the failed job.

The Linux AppImages are repacked without the bundled Wayland libraries by
`scripts/fix-appimage.sh` (issue #6).

Plus `patternsoft-X.Y.Z-checksums.txt` with the SHA-256 of every file.

Branching follows git flow (see [CONTRIBUTING.md](../../CONTRIBUTING.md#branches-git-flow)): a
release is prepared on `release/X.Y.Z` from `develop`, merged into `main`, tagged there, and
merged back into `develop`. The workflow only publishes tags that are on `main`.

## 1. Before you start

- `develop` is green in CI (`.github/workflows/ci.yml` builds every platform on every push).
- Everything that changed is listed under `## [Unreleased]` in `CHANGELOG.md`.

## 2. Start the release branch and prepare

```bash
git switch develop && git pull
git flow release start X.Y.Z              # or: git switch -c release/X.Y.Z develop
npm run release:prepare -- X.Y.Z          # add --dry-run to preview
```

This moves the Unreleased notes into `## [X.Y.Z] – <today>`, leaves an empty Unreleased section,
and sets the version in `package.json`, `package-lock.json`, `src-tauri/tauri.conf.json` and
`src-tauri/Cargo.toml`. Use a pre-release version such as `0.5.0-beta.1` to publish a GitHub
pre-release.

Then check it locally and commit:

```bash
npm run version:check && npm run lint && npm test && npm run build
git add -A && git commit -m "chore(release): vX.Y.Z"
git push -u origin release/X.Y.Z          # CI runs on release branches
```

Optional: run **Actions → Release → Run workflow** on `release/X.Y.Z` for a full dry run. It runs
every check and build and keeps the installers as workflow artifacts, but publishes nothing. Only
release fixes go on this branch from now on, no new features.

## 3. Finish: merge, tag, push

```bash
git flow release finish -m "Release vX.Y.Z" X.Y.Z   # merges into main, tags vX.Y.Z, merges back into develop
git push origin main develop
git push origin vX.Y.Z
```

Push `main` before the tag: the workflow checks that the tag is on `main`. Without git-flow:

```bash
git switch main && git merge --no-ff release/X.Y.Z
git tag -a vX.Y.Z -m "Release vX.Y.Z"
git switch develop && git merge --no-ff main
git branch -d release/X.Y.Z
git push origin main develop && git push origin vX.Y.Z
```

After the release is published, update the package manager manifests on `develop`:

```bash
npm run packaging
git add packaging && git commit -m "chore(packaging): manifests for vX.Y.Z"
```

See [packaging/README.md](../../packaging/README.md) for where each one goes.

## Hotfixes

An urgent fix to the released version goes on a hotfix branch from `main`, not through `develop`:

```bash
git flow hotfix start X.Y.Z               # next patch version, e.g. 0.4.2
# fix, add a CHANGELOG entry, then:
npm run release:prepare -- X.Y.Z
git add -A && git commit -m "chore(release): vX.Y.Z"
git flow hotfix finish -m "Release vX.Y.Z" X.Y.Z
git push origin main develop && git push origin vX.Y.Z
```

## 4. What the workflow does

1. **Check and draft**: fails if the tag doesn't match `package.json` or the version files disagree,
   if CHANGELOG has no `## [X.Y.Z]` section, or if lint, type-check or tests fail. Then it creates
   a _draft_ release with the CHANGELOG section as notes.
2. **Build**: the platforms build in parallel and attach their installers to the draft.
3. **Publish**: once every build succeeded, it adds the checksum file and publishes the release.

If a build fails, the release stays a draft and nobody sees it. Fix the problem and either re-run
the failed jobs, or delete the tag (`git push --delete origin vX.Y.Z && git tag -d vX.Y.Z`), commit
the fix, and tag again: the workflow re-uses the existing draft. A release that is already
published is never overwritten; bump the version instead.

## Not set up yet

- **Code signing.** The workflow signs the Mac apps once the `APPLE_*` secrets are set, and the
  Windows files through SignPath once the `SIGNPATH_*` variables are set; until then they are
  unsigned. See [code-signing.md](code-signing.md). With SignPath on, **approve the signing request
  in SignPath** during the release: the Windows job waits up to four hours for it.
- **In-app updates**: with the update key set, the publish job attaches `latest.json`; check it is
  in the release assets. See [auto-update-setup.md](auto-update-setup.md).
