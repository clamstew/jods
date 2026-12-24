import { computed, store } from "jods";
import { history } from "jods/history";

export const list = store({
  todos: [],
  left: computed(() => list.todos.filter((todo) => !todo.done).length),
});

export const listHistory = history(list);
