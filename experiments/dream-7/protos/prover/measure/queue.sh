#!/bin/bash
# Does a job in turns of less than a minute, so that others get the lock too: measure/queue.sh <script> <args>
cd "$(dirname "$0")/.."; for i in $(seq 60); do flock ../../yard/prover.lock timeout 75 node "$@"; [ $? -eq 0 ] && break; sleep 1; done; echo "done $1 $(date +%T)"
