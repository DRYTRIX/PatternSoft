# Package manager manifests

Manifests for installing PatternSoft through the package managers people already use. Each one
downloads the installer from the GitHub release and checks it against the release's checksums.

| Folder | Package manager | Platform | Install command, once accepted |
| --- | --- | --- | --- |
| [`flatpak/`](flatpak/) | [Flathub](https://flathub.org) | Linux x64 and ARM64 | `flatpak install flathub io.github.drytrix.PatternSoft` |
| [`winget/`](winget/) | [winget](https://github.com/microsoft/winget-pkgs) | Windows | `winget install DRYTRIX.PatternSoft` |
| [`scoop/`](scoop/) | [Scoop](https://scoop.sh), Extras bucket | Windows | `scoop bucket add extras` then `scoop install patternsoft` |
| [`homebrew/`](homebrew/) | [Homebrew](https://brew.sh) cask | macOS | `brew install --cask patternsoft` |

**Don't edit these files by hand.** They are written by `scripts/packaging.mjs` from the published
release, including the download hashes:

```bash
npm run packaging            # the version in package.json
npm run packaging -- 0.6.0   # a given release
```

Run it after each release is published, and commit the result on `develop`.

## Submitting for the first time

Each package manager reviews a new app once. After that, updates are mostly automatic.

### Flathub

1. Fork [flathub/flathub](https://github.com/flathub/flathub) and create a branch from
   `new-pr` (not `master`).
2. Copy the three files in `flatpak/` into the root of the fork.
3. Open a pull request against `new-pr`, titled `Add io.github.drytrix.PatternSoft`.
4. Reviewers build it on Flathub's builders and may ask for changes. Because the ID starts with
   `io.github.drytrix`, Flathub verifies the app against the DRYTRIX GitHub account.

After it is accepted the app gets its own repository, `flathub/io.github.drytrix.PatternSoft`. Its
update checker (`x-checker-data` in the manifest) opens a pull request there for every new release.
Copy a regenerated `metainfo.xml` into that repository when you want the release list in the app
store to update too.

To build and run it locally first:

```bash
flatpak install -y flathub org.flatpak.Builder
cd packaging/flatpak
flatpak run org.flatpak.Builder --user --install --force-clean build io.github.drytrix.PatternSoft.yml
flatpak run io.github.drytrix.PatternSoft
flatpak run --command=flatpak-builder-lint org.flatpak.Builder manifest io.github.drytrix.PatternSoft.yml
```

### winget

Copy the three files in `winget/` to `manifests/d/DRYTRIX/PatternSoft/X.Y.Z/` in a fork of
[microsoft/winget-pkgs](https://github.com/microsoft/winget-pkgs), and open a pull request. Or, on
Windows, run `winget validate` on the folder first. For later releases,
[`wingetcreate update`](https://github.com/microsoft/winget-create) or a regenerated set of files
does the same.

The installers are not code-signed yet. winget accepts unsigned installers, but its automated scan
can flag a new, unsigned app for manual review, which takes a few days longer.

### Scoop

Open a pull request that adds `scoop/patternsoft.json` as `bucket/patternsoft.json` to
[ScoopInstaller/Extras](https://github.com/ScoopInstaller/Extras). Scoop uses the portable `.exe`.
Its `checkver` and `autoupdate` fields let the bucket's bot pick up new releases by itself.

### Homebrew

The official cask repository only accepts apps that pass macOS Gatekeeper, so `homebrew/` can only
be submitted to [Homebrew/homebrew-cask](https://github.com/Homebrew/homebrew-cask) once the Mac
builds are signed and notarized (see [code signing](../docs/maintainers/code-signing.md)).

Until then, it can be offered from your own tap:

1. Create a public repository named `DRYTRIX/homebrew-tap`.
2. Add `homebrew/patternsoft.rb` to it as `Casks/patternsoft.rb`.
3. People install it with `brew install --cask drytrix/tap/patternsoft`. They still see the
   "unidentified developer" warning on first start, as with the `.dmg`.
