import { Endpoint } from "./synapse/Endpoint.js";
import { LogMediator, PropertyMediator } from "./synapse/Mediator.js";
import { Sequence } from "./synapse/Sequence.js";
import { SynapseEngine } from "./synapse/SynapseEngine.js";
import { InventoryAgent } from "./agents/inventoryAgent.js";
import { OrderAgent } from "./agents/orderAgent.js";
import { inventoryStore } from "./services/inventory/store.js";
import { orderStore } from "./services/order/store.js";

export interface MiniSynapseRuntime {
  engine: SynapseEngine;
  orderAgent: OrderAgent;
  inventoryAgent: InventoryAgent;
}

/**
 * Wire Mini Synapse + agents + MCP-backed services for the order scenario.
 */
export function createRuntime(): MiniSynapseRuntime {
  const engine = new SynapseEngine();

  const inventoryAgent = new InventoryAgent(engine, inventoryStore);
  const orderAgent = new OrderAgent(engine, orderStore);

  const toInventory = new Sequence("to-inventory")
    .addMediator(new LogMediator("LogIn", "inbound to inventory route"))
    .addMediator(new PropertyMediator("endpoint", "inventory-agent-endpoint"));

  const faultSeq = new Sequence("fault")
    .addMediator(new LogMediator("FaultLog", "fault sequence"));

  engine.registerSequence(toInventory);
  engine.registerSequence(faultSeq);

  engine.registerEndpoint(
    new Endpoint("inventory-agent-endpoint", "agent://inventory", (message) =>
      inventoryAgent.receiveViaSynapse(message),
    ),
  );

  engine.registerEndpoint(
    new Endpoint("inventory-mcp-endpoint", "mcp://inventory", async (message) => {
      // Direct MCP-tool style endpoint used when Synapse talks to Inventory MCP
      const payload = message.payload as { productId: string; quantity: number; tool?: string };
      const tool = payload.tool ?? "check_stock";
      if (tool === "reserve_stock") {
        const result = inventoryStore.reserveStock(payload.productId, payload.quantity);
        message.payload = result;
        return message;
      }
      const result = inventoryStore.checkStock(payload.productId, payload.quantity);
      message.payload = result;
      return message;
    }),
  );

  engine
    .getRouter()
    .addRoute({
      name: "order-to-inventory",
      kind: "sequence",
      target: "to-inventory",
      match: (msg) =>
        msg.headers["X-To"] === "inventory-agent" ||
        msg.getProperty("action") === "check_and_reserve" ||
        msg.getProperty("action") === "check_stock",
    })
    .addRoute({
      name: "direct-inventory-mcp",
      kind: "endpoint",
      target: "inventory-mcp-endpoint",
      match: (msg) => msg.getProperty("action") === "inventory_mcp",
    })
    .setDefault("fault", "sequence");

  engine.registerProxy({
    name: "order-proxy",
    path: "/proxy/order",
    inSequence: "to-inventory",
    endpoint: "inventory-agent-endpoint",
  });

  return { engine, orderAgent, inventoryAgent };
}
