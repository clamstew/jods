# bash tests.sh [folders]: runs the tests of jods, unchanged, on this branch and counts per folder.
cd "$(dirname "$0")/../.." || exit 1
out=$(mktemp); [ $# = 0 ] && set -- html element core list stream batch batch.test.ts
npx vitest run "${@/#/src/__tests__/}" --minWorkers=1 --maxWorkers=2 --reporter=json --outputFile="$out" >/dev/null 2>&1
node -e '
const d = JSON.parse(require("fs").readFileSync(process.argv[1])), c = {}, bad = [];
for (const f of d.testResults) { const n = f.name.split("__tests__/")[1], k = n.split("/")[0]; c[k] ??= [0, 0];
  for (const t of f.assertionResults) if (t.status === "passed") c[k][0]++; else if (t.status === "failed") { c[k][1]++; bad.push(n + " | " + t.title + " | " + t.failureMessages[0].split("\n")[0].slice(0, 160)); }
  if (!f.assertionResults.length) bad.push(n + " did not run"); }
for (const k in c) console.log(k, c[k][0], "of", c[k][0] + c[k][1]);
console.log(bad.join("\n"));' "$out"; rm -f "$out"
