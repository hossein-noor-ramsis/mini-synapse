import type { SynapseEngine } from "../synapse/SynapseEngine.js";
import { Message } from "../synapse/Message.js";
import { Logger } from "../synapse/Logger.js";
import { InventoryToolClient } from "./toolClient.js";
import { INVENTORY_AGENT_SYSTEM_PROMPT } from "./prompts.js";
import type { InventoryStore } from "../services/inventory/store.js";

export interface InventoryRequest {
  productId: string;
  quantity: number;
  mode?: "check" | "check_and_reserve";
}

/**
 * Inventory Agent — connected to Inventory MCP tools,
 * receives requests routed through Mini Synapse.
 */
export class InventoryAgent {
  readonly systemPrompt = INVENTORY_AGENT_SYSTEM_PROMPT;
  private readonly tools: InventoryToolClient;
  private readonly logger = new Logger("InventoryAgent");

  constructor(
    private readonly engine: SynapseEngine,
    store: InventoryStore,
  ) {
    this.tools = new InventoryToolClient(store);
    this.logger.info("initialized with Inventory MCP tools");
    this.logger.debug("system prompt loaded", this.systemPrompt.slice(0, 80) + "...");
  }

  /**
   * Handle a Synapse message asking for stock check / reservation.
   */
  async handleMessage(message: Message): Promise<Message> {
    const payload = message.payload as InventoryRequest;
    const mode = payload.mode ?? "check_and_reserve";
    this.logger.info(`handling ${mode}`, payload);

    const check = await this.tools.checkStock(payload.productId, payload.quantity);
    if (!check.ok || !check.data) {
      return message.setFault("INVENTORY_UNAVAILABLE", check.error ?? "check_stock failed");
    }

    if (mode === "check") {
      message.payload = { action: "inventory_result", check: check.data };
      return message;
    }

    if (!check.data.sufficient) {
      message.payload = {
        action: "inventory_result",
        check: check.data,
        reserved: false,
        reason: "Insufficient stock",
      };
      return message;
    }

    const reserve = await this.tools.reserveStock(payload.productId, payload.quantity);
    if (!reserve.ok || !reserve.data) {
      return message.setFault("INVENTORY_UNAVAILABLE", reserve.error ?? "reserve_stock failed");
    }

    message.payload = {
      action: "inventory_result",
      check: check.data,
      reserve: reserve.data,
      reserved: reserve.data.success,
      reason: reserve.data.reason,
    };
    this.logger.info("inventory step complete", message.payload);
    return message;
  }

  /**
   * Process inbound Synapse traffic addressed to this agent.
   */
  async receiveViaSynapse(message: Message): Promise<Message> {
    message.setHeader("X-From", "inventory-agent");
    return this.handleMessage(message);
  }
}
