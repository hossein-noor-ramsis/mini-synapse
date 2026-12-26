import type { CheckStockResult, InventoryStore, ReserveStockResult } from "../services/inventory/store.js";
import type { CreateOrderInput, CreateOrderResult, OrderStore } from "../services/order/store.js";

export interface ToolCallResult<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
}

/**
 * Thin MCP-tool facade used by agents.
 * Mirrors the MCP server tools so agents stay tool-oriented
 * without requiring a live stdio transport in the same process.
 */
export class InventoryToolClient {
  constructor(private readonly store: InventoryStore) {}

  async checkStock(productId: string, quantity: number): Promise<ToolCallResult<CheckStockResult>> {
    try {
      return { ok: true, data: this.store.checkStock(productId, quantity) };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  }

  async reserveStock(productId: string, quantity: number): Promise<ToolCallResult<ReserveStockResult>> {
    try {
      return { ok: true, data: this.store.reserveStock(productId, quantity) };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  }
}

export class OrderToolClient {
  constructor(private readonly store: OrderStore) {}

  async createOrder(input: CreateOrderInput): Promise<ToolCallResult<CreateOrderResult>> {
    try {
      return { ok: true, data: this.store.createOrder(input) };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  }
}
