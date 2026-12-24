import React from "react";
import type { Words } from "./words";

/** What <todo-list> shows first, for the time before it runs and for browsers without JavaScript. */
export default function StillTodos({ words }: { words: Words }): React.ReactElement {
  const row = (text: string, done: boolean) => (
    <li>
      <label>
        <input type="checkbox" checked={done} disabled />
        <span>{text}</span>
      </label>
      <samp>{`{ text: ${JSON.stringify(text)}, done: ${done} }`}</samp>
    </li>
  );
  return (
    <div data-still>
      <ul>
        {row(words.first, true)}
        {row(words.second, false)}
      </ul>
      <div className="total">
        <p>{words.left.replace("{n}", "1")}</p>
        <samp>left: 1</samp>
      </div>
      <div className="bar">
        <form>
          <input disabled aria-label={words.new} placeholder={words.new} />
          <button disabled>{words.add}</button>
        </form>
        <button disabled>{words.undo}</button>
        <button disabled>{words.redo}</button>
      </div>
    </div>
  );
}
