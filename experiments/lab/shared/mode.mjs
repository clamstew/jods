// BULK=1 makes the check, whose lists are short, take the new path.
export const mode = (m) => ({ name: "mode", setup(b) { b.initialOptions.define = { ...b.initialOptions.define, MODE: JSON.stringify(m), BULK: process.env.BULK || "8" }; } });
