import { store, json, onUpdate, computed, flush } from "../dist/index.js";

// Create a user store
const user = store({
  firstName: "Pip",
  lastName: "Hazel",
  mood: "curious",
});

// How often the callback below ran
let updateCount = 0;

// Runs once now, and then once after all that a piece of code has changed
onUpdate(user, () => {
  updateCount++;
  console.log(`Update #${updateCount} triggered`);
  console.log("Current state:", json(user));
  console.log("----------------------------");
});

console.log("Initial state:", json(user));
console.log("\n--- Making 3 changes, expect 1 update ---\n");

user.firstName = "Pip Hazel";
user.mood = "sneaky";
user.fullName = computed(() => `${user.firstName} ${user.lastName}`);
flush(); // run the subscribers now, not after this script

console.log(`\nTotal updates triggered: ${updateCount}`);
console.log("Final state:", json(user));
