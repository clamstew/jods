import { store, json, onUpdate, flush } from "../dist/index.js";
import { diff } from "../dist/diff.js";

// Create a user store
const user = store({
  firstName: "Pip",
  lastName: "Hazel",
  mood: "curious",
  age: 32,
});

// Subscribe with diff tracking: keep the last json() to compare
let oldUserState = json(user);
const unsubscribe = onUpdate(user, () => {
  const newUserState = json(user);
  console.log("Previous state:", oldUserState);
  console.log("New state:", newUserState);

  // Using diff to track specific changes
  const changes = diff(oldUserState, newUserState);
  console.log("Changes:", changes);
  oldUserState = newUserState;
});

// Make some changes
console.log("Changing firstName...");
user.firstName = "Pip Hazel";
flush(); // run the subscribers now, not after this script

console.log("\nChanging mood...");
user.mood = "sneaky";
flush();

console.log("\nChanging age...");
user.age = 33;
flush();

// Cleanup
unsubscribe();
