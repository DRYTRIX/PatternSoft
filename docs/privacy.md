# Privacy and install census

PatternSoft keeps your patterns, measurements and files on your own computer. It has no account
and no cloud storage.

The desktop app shares an **anonymous install census** so the maintainer can see roughly how many
people use PatternSoft, which versions and systems they run, and which parts of the app get used.
Sharing is **on by default**. On first start the app says so in a notice, and sends nothing (no
census and no update check) until that notice is closed; it can turn both off. Later, turn it off
under **Settings → Privacy → Share anonymous usage statistics**.

The web (browser) build never sends anything.

## Endpoint

Pings go to the first-party census receiver that TimeTracker and the Jullix Home Assistant
integration also use:

`https://analytics.timetracker.drytrix.com/v1/ping`

There is no shared secret in the app, and the statistics on the receiver are private. The
receiver looks up a country from the IP address of the message, on the server itself; your IP address
is not stored with the install record.

## When it is sent

- `first_seen`: once, the first time the app runs with sharing on.
- `heartbeat`: at most once a day while the app is used.
- `upgraded`: once after you install a new version.
- `goodbye`: once, when you turn sharing off.

## What is sent

A fixed JSON message (`schema_version` 3, `app: patternsoft`). Every value comes from a fixed
list; anything else is dropped before sending.

| Field | Meaning |
|-------|---------|
| `install_id` | A random ID made on this computer. Not linked to you, your name or your patterns. |
| `event` | `first_seen`, `heartbeat`, `upgraded` or `goodbye` |
| `app_version` / `previous_version` | e.g. `v0.5.0` (`previous_version` only on `upgraded`) |
| `install_method` | `native` (installer), `binary` (AppImage or portable exe), `deb`, `rpm` |
| `platform` / `architecture` | `Windows` / `Darwin` / `Linux`, and `x86_64` / `aarch64` |
| `release_channel` | `stable`, or `beta` for pre-releases |
| `locale` | Your system language, e.g. `nl_BE` |
| `dims.os_version` | Operating system `major.minor`: macOS version, Windows `10.0` or `11.0`, or the Linux kernel |
| `dims.units` | `cm`, `mm` or `in` |
| `dims.pattern_count_bucket` | How many saved patterns, as a range: `0`, `1-5`, `6-20`, `21-100`, `101+` |
| `dims.garments` | Which of bodice, skirt, sleeve, dress, circle skirt, flounce, trousers, or a pattern drawn from scratch you made in the last 30 days |
| `dims.exports` | Which export types (PDF, tiled PDF, SVG, DXF, HP-GL, tech pack, print, PNG, EPS, OBJ) you used in the last 30 days |
| `dims.features` | Which of grading, cutting layout, photo tracing, body measurements, seam check, 3D preview you used in the last 30 days |

The app only keeps the name of each item and when it was last used, for those 30 days.

## What is never sent

- Pattern names, notes, pieces or shapes
- Body measurements or profile names
- File names, folders or paths
- Exact counts (only the ranges above)
- Anything you type

## How to turn it off

**Settings → Privacy → Share anonymous usage statistics.** Turning it off sends one `goodbye`,
deletes the locally recorded usage, and stops all further pings. The random install ID is kept,
so turning sharing back on later doesn't count as a new install.

## Checking for new versions

Separately from the census, the desktop app looks for a newer PatternSoft once a day (and when you
press **Check for updates** under Settings → About). It reads the public release list at
`https://api.github.com/repos/DRYTRIX/PatternSoft/releases`, the same information anyone sees on the
releases page. The request carries no install ID, settings or pattern data; like any web request it
reaches GitHub from your IP address. Nothing is downloaded or installed unless you click
**Download**, which opens the installer in your browser.

Turn it off under **Settings → About → Check for new versions automatically**. The code is in
`src/services/updates.ts` and `src-tauri/src/updates.rs`.

## Code

The code is in `src/services/census.ts` (what is sent) and `src-tauri/src/census.rs` (sending it).
