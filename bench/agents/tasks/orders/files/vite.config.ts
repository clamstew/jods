import { defineConfig, type Plugin } from "vite";

// Answers the API with sample data while you work on the page.
const kinds = ["Green", "Black", "White", "Oolong", "Mint", "Ginger", "Rooibos", "Jasmine"];
const forms = ["tea", "tea bags", "tea, organic", "tea, large pack"];
const products = kinds.flatMap((kind, i) =>
  forms.map((form, j) => ({
    id: `p${i * forms.length + j + 1}`,
    name: `${kind} ${form}`,
    price: 250 + 35 * i + 110 * j,
    stock: (i * 7 + j * 5) % 16,
  }))
);
let orders = 0;

function answer(method: string, url: URL, body: string): [number, unknown] {
  const path = url.pathname;
  if (path === "/api/products") {
    const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
    const page = Number(url.searchParams.get("page") ?? 1);
    const found = products.filter((p) => p.name.toLowerCase().includes(q));
    return [200, found.slice((page - 1) * 20, page * 20)];
  }
  if (path === "/api/stock") {
    return [200, Object.fromEntries(products.map((p) => [p.id, p.stock]))];
  }
  if (path === "/api/orders" && method === "POST") {
    for (const { id, quantity } of JSON.parse(body).lines) {
      const product = products.find((p) => p.id === id);
      if (!product || product.stock < quantity) {
        return [409, { error: `Not enough in stock: ${product?.name ?? id}` }];
      }
      product.stock -= quantity;
    }
    return [201, { number: `A-${++orders}` }];
  }
  if (path === "/api/discounts/TEA10") return [200, { percent: 10 }];
  return [404, { error: "Not found" }];
}

const sampleApi: Plugin = {
  name: "sample-api",
  configureServer(server) {
    server.middlewares.use((request, response, next) => {
      const url = new URL(request.url ?? "/", "http://localhost");
      if (!url.pathname.startsWith("/api/")) return next();
      let body = "";
      request.on("data", (chunk) => (body += chunk));
      request.on("end", () => {
        const [status, data] = answer(request.method ?? "GET", url, body);
        setTimeout(() => {
          response.writeHead(status, { "content-type": "application/json" });
          response.end(JSON.stringify(data));
        }, 200);
      });
    });
  },
};

export default defineConfig({ plugins: [sampleApi] });
