# Code signing

Unsigned apps trigger warnings: Windows SmartScreen shows "Windows protected your PC", and macOS
refuses to open the app until it is right-clicked and opened by hand. The release workflow
(`.github/workflows/release.yml`) is ready to sign both, and skips signing until the certificates
below are set up. Linux packages need no signing; every release has a SHA-256 checksum file.

## macOS: Apple Developer ID

Apple only accepts its own certificates for Mac apps, and there is no free way to get one.

**Until then, the apps are signed ad hoc**: `bundle.macOS.signingIdentity` is `"-"` in
`src-tauri/tauri.conf.json`, a signature without a certificate. It keeps the app intact (an
unsigned app downloaded on Apple silicon can be reported as "damaged"), but macOS still says it
can't check the developer: users open it once, then click **Open Anyway** in System Settings →
Privacy & Security, as the README explains. When the `APPLE_SIGNING_IDENTITY` secret is set, it
takes the place of `"-"` and the apps are signed with the Developer ID instead. No other change is
needed.

To sign with a Developer ID:

1. Join the [Apple Developer Program](https://developer.apple.com/programs/) (USD 99 a year).
2. Create a **Developer ID Application** certificate (Xcode → Settings → Accounts → Manage
   Certificates, or the Certificates page on developer.apple.com with a request from Keychain Access).
3. In Keychain Access, export the certificate with its private key as a `.p12` file with a password,
   then turn it into text: `base64 -i certificate.p12 | pbcopy`.
4. Make an **app-specific password** at [account.apple.com](https://account.apple.com) (Sign-In and
   Security → App-Specific Passwords), for notarization.
5. Add these **repository secrets** (GitHub → Settings → Secrets and variables → Actions → Secrets):

   | Secret | Value |
   | --- | --- |
   | `APPLE_CERTIFICATE` | the base64 text from step 3 |
   | `APPLE_CERTIFICATE_PASSWORD` | the `.p12` password |
   | `APPLE_SIGNING_IDENTITY` | the certificate's name, e.g. `Developer ID Application: Your Name (TEAMID)` |
   | `APPLE_ID` | the Apple ID email of the developer account |
   | `APPLE_PASSWORD` | the app-specific password from step 4 (not the Apple ID password) |
   | `APPLE_TEAM_ID` | the 10-character Team ID from the developer account's Membership page |

The next release signs and notarizes both Mac apps. Without `APPLE_ID`, `APPLE_PASSWORD` and
`APPLE_TEAM_ID` the apps are signed but not notarized, and macOS still warns; the workflow says so.

## Windows: SignPath Foundation (free for open source)

**Status:** SignPath turned down the first application (December 2026) because the project
didn't have enough traction yet. Apply again once it has more users, stars and downloads.

[SignPath Foundation](https://signpath.org) signs open-source projects for free, with a
certificate issued to SignPath Foundation: Windows shows **SignPath Foundation** as the publisher.
Its conditions are on [signpath.org/terms](https://signpath.org/terms). For PatternSoft:

- **Open source, released, maintained**: MIT licence, no closed-source parts, releases on GitHub.
- **Multi-factor authentication** on GitHub and on SignPath for everyone on the team.
- **A code signing policy** on the home page and the download page: the
  [Code signing policy](../../README.md#code-signing-policy) section of the README, linked from every
  release's notes.
- **Privacy**: the anonymous census is described in [privacy.md](../privacy.md), shown on first start
  before anything is sent, and can be turned off there and in Settings.
- **Every release is approved by hand** in SignPath before it is signed.

### Setting it up

1. Apply at [signpath.org/apply](https://signpath.org/apply) with the repository URL.
2. Once accepted, in SignPath: install the SignPath GitHub app on the repository (so SignPath can
   check that the files were built by this repository's GitHub Actions), and paste
   [`.signpath/artifact-configuration.xml`](../../.signpath/artifact-configuration.xml) into the
   project's artifact configuration.
3. Create an API token for a CI user that may submit to the release signing policy.
4. In GitHub → Settings → Secrets and variables → Actions:

   | Kind | Name | Value |
   | --- | --- | --- |
   | Secret | `SIGNPATH_API_TOKEN` | the API token |
   | Variable | `SIGNPATH_ORGANIZATION_ID` | the organization ID (a GUID) |
   | Variable | `SIGNPATH_PROJECT_SLUG` | the project slug, e.g. `PatternSoft` |
   | Variable | `SIGNPATH_SIGNING_POLICY_SLUG` | the signing policy slug, e.g. `release-signing` |

Setting `SIGNPATH_PROJECT_SLUG` turns signing on. On a tag build the Windows job then:

1. builds the installers without attaching them;
2. uploads the NSIS installer, the MSI and the portable exe as one artifact and submits it to SignPath;
3. **waits for you to approve the request** in SignPath (up to four hours), then downloads the signed files;
4. checks each signature and attaches the signed files to the draft release.

Dry runs (running the workflow by hand) are never signed.

**Known gap:** the NSIS installer is signed, but SignPath cannot open it to sign the
`PatternSoft.exe` inside, so the app it installs is not. The MSI and the portable exe are signed
inside and out. SmartScreen checks the downloaded file, so this matters little in practice.

### SmartScreen reputation

A signature removes "Unknown publisher", but a new certificate still starts with no SmartScreen
reputation: the first downloads may still show a warning until enough people have run it.

## Other options for Windows

- **Azure Trusted Signing**: about USD 10 a month. Individuals must be in the USA or Canada;
  organizations need a few years of verifiable history.
- **An OV code-signing certificate** (e.g. Certum, SSL.com, Sectigo): roughly EUR 100–300 a year.
  The private key has to live on a hardware token or a cloud service; pick one with cloud signing
  (SSL.com eSigner, Certum SimplySign) to sign from GitHub Actions, through
  `bundle.windows.signCommand` in `src-tauri/tauri.conf.json`.

A website (TLS) certificate cannot sign programs: it is only valid for websites.
