// node api/count.mjs <file...>: lines and tokens of app code. No comments, no blank lines, no harness lines (marked "// lab").
import { readFileSync } from "node:fs";
export const count = (src) => {
  const code = src.split("\n").filter((l) => l.trim() && !/^\s*\/\//.test(l) && !/\/\/ lab$/.test(l)).join("\n");
  const tokens = code.match(/=>|===|!==|&&|\|\||\.\.\.|\+=|\+\+|<!--|-->|\$\{|<\/|[A-Za-z_$][\w$]*|\d+|[^\s\w]/g) || [];
  return { lines: code.split("\n").length, tokens: tokens.length, chars: code.replace(/\s+/g, " ").length };
};
if (process.argv[1].endsWith("/count.mjs")) for (const f of process.argv.slice(2)) { const c = count(readFileSync(f, "utf8")); console.log(f.padEnd(34), "lines", c.lines, "tokens", c.tokens, "chars", c.chars); }
