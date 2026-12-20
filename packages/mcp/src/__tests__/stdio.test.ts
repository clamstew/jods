import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("stdio smoke", () => {
  it("starts the built server and lists tools", async () => {
    const entry = resolve(process.cwd(), "dist/index.js");
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [entry],
    });
    const client = new Client({ name: "jods-mcp-stdio-test", version: "0.0.0" });
    await client.connect(transport);
    try {
      const tools = await client.listTools();
      expect(tools.tools.length).toBe(7);
    } finally {
      await client.close();
    }
  });
});
