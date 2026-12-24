// Scores one run, and keeps the app and the result.
//   node bench/agents/score.mjs <id> --transcript <output of claude -p --verbose --output-format stream-json>
//   node bench/agents/score.mjs <id> --tokens 81234 --output-tokens 20123
import { cpSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { check } from "./check.mjs";
import { changeLedger, readLedger, work, writeJson } from "./lib.mjs";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    transcript: { type: "string" },
    tokens: { type: "string" },
    "output-tokens": { type: "string" },
    clean: { type: "boolean" }, // deletes the folder of the builder afterwards
  },
});
const [id] = positionals;
const run = readLedger().find((run) => run.id === id);
if (!run) {
  console.error("Give the id that new-run.mjs has printed.");
  process.exit(1);
}

/** Tokens, and paths outside of the folder that the builder has named in a tool call. */
function readTranscript(file) {
  const lines = readFileSync(file, "utf8")
    .split("\n")
    .filter((line) => line.startsWith("{"))
    .map((line) => JSON.parse(line));
  const end = lines.findLast((line) => line.type === "result");
  if (!end) throw new Error(`${file} has no result, so the builder did not finish`);
  const { usage } = end;
  const outside = new Set();
  const calls = lines
    .filter((line) => line.type === "assistant")
    .flatMap((line) => line.message.content)
    .filter((part) => part.type === "tool_use");
  for (const { input } of calls) {
    const { content, new_string, old_string, ...rest } = input; // code is not a path
    const paths = JSON.stringify(rest).match(/(?<![\w.:/<-])(?:\/(?:home|root|tmp|opt|usr|etc|var)\b|\.\.\/)[^\s"'\\;)]*/g);
    for (const path of paths ?? []) if (!path.startsWith(run.folder)) outside.add(path);
  }
  const input =
    usage.input_tokens + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0);
  return {
    tokens: input + usage.output_tokens,
    outputTokens: usage.output_tokens,
    dollars: end.total_cost_usd,
    turns: end.num_turns,
    seconds: Math.round(end.duration_ms / 1000),
    finished: end.subtype === "success" && !end.is_error,
    outside: [...outside],
  };
}

const number = (text) => (text ? Number(text) : null);
const effort = values.transcript
  ? readTranscript(values.transcript)
  : { tokens: number(values.tokens), outputTokens: number(values["output-tokens"]) };

const specs = run.kind === "followup" ? [run.task, `${run.task}-followup`] : [run.task];
const result = { ...effort, ...check(run.folder, run.version, specs) };

const kept = join(work, "results", id);
rmSync(kept, { recursive: true, force: true });
cpSync(run.folder, join(kept, "app"), {
  recursive: true,
  filter: (path) => !path.startsWith(join(run.folder, "node_modules")) && path !== join(run.folder, "dist"),
});
if (values.transcript) cpSync(values.transcript, join(kept, "transcript.jsonl"));
writeJson(join(kept, "result.json"), { ...run, result });
changeLedger((ledger) => {
  ledger.find((other) => other.id === id).result = result;
});
if (values.clean) rmSync(run.folder, { recursive: true, force: true });

const { tests, ...numbers } = result;
console.log(`${run.version}, ${run.task}, ${run.kind}:`, numbers);
for (const test of tests) if (!test.passed) console.log(`✗ [${test.group}] ${test.name}`);
