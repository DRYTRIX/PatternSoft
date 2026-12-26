# Package manager manifests

Manifests for installing PatternSoft through the package managers people already use. Each one
downloads the installer from the GitHub release and checks it against the release's checksums.

| Folder | Package manager | Platform | Install command, once accepted |
| --- | --- | --- | --- |
| [`flatpak/`](flatpak/) | [Flathub](https://flathub.org) | Linux x64 and ARM64 | `flatpak install flathub io.github.drytrix.PatternSoft` |
| [`winget/`](winget/) | [winget](https://github.com/microsoft/winget-pkgs) | Windows | `winget install DRYTRIX.PatternSoft` |
| [`scoop/`](scoop/) | [Scoop](https://scoop.sh), [own bucket](https://github.com/DRYTRIX/scoop-bucket) for now | Windows | `scoop bucket add drytrix https://github.com/DRYTRIX/scoop-bucket` then `scoop install drytrix/patternsoft` |
| [`aur/`](aur/) | [AUR](https://aur.archlinux.org) (Arch, Manjaro, EndeavourOS) | Linux x64 and ARM64 | `yay -S patternsoft-bin` (or any AUR helper) |
| [`homebrew/`](homebrew/) | [Homebrew](https://brew.sh) cask, [own tap](https://github.com/DRYTRIX/homebrew-tap) for now | macOS | `brew install --cask drytrix/tap/patternsoft` |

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

**The manifest in `flatpak/` can't be submitted to Flathub as it is.** Flathub's
[requirements](https://docs.flathub.org/docs/for-app-authors/requirements) say that open-source
apps must be built entirely from source, so repackaging the release `.deb` is not accepted. Its
policy also forbids manifests written with AI tools and pull requests opened by AI agents, so the
Flathub manifest has to be written and submitted by a person.

What a submission needs:

1. A manifest that builds the app from source: the Rust crates and npm packages are downloaded
   ahead of the build with [flatpak-builder-tools](https://github.com/flatpak/flatpak-builder-tools)
   (`flatpak-cargo-generator` and `flatpak-node-generator`), because the build runs offline. The
   `.desktop` and `metainfo.xml` files here can be reused.
2. A fork of [flathub/flathub](https://github.com/flathub/flathub) with "Copy the master branch only"
   unchecked, a branch from `new-pr`, and a pull request against `new-pr` titled
   `Add io.github.drytrix.PatternSoft`. Keep the pull request template.
3. Explain the `--share=network` permission in the pull request (the update check and the census).

Flathub also asks for "evidence of real-world use", so it is worth waiting until the app has more
users. The manifest here still works for a local build and a `.flatpakref` of your own:

```bash
flatpak install -y flathub org.flatpak.Builder
cd packaging/flatpak
flatpak run org.flatpak.Builder --user --install --force-clean build io.github.drytrix.PatternSoft.yml
flatpak run io.github.drytrix.PatternSoft
flatpak run --command=flatpak-builder-lint org.flatpak.Builder manifest io.github.drytrix.PatternSoft.yml
```

### winget

Copy the three files in `winget/` to `manifests/d/DRYTRIX/PatternSoft/X.Y.Z/` in a fork of
[microsoft/winget-pkgs](https://github.com/microsoft/winget-pkgs), and open a pull request, one
version per pull request. The first time, the bot asks you to accept Microsoft's Contributor
License Agreement by commenting on the pull request. Or, on Windows, run `winget validate` on the
folder first. For later releases,
[`wingetcreate update`](https://github.com/microsoft/winget-create) or a regenerated set of files
does the same.

The installers are not code-signed yet. winget accepts unsigned installers, but its automated scan
can flag a new, unsigned app for manual review, which takes a few days longer.

### Scoop

The [Extras](https://github.com/ScoopInstaller/Extras) bucket wants a package request issue first,
and the request form asks for proof that the app is "reasonably well-known and widely used". Once
the app has that, open the issue, and after a maintainer agrees, a pull request that adds
`scoop/patternsoft.json` as `bucket/patternsoft.json`, titled `patternsoft: Add version X.Y.Z`.
Scoop uses the portable `.exe`. Its `checkver` and `autoupdate` fields let the bucket's bot pick up
new releases by itself.

Until then it is offered from our own bucket,
[DRYTRIX/scoop-bucket](https://github.com/DRYTRIX/scoop-bucket):
`scoop bucket add drytrix https://github.com/DRYTRIX/scoop-bucket` then
`scoop install drytrix/patternsoft`. Its Excavator workflow updates the manifest by itself once a
day, so it needs no copy from here after a release.

### AUR

`aur/` holds `patternsoft-bin`, which repackages the release `.deb` (the usual way for Tauri apps
on the AUR). Publishing needs your own AUR account, so it is done by you, not from CI:

1. Create an account on [aur.archlinux.org](https://aur.archlinux.org/register) and add your SSH
   public key under My Account.
2. Publish the package (the first push creates it):

   ```bash
   git clone ssh://aur@aur.archlinux.org/patternsoft-bin.git
   cp packaging/aur/PKGBUILD packaging/aur/.SRCINFO patternsoft-bin/
   cd patternsoft-bin
   git add PKGBUILD .SRCINFO
   git commit -m "patternsoft-bin 0.7.2-1"
   git push
   ```

3. For each release: `npm run packaging`, copy the two files again, commit and push.

If you have an Arch system or container at hand, check it first with `makepkg -si` in the folder
and `namcap PKGBUILD`. You may want to add your e-mail address to the `# Maintainer:` line; the AUR
shows it on the package page.


The official cask repository only accepts apps that pass macOS Gatekeeper, so `homebrew/` can only
be submitted to [Homebrew/homebrew-cask](https://github.com/Homebrew/homebrew-cask) once the Mac
builds are signed and notarized (see [code signing](../docs/maintainers/code-signing.md)).

Until then it is offered from our own tap,
[DRYTRIX/homebrew-tap](https://github.com/DRYTRIX/homebrew-tap):
`brew install --cask drytrix/tap/patternsoft`. People still see the "unidentified developer"
warning on first start, as with the `.dmg`. The tap's Update workflow updates the cask's version
and hashes by itself once a day, and its Check workflow runs `brew style` on every push.
