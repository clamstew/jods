export interface Todo {
  id: string;
  text: string;
  done: boolean;
}

export let state = { todos: [] as Todo[], filter: "all" };
// The components that show it
export const components = new Set<{ now: typeof state }>();
export const set = (part: Partial<typeof state>) => {
  state = { ...state, ...part };
  for (const component of components) component.now = state;
};

const flip = (todo: Todo) => ({ ...todo, done: !todo.done });
export const add = (text: string) => set({ todos: [...state.todos, { id: crypto.randomUUID(), text, done: false }] });
export const toggle = (id: string) => set({ todos: state.todos.map((todo) => (todo.id === id ? flip(todo) : todo)) });
export const remove = (id: string) => set({ todos: state.todos.filter((todo) => todo.id !== id) });
export const load = (todos: Todo[]) => set({ todos });
export const toggleAll = () => set({ todos: state.todos.map(flip) });
