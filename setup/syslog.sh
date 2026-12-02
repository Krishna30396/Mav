#!/usr/bin/env bash
# Stream iPhone logs (through the Windows relay) filtered to Live Activity / MAV lines.
export USBMUXD_SOCKET_ADDRESS="$(ip route list default | awk '{print $3}'):27015"
timeout "${1:-120}" idevicesyslog --no-colors 2>&1 \
  | grep --line-buffered -i -E "MAVWidget|world\.mav|ActivityKit|liveactivit|chronod|MAV\[" \
  | grep --line-buffered -v -i "backboardd" > /tmp/mav-syslog.txt
