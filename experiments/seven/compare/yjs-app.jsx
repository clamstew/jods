// The same team board with Preact and Yjs, as their documentation shows it
import { render } from "preact";
import { useEffect, useReducer } from "preact/hooks";
import * as Y from "yjs";
import { IndexeddbPersistence } from "y-indexeddb";
import { WebsocketProvider } from "y-websocket";

const doc = new Y.Doc();
const tasks = doc.getArray("tasks");
const mine = new Y.UndoManager(tasks);
new IndexeddbPersistence("board", doc);
const server = new WebsocketProvider(location.origin.replace("http", "ws"), "board", doc);

const useUpdates = () => {
  const [, update] = useReducer((n) => n + 1, 0);
  useEffect(() => {
    tasks.observeDeep(update);
    server.on("status", update);
    mine.on("stack-item-added", update);
    mine.on("stack-item-popped", update);
    update(); // something may have come since the first drawing
    return () => {
      tasks.unobserveDeep(update);
      server.off("status", update);
      mine.off("stack-item-added", update);
      mine.off("stack-item-popped", update);
    };
  }, []);
};

const add = (e) => {
  e.preventDefault();
  const task = new Y.Map();
  task.set("id", crypto.randomUUID());
  task.set("text", e.currentTarget.text.value);
  task.set("done", false);
  tasks.push([task]);
  e.currentTarget.reset();
};

function TeamBoard() {
  useUpdates();
  return (
    <>
      <form onSubmit={add}><input name="text" placeholder="What is to do?" autocomplete="off" required /></form>
      <ul>
        {tasks.map((task, i) => (
          <li key={task.get("id")}>
            <input type="checkbox" checked={task.get("done")} onChange={(e) => task.set("done", e.currentTarget.checked)} />
            <input value={task.get("text")} onInput={(e) => task.set("text", e.currentTarget.value)} />
            <button onClick={() => tasks.delete(i)}>Delete</button>
          </li>
        ))}
      </ul>
      <button disabled={!mine.canUndo()} onClick={() => mine.undo()}>Undo</button>
      <button disabled={!mine.canRedo()} onClick={() => mine.redo()}>Redo</button>
      <p>{server.wsconnected ? "Online" : "Offline"}</p>
    </>
  );
}
render(<TeamBoard />, document.body);
