// Counts the code that the author of an app has written: the same rules for .ts, .tsx, .svelte, .vue and .html.
//   node bench/agents/least/count.mjs <folder with src/>
//   node bench/agents/least/count.mjs --self-test
// - Everything in src/ counts, but not index.html, which a start brings
// - No blank lines and no comments: // and /* */ in scripts, <!-- --> in HTML and in templates
// - Styles are counted apart: .css files, <style> blocks, and `styles` in a component of Angular
// - Tokens are words and signs. They do not depend on where a line is broken
import { createRequire } from "node:module";
import { readFileSync, readdirSync } from "node:fs";
import { basename, extname, join, relative } from "node:path";
import { cache } from "../lib.mjs";

// TypeScript 6 comes with the start of Svelte. Version 7 has no API for this.
const ts = createRequire(join(cache, "svelte/package.json"))("typescript");

/** Takes the comments out of TypeScript and JSX. The parser finds them, so "//" in a text or a string stays. */
function withoutComments(text, jsx) {
  const file = ts.createSourceFile(jsx ? "a.tsx" : "a.ts", text, ts.ScriptTarget.Latest, true, jsx ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  let all = "";
  let code = "";
  let styles = "";
  const visit = (node, keep) => {
    if (ts.isJSDoc(node)) return;
    // {/* a comment */} is an expression without content.
    if (ts.isJsxExpression(node) && !node.expression) keep = false;
    // Angular: styles: `...` or styles: [`...`]
    if (keep && ts.isPropertyAssignment(node) && node.name.getText(file) === "styles" && ts.isObjectLiteralExpression(node.parent) && ts.isCallExpression(node.parent.parent) && ts.isDecorator(node.parent.parent.parent)) {
      styles += node.initializer.getText(file).replace(/^\s*\[?\s*[`'"]|[`'"]\s*,?\s*\]?\s*$/g, "") + "\n";
      keep = false;
    }
    const children = ts.isJsxText(node) || ts.isToken(node) ? [] : node.getChildren(file);
    if (children.length) return children.forEach((child) => visit(child, keep));
    const start = ts.isJsxText(node) ? node.pos : node.getStart(file);
    const before = text.slice(node.pos, start); // only space and comments
    const own = text.slice(start, node.end);
    all += before + own;
    if (keep) code += before.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, "") + own;
  };
  visit(file, true);
  if (all !== text) throw new Error("The parser has lost a part of the text");
  return { code, styles };
}

const noHtmlComments = (text) => text.replace(/<!--[\s\S]*?-->/g, "");
/** HTML with expressions in it. Comments in an expression are rare, and stand at the start of a line. */
const markup = (text) => noHtmlComments(text).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

/** Code and styles of one file, without comments. */
export function split(name, text) {
  const type = extname(name);
  if (/^\.(css|scss|sass|less)$/.test(type)) return { code: "", styles: text.replace(/\/\*[\s\S]*?\*\//g, "") };
  let styles = "";
  let code = "";
  const takeStyles = (text) => text.replace(/<style\b[^>]*>[\s\S]*?<\/style>/g, (block) => ((styles += block.replace(/\/\*[\s\S]*?\*\//g, "") + "\n"), ""));
  if (/^\.[cm]?[jt]sx?$/.test(type)) {
    const script = withoutComments(text, type.endsWith("x"));
    styles += script.styles;
    code = takeStyles(noHtmlComments(script.code));
  } else if (type === ".svelte" || type === ".vue") {
    code = noHtmlComments(text).split(/(<script\b[^>]*>[\s\S]*?<\/script>)/).map((part) => {
      const script = /^(<script\b[^>]*>)([\s\S]*?)(<\/script>)$/.exec(part);
      return script ? script[1] + withoutComments(script[2], false).code + script[3] : markup(takeStyles(part));
    }).join("");
  } else if (type === ".html") code = markup(takeStyles(text));
  return { code, styles };
}

export const linesOf = (text) => text.split("\n").map((line) => line.trim()).filter(Boolean);
export const tokensOf = (text) => text.match(/\w+|[^\w\s]/g)?.length ?? 0;

/** All files that the author can write, with their text. */
export const sources = (folder) =>
  readdirSync(join(folder, "src"), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name !== "index.html")
    .map((entry) => join(entry.parentPath, entry.name))
    .filter((file) => /\.([cm]?[jt]sx?|svelte|vue|html|css|scss|sass|less)$/.test(basename(file)))
    .sort()
    .map((file) => ({ name: relative(folder, file), text: readFileSync(file, "utf8") }));

export function count(files) {
  const sum = { lines: 0, tokens: 0, styleLines: 0 };
  for (const { name, text } of files) {
    const { code, styles } = split(name, text);
    sum.lines += linesOf(code).length;
    sum.tokens += tokensOf(code);
    sum.styleLines += linesOf(styles).length;
  }
  return sum;
}

function selfTest() {
  const cases = [
    ["a.ts", "// one\nconst a = 'http://x'; // two\n\n/** three */\nconst b = /\\/\\/x/; /* four\n five */\n", ["const a = 'http://x';", "const b = /\\/\\/x/;"], []],
    ["a.ts", "const t = html`<p>${a /* no */}</p>\n<!-- no -->\n<b>// yes</b>`;", ["const t = html`<p>${a }</p>", "<b>// yes</b>`;"], []],
    ["a.tsx", "const a = (\n  <p>\n    {/* no */}\n    Don't // yes\n    <b>{x}</b>\n  </p>\n);", ["const a = (", "<p>", "Don't // yes", "<b>{x}</b>", "</p>", ");"], []],
    ["a.svelte", "<script lang=\"ts\">\n  // no\n  let a = $state(0);\n</script>\n\n<!-- no -->\n<b>{a}</b>\n\n<style>\n  /* no */\n  b { color: red; }\n</style>\n", ['<script lang="ts">', "let a = $state(0);", "</script>", "<b>{a}</b>"], ["<style>", "b { color: red; }", "</style>"]],
    ["a.vue", "<script setup lang=\"ts\">\nconst a = 1; /* no */\n</script>\n<template>\n  <b>{{ a }}</b> <!-- no -->\n</template>\n<style scoped>\nb { }\n</style>", ['<script setup lang="ts">', "const a = 1;", "</script>", "<template>", "<b>{{ a }}</b>", "</template>"], ["<style scoped>", "b { }", "</style>"]],
    ["a.ts", "@Component({\n  selector: 'a',\n  styles: `\n    b { }\n  `,\n})\nexport class A {}", ["@Component({", "selector: 'a',,", "})", "export class A {}"], ["b { }"]],
    ["a.html", "<!-- no -->\n@if (a()) {\n  <b>a</b>\n}\n", ["@if (a()) {", "<b>a</b>", "}"], []],
    ["a.css", "/* no */\nb {\n}\n", [], ["b {", "}"]],
  ];
  for (const [name, text, code, styles] of cases) {
    const got = split(name, text);
    for (const [is, wanted] of [[got.code, code], [got.styles, styles]]) {
      if (JSON.stringify(linesOf(is)) !== JSON.stringify(wanted)) throw new Error(`${name}: ${JSON.stringify(linesOf(is))} is not ${JSON.stringify(wanted)}`);
    }
  }
  console.log(`${cases.length} cases are right`);
}

if (process.argv[1] === import.meta.filename) {
  if (process.argv[2] === "--self-test") selfTest();
  else console.log(count(sources(process.argv[2])));
}
