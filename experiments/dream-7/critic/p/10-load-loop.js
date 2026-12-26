// faq.md#runs-forever, word for word: "the only thing it reads", "fine: it does not read page.user"
import { onUpdate, store } from "jods";
let calls = 0;
const loadUser = async (id) => (calls++, await new Promise((r) => setTimeout(r, 5)), { id, name: "Ann" }); // a server that answers in 5 ms
const page = store({ userId: 1, user: null });
onUpdate(page, async () => {
  const id = page.userId; // the only thing it reads
  page.user = await loadUser(id);
});
setTimeout(() => { page.userId = 2; }, 20);
setTimeout(() => console.log("requests in one second:", calls), 1020);
/*play
await sleep(1200);
*/
