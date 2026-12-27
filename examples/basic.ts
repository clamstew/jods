import { store, json, onUpdate, computed } from "../dist/index.js";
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

// Track update count to demonstrate granular updates
let updateCount = 0;

// Subscribe to changes - onUpdate fires ONCE for EACH property change
onUpdate(user, () => {
  const newState = json(user);
  updateCount++;
  console.log(`User updated! (Update #${updateCount})`);
  console.log("Changes:", diff(oldState, newState));
  console.log("New state:", newState);
  // Each property change will trigger a separate update!
  // Example for firstName change (first update):
  // User updated! (Update #1)
  // Changes: {
  //   firstName: { __old: 'Pip', __new: 'Pip Hazel' },
  //   fullName: { __old: 'Pip Hazel', __new: 'Pip Hazel Hazel' }
  // }
  // New state: {
  //   firstName: 'Pip Hazel',
  //   lastName: 'Hazel',
  //   email: 'pip.hazel@acorn.cache',
  //   notifications: { email: true, push: false },
  //   favorites: [],
  //   fullName: 'Pip Hazel Hazel'
  // }

  oldState = newState; // Update oldState for next change
});

// Make some changes - each one triggers a separate onUpdate callback
console.log("\n--- Making 3 changes, expect 3 separate updates ---\n");
user.firstName = "Pip Hazel";
user.notifications.push = true;
user.favorites.push("acorn caches");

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
