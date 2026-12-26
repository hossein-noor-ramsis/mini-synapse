import { describe, expect, it, beforeEach } from "vitest";
import { InventoryStore } from "../src/services/inventory/store.js";
import { OrderStore } from "../src/services/order/store.js";
import { createInventoryMcpServer } from "../src/services/inventory/server.js";
import { createOrderMcpServer } from "../src/services/order/server.js";

describe("Inventory & Order services / MCP tools", () => {
  let inventory: InventoryStore;
  let orders: OrderStore;

  beforeEach(() => {
    inventory = new InventoryStore([
      { productId: "SKU-100", name: "Mouse", quantity: 5 },
      { productId: "SKU-300", name: "Hub", quantity: 2 },
    ]);
    orders = new OrderStore();
  });

  it("check_stock reports sufficiency", () => {
    expect(inventory.checkStock("SKU-100", 3).sufficient).toBe(true);
    expect(inventory.checkStock("SKU-300", 10).sufficient).toBe(false);
  });

  it("reserve_stock decreases quantity", () => {
    const reserved = inventory.reserveStock("SKU-100", 2);
    expect(reserved.success).toBe(true);
    expect(reserved.remaining).toBe(3);
    expect(inventory.checkStock("SKU-100", 1).available).toBe(3);
  });

  it("create_order stores a new order", () => {
    const result = orders.createOrder({
      productId: "SKU-100",
      quantity: 1,
      customerId: "C1",
      reservationId: "RES-1",
    });
    expect(result.success).toBe(true);
    expect(result.order?.orderId).toMatch(/^ORD-/);
    expect(orders.list()).toHaveLength(1);
  });

  it("unavailable inventory throws", () => {
    inventory.setAvailable(false);
    expect(() => inventory.checkStock("SKU-100", 1)).toThrow(/unavailable/i);
  });

  it("MCP server factories register tools", () => {
    const invServer = createInventoryMcpServer(inventory);
    const ordServer = createOrderMcpServer(orders);
    expect(invServer).toBeTruthy();
    expect(ordServer).toBeTruthy();
  });
});
