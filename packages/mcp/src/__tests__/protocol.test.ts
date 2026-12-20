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
  it("lists all seven tools and the llms resource", async () => {
    await withClient(async (client) => {
      const tools = await client.listTools();
      expect(tools.tools.map((tool) => tool.name).sort()).toEqual(
        [
          "check_jods_usage",
          "compare_migration_size",
          "estimate_bundle_size",
          "get_jods_api",
          "get_jods_example",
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

  it("calls get_jods_api and reads the llms resource", async () => {
    await withClient(async (client) => {
      const api = await client.callTool({
        name: "get_jods_api",
        arguments: { subpath: "jods", symbol: "store" },
      });
      const text = api.content.find((item) => item.type === "text");
      expect(text && "text" in text ? text.text : "").toMatch(/"name": "store"/);

      const resource = await client.readResource({ uri: "jods://llms.txt" });
      expect(resource.contents[0] && "text" in resource.contents[0]).toBe(true);
    });
  });
});
