import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import { createServer } from "../server.js";

async function withClient<T>(fn: (client: Client) => Promise<T>): Promise<T> {
  const server = createServer();
  const client = new Client({ name: "jods-mcp-test", version: "0.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  try {
    return await fn(client);
  } finally {
    await client.close();
    await server.close();
  }
}

describe("MCP protocol wiring", () => {
  it("lists all eight tools and the llms resource", async () => {
    await withClient(async (client) => {
      const tools = await client.listTools();
      expect(tools.tools.map((tool) => tool.name).sort()).toEqual(
        [
          "check_jods_usage",
          "compare_migration_size",
          "estimate_bundle_size",
          "get_jods_api",
          "get_jods_example",
          "get_jods_faq",
          "plan_jods_setup",
          "recommend_jods_pattern",
        ].sort()
      );
      const resources = await client.listResources();
      expect(resources.resources.some((resource) => resource.uri === "jods://llms.txt")).toBe(
        true
      );
    });
  });

  it("tells agents where to start, and sends code as code", async () => {
    await withClient(async (client) => {
      expect(client.getInstructions()).toMatch(/get_jods_example.*check_jods_usage/s);
      const text = async (name: string, args: Record<string, unknown>) => {
        const { content } = await client.callTool({ name, arguments: args });
        return (content as { text: string }[])[0].text;
      };
      expect(await text("get_jods_example", {})).toMatch(/^import \{ computed, store \} from "jods";\n/);
      // `environment` and `batch` were answers of an older version.
      expect(
        await text("plan_jods_setup", { answers: { persist: true, batch: true, environment: "browser" } })
      ).toMatch(/\npersist\(counter, "counter"\);\n/);
      expect(await text("recommend_jods_pattern", { role: "form" })).toMatch(/\nrules:\n- /);
    });
  });

  it("calls get_jods_api and reads the llms resource", async () => {
    await withClient(async (client) => {
      const api = await client.callTool({
        name: "get_jods_api",
        arguments: { subpath: "jods", symbol: "store" },
      });
      const text = api.content.find((item) => item.type === "text");
      expect(text && "text" in text ? text.text : "").toMatch(/^\/\/ jods, jods@.*\nfunction store</);

      const resource = await client.readResource({ uri: "jods://llms.txt" });
      expect(resource.contents[0] && "text" in resource.contents[0]).toBe(true);
    });
  });
});
