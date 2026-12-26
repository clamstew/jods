// An app with a toolbar (Undo button) and 200 notes. One letter is typed in one note. Who draws?
import { store } from "jods";
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { history } from "jods/history";
const s = store({ notes: Array.from({ length: 200 }, (_, id) => ({ id, text: "n" + id })), ui: { openId: 0, hover: -1 } }), h = history(s);
let bar = 0, notes = 0;
class Bar extends JodsElement { render() { bar++; return html`<button ?disabled=${!h.canUndo}>Undo</button>`; } }
class Note extends JodsElement { static props = { note: null }; render({ note }) { notes++; return html`<i>${note.text}${s.ui.openId === note.id ? "!" : ""}</i>`; } }
class List extends JodsElement { render() { return html`${s.notes.map((n) => html`<x-note key=${n.id} .note=${n}></x-note>`)}`; } }
Bar.define("x-bar"); Note.define("x-note"); List.define("x-list"); app.innerHTML = "<x-bar></x-bar><x-list></x-list>";
const tick = () => new Promise((r) => setTimeout(r, 5));
await tick(); s.notes[5].text += "a"; await tick(); bar = notes = 0;
s.notes[5].text += "b"; await tick(); console.log("one letter: toolbar", bar, "notes", notes); bar = notes = 0;
s.ui.hover = 3; await tick(); console.log("hover, which no element reads: toolbar", bar, "notes", notes);
