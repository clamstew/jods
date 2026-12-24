// Tokens (o200k) of the code a person writes. node tokens.cjs <folder with gpt-tokenizer>
const { encode } = require(
  require.resolve("gpt-tokenizer", { paths: [process.argv[2]] }),
);
const src = require("fs")
  .readFileSync(__dirname + "/cases.cjs", "utf8")
  .split("const page =")[0]
  .split("const wait =")[1];
const V =
  new Function("return 0;") &&
  new Function("const wait =" + src.replace("const V =", "return "))();
for (const v of Object.values(V))
  if (v.same) for (const k of ["todo", "set"]) v[k] ??= V[v.same][k];
for (const [n, v] of Object.entries(V))
  console.log(
    n.padEnd(20),
    "TodoEdit",
    encode(v.todo.replace("JodsElement { ", "JodsElement {\n")).length +
      (v.key ? encode(" key=${todo.id}").length : 0),
    "Settings",
    encode(v.set).length,
  );
