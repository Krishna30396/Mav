#!/usr/bin/env bash
# One-time system packages for building MAV with xtool inside WSL Ubuntu.
# Swift 6.4.3 and xtool are already installed in your user folder; this only adds
# the libraries they need (requires your Ubuntu password once).
set -e
sudo apt-get update
sudo apt-get -y install \
  binutils-gold unzip zip gnupg2 libc6-dev libcurl4-openssl-dev libgcc-15-dev \
  libpython3-dev libstdc++-15-dev libxml2-dev libncurses-dev libz3-dev pkg-config zlib1g-dev \
  usbmuxd libimobiledevice-utils
. ~/.local/share/swiftly/env.sh
swift --version
xtool --help | head -3
echo "Done. Next: download Xcode 27.1 .xip, then run: xtool setup"
