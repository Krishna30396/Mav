#!/usr/bin/env bash
# Everything the MAVWidget process itself logs, for N seconds.
export USBMUXD_SOCKET_ADDRESS="$(ip route list default | awk '{print $3}'):27015"
timeout "${1:-40}" idevicesyslog --no-colors -p MAVWidget > /tmp/mav-ext.txt 2>&1
wc -l < /tmp/mav-ext.txt
grep -v -E "^\s*$" /tmp/mav-ext.txt | grep -i -E "fault|error|fatal|assert|fail|missing|invalid|expected|unable|could not|precondition" | cut -c1-500 | sort -u -k4 | head -25
echo "--- first lines"
head -30 /tmp/mav-ext.txt | cut -c1-300
