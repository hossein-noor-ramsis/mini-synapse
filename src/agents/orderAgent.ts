import type { SynapseEngine } from "../synapse/SynapseEngine.js";
import { Message } from "../synapse/Message.js";
import { Logger } from "../synapse/Logger.js";
import { OrderToolClient } from "./toolClient.js";
import { ORDER_AGENT_SYSTEM_PROMPT } from "./prompts.js";
import type { OrderStore } from "../services/order/store.js";

export interface PlaceOrderRequest {
  productId: string;
  quantity: number;
  customerId: string;
}

export interface PlaceOrderResult {
  success: boolean;
  orderId?: string;
  reservationId?: string;
  reason?: string;
  inventory?: unknown;
  fault?: unknown;
}

/**
 * Order Agent — connected to Order MCP tools,
 * collaborates with Inventory Agent via Mini Synapse.
 */
export class OrderAgent {
  readonly systemPrompt = ORDER_AGENT_SYSTEM_PROMPT;
  private readonly tools: OrderToolClient;
  private readonly logger = new Logger("OrderAgent");

  constructor(
    private readonly engine: SynapseEngine,
    store: OrderStore,
  ) {
    this.tools = new OrderToolClient(store);
    this.logger.info("initialized with Order MCP tools");
    this.logger.debug("system prompt loaded", this.systemPrompt.slice(0, 80) + "...");
  }

  /**
   * Full order scenario: ask inventory via Synapse, then create_order.
   */
  async placeOrder(request: PlaceOrderRequest): Promise<PlaceOrderResult> {
    this.logger.info("placeOrder started", request);

    const outbound = new Message({
      payload: {
        productId: request.productId,
        quantity: request.quantity,
        mode: "check_and_reserve",
      },
      headers: {
        "X-From": "order-agent",
        "X-To": "inventory-agent",
      },
      properties: {
        action: "check_and_reserve",
      },
    });

    const inventoryReply = await this.engine.process(outbound);

    if (inventoryReply.hasFault()) {
      this.logger.warn("inventory fault", inventoryReply.fault);
      return {
        success: false,
        reason: inventoryReply.fault?.reason ?? "Inventory fault",
        fault: inventoryReply.fault,
        inventory: inventoryReply.payload,
      };
    }

    const inv = inventoryReply.payload as {
      reserved?: boolean;
      reserve?: { reservationId?: string; success?: boolean; reason?: string };
      reason?: string;
      check?: unknown;
    };

    if (!inv.reserved || !inv.reserve?.reservationId) {
      this.logger.info("order aborted: insufficient stock", inv);
      return {
        success: false,
        reason: inv.reason ?? inv.reserve?.reason ?? "Insufficient stock",
        inventory: inv,
      };
    }

    const created = await this.tools.createOrder({
      productId: request.productId,
      quantity: request.quantity,
      customerId: request.customerId,
      reservationId: inv.reserve.reservationId,
    });

    if (!created.ok || !created.data?.success || !created.data.order) {
      this.logger.error("create_order failed", created.error ?? created.data?.reason);
      return {
        success: false,
        reason: created.error ?? created.data?.reason ?? "create_order failed",
        reservationId: inv.reserve.reservationId,
        inventory: inv,
      };
    }

    this.logger.info("order finalized", created.data.order);
    return {
      success: true,
      orderId: created.data.order.orderId,
      reservationId: inv.reserve.reservationId,
      inventory: inv,
    };
  }

  /**
   * Allow peer agents to send a message to this agent via Synapse headers.
   */
  async sendToPeer(peer: string, payload: unknown, action: string): Promise<Message> {
    const message = new Message({
      payload,
      headers: {
        "X-From": "order-agent",
        "X-To": peer,
      },
      properties: { action },
    });
    return this.engine.process(message);
  }
}
