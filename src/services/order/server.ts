import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { z } from "zod";
import { orderStore, type OrderStore } from "./store.js";

export function createOrderMcpServer(store: OrderStore = orderStore): McpServer {
  const server = new McpServer({
    name: "order-mcp-server",
    version: "1.0.0",
  });

  server.registerTool(
    "create_order",
    {
      title: "Create Order",
      description: "Create a final order after inventory reservation succeeds",
      inputSchema: {
        productId: z.string().describe("Product SKU identifier"),
        quantity: z.number().int().positive().describe("Ordered quantity"),
        customerId: z.string().describe("Customer identifier"),
        reservationId: z.string().optional().describe("Reservation id from inventory"),
      },
    },
    async ({ productId, quantity, customerId, reservationId }) => {
      try {
        const result = store.createOrder({
          productId,
          quantity,
          customerId,
          reservationId,
        });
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
  const server = createOrderMcpServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Order MCP Server running on stdio");
}

const isDirectRun =
  path.resolve(fileURLToPath(import.meta.url)) === path.resolve(process.argv[1] ?? "");

if (isDirectRun) {
  main().catch((error) => {
    console.error("Order MCP Server failed:", error);
    process.exit(1);
  });
}
