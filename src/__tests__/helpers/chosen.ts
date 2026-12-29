import { computed, store } from "../../index";

const task = (id: number, board: () => any) => ({
  id,
  n: 0,
  up() {
    this.n++;
  },
  get double() {
    return this.n * 2;
  },
  all: computed((): number => board().tasks.length),
});

/** The first task is also the chosen one, so one object is at two places. A task has a method, a getter and a computed value. */
export const chosen = (): any => {
  const tasks = [1, 2, 3].map((id) => task(id, () => board));
  const board = store<any>({ tasks, current: tasks[0] });
  return board;
};

/** What the other side does, the ids in the list after it, and the id of the chosen one. */
export const acts: [string, (s: any) => unknown, number[], number][] = [
  ["reverses the list", (s) => s.tasks.reverse(), [3, 2, 1], 1],
  ["moves the last one to the front", (s) => s.tasks.unshift(s.tasks.pop()), [3, 1, 2], 1],
  ["swaps two", (s) => ([s.tasks[0], s.tasks[1]] = [s.tasks[1], s.tasks[0]]), [2, 1, 3], 1],
  ["adds one in front", (s) => s.tasks.unshift(task(4, () => s)), [4, 1, 2, 3], 1],
  ["deletes the chosen one", (s) => s.tasks.shift(), [2, 3], 1],
  ["chooses another one", (s) => (s.current = s.tasks[1]), [1, 2, 3], 2],
  ["chooses one that is not in the list", (s) => (s.current = task(9, () => s)), [1, 2, 3], 9],
  ["sets a new list and chooses its first one", (s) => ((s.tasks = [s.tasks[1], s.tasks[0]]), (s.current = s.tasks[0])), [2, 1], 2],
];

/** The ids and numbers, without the values that are computed. */
export const plain = (s: any): any => [...s.tasks, s.current].map((item: any) => [item.id, item.n]);

/** Uses each task once, then adds one. True for each that counted, and has the right getter and computed value after it. */
export const alive = (s: any): boolean[] => {
  const items = [...new Set<any>([...s.tasks.slice(0, 3), s.current])];
  for (const item of items) item.up?.();
  s.tasks.push({ id: 10, n: 0 });
  return items.map((item) => item.n === 1 && item.double === 2 && item.all === s.tasks.length);
};
