/**
 * mem0-mcp-custom
 * MCP server for persistent memory via the mem0 API
 *
 * Author:  Bob Chaney
 * Company: Leonard, Ltd.
 * Created: 2026-05-04
 * GitHub:  https://github.com/ttf3289/mem0-mcp-custom
 *
 * Built as a replacement for the broken @mem0ai/mem0-mcp and mem0-mcp npm
 * packages. Uses Bun's native fetch for reliable API communication.
 *
 * Tools: memory_store, memory_search, memory_list, memory_delete
 *
 * Setup:
 *   MEM0_API_KEY  — required, your mem0 API token
 *   MEM0_USER_ID  — optional, defaults to "bob-chaney"
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const API_KEY = process.env.MEM0_API_KEY;
const BASE_URL = "https://api.mem0.ai/v1";
const USER_ID = process.env.MEM0_USER_ID ?? "bob-chaney";

if (!API_KEY) {
  console.error("MEM0_API_KEY environment variable is required");
  process.exit(1);
}

async function mem0Request(path: string, method: string, body?: object) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      Authorization: `Token ${API_KEY}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  if (!res.ok) throw new Error(`mem0 API ${res.status}: ${text}`);
  return text ? JSON.parse(text) : null;
}

const server = new McpServer({
  name: "mem0-custom",
  version: "1.0.0",
});

// Store a memory
server.tool(
  "memory_store",
  "Store a memory in mem0 for persistence across sessions",
  {
    content: z.string().describe("The content to remember"),
    project: z.string().optional().describe("Project or topic tag"),
  },
  async ({ content, project }) => {
    const messages = [{ role: "user", content }];
    const metadata = project ? { project } : undefined;

    const result = await mem0Request("/memories/", "POST", {
      messages,
      user_id: USER_ID,
      ...(metadata && { metadata }),
    });

    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
    };
  }
);

// Search memories
server.tool(
  "memory_search",
  "Search memories stored in mem0",
  {
    query: z.string().describe("Search query"),
    limit: z.number().optional().default(10).describe("Max results"),
  },
  async ({ query, limit }) => {
    const result = await mem0Request("/memories/search/", "POST", {
      query,
      user_id: USER_ID,
      limit,
    });

    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
    };
  }
);

// List all memories
server.tool(
  "memory_list",
  "List all memories stored in mem0",
  {
    limit: z.number().optional().default(20).describe("Max results"),
  },
  async ({ limit }) => {
    const result = await mem0Request(
      `/memories/?user_id=${USER_ID}&limit=${limit}`,
      "GET"
    );

    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
    };
  }
);

// Delete a memory
server.tool(
  "memory_delete",
  "Delete a specific memory by ID",
  {
    memory_id: z.string().describe("The memory ID to delete"),
  },
  async ({ memory_id }) => {
    await mem0Request(`/memories/${memory_id}/`, "DELETE");
    return {
      content: [{ type: "text", text: `Memory ${memory_id} deleted.` }],
    };
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
