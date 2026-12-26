import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { z } from "zod";
import { inventoryStore, type InventoryStore } from "./store.js";

export function createInventoryMcpServer(store: InventoryStore = inventoryStore): McpServer {
  const server = new McpServer({
    name: "inventory-mcp-server",
    version: "1.0.0",
  });

  server.registerTool(
    "check_stock",
    {
      title: "Check Stock",
      description: "Check whether a product has enough stock for the requested quantity",
      inputSchema: {
        productId: z.string().describe("Product SKU identifier"),
        quantity: z.number().int().positive().describe("Requested quantity"),
      },
    },
    async ({ productId, quantity }) => {
      try {
        const result = store.checkStock(productId, quantity);
        return {
          content: [{ type: "text", text: JSON.stringify(result) }],
        };
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        return {
          isError: true,
          content: [{ type: "text", text: reason }],
        };
      }
    },
  );

  server.registerTool(
    "reserve_stock",
    {
      title: "Reserve Stock",
      description: "Reserve product quantity when stock is sufficient",
      inputSchema: {
        productId: z.string().describe("Product SKU identifier"),
        quantity: z.number().int().positive().describe("Quantity to reserve"),
      },
    },
    async ({ productId, quantity }) => {
      try {
        const result = store.reserveStock(productId, quantity);
        return {
          content: [{ type: "text", text: JSON.stringify(result) }],
        };
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        return {
          isError: true,
          content: [{ type: "text", text: reason }],
        };
      }
    },
  );

  return server;
}

async function main(): Promise<void> {
  const server = createInventoryMcpServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Inventory MCP Server running on stdio");
}

const isDirectRun =
  path.resolve(fileURLToPath(import.meta.url)) === path.resolve(process.argv[1] ?? "");

if (isDirectRun) {
  main().catch((error) => {
    console.error("Inventory MCP Server failed:", error);
    process.exit(1);
  });
}
