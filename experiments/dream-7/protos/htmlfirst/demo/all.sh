cd "$(dirname "$0")/.."
timeout 40 node demo/patch.mjs > demo/results/patch.txt 2>&1
timeout 40 node demo/takeover/run.mjs > demo/results/takeover.txt 2>&1
timeout 60 node demo/behaviour.mjs > demo/results/behaviour.txt 2>&1
