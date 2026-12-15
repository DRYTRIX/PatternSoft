#!/usr/bin/env bash
# Take the Wayland client libraries out of the Linux AppImage, in place.
#
# The AppImage is built on an older Ubuntu and bundles that system's libwayland-*. On newer
# systems (Arch, CachyOS, Fedora…) the host's Mesa/EGL needs the host's own libwayland, and with
# the bundled one WebKit cannot create its EGL display: the window stays blank
# ("Could not create default EGL display: EGL_BAD_PARAMETER", issue #6). Every desktop that can
# run the app has libwayland already (GTK depends on it), so the AppImage uses the system's.
#
# Usage: scripts/fix-appimage.sh path/to/PatternSoft_x.y.z_amd64.AppImage
set -euo pipefail

img="$(realpath "$1")"
version=1.9.1
sha=ed4ce84f0d9caff66f50bcca6ff6f35aae54ce8135408b3fa33abfc3cb384eb0

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

tool="$work/appimagetool-x86_64.AppImage"
curl -fsSL -o "$tool" "https://github.com/AppImage/appimagetool/releases/download/$version/appimagetool-x86_64.AppImage"
echo "$sha  $tool" | sha256sum -c -
chmod +x "$tool"

cd "$work"
"$img" --appimage-extract >/dev/null
removed="$(find squashfs-root -name 'libwayland-*.so*' -print -delete)"
if [ -z "$removed" ]; then
  echo "No bundled libwayland in $(basename "$img"); left as it is."
  exit 0
fi
echo "Removed from the AppImage:"
echo "$removed" | sed 's/^/  /'

# (Without FUSE on the build machine, appimagetool runs from its own extracted copy.)
APPIMAGE_EXTRACT_AND_RUN=1 ARCH=x86_64 "$tool" --no-appstream squashfs-root "$work/out.AppImage" >/dev/null
# Check the result: it unpacks, it still has the app, and the libraries are gone.
mkdir check && cd check
"$work/out.AppImage" --appimage-extract >/dev/null
if [ ! -x squashfs-root/AppRun ] || [ -z "$(find squashfs-root -name patternsoft -type f)" ]; then
  echo "::error::The repacked AppImage is incomplete"
  exit 1
fi
if [ -n "$(find squashfs-root -name 'libwayland-*.so*')" ]; then
  echo "::error::The repacked AppImage still has libwayland"
  exit 1
fi
cd "$work"
mv -f "$work/out.AppImage" "$img"
chmod +x "$img"
echo "Repacked $(basename "$img")"
