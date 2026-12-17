# Security policy

## Supported versions

Security fixes go into the latest release. Please update to it before reporting a problem; the
app tells you when a new version is out (Settings → About).

## Reporting a vulnerability

Please **don't** open a public issue. Report it privately through
[GitHub's private vulnerability reporting](https://github.com/DRYTRIX/PatternSoft/security/advisories/new)
instead, with:

- what the problem is and what an attacker could do with it,
- the steps or a file that shows it,
- the PatternSoft version and platform.

You will get an answer within a week. Once a fix is released, the advisory is published with
credit to you, unless you'd rather stay anonymous.

## Scope

PatternSoft is a local desktop app. Things that matter most:

- opening a pattern, backup, measurement or SVG/PDF file that makes the app run code or read or
  write files it shouldn't,
- the release builds and the update check (for example, anything that could make the app offer a
  download that is not from this repository's releases),
- the anonymous usage census sending more than [docs/privacy.md](docs/privacy.md) says.
