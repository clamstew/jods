// The server of the tea shop, in the hands of the test.
const { expect } = require("./helpers.js");

const tea = (id, name, price, stock) => ({ id, name, price, stock });

class ShopApi {
  products = [
    tea("p1", "Green tea", 350, 12),
    tea("p2", "Black tea", 1000, 3),
    tea("p3", "Mint <b>fresh</b> & co", 275, 8),
    tea("p4", "Teapot", 2499, 1),
  ];
  stock = {};
  /** Searches wait for `answer()` when their text is held. */
  hold = () => false;
  searches = [];
  stockCalls = 0;
  stockAnswer = () => [200, this.stock];
  orders = [];
  orderAnswer = () => [201, { number: `A-${this.orders.length}` }];
  discounts = { TEA10: 10 };

  async start(page, site) {
    for (const p of this.products) this.stock[p.id] = p.stock;
    await page.route("**/api/**", (route) => this.#handle(route));
    await page.goto(site);
  }

  find(q, pageNumber = 1) {
    return this.products
      .filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase()))
      .map((p) => ({ ...p, stock: this.stock[p.id] ?? p.stock }))
      .slice((pageNumber - 1) * 20, pageNumber * 20);
  }

  async #handle(route) {
    const url = new URL(route.request().url());
    const send = ([status, body]) =>
      (status === "offline"
        ? route.abort()
        : route.fulfill({
            status,
            contentType: typeof body === "string" ? "text/html" : "application/json",
            body: typeof body === "string" ? body : JSON.stringify(body),
          })
      ).catch(() => {}); // the page gave up on this request

    if (url.pathname === "/api/products") {
      const q = url.searchParams.get("q") ?? "";
      const page = Number(url.searchParams.get("page") ?? 1);
      const search = { q, page, waiting: true };
      search.answer = async (reply = [200, this.find(q, page)]) => {
        if (!search.waiting) return;
        search.waiting = false;
        await send(reply);
      };
      this.searches.push(search);
      if (!this.hold(q, page)) await search.answer();
    } else if (url.pathname === "/api/stock") {
      this.stockCalls++;
      await send(this.stockAnswer());
    } else if (url.pathname === "/api/orders") {
      this.orders.push(route.request().postDataJSON());
      await send(await this.orderAnswer());
    } else if (url.pathname.startsWith("/api/discounts/")) {
      const percent = this.discounts[decodeURIComponent(url.pathname.split("/").pop())];
      await send(percent ? [200, { percent }] : [404, { error: "No such code" }]);
    } else await send([404, { error: "Not found" }]);
  }

  /** Waits until the page has asked for this text, and gives back that request. */
  async asked(q, page = 1) {
    const match = () => this.searches.findLast((s) => s.q.trim() === q && s.page === page && s.waiting);
    await expect.poll(() => Boolean(match()), `search for "${q}", page ${page}`).toBe(true);
    return match();
  }

  /** Answers everything that still waits, the oldest first. */
  async answerRest(reply) {
    for (const search of this.searches) await search.answer(reply);
  }
}

module.exports = { ShopApi, tea };
