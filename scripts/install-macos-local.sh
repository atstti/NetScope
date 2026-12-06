#!/bin/bash
set -euo pipefail

if [[ "$(uname -s)" != Darwin ]]; then
  printf '%s\n' 'この手順は macOS 用です。' >&2
  exit 1
fi

case "$(uname -m)" in
  arm64)
    arch=arm64
    node_sha=fceeebf57c1f4f18aa6aa92114e60e3a55fa8a31210fffac52a2886b24a957c6
    ;;
  x86_64)
    arch=x64
    node_sha=fea7684ed898b204119a840a8283e7062eb61c5a185c1965996d2ebfc36ef666
    ;;
  *) exit 2 ;;
esac

source_dir=$(cd -- "$(dirname -- "$0")/.." && pwd)
install_dir=${1:-"$HOME/Applications"}
work_dir=$(mktemp -d "${TMPDIR:-/tmp}/netscope-local.XXXXXXXX")
staging=''
cleanup() {
  if [[ -n "$staging" ]]; then rm -rf "$staging"; fi
  rm -rf "$work_dir"
}
trap cleanup EXIT

node_version=v24.23.0
node_dist="node-$node_version-darwin-$arch"
node_archive="$work_dir/$node_dist.tar.gz"
printf '%s\n' 'ビルドに使う Node.js を一時フォルダに取得しています。'
/usr/bin/curl -fLsS --retry 3 "https://nodejs.org/dist/$node_version/$node_dist.tar.gz" -o "$node_archive"
printf '%s  %s\n' "$node_sha" "$node_archive" | /usr/bin/shasum -a 256 -c -
/usr/bin/tar -xzf "$node_archive" -C "$work_dir"
export PATH="$work_dir/$node_dist/bin:$PATH"

cd "$source_dir"
printf '%s\n' 'この Mac 用の NetScope.app を作成しています。'
npm ci
npm run build
CSC_IDENTITY_AUTO_DISCOVERY=false node_modules/.bin/electron-builder --mac --dir "--$arch" \
  --publish never "--config.directories.output=$work_dir/build" \
  --config.mac.identity=- --config.mac.hardenedRuntime=false --config.mac.notarize=false

suffix=''
if [[ "$arch" == arm64 ]]; then suffix=-arm64; fi
built_app="$work_dir/build/mac$suffix/NetScope.app"
mkdir -p "$install_dir"
staging=$(mktemp -d "$install_dir/.netscope-stage.XXXXXXXX")
/usr/bin/ditto "$built_app" "$staging/NetScope.app"
/usr/bin/codesign --verify --deep --strict --verbose=2 "$staging/NetScope.app"

destination="$install_dir/NetScope Local.app"
backup=''
if [[ -e "$destination" || -L "$destination" ]]; then
  backup=$(mktemp -d "$install_dir/.netscope-backup.XXXXXXXX")
  mv "$destination" "$backup/NetScope Local.app"
fi
if ! mv "$staging/NetScope.app" "$destination"; then
  if [[ -n "$backup" ]]; then mv "$backup/NetScope Local.app" "$destination"; fi
  exit 1
fi
if [[ -n "$backup" ]]; then printf '前のローカル版のバックアップ: %s\n' "$backup"; fi
printf 'NetScope をインストールしました: %s\n' "$destination"
