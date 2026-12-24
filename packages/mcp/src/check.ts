import { SUBPATHS } from "./constants.js";

export type Finding = {
  severity: "error" | "warning" | "info";
  rule: string;
  message: string;
  suggestion: string;
};

/** Names that agents expect in `jods`, or in another small entry, and the one entry that has them. */
const HOME: Record<string, string> = {
  JodsElement: "jods/element",
  define: "jods/element",
  html: "jods/html",
  h: "jods/h",
  reconcileList: "jods/list",
  history: "jods/history",
  persist: "jods/persist/local",
  batch: "jods/batch",
  sync: "jods/sync",
  stream: "jods/stream",
  i18n: "jods/i18n",
};
const SMALL_ENTRIES = new Set(["jods", "jods/element", "jods/html", "jods/h", "jods/history"]);

const MUTATORS = ["push", "splice", "pop", "shift", "unshift", "sort", "reverse"];

function stripComments(code: string): string {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/.*$/gm, "$1");
}

function importedNames(code: string): Map<string, string> {
  const map = new Map<string, string>();
  const re =
    /import\s+(?:type\s+)?(?:(\w+)|\{([^}]+)\}|\*\s+as\s+(\w+))\s+from\s+["']([^"']+)["']/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(code))) {
    const source = match[4];
    if (match[1]) map.set(match[1], source);
    if (match[3]) map.set(match[3], source);
    if (match[2]) {
      for (const part of match[2].split(",")) {
        const name = part
          .trim()
          .replace(/^type\s+/, "")
          .split(/\s+as\s+/)
          .pop()
          ?.trim();
        if (name) map.set(name, source);
      }
    }
  }
  return map;
}

