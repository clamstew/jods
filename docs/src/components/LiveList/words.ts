import { translate } from "@docusaurus/Translate";

/** The texts inside the running list. */
export const getWords = () => ({
  first: translate({ id: "homepage.live.first", message: "Hide acorns", description: "First to-do of the squirrel in the live list" }),
  second: translate({ id: "homepage.live.second", message: "Remember where", description: "Second to-do of the squirrel in the live list" }),
  left: translate({ id: "homepage.live.left", message: "{n} left", description: "How many to-dos are not done. {n} is a number, 0 or more" }),
  new: translate({ id: "homepage.live.new", message: "New to-do", description: "Label of the text field in the live list" }),
  add: translate({ id: "homepage.live.add", message: "Add", description: "Button that adds a to-do" }),
  remove: translate({ id: "homepage.live.remove", message: "Remove: {text}", description: "Button that removes a to-do, for screen readers. {text} is the to-do" }),
  undo: translate({ id: "homepage.live.undo", message: "Undo", description: "Button that takes back the last change" }),
  redo: translate({ id: "homepage.live.redo", message: "Redo", description: "Button that repeats the change that was taken back" }),
});

export type Words = ReturnType<typeof getWords>;
