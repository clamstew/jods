// Asks Claude, if this page may do that. Else a stand-in answers the three wishes below: it changes the data, as an agent would.
const sampling = window.claude?.use?.("sample");
let opened = false;

export const wishes = ["Two more guests. One eats no meat", "It will rain all night", "No film, we want to play games"];
export const first = () => [
  { id: "cake", when: "16:00", text: "Pick up the cake", who: "Ann", done: true },
  { id: "table", when: "17:00", text: "Set the table for four", who: "Ben", done: false },
  { id: "roast", when: "18:00", text: "Roast beef into the oven", who: "Ann", done: false },
  { id: "dinner", when: "20:00", text: "Dinner", who: "all", done: false },
  { id: "film", when: "21:30", text: "A film. Ben picks one", who: "Ben", done: false },
  { id: "sparks", when: "23:50", text: "Into the garden, with sparklers", who: "all", done: false },
];

const answers = {
  [wishes[0]]({ set, add }) {
    set("table", { text: "Set the table for six" });
    set("roast", { when: "17:30" });
    add("roast", { id: "risotto", when: "19:00", text: "Mushroom risotto, without meat", who: "Ben" });
  },
  [wishes[1]]({ set, add }) {
    set("sparks", { text: "Sparklers on the covered balcony" });
    add("cake", { id: "umbrellas", when: "16:30", text: "Umbrellas next to the door", who: "Ann" });
  },
  [wishes[2]]({ add, away }) {
    away("film");
    add("dinner", { id: "games", when: "21:30", text: "Charades, two teams", who: "all" });
  },
};

export async function claude(wish, asked) {
  // The first example needs no Claude: nobody has asked for anything yet
  const sample = opened && (await sampling);
  opened = true;
  if (!sample) {
    const answer = structuredClone(asked), { tasks } = answer, find = (id) => tasks.findIndex((task) => task.id === id);
    if (!answers[wish]) throw new Error("this page can not reach Claude here. The three wishes below work without it");
    answers[wish]({
      set: (id, more) => Object.assign(tasks[find(id)] ?? {}, more),
      add: (after, task) => find(task.id) < 0 && tasks.splice(find(after) + 1 || tasks.length, 0, { ...task, done: false }),
      away: (id) => find(id) < 0 || tasks.splice(find(id), 1),
    });
    return { answer, note: `An example, not written by Claude: “${wish}”` };
  }
  const answer = await sample.json(`This is the plan of an evening, as JSON:

${JSON.stringify(asked)}

Change it for this wish: "${wish}"

- Give the whole JSON back, in the same shape, and nothing else.
- A row that stays keeps its "id". A new row gets a new, short "id".
- "when" is a time, such as "18:30". Keep the rows in the order of the evening.
- Texts are short, at most 40 letters. Change only what the wish is about.`);
  if (!Array.isArray(answer?.tasks) || !answer.tasks.every(({ id, text }) => id && text)) throw new Error("the answer was no plan");
  return { answer: { ...asked, tasks: answer.tasks }, note: `Claude’s answer to “${wish}”` };
}
