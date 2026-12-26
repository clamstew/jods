#!/bin/bash
cd "$(dirname "$0")/.."; node measure/run.mjs theirsA $(cat work/sample.a) --many 3 --limit 200 --stop 1 --shrink 800 --walks 2 > work/sample.a.log 2>&1 & node measure/run.mjs theirsB $(cat work/sample.b) --many 3 --limit 200 --stop 1 --shrink 800 --walks 2 > work/sample.b.log 2>&1 & wait
