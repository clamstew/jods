import { store, json, onUpdate, computed, flush } from "../dist/index.js";
import { diff } from "../dist/diff.js";

// Define the User interface
interface User {
  firstName: string;
  lastName: string;
  email: string;
  notifications: {
    email: boolean;
    push: boolean;
  };
  favorites: string[];
  // Don't specify the type for fullName, let TypeScript infer it
}

// Create a user store
const user = store<User>({
  firstName: "Pip",
  lastName: "Hazel",
  email: "pip.hazel@acorn.cache",
  notifications: {
    email: true,
    push: false,
  },
  favorites: [],
});

// Add a computed property
user.fullName = computed(() => `${user.firstName} ${user.lastName}`);

// Get a JSON snapshot
console.log("Initial state:", json(user));
// Expected output:
// Initial state: {
//   firstName: 'Pip',
//   lastName: 'Hazel',
//   email: 'pip.hazel@acorn.cache',
//   notifications: { email: true, push: false },
//   favorites: [],
//   fullName: 'Pip Hazel'
// }

// Create a reference to previous state
let oldState = json(user);

// How often the callback below ran
let updateCount = 0;

// onUpdate() runs once now, and then once after all that a piece of code has changed
onUpdate(user, () => {
  const newState = json(user);
  updateCount++;
  console.log(`User updated! (Update #${updateCount})`);
  console.log("Changes:", diff(oldState, newState));
  oldState = newState; // to compare the next change with
});

console.log("\n--- Making 3 changes, expect 1 update ---\n");
user.firstName = "Pip Hazel";
user.notifications.push = true;
user.favorites.push("acorn caches");
// Here nobody was told yet, but everybody who looks sees it: user.fullName is "Pip Hazel Hazel".
// A page needs no more. This script goes on at once, so it asks the subscribers to run now:
flush();
// Expected output:
// User updated! (Update #2)
// Changes: {
//   firstName: { __old: 'Pip', __new: 'Pip Hazel' },
//   notifications: { push: { __old: false, __new: true } },
//   favorites: { '0': { __added: 'acorn caches' } },
//   fullName: { __old: 'Pip Hazel', __new: 'Pip Hazel Hazel' }
// }

// Show the final state
console.log(`\nTotal updates triggered: ${updateCount}`);
console.log("Final state with computed values:", json(user));
// Expected output:
// Final state with computed values: {
//   firstName: 'Pip Hazel',
//   lastName: 'Hazel',
//   email: 'pip.hazel@acorn.cache',
//   notifications: { email: true, push: true },
//   favorites: [ 'acorn caches' ],
//   fullName: 'Pip Hazel Hazel'
// }
