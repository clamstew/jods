import { defineConfig, type Plugin } from "vite";

// Answers the API with sample data while you work on the page.
const what = ["Kitchen tap", "Front door", "Heating", "Window", "Light in the hall", "Doorbell"];
const problems = ["is broken", "makes a noise", "does not work", "needs paint", "is loose"];
const requests = Array.from({ length: 43 }, (_, i) => ({
  id: `r${43 - i}`,
  title: `${what[i % what.length]} ${problems[i % problems.length]}`,
  flat: ((i * 7) % 40) + 1,
  done: i % 4 === 3,
  note: "",
}));

function answer(method: string, url: URL, body: string): [number, unknown] {
  if (Math.random() < 0.15) return [503, { error: "The server is busy" }];
  if (url.pathname === "/api/requests") {
    const show = url.searchParams.get("show") ?? "all";
    const before = url.searchParams.get("before");
    const start = before ? requests.findIndex(({ id }) => id === before) + 1 : 0;
    const found = requests
      .slice(start)
      .filter(({ done }) => show === "all" || done === (show === "done"));
    const open = requests.filter(({ done }) => !done).length;
    return [200, { requests: found.slice(0, 10), more: found.length > 10, open }];
  }
  const request = requests.find(({ id }) => url.pathname === `/api/requests/${id}`);
  if (request && method === "PATCH") return [200, Object.assign(request, JSON.parse(body))];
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
        }, 400);
      });
    });
  },
};

export default defineConfig({ plugins: [sampleApi] });
