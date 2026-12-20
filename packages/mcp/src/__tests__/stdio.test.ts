import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { mkdtempSync, rmSync, statSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

async function withStdioClient(
  entry: string,
  fn: (client: Client) => Promise<void>
): Promise<void> {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [entry],
  });
  const client = new Client({ name: "jods-mcp-stdio-test", version: "0.0.0" });
  await client.connect(transport);
  try {
    await fn(client);
  } finally {
    await client.close();
  }
}

describe("stdio smoke", () => {
  it("starts the built server and lists tools", async () => {
    const entry = resolve(process.cwd(), "dist/index.js");
    await withStdioClient(entry, async (client) => {
      const tools = await client.listTools();
      expect(tools.tools.length).toBe(7);
    });
  });

  it("starts through a symlink and answers initialize plus tools/list", async () => {
    const dir = mkdtempSync(join(tmpdir(), "jods-mcp-bin-"));
    const link = join(dir, "jods-mcp");
    try {
      symlinkSync(resolve(process.cwd(), "dist/index.js"), link);
      await withStdioClient(link, async (client) => {
        const tools = await client.listTools();
        expect(tools.tools.map((tool) => tool.name)).toEqual(
          expect.arrayContaining(["get_jods_api", "estimate_bundle_size"])
        );
        expect(tools.tools.length).toBe(7);
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("marks dist/index.js executable", () => {
    const mode = statSync(resolve(process.cwd(), "dist/index.js")).mode & 0o777;
    expect(mode).toBe(0o755);
  });
});
