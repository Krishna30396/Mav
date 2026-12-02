#!/usr/bin/env bash
# Wait up to ~3 min for the iPhone to appear through Apple's Windows service.
export USBMUXD_SOCKET_ADDRESS="$(ip route list default | awk '{print $3}'):27015"
echo "relay: $USBMUXD_SOCKET_ADDRESS"
for i in $(seq 1 60); do
  id=$(idevice_id -l 2>/dev/null | head -1)
  if [ -n "$id" ]; then
    name=$(ideviceinfo -k DeviceName 2>&1)
    echo "device: $id  name: $name"
    case "$name" in *ERROR*|*rror*) ;; *) exit 0 ;; esac
  fi
  sleep 3
done
echo "timed out"; idevice_id -l; ideviceinfo -k DeviceName 2>&1
