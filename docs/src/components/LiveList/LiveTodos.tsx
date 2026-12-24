import React, { createElement, useEffect, useState } from "react";
import StillTodos from "./StillTodos";
import { getWords } from "./words";

let started = false;

/** <todo-list>, running. Custom elements exist only in browsers, so until then it is a still one. */
export default function LiveTodos(): React.ReactElement {
  const [ready, setReady] = useState(false);
  const words = getWords();

  useEffect(() => {
    // One chunk with my-counter.js, so jods/element and jods/html load once.
    Promise.all([
      import(/* webpackChunkName: "running" */ "./list.js"),
      import(/* webpackChunkName: "running" */ "./todo-list.js"),
    ]).then(([{ list, listHistory }]) => {
      // Only once per visit: coming back from another page keeps the list and its undo.
      if (!started) {
        started = true;
        list.todos = [
          { text: words.first, done: true },
          { text: words.second, done: false },
        ];
        // The visitor's own changes are the first ones to undo.
        listHistory.clear();
      }
      setReady(true);
    });
  }, []);

  return ready ? createElement("todo-list", { words }) : <StillTodos words={words} />;
}
