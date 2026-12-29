// Parser test for both TLC temporal-violation message formats. Needs no Java.
//   node formal/protocols/checkers/tlc-parser.test.mjs
import assert from "node:assert/strict";
import { parseTlcClassification } from "./tlc.mjs";

const cases = [
  ["TLC 1.7.4 temporal violation", "Error: Temporal properties were violated.\n\nError: The behavior of the next state does not satisfy the current state.", { ok: false, violated: "Temporal properties were violated", broken: false }],
  ["TLC 2026.12.16 temporal violation", "Error: Temporal property Settles was violated.\n\nError: The behavior of the next state does not satisfy the current state.", { ok: false, violated: "Temporal property Settles was violated", broken: false }],
  ["safety violation", "Error: Invariant TypeOK is violated by the initial state:\n", { ok: false, violated: "TypeOK", broken: false }],
  ["action property violation", "Error: Action property Stable is violated.", { ok: false, violated: "Action property Stable is violated", broken: false }],
  ["no error", "Model checking completed. No error has been found.\n", { ok: true, violated: null, broken: false }],
  ["tooling error", "Error: TLC threw an unexpected exception.\n", { ok: false, violated: null, broken: true }],
];
for (const [name, out, expected] of cases) {
  assert.deepEqual(parseTlcClassification(out), expected, name);
  console.log("passed  " + name);
}
console.log("TLC parser test: " + cases.length + "/" + cases.length + " passed.");
