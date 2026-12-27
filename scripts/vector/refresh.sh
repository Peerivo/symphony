#!/bin/bash
set -eu
umask 022
cd /opt/peerivo/symphony/corpus-worker
dir=/opt/peerivo/symphony-vector-v2
date -u
exec /usr/bin/timeout 600 /usr/bin/nice -n 10 "$dir/venv/bin/python" -B "$dir/runtime/questions.py"
