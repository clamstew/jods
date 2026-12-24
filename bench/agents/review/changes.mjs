// The app for the review: solutions/<version>/packing with two more features, the same in all
// versions, and six planted bugs. Every edit is [file, old text, new text].

// What was added to the task. It gives a leak and an overwritten save a natural place.
export const moreTask = `
**How long.** Each thing shows for how many minutes it has been on the list, for example "3 min". The number goes up while the page is open. (\`data-testid="age"\`)

**The next thing.** What was typed into the field for a new thing, but not added yet, is still there after a reload.
`;

const same = {
  name: [
    "A new name with the same length is lost",
    "Leaving the name field only compares the length of the texts, so a change from Tent to Tarp is not saved.",
  ],
  row: [
    "Remove takes away other rows too",
    "Rows are removed by name instead of by id, so all things with the same name go.",
  ],
  repaint: [
    "A change from another tab is not shown",
    "The new list from the storage event is taken over, but nothing draws the page again.",
  ],
  leak: [
    "The timer of a removed row goes on",
    "Each row starts an interval for its age and never stops it when the row is gone.",
  ],
  undo: [
    "Undo takes back two changes at once",
    "Changes within 300 ms are put into one step, so one undo can take back more than the last change.",
  ],
  overwrite: [
    "The typed text overwrites the saved list",
    "The text for the next thing is saved under the same key as the list, so the list is lost.",
  ],
};
export const bugs = Object.fromEntries(
  Object.entries(same).map(([id, [title, text]]) => [id, { title, text }])
);

const age = "Math.floor((now - item.added) / 60_000)";
const jsxAge = `<span data-testid="age">{Math.max(0, ${age})} min</span>`;

const hooks = {
  row: [
    "main.tsx",
    "  const [draft, setDraft] = useState<string | null>(null);\n",
    `  const [draft, setDraft] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 10_000);
    return () => clearInterval(timer);
  }, []);
`,
  ],
  age: ["main.tsx", '      <button data-testid="up"', `      ${jsxAge}\n      <button data-testid="up"`],
  text: ["main.tsx", '  const [text, setText] = useState("");', "  const [text, setText] = useState(loadText);"],
  save: [
    "main.tsx",
    "  const field = useRef<HTMLInputElement>(null);\n",
    "  const field = useRef<HTMLInputElement>(null);\n\n  useEffect(() => saveText(text), [text]);\n",
  ],
};

const plainText = `
export function loadText() {
  try {
    return localStorage.getItem(TEXT_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveText(text: string) {
  try {
    localStorage.setItem(TEXT_KEY, text);
  } catch {
    // The text is only a help, so the page goes on without it.
  }
}
`;
const itemType = [
  "type Item = { id: string; name: string; packed: boolean };",
  "type Item = { id: string; name: string; packed: boolean; added: number };",
];
const check = [
  'typeof item.packed === "boolean"\n',
  'typeof item.packed === "boolean" &&\n        typeof item.added === "number"\n',
];
const key = ['const KEY = "packing-list";\n', 'const KEY = "packing-list";\nconst TEXT_KEY = "packing-text";\n'];
const added = ["name, packed: false }", "name, packed: false, added: Date.now() }"];
const inFile = (file, ...edits) => edits.map(([from, to]) => [file, from, to]);

const sameKey = (file) => [[file, 'const TEXT_KEY = "packing-text";', 'const TEXT_KEY = "packing-list";']];
const length = (file) => [[file, "draft !== item.name)", "draft.length !== item.name.length)"]];
const noCleanup = [
  [
    "main.tsx",
    "    const timer = setInterval(() => setNow(Date.now()), 10_000);\n    return () => clearInterval(timer);\n",
    "    setInterval(() => setNow(Date.now()), 10_000);\n",
  ],
];

