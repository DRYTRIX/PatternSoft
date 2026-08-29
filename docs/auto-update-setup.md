# Setting up auto-update

PatternSoft doesn't check for updates today — users have to notice a new release on GitHub and
reinstall manually. Tauri's updater plugin can fix this, but it needs one manual, one-time step
(generating a signing keypair and storing the private half as a secret) that can't be done from
inside a coding session — so this is a runbook to follow when ready, not something wired up
automatically.

This was deliberately **not** wired into `tauri.conf.json`/`Cargo.toml`/`release.yml` directly:
those files are load-bearing for every build, and getting the updater config subtly wrong (a bad
`pubkey`, a manifest step CI can't actually produce) would only surface at the next tag push —
the worst time to discover it. This doc gives you the exact, verified steps instead.

## 1. Generate a signing keypair (one time, local machine)

```bash
npm run tauri signer generate -- -w ~/.tauri/patternsoft.key
```

This prints a **public key** to the terminal and writes the **private key** to
`~/.tauri/patternsoft.key` (pick any path outside the repo). You'll be prompted for a password —
remember it, you'll need it again below.

**Never commit the private key or its password to the repo.**

## 2. Add the public key to `tauri.conf.json`

Add an `updater` block under `"plugins"`:

```json
"plugins": {
  "updater": {
    "active": true,
    "endpoints": [
      "https://github.com/DRYTRIX/PatternSoft/releases/latest/download/latest.json"
    ],
    "pubkey": "PASTE_THE_PUBLIC_KEY_FROM_STEP_1_HERE"
  }
}
```

## 3. Add the two dependencies

```bash
npm install @tauri-apps/plugin-updater @tauri-apps/plugin-process
```

`src-tauri/Cargo.toml`:

```toml
tauri-plugin-updater = "2"
tauri-plugin-process = "2"
```

`src-tauri/src/lib.rs`, in `run()`'s builder chain:

```rust
.plugin(tauri_plugin_updater::Builder::new().build())
.plugin(tauri_plugin_process::init())
```

Add the matching capability permissions to `src-tauri/capabilities/default.json`'s
`"permissions"` array: `"updater:default"`, `"process:default"`.

## 4. Add a "Check for updates" action

A minimal version, e.g. in `SettingsView.tsx`'s About section:

```ts
import { check } from '@tauri-apps/plugin-updater'
import { relaunch } from '@tauri-apps/plugin-process'

async function checkForUpdate() {
  const update = await check()
  if (!update) return // already on the latest version
  await update.downloadAndInstall()
  await relaunch()
}
```

## 5. Store the private key as a GitHub secret

In the repo's Settings → Secrets and variables → Actions, add:

- `TAURI_SIGNING_PRIVATE_KEY` — the **contents** of the private key file from step 1.
- `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` — the password you set in step 1.

## 6. Sign release artifacts and publish `latest.json` in CI

`.github/workflows/release.yml` currently runs `npm run tauri:build` directly and attaches the
resulting installers to a GitHub Release (see [release-checklist.md](release-checklist.md)) — it
does not yet produce the signed `latest.json` manifest the updater's `endpoints` URL expects.
Two ways to add that, in increasing order of effort:

- **Switch the build step to [`tauri-apps/tauri-action`](https://github.com/tauri-apps/tauri-action)**,
  which builds, signs, and generates `latest.json` automatically when
  `TAURI_SIGNING_PRIVATE_KEY`/`TAURI_SIGNING_PRIVATE_KEY_PASSWORD` are present as env vars on the
  step. This replaces the current "Build desktop app" step and is the path Tauri's own docs
  recommend — but it's a real change to a currently-working, tested release pipeline, so treat it
  as its own reviewed change, not a drive-by edit.
- **Keep the current build step** and add `npm run tauri signer sign` on each output artifact plus
  a small script that writes `latest.json` (version, `pub_date`, per-platform URL + signature) by
  hand. More control, more to maintain yourself.

Verify end-to-end on a real (test) release before relying on it: tag a pre-release, confirm
`latest.json` is attached and reachable at the configured endpoint URL, and confirm an older
installed build actually offers the update.
