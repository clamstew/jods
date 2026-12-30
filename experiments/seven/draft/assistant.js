// Stands for an AI agent. It gets data and changes it directly, as any code would.
let count = 0;
export function assistant(data) {
  const { tasks } = data;
  tasks[0].text = "Shop for Friday";
  tasks[1].done = true;
  tasks.splice(2, 1);
  tasks.push({ id: "new" + ++count, text: "Invite Ann", done: false });
}
export const first = () => [
  { id: "a", text: "Shop", done: false },
  { id: "b", text: "Cook", done: false },
  { id: "c", text: "Eat", done: false },
  { id: "d", text: "Sleep", done: false },
];
