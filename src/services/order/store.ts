export interface OrderRecord {
  orderId: string;
  productId: string;
  quantity: number;
  customerId: string;
  reservationId?: string;
  status: "created" | "failed";
  createdAt: string;
  reason?: string;
}

export interface CreateOrderInput {
  productId: string;
  quantity: number;
  customerId: string;
  reservationId?: string;
}

export interface CreateOrderResult {
  success: boolean;
  order?: OrderRecord;
  reason?: string;
}

/**
 * In-memory order registry used by the Order MCP server.
 */
export class OrderStore {
  private readonly orders = new Map<string, OrderRecord>();
  private counter = 0;
  private available = true;

  setAvailable(flag: boolean): void {
    this.available = flag;
  }

  isAvailable(): boolean {
    return this.available;
  }

  createOrder(input: CreateOrderInput): CreateOrderResult {
    if (!this.available) {
      throw new Error("Order service is unavailable");
    }

    if (!input.productId || input.quantity <= 0 || !input.customerId) {
      return {
        success: false,
        reason: "Invalid order input",
      };
    }

    this.counter += 1;
    const order: OrderRecord = {
      orderId: `ORD-${this.counter}`,
      productId: input.productId,
      quantity: input.quantity,
      customerId: input.customerId,
      reservationId: input.reservationId,
      status: "created",
      createdAt: new Date().toISOString(),
    };
    this.orders.set(order.orderId, order);
    return { success: true, order };
  }

  list(): OrderRecord[] {
    return [...this.orders.values()];
  }

  reset(): void {
    this.orders.clear();
    this.counter = 0;
    this.available = true;
  }
}

export const orderStore = new OrderStore();
