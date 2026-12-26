#!/bin/bash
# the correct versions of the apps in the sample, checked in full; then the bugs of the sample again whose check ended at something the correct version has too
cd "$(dirname "$0")/.."
node measure/run.mjs solsA preact-timers react-concert preact-orders preact-packing jods-packing react-expenses lit-html-pocket jods-expenses --many 3 --limit 200 --shrink 500 --walks 2 > work/sols.a.log 2>&1 &
node measure/run.mjs solsB react-bikes react-repairs jods-sketch jods-prices react-camp plain-repairs plain-bikes jods-pocket --many 3 --limit 200 --shrink 500 --walks 2 > work/sols.b.log 2>&1 & wait
node measure/run.mjs theirsC $(node measure/sample.mjs again) --many 4 --limit 120 --shrink 500 --walks 2 > work/sample.c.log 2>&1
