import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { formatApi, getJodsApi } from "./api.js";
import { checkJodsUsage } from "./check.js";
import { compareMigrationSize } from "./compare.js";
import { INSTRUCTIONS, MCP_NAME, MCP_VERSION, SUBPATHS } from "./constants.js";
import { EXAMPLE_TOPICS, getJodsExample } from "./examples.js";
import { getJodsFaq } from "./faq.js";
import { codeResult, jsonResult, textResult } from "./format.js";
import { LLMS_URI, readLlmsResource } from "./llms.js";
import { recommendJodsPattern, ROLES } from "./pattern.js";
import { planJodsSetup } from "./setup.js";
import { estimateBundleSize } from "./size.js";

const projectDirSchema = z
  .string()
  .optional()
  .describe("Read projectDir/node_modules/jods");

const subpathSchema = z.enum(SUBPATHS);

function toolError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return {
    isError: true,
    content: [{ type: "text" as const, text: message }],
  };
}

export function createServer(): McpServer {
  const server = new McpServer(
    { name: MCP_NAME, version: MCP_VERSION },
    { instructions: INSTRUCTIONS }
  );

  server.registerTool(
    "get_jods_api",
    {
      description:
        "Exact TypeScript declarations of the installed jods, for one subpath or one symbol of it.",
      inputSchema: {
        projectDir: projectDirSchema,
        subpath: subpathSchema.optional(),
        symbol: z.string().optional(),
      },
    },
    async (args) => {
      try {
        return textResult(formatApi(getJodsApi(args)));
      } catch (error) {
        return toolError(error);
      }
    }
  );

  server.registerTool(
    "get_jods_example",
    {
      description:
        "Working jods code for one job. Without a topic: a small app with a form, a list, saved state and undo.",
      inputSchema: {
        topic: z
          .string()
          .optional()
          .describe(`One of: ${EXAMPLE_TOPICS.join(", ")}. Or a subpath, such as jods/persist/local.`),
        subpath: z.string().optional(),
      },
    },
    async (args) => {
      try {
        return codeResult(getJodsExample(args));
      } catch (error) {
        return toolError(error);
      }
    }
  );

  server.registerTool(
    "get_jods_faq",
    {
      description:
        "Short answers about jods. Call it when something does not work as expected (nothing shows, the page does not update, typed text or saved data is lost, a type error), and before you decide how forms, undo, several tabs, saving, sync or a server work. Without an id: the list of questions. Then call it with the id that fits.",
      inputSchema: {
        id: z.string().optional().describe("From the list, such as typed-text-gone"),
      },
    },
    async (args) => {
      try {
        return textResult(getJodsFaq(args));
      } catch (error) {
        return toolError(error);
      }
    }
  );

  server.registerTool(
    "recommend_jods_pattern",
    {
      description:
        "Which part of jods to use for one kind of component, and the rules for it.",
      inputSchema: {
        snippet: z.string().optional().describe("Code to guess the role from"),
        role: z.enum(ROLES).optional(),
      },
    },
    async (args) => {
      try {
        return codeResult(recommendJodsPattern(args));
      } catch (error) {
        return toolError(error);
      }
    }
  );

  server.registerTool(
    "plan_jods_setup",
    {
      description:
        "Without answers: questions to ask the user about their app. With answers: starter code, rules and sizes.",
      inputSchema: {
        answers: z
          .object({
            templateStyle: z.enum(["html-first", "smallest", "plain"]).optional(),
            list: z.boolean().optional(),
            history: z.boolean().optional(),
            persist: z.boolean().optional(),
            sync: z.boolean().optional(),
            stream: z.boolean().optional(),
            react: z.boolean().optional(),
            preact: z.boolean().optional(),
          })
          .optional(),
      },
    },
    async (args) => {
      try {
        const { mode, ...plan } = planJodsSetup(args);
        return mode === "plan" ? codeResult(plan) : jsonResult(plan);
      } catch (error) {
        return toolError(error);
      }
    }
  );

  server.registerTool(
    "check_jods_usage",
    {
      description:
        "Find common jods mistakes in code. Run it on each file before you finish.",
      inputSchema: {
        snippet: z.string().describe("A whole file works best"),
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
        "Gzipped size of jods subpaths: in a production build, and as unbundled files.",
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
        "Compare code before and after a move to jods: gzipped bytes, lines, jods sizes, and optionally the size of the old library.",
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
        "Index of the jods docs, if the file is present.",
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
