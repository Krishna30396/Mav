#!/usr/bin/env bash
# Wait (up to 2 min) for "Trust This Computer" to be accepted, then reveal Developer Mode.
for i in $(seq 1 40); do
  out=$(idevicepair pair 2>&1)
  if echo "$out" | grep -q SUCCESS; then echo "$out"; break; fi
  sleep 3
done
idevicepair validate 2>&1
echo "Model: $(ideviceinfo -k ProductType 2>/dev/null)  iOS: $(ideviceinfo -k ProductVersion 2>/dev/null)"
idevicedevmodectl list 2>&1 | head -3
idevicedevmodectl reveal 2>&1
