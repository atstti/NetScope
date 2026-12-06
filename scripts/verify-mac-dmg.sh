#!/bin/bash
set -euo pipefail

dmg=${1:?Provide the DMG path}
arch=${2:?Provide arm64 or x86_64}
mode=${3:-distribution}
case "$arch" in arm64|x86_64) ;; *) exit 2 ;; esac
case "$mode" in distribution|development|audit) ;; *) exit 2 ;; esac

work=$(mktemp -d)
mountpoint="$work/image"
mkdir "$mountpoint"
mounted=false
cleanup() {
  if "$mounted"; then
    hdiutil detach "$mountpoint" -quiet || return
  fi
  rm -rf "$work"
}
trap cleanup EXIT

hdiutil verify "$dmg"
hdiutil attach "$dmg" -readonly -nobrowse -mountpoint "$mountpoint"
mounted=true

app="$mountpoint/NetScope.app"
executable=$(/usr/libexec/PlistBuddy -c 'Print CFBundleExecutable' "$app/Contents/Info.plist")
actual=$(lipo -archs "$app/Contents/MacOS/$executable")
printf 'Executable architecture: %s\n' "$actual"
[[ "$actual" == "$arch" ]]

if [[ "$mode" == audit ]]; then
  status=0
  codesign --display --verbose=4 "$app" || status=1
  codesign --verify --deep --strict --verbose=2 "$app" || status=1
  spctl --assess --type execute --verbose=4 "$app" || status=1
  xcrun stapler validate "$dmg" || status=1
  spctl --assess --type open --context context:primary-signature --verbose=4 "$dmg" || status=1
  exit "$status"
fi

codesign --verify --deep --strict --verbose=2 "$app"
if [[ "$mode" == distribution ]]; then
  developer_id='anchor apple generic and certificate leaf[field.1.2.840.113635.100.6.1.13] exists'
  codesign --verify --strict -R="$developer_id" "$app"
  codesign --verify --strict -R="$developer_id" "$dmg"
  xcrun stapler validate "$dmg"
  spctl --assess --type open --context context:primary-signature --ignore-cache --verbose=4 "$dmg"
  spctl --assess --type execute --ignore-cache --verbose=4 "$app"
fi

if [[ "$(uname -m)" == "$arch" ]]; then
  ditto "$app" "$work/NetScope.app"
  NETSCOPE_TEST_EXECUTABLE="$work/NetScope.app/Contents/MacOS/$executable" npm run test:desktop
fi
