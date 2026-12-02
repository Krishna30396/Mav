#!/usr/bin/env bash
F=/tmp/mav-ext.txt
echo "== extension process lines"
grep -E "^.{24}MAVWidget" $F | cut -c1-380 | head -25
echo "== MAV ActivityKit lines"
grep -E "MAV\((ActivityKit|SessionCore|LiveActivit)" $F | cut -c1-380 | head -15
echo "== chronod / liveactivitiesd about MAV"
grep -E "^.{24}(chronod|liveactivitiesd|SpringBoard)" $F | grep -i -E "error|fail|crash|invalid|not|unable|exit" | cut -c1-380 | sort -u -k4 | head -25