/** `return list.map((x) => html...)` by render() itself: no template around the list. */
function returnsBareList(render: string): boolean {
  for (const match of render.matchAll(/\breturn\s+\(?\s*(?!html`)([\w$][^;`]*?)\.map\s*\(/g)) {
    const count = (text: string, mark: string) => text.split(mark).length;
    // In a function inside render(), or in the arguments of a call: that code may wrap the list.
    const before = render.slice(0, match.index);
    if (count(before, "{") - count(before, "}") !== 1) continue;
    if (count(match[1], "(") !== count(match[1], ")")) continue;
    const start = match.index + match[0].length;
    let end = start;
    for (let depth = 1; end < render.length && depth; end++) {
      if (render[end] === "(") depth++;
      else if (render[end] === ")") depth--;
    }
    // `.map(...).some(...) ? a : b` returns something else than the list.
    const used = /^\s*[.?[&|<>=+*/,-]/.test(render.slice(end));
    if (!used && /(?:=>\s*\(?|\breturn)\s*html`/.test(render.slice(start, end))) return true;
  }
  return false;
}

function methodBody(classBody: string, name: string): string {
  const start = new RegExp(
    `(?:^|[\\s;}])${name}\\s*\\([^)]*\\)\\s*(?::[^{]+)?\\{`
  ).exec(classBody);
  if (!start) return "";
  // The last brace of the match: a parameter can have braces too.
  const open = start.index + start[0].length - 1;
  let depth = 0;
  for (let i = open; i < classBody.length; i++) {
    if (classBody[i] === "{") depth++;
    else if (classBody[i] === "}" && --depth === 0) {
      return classBody.slice(open, i);
    }
  }
  return classBody.slice(open);
}

/** The text of a function, method or arrow function of that name, or "". */
function functionBody(code: string, fn: string): string {
  const start = new RegExp(
    `(?:\\bfunction\\s+${name(fn)}\\s*\\(|\\b(?:const|let|var)\\s+${name(fn)}\\s*=|(?:^|[\\s;}])${name(fn)}\\s*(?:=\\s*(?:async\\s*)?(?:\\(|[\\w$]+\\s*=>)|\\([^)]*\\)\\s*(?::[^{]+)?\\{))[^\\n]*`
  ).exec(code);
  if (!start) return "";
  const open = start[0].lastIndexOf("{");
  // `const set = (v) => (doc.title = v);` has its body on the line.
  if (open < 0 || start[0].indexOf("}", open) >= 0) return start[0];
  let depth = 0;
  for (let i = start.index + open; i < code.length; i++) {
    if (code[i] === "{") depth++;
    else if (code[i] === "}" && --depth === 0) return code.slice(start.index, i);
  }
  return code.slice(start.index);
}

function extractJodsElementBodies(code: string): string[] {
  const bodies: string[] = [];
  const re = /class\s+\w+\s+extends\s+JodsElement\s*\{/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(code))) {
    let depth = 1;
    let i = match.index + match[0].length;
    const start = i;
    while (i < code.length && depth > 0) {
      const ch = code[i];
      if (ch === "{") depth++;
      else if (ch === "}") depth--;
      i++;
    }
    bodies.push(code.slice(start, i - 1));
  }
  return bodies;
}

function usedAsValue(code: string, name: string): boolean {
  const withoutImports = code.replace(/import[\s\S]*?from\s+["'][^"']+["'];?/g, "");
  const re = new RegExp(`\\b${name}\\b`);
  return re.test(withoutImports);
}

const name = (id: string) => id.replace(/\$/g, "\\$");

/** False when the snippet creates `id` itself, and not with store(). */
function mayBeStore(code: string, id: string): boolean {
  const n = name(id);
  if (new RegExp(`\\b${n}\\s*(?::[^=;]+)?=\\s*(?:\\w+\\.)?store\\s*[<(]`).test(code)) return true;
  return !new RegExp(
    `\\b(?:const|let|var)\\s+${n}\\b|[(,]\\s*${n}\\s*(?::[^,)]*)?[,)=]|\\b${n}\\s*=>`
  ).test(code);
}

/** `text` without what is inside braces: only the fields and method names of a class body. */
function topLevel(text: string): string {
  let depth = 0;
  let out = "";
  for (const ch of text) {
    if (ch === "{") depth++;
    if (!depth) out += ch;
    if (ch === "}") depth--;
  }
  return out;
}

/** The start tags of that name: their attributes, with each `${...}` as `${}`, and where they end. */
function startTags(code: string, tag: string): { attributes: string; end: number }[] {
  const tags = [];
  for (const { index } of code.matchAll(new RegExp(`<${tag}(?=[\\s>])`, "g"))) {
    let attributes = "";
    let quote = "";
    let depth = 0;
    let i = index + tag.length + 1;
    for (; i < code.length; i++) {
      const ch = code[i];
      if (depth) {
        if (ch === "{") depth++;
        else if (ch === "}" && --depth === 0) attributes += "}";
        continue;
      }
      if (code.startsWith("${", i)) {
        attributes += "${";
        depth = 1;
        i++;
        continue;
      }
      if (quote) quote = ch === quote ? "" : quote;
      else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === ">") break;
      attributes += ch;
    }
    if (i < code.length) tags.push({ attributes, end: i + 1 });
  }
  return tags;
}

/**
 * `<button @click=${...}>` in a form that nobody handles: the click also sends the
 * form, and the page loads again. Only in jods/html templates, because of `@click=${`.
 */
function buttonSendsForm(code: string): boolean {
  // Handled somewhere else, or on purpose.
  if (/preventDefault|requestSubmit|\bonsubmit\b|["'`]submit["'`]\s*,/.test(code)) return false;
  const html = code.replace(/<!--[\s\S]*?-->/g, (comment) => " ".repeat(comment.length));
  return startTags(html, "form").some((form) => {
    if (/@submit|\b(?:action|method|target)\b/.test(form.attributes)) return false;
    const close = html.indexOf("</form", form.end);
    if (close < 0) return false;
    return startTags(html.slice(form.end, close), "button").some(
      ({ attributes }) =>
        /@click=["']?\$\{/.test(attributes) &&
        !/(?:^|[\s.])(?:type\s*=\s*["']?(?!["']?submit)|form)/i.test(attributes)
    );
  });
}

export function checkJodsUsage(input: { snippet: string }): {
  findings: Finding[];
  ok: boolean;
} {
  const raw = input.snippet ?? "";
  const code = stripComments(raw);
  const findings: Finding[] = [];
  const imports = importedNames(code);

  for (const [, source] of code.matchAll(/\bfrom\s+["'](jods\/[^"']+)["']/g)) {
    if (!(SUBPATHS as readonly string[]).includes(source)) {
      findings.push({
        severity: "error",
        rule: "wrong-import",
        message: `"${source}" does not exist.`,
        suggestion: `The entries are: ${SUBPATHS.join(", ")}.`,
      });
    }
  }
  for (const [, names, source] of code.matchAll(/\bimport\s*\{([^}]*)\}\s*from\s+["'](jods[^"']*)["']/g)) {
    if (!SMALL_ENTRIES.has(source)) continue;
    for (const part of names.split(",")) {
      const id = part.trim().split(/\s+as\s+/)[0];
      if (Object.hasOwn(HOME, id) && HOME[id] !== source) {
        findings.push({
          severity: "error",
          rule: "wrong-import",
          message: `"${source}" does not export ${id}.`,
          suggestion: `import { ${id} } from "${HOME[id]}"`,
        });
      }
    }
  }

  if (
    [...imports].some(([id, source]) => id === "define" && source.startsWith("jods")) &&
    /(?<![\w$.])define\s*\(\s*["'`][\w-]+["'`]\s*,\s*(?:async\s*)?(?:function\b|\([^)]*\)\s*=>|[\w$]+\s*=>)/.test(code)
  ) {
    findings.push({
      severity: "error",
      rule: "function-component",
      message: "define() takes a class, not a function.",
      suggestion:
        'class MyApp extends JodsElement { render() { return html`...`; } } and then MyApp.define("my-app").',
    });
  }

  const subscribeBlocks = [
    ...code.matchAll(
      /\.subscribe\(\s*(?:async\s*)?(?:\(([^)]*)\)|([A-Za-z_$][\w$]*))\s*=>\s*\{([\s\S]*?)\}\s*\)/g
    ),
  ];
  for (const block of subscribeBlocks) {
    const params = (block[1] ?? block[2] ?? "")
      .split(",")
      .map((part) => part.trim().split(":")[0]?.trim())
      .filter(Boolean);
    const body = block[3] ?? "";
    for (const param of params) {
      const mutate = new RegExp(
        `\\b${param}(?:\\.[A-Za-z_$][\\w$]*|\\[[^\\]]+\\])+\\s*=|\\b${param}\\.[A-Za-z_$][\\w$]*\\.(?:${MUTATORS.join("|")})\\(`
      );
      if (mutate.test(body)) {
        findings.push({
          severity: "error",
          rule: "subscribe-snapshot-mutation",
          message: `subscribe() callback mutates snapshot argument "${param}".`,
          suggestion:
            "Treat (state, prevState) as read-only JSON snapshots. Mutate the live store proxy instead.",
        });
      }
    }
  }

  // Two writes to one store on lines that follow each other, while something
  // that runs on every write listens to that store. Components render once per
  // event anyway. Blank lines (comments are gone by now) do not separate writes.
  const lines = code.split(/\r?\n/).filter((line) => line.trim());
  const written = lines.map(
    (line) =>
      /^\s*([A-Za-z_$][\w$]*)(?:\.[A-Za-z_$][\w$]*|\[[^\]]+\])+\s*(?:[-+*/%]?=(?!=)|\+\+|--)/.exec(
        line
      )?.[1]
  );
  const listener = (root: string) =>
    new RegExp(
      `\\bonUpdate\\s*\\(\\s*${name(root)}\\b|\\bhistory\\s*\\(\\s*${name(root)}\\s*\\)|(?<![\\w$.])${name(root)}\\.subscribe\\s*\\(`
    );
  const inARow = written.some((root, i) => {
    if (!root || root !== written[i + 1]) return false;
    const at = lines.findIndex((line) => listener(root).test(line));
    // Writes at the top level that run before the listener exists do not reach it.
    return at >= 0 && !(/^\S/.test(lines[i]) && at > i);
  });
  if (inARow && !/\bbatch\s*\(/.test(code)) {
    findings.push({
      severity: "warning",
      rule: "missing-batch",
      message: "Several store writes in a row, and a listener here runs on each one.",
      suggestion:
        'Import { batch } from "jods/batch" and wrap the consecutive writes: batch(store, () => { ... }).',
    });
  }

  const classBodies = extractJodsElementBodies(code);
  if (classBodies.some((body) => /(?:^|[\s;}])stores?\s*=(?!=)/.test(topLevel(body)))) {
    findings.push({
      severity: "info",
      rule: "unnecessary-store-declaration",
      message:
        "JodsElement declares store or stores even though render() can auto-track store reads.",
      suggestion:
        "render() tracks the stores it reads. Keep store/stores only when a store must repaint even if a given render does not read it.",
    });
  }

  if (buttonSendsForm(code)) {
    findings.push({
      severity: "error",
      rule: "button-sends-form",
      message: "A <button @click> in a <form> without @submit also sends the form: the page loads again.",
      suggestion:
        'Move the action to the form: <form @submit=${save}>. A button that should not send it needs type="button".',
    });
  }

  const recorder = /^(?:export\s+)?(?:const|let|var)\s[^\n]*?=\s*history\s*\(\s*([A-Za-z_$][\w$]*)\s*[,)]/gm;
  for (const { index, 1: id } of code.matchAll(recorder)) {
    const loads = new RegExp(`^(?:[^\\n=]*=\\s*)?(?:await\\s+)?persist\\s*\\([^\\n]*?\\b${name(id)}\\s*[,)]`, "m");
    if (loads.test(code.slice(index)) && !loads.test(code.slice(0, index))) {
      findings.push({
        severity: "error",
        rule: "history-before-persist",
        message: `history(${id}) starts before persist() loads ${id}, so Undo removes everything that was loaded.`,
        suggestion: "Call persist() first, then history().",
      });
    }
  }

  // `this.items = [...this.items, x]` is right for static props, so skip `this`.
  const copied = [
    ...code.matchAll(
      /\b((?!this\b)([A-Za-z_$][\w$]*)(?:\.[A-Za-z_$][\w$]*)+)\s*=\s*[{[]\s*\.\.\.\1\b/g
    ),
  ].find((match) => mayBeStore(code, match[2]));
  if (copied) {
    findings.push({
      severity: "warning",
      rule: "copied-to-change",
      message: `${copied[1]} is copied to change part of it, so everything that reads it renders again.`,
      suggestion:
        "Change the part you mean: store.votes[id]++, store.items.push(item), store.items[i].done = true.",
    });
  }

  const recorded = /\bhistory\s*\(\s*([A-Za-z_$][\w$]*)[\w$.]*\s*\)/.exec(code)?.[1];
  if (
    recorded &&
    /@input\b|\boninput\b|\bonChange\b|addEventListener\(\s*["']input["']/i.test(code)
  ) {
    // The recorded store takes a field's value: `doc.title = e.target.value`.
    // A <select>, a radio button or a checkbox gives one step per choice, so it is fine.
    const writesIt = `(?<![\\w$.])${name(recorded)}(?:\\.[A-Za-z_$][\\w$]*|\\[[^\\]]+\\])+\\s*=(?![=>])`;
    const takesValue = new RegExp(`${writesIt}[^;]*\\.value\\b`);
    const typed = code
      .split(/\r?\n/)
      .some(
        (line) =>
          !/<select\b|type=["']?(?:radio|checkbox)/i.test(line) && takesValue.test(line)
      );
    // The handler hands the value to a function of the snippet that writes it:
    // `(e) => setTitle(e.target.value)`.
    const viaFunction = [
      ...code.matchAll(
        /(?:@input|\boninput|\bonChange)\s*[=:][^\n]*?=>\s*\(?\s*(?:this\.)?([A-Za-z_$][\w$]*)\s*\([^)\n]*\.value\b/gi
      ),
    ].some(([, fn]) => new RegExp(writesIt).test(functionBody(code, fn)));
    // A handler that is passed by name and is not in the snippet may do the same.
    const unseen = [
      ...code.matchAll(/(?:@input|\boninput|\bonChange)\s*=\s*\$?\{\s*(?:this\.)?([A-Za-z_$][\w$]*)\s*\}/gi),
    ].some(
      ([, fn]) =>
        !new RegExp(
          `\\b(?:function|const|let|var)\\s+${name(fn)}\\b|(?<![\\w$.])${name(fn)}\\s*(?:=(?!=)|\\([^)]*\\)\\s*\\{)`
        ).test(code)
    );
    if (typed || viaFunction || unseen) {
      findings.push({
        severity: "warning",
        rule: "undo-step-per-key",
        message: "history(store) records every write, so typing makes one undo step per key.",
        suggestion:
          "Use history(store, { throttleMs: 300 }), and call flush() on blur to end a step.",
      });
    }
  }

  for (const body of classBodies) {
    if (returnsBareList(methodBody(body, "render"))) {
      findings.push({
        severity: "error",
        rule: "bare-list-in-render",
        message: "render() returns a list of html templates, which shows as [object Object].",
        suggestion: "Return one template around the list: html`${items.map((item) => html`...`)}`.",
      });
    }
    if (/(?<![.\w$])json\s*\(/.test(methodBody(body, "render"))) {
      findings.push({
        severity: "warning",
        rule: "json-in-render",
        message: "json() in render() returns a plain copy, so later nested changes are not shown.",
        suggestion:
          "Read the store directly, or put json() inside a computed() and read that.",
      });
    }
    if (/\bthis\.signal\s*=(?!=)/.test(body)) {
      findings.push({
        severity: "error",
        rule: "assigned-signal",
        message: "this.signal belongs to JodsElement since jods 4. Assigning it throws.",
        suggestion:
          "Pass the built-in one: addEventListener(type, fn, { signal: this.signal }) in onconnect(). It aborts when the element is removed.",
      });
    }
    const defineAt = body.search(/static\s*\{\s*this\.define\s*\(/);
    const propsAt = body.search(/static\s+props\s*=/);
    const shadowAt = body.search(/static\s+shadow\s*=/);
    const hydrateAt = body.search(/static\s+hydrate\s*=/);
    if (defineAt >= 0) {
      if (
        (propsAt >= 0 && defineAt < propsAt) ||
        (shadowAt >= 0 && defineAt < shadowAt) ||
        (hydrateAt >= 0 && defineAt < hydrateAt)
      ) {
        findings.push({
          severity: "error",
          rule: "define-before-static-fields",
          message:
            'static { this.define("..."); } is placed before static props, static shadow, or static hydrate.',
          suggestion:
            "Prefer ClassName.define(\"...\") after the class body. If you register inside the class, declare static props, static shadow, and static hydrate first, then static { this.define(\"...\"); }.",
        });
      }
    }

    const propKeys: string[] = [];
    for (const propsMatch of body.matchAll(/static\s+props\s*=\s*\{/g)) {
      let depth = 1;
      let top = "";
      for (let i = propsMatch.index + propsMatch[0].length; i < body.length && depth; i++) {
        const ch = body[i];
        if ("{[(".includes(ch)) depth++;
        else if ("}])".includes(ch)) depth--;
        else if (depth === 1) top += ch;
        if (depth === 1 && "}])".includes(ch)) top += " ";
      }
      for (const item of top.matchAll(/([A-Za-z_$][\w$]*)\s*:/g)) propKeys.push(item[1]);
    }
    for (const key of propKeys) {
      const mutate = new RegExp(
        `this\\.${key}\\.(?:${MUTATORS.join("|")})\\(`
      );
      if (mutate.test(body)) {
        findings.push({
          severity: "error",
          rule: "static-props-inplace-mutation",
          message: `static props field "${key}" is mutated in place on this.`,
          suggestion: `Treat static props array/object defaults as read-only. Reassign a new value, for example this.${key} = [...this.${key}, item], or keep the collection in store().`,
        });
      }
    }
  }

  for (const [name, source] of imports) {
    if (!source.startsWith("jods")) continue;
    if (!usedAsValue(code, name)) {
      findings.push({
        severity: "warning",
        rule: "unused-jods-import",
        message: `Imported "${name}" from "${source}" is unused.`,
        suggestion: `Remove the unused import or call ${name}().`,
      });
    }
  }

  const usesH = /from\s+["']jods\/h["']/.test(code) || /\bh\s*\(/.test(code);
  const usesHtml =
    /from\s+["']jods\/html["']/.test(code) || /\bhtml\s*`/.test(code);
  const madeInRender = classBodies.some((body) => {
    const render = methodBody(body, "render");
    // reconcileList() keeps the rows, and what is in them.
    return /\bh\(\s*["'](?:input|textarea|select)["']/.test(render) && !/\breconcileList\b/.test(render);
  });
  if (madeInRender) {
    findings.push({
      severity: "warning",
      rule: "h-recreates-form-controls",
      message:
        "render() creates an <input>, <textarea> or <select> with jods/h: a new one each time, so it loses its focus.",
      suggestion:
        "Use jods/html, or create it once in build() and change its properties in render().",
    });
  }
  if (usesH && usesHtml && /class\s+\w+\s+extends\s+JodsElement/.test(code)) {
    findings.push({
      severity: "warning",
      rule: "mixed-h-and-html",
      message: "This component mixes jods/h and jods/html.",
      suggestion:
        "Avoid mixing helpers in one component unless each branch has a clear reason, such as jods/html for a focused editor and jods/h for retained output.",
    });
  }

  if (/from\s+["']jods\/(sync|stream)["']/.test(code) && /\bthrottle\s*:/.test(code)) {
    findings.push({
      severity: "warning",
      rule: "sync-throttle",
      message: "throttle is the old name of this option.",
      suggestion: "Use throttleMs, as in jods/history. Before jods 4, only throttle works.",
    });
  }

  if (/from\s+["']jods\/stream["']/.test(code)) {
    if (!/\b(WebSocket|EventSource|BroadcastChannel|ReadableStream|into|parseJson)\b/.test(code)) {
      findings.push({
        severity: "info",
        rule: "stream-transport",
        message: "jods/stream is imported. Confirm the event source and destination.",
        suggestion:
          "Pass a WebSocket, EventSource, BroadcastChannel, ReadableStream, async iterable, or function source. Use into, parseJson, and throttleMs as needed.",
      });
    }
  }
  if (/from\s+["']jods\/sync["']/.test(code)) {
    if (!/\b(syncWithBroadcastChannel|WebSocket|BroadcastChannel|send)\b/.test(code)) {
      findings.push({
        severity: "info",
        rule: "sync-transport",
        message: "jods/sync needs a socket-like transport.",
        suggestion:
          "Pass an object with send/onmessage, or call syncWithBroadcastChannel(store, channelName).",
      });
    }
  }
  if (
    /from\s+["']jods\/persist["']/.test(code) &&
    /\bpersist\s*\(\s*(?:(?:window|globalThis)\.)?(?:(?:local|session)Storage\b|\w+\s*\))/.test(code)
  ) {
    findings.push({
      severity: "info",
      rule: "persist-adapter",
      message: "jods/persist is for storage of your own, such as a server.",
      suggestion:
        'For localStorage, use the smaller jods/persist/local: persist(store, "key"). It also keeps the changes of other tabs. For sessionStorage: jods/persist/session.',
    });
  }

  if (
    /class\s+\w+\s+extends\s+JodsElement/.test(code) &&
    /shadowrootmode\s*=\s*["']open["']/.test(code) &&
    !/static\s+shadow\s*=/.test(code)
  ) {
    findings.push({
      severity: "warning",
      rule: "open-dsd-without-shadow",
      message:
        "Open Declarative Shadow DOM markup is present without static shadow = true.",
      suggestion:
        "Add static shadow = true so render() targets the reused shadowRoot. Optionally set static hydrate = true to keep the static DSD until the first update.",
    });
  }

  return { findings, ok: findings.every((item) => item.severity !== "error") };
}
