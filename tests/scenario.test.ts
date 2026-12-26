import { describe, expect, it, beforeEach } from "vitest";
import { createRuntime } from "../src/bootstrap.js";
import { inventoryStore } from "../src/services/inventory/store.js";
import { orderStore } from "../src/services/order/store.js";
import { Message } from "../src/synapse/Message.js";

describe("End-to-end agent collaboration via Mini Synapse", () => {
  beforeEach(() => {
    inventoryStore.reset();
    orderStore.reset();
  });

  it("successful order when stock is sufficient", async () => {
    const { orderAgent } = createRuntime();
    const result = await orderAgent.placeOrder({
      productId: "SKU-100",
      quantity: 2,
      customerId: "CUST-OK",
    });

    expect(result.success).toBe(true);
    expect(result.orderId).toMatch(/^ORD-/);
    expect(result.reservationId).toMatch(/^RES-/);
    expect(orderStore.list()).toHaveLength(1);
    expect(inventoryStore.checkStock("SKU-100", 1).available).toBe(23);
  });

  it("fails when stock is insufficient", async () => {
    const { orderAgent } = createRuntime();
    const result = await orderAgent.placeOrder({
      productId: "SKU-300",
      quantity: 100,
      customerId: "CUST-FAIL",
    });

    expect(result.success).toBe(false);
    expect(result.reason).toMatch(/insufficient/i);
    expect(orderStore.list()).toHaveLength(0);
  });

  it("propagates inventory service unavailability", async () => {
    inventoryStore.setAvailable(false);
    const { orderAgent } = createRuntime();
    const result = await orderAgent.placeOrder({
      productId: "SKU-200",
      quantity: 1,
      customerId: "CUST-DOWN",
    });

    expect(result.success).toBe(false);
    expect(result.fault?.code).toBe("INVENTORY_UNAVAILABLE");
  });

  it("routes messages from Order Agent to Inventory Agent", async () => {
    const { engine } = createRuntime();
    const reply = await engine.process(
      new Message({
        payload: { productId: "SKU-200", quantity: 1, mode: "check" },
        headers: { "X-From": "order-agent", "X-To": "inventory-agent" },
        properties: { action: "check_stock" },
      }),
    );

    expect(reply.hasFault()).toBe(false);
    expect(reply.getProperty("route")).toBe("order-to-inventory");
    expect((reply.payload as { check: { sufficient: boolean } }).check.sufficient).toBe(true);
  });
});
