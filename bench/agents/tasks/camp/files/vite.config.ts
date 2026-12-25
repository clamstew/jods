import { defineConfig, type Plugin } from "vite";

// Answers the API with sample data while you work on the page.
let signups = 0;

function answer(method: string, path: string, body: string): [number, unknown] {
  if (path !== "/api/signups" || method !== "POST") return [404, { error: "Not found" }];
  const { name, week, email } = JSON.parse(body);
  if (week === "July 19") return [409, { error: "This week is full", field: "week" }];
  if (email.endsWith("@example.org")) {
    return [409, { error: "This address is blocked", field: "email" }];
  }
  if (name === "Error") return [500, { error: "The office is closed" }];
  return [201, { number: `C-${++signups}` }];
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
