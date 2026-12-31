cd /tmp/claude-0/s/136392346579/scratchpad/seven/night19/t2
timeout 150 node node_modules/vitest/vitest.mjs run "$@" --minWorkers=1 --maxWorkers=1 --reporter=verbose 2>&1
