#!/usr/bin/env bash
# Installs the newest Medsis on Linux:  curl -fsSL https://rohans358.github.io/medsis/install.sh | bash
# Debian, Ubuntu and the like get the .deb (asks for your password), others the AppImage in your own folder.
set -euo pipefail

main() {
  local releases=https://github.com/RohanS358/medsis/releases tag version file dir
  [ "$(uname -s)" = Linux ] || { echo "This is for Linux. For Windows, macOS and Android: $releases/latest" >&2; exit 1; }
  [ "$(uname -m)" = x86_64 ] || { echo "Medsis needs a 64-bit Intel or AMD computer. This one is $(uname -m)." >&2; exit 1; }
  tag=$(curl -fsSLo /dev/null -w '%{url_effective}' "$releases/latest"); tag=${tag##*/}; version=${tag#v}
  [[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "The newest version could not be found at $releases" >&2; exit 1; }
  if command -v apt-get > /dev/null; then file=Medsis-$version-linux-amd64.deb; else file=Medsis-$version-linux-x86_64.AppImage; fi

  # Not in /tmp, which is often kept in memory: the file is about 700 MB.
  mkdir -p "$HOME/.cache"; dir=$(mktemp -d "$HOME/.cache/medsis-install.XXXXXX"); trap "rm -rf '$dir'" EXIT
  echo "Downloading Medsis $version, about 700 MB"
  curl -fL --retry 3 --progress-bar -o "$dir/$file" "$releases/download/$tag/$file"
  curl -fsSL "$releases/download/$tag/SHA256SUMS-linux.txt" | grep -F "  $file" > "$dir/sum"
  (cd "$dir" && sha256sum --check --quiet sum) || { echo "The download is damaged. Nothing was installed. Please try again." >&2; exit 1; }

  if [[ $file == *.deb ]]; then
    local sudo=sudo; [ "$(id -u)" != 0 ] || sudo=
    echo "Installing. Your computer may ask for your password."
    $sudo apt-get install -y "$dir/$file" < /dev/null
    echo "Medsis $version is installed. Open it from your apps, or type: medsis"
  else
    local app=$HOME/.local/bin/Medsis.AppImage share=${XDG_DATA_HOME:-$HOME/.local/share}
    mkdir -p "$HOME/.local/bin" "$share/applications" "$share/icons"
    chmod +x "$dir/$file"; mv -f "$dir/$file" "$app"
    curl -fsSLo "$share/icons/medsis.svg" https://rohans358.github.io/medsis/logo.svg || true
    printf '%s\n' '[Desktop Entry]' Type=Application Name=Medsis 'Comment=Understand your medical papers offline' "Exec=\"$app\"" "Icon=$share/icons/medsis.svg" 'Categories=Utility;' > "$share/applications/medsis.desktop"
    echo "Medsis $version is installed. Open it from your apps, or type: $app"
    grep -q 'libfuse\.so\.2' <<< "$(PATH=$PATH:/sbin:/usr/sbin ldconfig -p)" || echo "It needs FUSE 2 to start. On Fedora: sudo dnf install fuse-libs. On Arch: sudo pacman -S fuse2"
  fi
  echo "The first time it opens, it downloads its AI by itself: 2.7 GB, once."
}
main # last, so that half a download of this file does nothing
