# Setting up in-app updates

PatternSoft **tells users when a new version is out** (`src/services/updates.ts`): once a day it
reads the public GitHub release list and shows a notice with the release notes. That needs no keys.

It can also **install the update itself**: "Install and restart" in the update dialog downloads
the installer for this copy, checks its signature against the public key built into the app,
installs it and restarts (`src-tauri/src/self_update.rs`, `src/services/selfUpdate.ts`). Everything
for that is in place; it switches on at the first release built after you add the update key
below. Until then, and in copies the updater can't replace in place, the dialog keeps its
"Download for …" button.

| Installed with | In-app install |
|---|---|
| Windows installer (setup.exe or .msi), also through winget | yes |
| Windows portable exe, also through Scoop | no: download button |
| macOS .dmg, also through Homebrew | yes |
| Linux AppImage | yes |
| Linux .deb / .rpm | yes (asks for the administrator password) |

The key that signs updates is **not** a code-signing certificate: it is free, made on your own
computer, and only PatternSoft checks it. Windows and macOS still show their unsigned-app warning
the first time; updates installed from inside the app don't.

## 1. Make the update key (once, on your computer)

```bash
npx tauri signer generate -w ~/.tauri/patternsoft-updater.key
```

Choose a password when asked. This writes the private key to `~/.tauri/patternsoft-updater.key`
and the public key to `~/.tauri/patternsoft-updater.key.pub`.

**Keep a backup of the private key and its password somewhere safe** (a password manager). If they
are lost, copies already installed can't verify updates signed with a new key: their users would
have to download the next version by hand once.

**Never commit the private key or its password.**

## 2. Give the keys to GitHub

From the repository folder:

```bash
gh variable set TAURI_UPDATER_PUBKEY < ~/.tauri/patternsoft-updater.key.pub
gh secret set TAURI_SIGNING_PRIVATE_KEY < ~/.tauri/patternsoft-updater.key
gh secret set TAURI_SIGNING_PRIVATE_KEY_PASSWORD
```

The last one asks for the password from step 1. The public key is a variable, not a secret: it
is public by design and ends up inside every copy of the app.

## 3. Release as usual

With the variable and the secret set, `.github/workflows/release.yml`:

1. builds the app with the public key and the update endpoint
   (`https://github.com/DRYTRIX/PatternSoft/releases/latest/download/latest.json`), passed as an
   extra Tauri config file, so builds without the key are unchanged;
2. signs every installer: tauri-action writes a `.sig` next to each, and the steps that change a
   file afterwards (the AppImage's Wayland fix, SignPath signing on Windows) sign it again;
3. in the publish job, writes `latest.json` from the `.sig` files (`scripts/updater-json.mjs`)
   and attaches it. If a platform's signature is missing the release stays a draft, like it does
   for a missing installer.

Copies installed **before** the first release with the key can't install updates in place (they
don't have the public key yet): they show the download button once, and from then on update from
inside the app.

## Checking it

- After the release, `latest.json` is in its assets and
  `https://github.com/DRYTRIX/PatternSoft/releases/latest/download/latest.json` serves it.
- `node scripts/updater-json.mjs <folder with the release files> <version> <download url>` prints
  what the publish job would attach, or names the missing signatures.
- A dry run (Actions → Release → Run workflow) builds the signed files without publishing; the
  `.sig` files are in the workflow artifacts.
