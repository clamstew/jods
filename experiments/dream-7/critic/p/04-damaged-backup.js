// docs/state-persistence.md#validate-local: data that validate refuses is copied to <key>.backup before the next save
import { store } from "jods";
import { persist } from "jods/persist/local";
localStorage.setItem("todos", '{"state":{"items":{"0":"old"},"version":0},"items":{"0":"old shape, all my data"},"version":0}');
const todos = store({ items: [] });
persist(todos, "todos", { validate: (d) => Array.isArray(d.items), onError() {} });
todos.items.push("new");
setTimeout(() => console.log("stored:", localStorage.todos, "| backup:", localStorage["todos.backup"] ?? "none"), 150);
