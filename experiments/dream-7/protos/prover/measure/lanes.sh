#!/bin/bash
# Two lanes, one browser each. Each reads its jobs, one per line, from work/jobs.a and work/jobs.b, until a line says "end".
cd "$(dirname "$0")/.."; lane() { n=0; while true; do n=$((n+1)); while [ "$(wc -l < work/jobs.$1)" -lt $n ]; do sleep 2; done; job=$(sed -n "${n}p" work/jobs.$1); [ "$job" = end ] && break; for i in $(seq 40); do node $job >> work/lane.$1.log 2>&1 && break; sleep 1; done; echo "== done: $job $(date +%T)" >> work/lane.$1.log; done; }
lane a & lane b & wait
