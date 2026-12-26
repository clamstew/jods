// node check.mjs index.html main.ts: finds typos and wrong types in the HTML.
// It turns the HTML into TypeScript, a loop for each `each` and a condition for each `if`, and asks tsc.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
const ts = createRequire(process.env.TYPESCRIPT ?? import.meta.url)("typescript");

const VOID = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/;
const TAG =
  /<!--[^]*?-->|<(\/?)([a-z][\w-]*)((?:\s+[^\s=>"'/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?)*)\s*(\/?)>/gi;
const ATTRIBUTE = /([^\s=>"'/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
const unescape = (text) =>
  text
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");

const PRELUDE = `
declare function $text(value: string | number | null): void;
declare function $plain<T>(value: T extends (...args: any[]) => any ? "call it with ()" : T): void;
declare function $attribute(value: string | number | boolean | null | undefined): void;
declare function $attributeOf<T extends string>(tag: T, name: T extends keyof HTMLElementTagNameMap ? Lowercase<keyof HTMLElementTagNameMap[T] & string> : string): void;
declare function $eventOf<K extends string>(name: K): K extends keyof HTMLElementEventMap ? HTMLElementEventMap[K] : K extends \`\${string}\${"-" | ":"}\${string}\` ? CustomEvent : never;
declare function $event(name: keyof HTMLElementEventMap | \`\${string}\${"-" | ":"}\${string}\`): void;
`;

/** The problems of one page: { line, column, code, message }. `paths` are those of tsconfig.json. */
export function check(htmlFile, mainFile, paths = {}) {
  const html = readFileSync(htmlFile, "utf8");
  const lines = []; // [TypeScript, place in the HTML, what is there]
  const names = new Map();
  const emit = (code, at = 0, source = "") => lines.push([code, at, source]);
  /** Checks that it is only names, paths and calls, and notes the names of the page. */
  const expression = (text, at, local, source) => {
    const code = unescape(text).trim();
    const bare = code.replace(/'[^']*'/g, "''");
    const operator = /[^\w$\s.,()'!?-]|\?(?!\.)|\w\s*-|!=|\w\s+\w/.exec(bare);
    if (operator)
      problems.push({
        at,
        code: source,
        message: `"${operator[0]}" is not possible here. Put it into a function of the script`,
      });
    for (const [, name] of bare.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)/g))
      if (!local.includes(name) && !/^(true|false|null|event)$/.test(name) && !names.has(name))
        names.set(name, [at, source]);
    return operator ? "null" : code;
  };
  const problems = [];
  const stack = [{ tag: "", close: "", local: [], hidden: false }];
  let end = 0;
  /** A function that is not called is always true. */
  const plain = (code, at, source) => emit(`$plain(${code.replace(/^!+/, "")});`, at, source);
  const attribute = (tag, name, at, source) => {
    if (
      !/^(aria-.*|data-.*|class|for|charset|property|allow|crossorigin|fetchpriority|as|is|part|exportparts|shadowroot.*|command.*|closedby|interestfor)$/.test(
        name
      )
    )
      emit(`$attributeOf("${tag}", "${name.replaceAll("-", "").toLowerCase()}");`, at, source);
  };
  const texts = (upTo) => {
    for (const { 0: source, 1: text, index } of html.slice(end, upTo).matchAll(/\{([^{}]+)\}/g)) {
      if (/^(script|style)$/.test(stack.at(-1).tag)) return;
      if (!stack.at(-1).hidden)
        problems.push({
          at: end + index,
          code: source,
          message:
            'Braces are for the inside of a <template>. Here people see them until the script runs, so write <span :text="…"> with a first text inside',
        });
      emit(
        `$text(${expression(text, end + index, stack.at(-1).local, source)});`,
        end + index,
        source
      );
    }
  };
  for (const { 0: whole, 1: slash, 2: name, 3: attributes, 4: selfClosing, index } of html.matchAll(
    TAG
  )) {
    texts(index);
    end = index + whole.length;
    if (!name) continue;
    const tag = name.toLowerCase();
    if (slash) {
      while (stack.length > 1) {
        const open = stack.pop();
        if (open.close) emit(open.close);
        if (open.tag === tag) break;
      }
      continue;
    }
    let { local } = stack.at(-1);
    let close = "";
    const all = [...attributes.matchAll(ATTRIBUTE)].map((m) => ({
      name: m[1],
      value: m[2] ?? m[3] ?? m[4] ?? "",
      at: end - whole.length + 1 + name.length + m.index,
      source: m[0],
    }));
    const get = (name) => all.find((one) => one.name === name)?.value;
    const each = all.find((one) => one.name === "each");
    if (each) {
      const [, variable, list = "[]"] = /^\s*([\w$]+)\s+of\s+(.+)$/.exec(each.value) ?? [];
      if (!variable)
        problems.push({
          at: each.at,
          code: each.source,
          message: 'It should be each="item of list"',
        });
      emit(
        `for (const ${variable} of ${expression(list, each.at, local, each.source)}) {`,
        each.at,
        each.source
      );
      local = [...local, variable];
      close += "}";
    }
    const condition = all.find((one) => one.name === "if");
    if (condition) {
      const code = expression(condition.value, condition.at, local, condition.source);
      plain(code, condition.at, condition.source);
      emit(`if (${code}) {`, condition.at, condition.source);
      close += "}";
    }
    for (const { name, value, at, source } of all) {
      const code = () => expression(value, at, local, source);
      if (name === ":text") emit(`$text(${code()});`, at, source);
      else if (name[0] === ":") {
        const own = name.slice(1);
        if (tag.includes("-"))
          emit(
            `(null! as HTMLElementTagNameMap["${tag}"]).${own.replace(/-(\w)/g, (_, letter) => letter.toUpperCase())} = ${code()};`,
            at,
            source
          );
        else {
          attribute(tag, own, at, source);
          plain(code(), at, source);
          emit(`$attribute(${code()});`, at, source);
        }
      } else if (name[0] === "@") {
        const type = name.slice(1);
        emit(`$event("${type}");`, at, source);
        emit(`{ const event = $eventOf("${type}"); ${code()}; }`, at, source);
        if (!/\)\s*$/.test(value))
          problems.push({ at, code: source, message: `Write it with brackets: ${value}()` });
      } else if (/^bind(\.lazy)?$/.test(name)) {
        const kind = get("type");
        const options = [
          ...html
            .slice(end, tag === "select" ? html.indexOf("</select", end) : end)
            .matchAll(/<option\b(?:[^>]*?\bvalue="([^"]*)"[^>]*>|[^>]*>([^<]*))/g),
        ].map((m) => JSON.stringify(m[1] ?? m[2].trim()));
        const type =
          kind === "checkbox"
            ? "boolean"
            : kind === "number" || kind === "range"
              ? "number | null"
              : kind === "radio"
                ? JSON.stringify(get("value") ?? "on")
                : (!options.some((one) => one.includes("{")) && options.join(" | ")) || "string";
        emit(`${code()} = null! as ${type};`, at, source);
      } else if (!/^(each|if)$/.test(name)) attribute(tag, name, at, source);
    }
    if (selfClosing || VOID.test(tag)) close && emit(close);
    else
      stack.push({
        tag,
        close,
        local,
        hidden: stack.at(-1).hidden || tag === "template",
      });
  }
  texts(html.length);

  const main = resolve(mainFile);
  const page = join(dirname(main), "$page.ts");
  const files = {
    [main]: readFileSync(main, "utf8").replace(
      /^(export default )?page\(/m,
      "export const $names = page("
    ),
  };
  const head = [
    `import { $names } from "./${main.split("/").at(-1)}";`,
    ...PRELUDE.trim().split("\n"),
  ];
  for (const [name, [at, source]] of names)
    lines.unshift([`const { ${name} } = $names;`, at, source]);
  files[page] = [...head, ...lines.map(([code]) => code)].join("\n");
  const options = {
    strict: true,
    noEmit: true,
    target: ts.ScriptTarget.ESNext,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    allowImportingTsExtensions: true,
    allowJs: true,
    skipLibCheck: true,
    types: [],
    paths,
  };
  const host = ts.createCompilerHost(options);
  const { fileExists, readFile, getSourceFile } = host;
  host.fileExists = (file) => file in files || fileExists(file);
  host.readFile = (file) => files[file] ?? readFile(file);
  host.getSourceFile = (file, target) =>
    file in files
      ? ts.createSourceFile(file, files[file], target)
      : getSourceFile.call(host, file, target);
  const program = ts.createProgram([page], options, host);
  for (const one of [...program.getSyntacticDiagnostics(), ...program.getSemanticDiagnostics()]) {
    const { line } = one.file ? one.file.getLineAndCharacterOfPosition(one.start) : { line: 0 };
    const message = ts
      .flattenDiagnosticMessageText(one.messageText, " ")
      .replace(
        / to parameter of type '("blur"|"click"|keyof HTMLElementEventMap)[^]*$/,
        " to any name there is. Is it a typo?"
      )
      .replace(
        /(Property '[^']*' does not exist) on type '\{[^]*?\}'(?=\.)/,
        (_, text) =>
          text +
          (one.file?.fileName === page && one.file.text.split("\n")[line].startsWith("const { ")
            ? " in page({ … })"
            : "")
      );
    if (one.file?.fileName === page) {
      const [, at, source] = lines[line - head.length] ?? [];
      problems.push({ at, code: source, message });
    } else problems.push({ file: one.file?.fileName, line: line + 1, message, code: "" });
  }
  return problems.map(({ at, ...one }) => {
    const before = html.slice(0, at ?? 0).split("\n");
    return { file: htmlFile, line: before.length, column: before.at(-1).length + 1, ...one };
  });
}

if (process.argv[1] === import.meta.filename) {
  const [html, main, conf] = process.argv.slice(2);
  const alias = conf ? JSON.parse(readFileSync(conf, "utf8")).alias : {};
  const paths = Object.fromEntries(
    Object.entries(alias).map(([name, file]) => [name, [resolve(dirname(conf), file)]])
  );
  const problems = check(resolve(html), main, paths);
  for (const { file, line, column = 1, code, message } of problems)
    console.log(`${file.replace(process.cwd() + "/", "")}:${line}:${column} ${code}\n  ${message}`);
  console.log(problems.length ? `${problems.length} problems` : "No problems");
  process.exitCode = problems.length ? 1 : 0;
}
