#!/bin/bash
# At most two browsers: the hidden tests (one worker) and the checker. measure/both.sh "<sets for the tests>" <args of run.mjs>
cd "$(dirname "$0")/.."; sets=$1; shift
( for i in $(seq 90); do node measure/truth.mjs $sets >> work/truth.log 2>&1 && break; done ) & if [ $# -gt 0 ]; then for i in $(seq 90); do node measure/run.mjs "$@"; [ $? -eq 0 ] && break; done; fi; wait; echo "done $(date +%T)"
