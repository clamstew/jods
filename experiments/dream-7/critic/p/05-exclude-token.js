// docs/api-reference.md#persist-local: exclude = "Do not save these top-level keys"
import { store } from "jods";
import { persist } from "jods/persist/local";
const s = store({ theme: "light", token: "" });
persist(s, "s", { exclude: ["token"] });
s.token = "secret-123";
s.theme = "dark";
setTimeout(() => console.log("stored:", localStorage.s), 150);
