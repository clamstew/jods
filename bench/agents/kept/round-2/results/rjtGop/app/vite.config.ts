import { defineConfig, type Plugin } from "vite";

// Answers the API with sample data while you work on the page.
let claims = 0;

type Expense = { kind: string; for: string; amount?: number; miles?: number };

function answer(method: string, path: string, body: string): [number, unknown] {
  if (path !== "/api/claims" || method !== "POST") return [404, { error: "Not found" }];
  const { name, account, expenses } = JSON.parse(body) as {
    name: string;
    account: string;
    expenses: Expense[];
  };
  if (name === "Error") return [500, { error: "The office is closed" }];
  const errors = expenses.flatMap((expense, i) =>
    expense.for === "Taxi" ? [{ field: "for", expense: i, text: "Taxis are not paid" }] : []
  );
  if (account === "00000000") {
    return [422, { errors: [{ field: "account", text: "This account is closed" }, ...errors] }];
  }
  if (errors.length) return [422, { errors }];
  return [201, { number: `E-${++claims}` }];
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
        const [status, data] = answer(request.method ?? "GET", url.pathname, body);
        setTimeout(() => {
          response.writeHead(status, { "content-type": "application/json" });
          response.end(JSON.stringify(data));
        }, 400);
      });
    });
  },
};

export default defineConfig({ plugins: [sampleApi] });
