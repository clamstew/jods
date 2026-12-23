import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { expect, it } from "vitest";
import { z } from "zod";
import { computed, store } from "../../index";
import * as reactRouter from "../../frameworks/react-router";
import * as remix from "../../frameworks/remix";
import { j, jod } from "../../zod";

it("j and jod are Zod's z", () => {
  expect(j).toBe(z);
  expect(jod).toBe(z);
});

it("carries Zod's types", () => {
  const Todo = j.object({ id: j.string(), done: j.boolean().default(false) });
  const todo: j.infer<typeof Todo> = { id: "a", done: true };
  expect(Todo.parse(todo)).toEqual(todo);
  // @ts-expect-error id is a string
  const wrong: j.infer<typeof Todo> = { id: 1, done: true };
  expect(() => Todo.parse(wrong)).toThrow();
});

it("the framework entries do not need Zod", () => {
  expect(remix).not.toHaveProperty("j");
  expect(reactRouter).not.toHaveProperty("j");
});

// The old wrapper worked in CommonJS and in tests, but validated nothing in an ES module.
it.runIf(existsSync("dist/zod.js")).each([
  ["ES module", "module", 'import { j } from "jods/zod";'],
  ["CommonJS", "commonjs", 'const { j } = require("jods/zod");'],
])("the built entry validates in a %s", (_name, type, load) => {
  const out = execFileSync(process.execPath, [
    `--input-type=${type}`,
    "-e",
    `${load} console.log(j.object({ n: j.number() }).safeParse({ n: "x" }).success)`,
  ]);
  expect(String(out).trim()).toBe("false");
});

it("the form example in the docs works as written", () => {
  const SignUp = j.object({ email: j.email(), age: j.number().min(18) });
  const form = store({ email: "", age: 0 });
  const errors = computed(() => {
    const result = SignUp.safeParse({ email: form.email, age: form.age });
    return result.success ? {} : j.flattenError(result.error).fieldErrors;
  });
  expect(Object.keys(errors())).toEqual(["email", "age"]);
  form.email = "pip@example.com";
  expect(errors()).toEqual({ age: ["Too small: expected number to be >=18"] });
});
