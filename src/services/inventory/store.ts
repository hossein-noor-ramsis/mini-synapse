export interface StockItem {
  productId: string;
  name: string;
  quantity: number;
}

export interface CheckStockResult {
  productId: string;
  available: number;
  sufficient: boolean;
  requested: number;
}

export interface ReserveStockResult {
  success: boolean;
  productId: string;
  reserved: number;
  remaining: number;
  reservationId?: string;
  reason?: string;
}

/**
 * In-memory inventory used by the Inventory MCP server.
 */
export class InventoryStore {
  private readonly stock = new Map<string, StockItem>();
  private reservationCounter = 0;
  private available = true;

  constructor(seed?: StockItem[]) {
    const defaults: StockItem[] = seed ?? [
      { productId: "SKU-100", name: "Wireless Mouse", quantity: 25 },
      { productId: "SKU-200", name: "Mechanical Keyboard", quantity: 10 },
      { productId: "SKU-300", name: "USB-C Hub", quantity: 3 },
    ];
    for (const item of defaults) {
      this.stock.set(item.productId, { ...item });
    }
  }

  setAvailable(flag: boolean): void {
    this.available = flag;
  }

  isAvailable(): boolean {
    return this.available;
  }

  private ensureAvailable(): void {
    if (!this.available) {
      throw new Error("Inventory service is unavailable");
    }
  }

  checkStock(productId: string, quantity: number): CheckStockResult {
    this.ensureAvailable();
    const item = this.stock.get(productId);
    const available = item?.quantity ?? 0;
    return {
      productId,
      available,
      requested: quantity,
      sufficient: available >= quantity,
    };
  }

  reserveStock(productId: string, quantity: number): ReserveStockResult {
    this.ensureAvailable();
    const item = this.stock.get(productId);
    if (!item) {
      return {
        success: false,
        productId,
        reserved: 0,
        remaining: 0,
        reason: `Unknown product: ${productId}`,
      };
    }
    if (item.quantity < quantity) {
      return {
        success: false,
        productId,
        reserved: 0,
        remaining: item.quantity,
        reason: `Insufficient stock: need ${quantity}, have ${item.quantity}`,
      };
    }

    item.quantity -= quantity;
    this.reservationCounter += 1;
    return {
      success: true,
      productId,
      reserved: quantity,
      remaining: item.quantity,
      reservationId: `RES-${this.reservationCounter}`,
    };
  }

  snapshot(): StockItem[] {
    return [...this.stock.values()].map((item) => ({ ...item }));
  }

  reset(seed?: StockItem[]): void {
    this.stock.clear();
    this.reservationCounter = 0;
    this.available = true;
    const defaults = seed ?? [
      { productId: "SKU-100", name: "Wireless Mouse", quantity: 25 },
      { productId: "SKU-200", name: "Mechanical Keyboard", quantity: 10 },
      { productId: "SKU-300", name: "USB-C Hub", quantity: 3 },
    ];
    for (const item of defaults) {
      this.stock.set(item.productId, { ...item });
    }
  }
}

/** Shared singleton for in-process scenario + MCP server process. */
export const inventoryStore = new InventoryStore();
