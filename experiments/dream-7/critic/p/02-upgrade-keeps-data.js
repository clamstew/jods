// Someone used the app with jods 5. Now the app ships the new version. Their data?
import { store } from "jods";
import { persist } from "jods/persist/local";
localStorage.setItem("notes", '{"list":[{"id":1,"text":"three years of notes"}]}'); // what jods 5 has saved
const notes = store({ list: [] });
persist(notes, "notes", { validate: (data) => Array.isArray(data.list) });
notes.list.push({ id: 2, text: "new" });
setTimeout(() => console.log("stored:", localStorage.getItem("notes"), "backup:", localStorage.getItem("notes.backup")), 140);
