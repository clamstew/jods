import { store, json, onUpdate, computed } from "../src/index";
import { history } from "../src/history";

// Create a counter store
const counter = store({
  count: 0,
  lastOperation: null as string | null,
});

// Add a computed property
counter.doubleCount = computed(() => counter.count * 2);

// Create a history tracker
const counterHistory = history(counter, {
  maxEntries: 10, // Keep only the last 10 steps
  active: true, // Explicitly enable history tracking
});

// Log the current state
console.log("Initial state:", json(counter));

// Track changes to the counter
onUpdate(counter, () => {
  console.log("Counter updated:", json(counter));
});

// Make some changes to the counter. Each assignment is its own turn once the
// previous turn has ended, so flush between them when you want separate steps.
counter.count += 1;
counter.lastOperation = "increment";
counterHistory.flush();

counter.count += 2;
counter.lastOperation = "increment by 2";
counterHistory.flush();

counter.count -= 1;
counter.lastOperation = "decrement";

console.log("\nHistory index:", counterHistory.currentIndex);
console.log("Can undo:", counterHistory.canUndo);

// Time travel to the first state
console.log("\nTime travel to the first state:");
counterHistory.travelTo(0);
console.log("Current state after time travel:", json(counter));

// Time travel forward
console.log("\nTime travel forward one step:");
counterHistory.redo();
console.log("Current state after forward:", json(counter));

// Time travel to the latest state
console.log("\nTime travel to the latest state:");
while (counterHistory.canRedo) counterHistory.redo();
console.log("Current state after going to latest:", json(counter));

// Create a function to demonstrate user interaction with time travel
function demo() {
  console.log("\n--- Time Travel Demo ---");

  // Make a new change
  counter.count = 100;
  counter.lastOperation = "set to 100";

  console.log("Current state:", json(counter));

  // Go back 2 steps
  console.log("\nGoing back 2 steps:");
  counterHistory.undo();
  counterHistory.undo();
  console.log("Current state:", json(counter));

  // Now make a change, which will erase the future history
  console.log("\nMaking a change at this point:");
  counter.count = 42;
  counter.lastOperation = "set to 42";
  console.log("Current state:", json(counter));

  console.log("\nHistory after branching:");
  console.log(`Can redo: ${counterHistory.canRedo}`);
  console.log(`Current index: ${counterHistory.currentIndex}`);
}

// Run the demo
demo();