/** `impossible`: the bug cannot be made in this version by the same mistake. It is counted, not hidden. */
export const review = {
  jods: {
    features: [
      ...inFile("state.ts", itemType, added, [
        'typeof item.packed === "boolean";',
        'typeof item.packed === "boolean" &&\n  typeof item.added === "number";',
      ]),
      [
        "state.ts",
        "export const listHistory =",
        `
/** What is typed for the next thing. */
export const next = store({ text: "" });
persist(next, "packing-text");

export const listHistory =`,
      ],
      ["main.ts", 'const page = store({ text: "" });\n', ""],
      ["main.ts", "listHistory, move, remove,", "listHistory, move, next, remove,"],
      ["main.ts", "if (page.text.trim()) add(page.text.trim());\n    page.text", "if (next.text.trim()) add(next.text.trim());\n    next.text"],
      ["main.ts", ".value=${page.text}", ".value=${next.text}"],
      ["main.ts", "(page.text = value(event))", "(next.text = value(event))"],
      [
        "main.ts",
        "  state = store({ draft: null as string | null });\n",
        `  state = store({ draft: null as string | null, now: Date.now() });
  timer = 0;

  onconnect() {
    this.timer = window.setInterval(() => (this.state.now = Date.now()), 10_000);
  }

  ondisconnect() {
    clearInterval(this.timer);
  }
`,
      ],
      [
        "main.ts",
        '      <button data-testid="up"',
        `      <span data-testid="age">\${Math.max(0, Math.floor((this.state.now - item.added) / 60_000))} min</span>
      <button data-testid="up"`,
      ],
    ],
    bugs: {
      name: length("main.ts"),
      row: [
        [
          "state.ts",
          "  list.items = list.items.filter((item) => item.id !== id);",
          "  const gone = list.items.find((item) => item.id === id);\n  list.items = list.items.filter((item) => item.name !== gone?.name);",
        ],
      ],
      leak: [
        [
          "main.ts",
          "  timer = 0;\n\n  onconnect() {\n    this.timer = window.setInterval(() => (this.state.now = Date.now()), 10_000);\n  }\n\n  ondisconnect() {\n    clearInterval(this.timer);\n  }\n",
          "\n  onconnect() {\n    setInterval(() => (this.state.now = Date.now()), 10_000);\n  }\n",
        ],
      ],
      undo: [["state.ts", "{ maxEntries: 1000 }", "{ maxEntries: 1000, throttleMs: 300 }"]],
    },
    impossible: {
      repaint: "persist() takes over changes from other tabs, and a change of the store always draws the page",
      overwrite:
        "two stores saved under one key do not overwrite each other: persist() writes only the top-level keys that have changed",
    },
  },

  preact: {
    features: [
      ...inFile("state.ts", itemType, check, key, added),
      ["state.ts", "\nexport const items = signal", `${plainText}\nexport const items = signal`],
      ["main.tsx", "import { useRef, useState }", "import { useEffect, useRef, useState }"],
      [
        "main.tsx",
        "import { add, edit, future, items, left, move, past, redo, remove, undo, type Item } from \"./state\";",
        `import {
  add, edit, future, items, left, loadText, move, past, redo, remove, saveText, undo, type Item,
} from "./state";`,
      ],
      ...Object.values(hooks),
    ],
    bugs: {
      name: length("main.tsx"),
      row: [
        [
          "state.ts",
          "  change(items.value.filter((item) => item.id !== id));",
          "  const gone = items.value.find((item) => item.id === id);\n  change(items.value.filter((item) => item.name !== gone?.name));",
        ],
      ],
      repaint: [["state.ts", "items.value = load();", "items.value.splice(0, items.value.length, ...load());"]],
      leak: noCleanup,
      undo: [
        [
          "state.ts",
          "function change(next: Item[]) {\n  past.value = [...past.value, items.value];",
          "let lastChange = 0;\n\nfunction change(next: Item[]) {\n  if (Date.now() - lastChange > 300) past.value = [...past.value, items.value];\n  lastChange = Date.now();",
        ],
      ],
      overwrite: sameKey("state.ts"),
    },
    impossible: {},
  },

  react: {
    features: [
      ...inFile("state.ts", itemType, check, key, added),
      ["state.ts", "\nlet state: State", `${plainText}\nlet state: State`],
      ["main.tsx", "import { useRef, useState,", "import { useEffect, useRef, useState,"],
      [
        "main.tsx",
        "import { add, edit, move, redo, remove, undo, useList, type Item } from \"./state\";",
        `import {
  add, edit, loadText, move, redo, remove, saveText, undo, useList, type Item,
} from "./state";`,
      ],
      ...Object.values(hooks),
    ],
    bugs: {
      name: length("main.tsx"),
      row: [
        [
          "state.ts",
          "  change(state.items.filter((item) => item.id !== id));",
          "  const gone = state.items.find((item) => item.id === id);\n  change(state.items.filter((item) => item.name !== gone?.name));",
        ],
      ],
      repaint: [["state.ts", "set({ ...state, items: load() });", "state.items = load();"]],
      leak: noCleanup,
      undo: [
        [
          "state.ts",
          "function change(items: Item[]) {\n  save({ items, past: [...state.past, state.items], future: [] });",
          "let lastChange = 0;\n\nfunction change(items: Item[]) {\n  const past = Date.now() - lastChange > 300 ? [...state.past, state.items] : state.past;\n  lastChange = Date.now();\n  save({ items, past, future: [] });",
        ],
      ],
      overwrite: sameKey("state.ts"),
    },
    impossible: {},
  },

  "lit-html": {
    features: [
      ...inFile("main.ts", itemType, check, key, added),
      ["main.ts", "\nconst state = {", `${plainText.replaceAll("export ", "")}\nconst state = {`],
      ["main.ts", '  text: "",\n', "  text: loadText(),\n"],
      ["main.ts", '  state.text = "";\n', '  setText("");\n'],
      ["main.ts", "function submit(", "function setText(text: string) {\n  state.text = text;\n  saveText(text);\n}\n\nfunction submit("],
      ["main.ts", "(state.text = value(event))", "setText(value(event))"],
      [
        "main.ts",
        '    <button data-testid="up"',
        `    <span data-testid="age">\${Math.max(0, Math.floor((Date.now() - item.added) / 60_000))} min</span>
    <button data-testid="up"`,
      ],
      ["main.ts", "  update();\n});\nupdate();\n", "  update();\n});\nsetInterval(update, 10_000);\nupdate();\n"],
    ],
    bugs: {
      name: [["main.ts", "draft.name !== item.name)", "draft.name.length !== item.name.length)"]],
      row: [["main.ts", "(other) => other.id !== item.id", "(other) => other.name !== item.name"]],
      repaint: [["main.ts", "  state.items = load();\n  update();\n", "  state.items = load();\n"]],
      undo: [
        [
          "main.ts",
          "function change(items: Item[]) {\n  state.past.push(state.items);",
          "let lastChange = 0;\n\nfunction change(items: Item[]) {\n  if (Date.now() - lastChange > 300) state.past.push(state.items);\n  lastChange = Date.now();",
        ],
      ],
      overwrite: sameKey("main.ts"),
    },
    impossible: {
      leak: "rows are not components, so one timer for the page draws all ages, and no row has something to stop",
    },
  },
};

/** The mistakes that `impossible` calls harmless. The proof checks that they really are. */
export const harmless = {
  jods: { overwrite: [["state.ts", 'persist(next, "packing-text");', 'persist(next, "packing-list");']] },
};
