import { createStore } from "@stencil/store";

export interface Todo {
  id: string;
  text: string;
  done: boolean;
}

export const { state } = createStore({ todos: [] as Todo[] });

const flip = (todo: Todo) => ({ ...todo, done: !todo.done });
export const add = (text: string) => {
  state.todos = [...state.todos, { id: crypto.randomUUID(), text, done: false }];
};
export const toggle = (id: string) => {
  state.todos = state.todos.map((todo) => (todo.id === id ? flip(todo) : todo));
};
export const remove = (id: string) => {
  state.todos = state.todos.filter((todo) => todo.id !== id);
};
export const load = (todos: Todo[]) => {
  state.todos = todos;
};
export const toggleAll = () => {
  state.todos = state.todos.map(flip);
};
