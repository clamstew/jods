import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { getJodsApi } from "./api.js";
import { checkJodsUsage } from "./check.js";
import { compareMigrationSize } from "./compare.js";
import { MCP_NAME, MCP_VERSION, SUBPATHS } from "./constants.js";
import { getJodsExample } from "./examples.js";
import { jsonResult } from "./format.js";
import { LLMS_URI, readLlmsResource } from "./llms.js";
import { recommendJodsPattern } from "./pattern.js";
import { planJodsSetup } from "./setup.js";
import { estimateBundleSize } from "./size.js";

const projectDirSchema = z
  .string()
  .optional()
  .describe("Optional project directory whose node_modules/jods should be read");

const subpathSchema = z.enum(SUBPATHS);

function toolError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return {
    isError: true,
    content: [{ type: "text" as const, text: message }],
  };
}

export function createServer(): McpServer {
  const server = new McpServer({
    name: MCP_NAME,
    version: MCP_VERSION,
  });

  server.registerTool(
    "get_jods_api",
    {
      description:
        "Read installed jods TypeScript exports and signatures from built dist/*.d.ts files.",
      inputSchema: {
        projectDir: projectDirSchema,
        subpath: subpathSchema.optional(),
        symbol: z.string().optional(),
      },
    },
    async (args) => {
      try {
        return jsonResult(getJodsApi(args));
      } catch (error) {
        return toolError(error);
      }
    }
  );

  server.registerTool(
    "get_jods_example",
    {
      description:
        "Return a concise idiomatic jods@3.2.0 example for a topic or subpath.",
      inputSchema: {
        topic: z.string().optional(),
        subpath: z.string().optional(),
      },
    },
    async (args) => {
      try {
        return jsonResult(getJodsExample(args));
      } catch (error) {
        return toolError(error);
      }
    }
  );

  server.registerTool(
    "recommend_jods_pattern",
    {
      description:
        "Recommend an idiomatic jods pattern, imports, and gzipped bundle impact for a role and environment.",
      inputSchema: {
        snippet: z.string().optional(),
        role: z
          .enum([
            "chrome",
            "layout",
            "hot-path",
            "list",
            "form",
            "modal",
            "inspector",
            "leaf",
            "canvas",
            "svg",
            "state-only",
          ])
          .optional(),
        environment: z.enum(["browser", "node", "web-components"]).optional(),
        projectDir: projectDirSchema,
      },
    },
    async (args) => {
      try {
        return jsonResult(recommendJodsPattern(args));
      } catch (error) {
        return toolError(error);
      }
    }
  );

  server.registerTool(
    "plan_jods_setup",
    {
      description:
        "Ask standardized jods setup questions, or return imports, gzip budget, and a starter snippet from answers.",
      inputSchema: {
        projectDir: projectDirSchema,
        answers: z
          .object({
            templateStyle: z.enum(["html-first", "smallest", "plain"]).optional(),
            list: z.boolean().optional(),
            history: z.boolean().optional(),
            persist: z.boolean().optional(),
            sync: z.boolean().optional(),
            stream: z.boolean().optional(),
            batch: z.boolean().optional(),
            react: z.boolean().optional(),
            preact: z.boolean().optional(),
            environment: z.enum(["browser", "node", "web-components"]).optional(),
          })
          .optional(),
      },
    },
    async (args) => {
      try {
        return jsonResult(planJodsSetup(args));
      } catch (error) {
        return toolError(error);
      }
    }
  );

  server.registerTool(
    "check_jods_usage",
    {
      description:
        "Statically check a jods snippet for common gotchas and return structured findings.",
      inputSchema: {
        snippet: z.string(),
      },
    },
    async (args) => {
      try {
        return jsonResult(checkJodsUsage(args));
      } catch (error) {
        return toolError(error);
      }
    }
  );

  server.registerTool(
    "estimate_bundle_size",
    {
      description:
        "Measure gzipped jods dist files. Returns unbundled ESM chunk estimates plus size-limit production figures so agents can compare both.",
      inputSchema: {
        subpaths: z.array(z.string()).optional(),
        projectDir: projectDirSchema,
      },
    },
    async (args) => {
      try {
        return jsonResult(estimateBundleSize(args));
      } catch (error) {
        return toolError(error);
      }
    }
  );

  server.registerTool(
    "compare_migration_size",
    {
      description:
        "Compare gzipped bytes and LOC for before/after snippets, plus jods subpath sizes and an optional versioned production baseline.",
      inputSchema: {
        beforeCode: z.string(),
        afterCode: z.string(),
        jodsSubpaths: z.array(z.string()),
        baseline: z
          .enum(["react-zustand", "react-redux-toolkit", "lit", "preact-signals"])
          .optional(),
        projectDir: projectDirSchema,
      },
    },
    async (args) => {
      try {
        return jsonResult(compareMigrationSize(args));
      } catch (error) {
        return toolError(error);
      }
    }
  );

  server.registerResource(
    "llms.txt",
    LLMS_URI,
    {
      description:
        "jods llms.txt agent index when the file is present in the repo or docs build.",
      mimeType: "text/plain",
    },
    async () => {
      const resource = readLlmsResource();
      return {
        contents: [
          {
            uri: LLMS_URI,
            mimeType: resource.mimeType,
            text: resource.text,
          },
        ],
      };
    }
  );

  return server;
}
