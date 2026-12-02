#!/usr/bin/env bash
# Compile MAV without a device. Full log: /tmp/mav-build.log
. ~/.local/share/swiftly/env.sh
export PATH="$HOME/.local/bin:$PATH"
cd "/mnt/c/Users/Srikrishna/Desktop/Design Projects/New folder/mav-ios/MAV"
xtool dev build > /tmp/mav-build.log 2>&1
code=$?
grep -E "error:" /tmp/mav-build.log | sort -u | head -60
tail -5 /tmp/mav-build.log
echo "exit=$code"
