/**
 * Several changes, one update: nothing to do for it. And when batch() helps.
 */
import { flush, onUpdate, store } from "../src";
import { batch } from "../src/batch/index";

const user = store({ name: "Pip Hazel", email: "pip@acorn.cache", preferences: { theme: "light", fontSize: 14 } });

onUpdate(user, () => {
  console.log(`${user.name}, ${user.email}, ${user.preferences.theme}, ${user.preferences.fontSize}`);
});

console.log("--- Three changes in one handler: one update ---");
user.name = "Dewey Oak";
user.email = "dewey@acorn.cache";
user.preferences.theme = "dark";
flush(); // Only in a script such as this one. On a page it runs by itself when the handler is done.

console.log("--- With batch(): the update has run when it returns ---");
// For code that goes on with what the subscribers did, for example to put the focus into a field that is new on the page
batch(user, () => {
  user.name = "Tim Quercus";
  user.preferences.fontSize = 16;
});
console.log("--- Done ---");
