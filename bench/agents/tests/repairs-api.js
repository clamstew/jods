// The server with the repair requests, in the hands of the test.
const { expect } = require("./helpers.js");
const { answer } = require("./by-name.js");

class RepairsApi {
  /** 25 requests, the newest first. r25 to r3 are open, r2 and r1 are done. */
  requests = Array.from({ length: 25 }, (_, i) => ({
    id: `r${25 - i}`,
    title: `Repair ${25 - i}`,
    flat: 101 + i,
    done: i > 22,
    note: "",
  }));
  /** Lists that the page has asked for. They wait for `answer()` when they are held. */
  lists = [];
  hold = () => false;
  listReply = () => null;
  /** Changes that the page has sent, in the same way. */
  changes = [];
  holdChange = () => false;
  changeReply = () => null;

  constructor(page, site) {
    this.start = async () => {
      await page.route("**/api/**", (route) => this.#handle(route));
      await page.goto(site);
    };
  }

  open = () => this.requests.filter((request) => !request.done).length;

  find(show, before) {
    const start = before ? this.requests.findIndex(({ id }) => id === before) + 1 : 0;
    const found = this.requests
      .slice(start)
      .filter(({ done }) => show === "all" || done === (show === "done"));
    return { requests: found.slice(0, 10), more: found.length > 10, open: this.open() };
  }

  async #handle(route) {
    const url = new URL(route.request().url());
    const call = { waiting: true };
    const send = (usual) => async (reply) => {
      if (!call.waiting) return;
      call.waiting = false;
      await answer(route, reply ?? usual());
    };
    if (url.pathname === "/api/requests") {
      call.show = url.searchParams.get("show") ?? "all";
      call.before = url.searchParams.get("before") || undefined;
      call.answer = send(() => this.listReply(call) ?? [200, this.find(call.show, call.before)]);
      this.lists.push(call);
      if (!this.hold(call)) await call.answer();
      return;
    }
    const request = this.requests.find(({ id }) => url.pathname === `/api/requests/${id}`);
    if (!request || route.request().method() !== "PATCH") return answer(route, [404, { error: "Not found" }]);
    call.id = request.id;
    call.body = route.request().postDataJSON();
    call.answer = send(() => this.changeReply(call) ?? [200, Object.assign(request, call.body)]);
    this.changes.push(call);
    if (!this.holdChange(call)) await call.answer();
  }

  /** Waits until the page has asked for this list, and gives back that call. */
  async asked(show, before) {
    const match = () => this.lists.findLast((c) => c.waiting && c.show === show && c.before === before);
    await expect.poll(() => Boolean(match()), `asks for ${show}, before ${before}`).toBe(true);
    return match();
  }

  /** Waits until the page has sent a change of this request, and gives back that call. */
  async changed(id) {
    const match = () => this.changes.findLast((c) => c.waiting && c.id === id);
    await expect.poll(() => Boolean(match()), `changes ${id}`).toBe(true);
    return match();
  }
}

module.exports = { RepairsApi };
