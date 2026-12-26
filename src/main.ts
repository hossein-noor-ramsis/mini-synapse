import { createRuntime } from "./bootstrap.js";
import { inventoryStore } from "./services/inventory/store.js";
import { orderStore } from "./services/order/store.js";
import { Logger } from "./synapse/Logger.js";

const logger = new Logger("Main");

async function runScenario(
  label: string,
  request: { productId: string; quantity: number; customerId: string },
): Promise<void> {
  logger.info(`======== ${label} ========`);
  const { orderAgent } = createRuntime();
  const result = await orderAgent.placeOrder(request);
  logger.info("scenario result", result);
}

async function main(): Promise<void> {
  logger.info("Mini Synapse scenario runner starting");
  logger.info("Stock snapshot", inventoryStore.snapshot());

  // 41 — successful order with enough stock
  inventoryStore.reset();
  orderStore.reset();
  await runScenario("Successful order (SKU-100 x2)", {
    productId: "SKU-100",
    quantity: 2,
    customerId: "CUST-1",
  });

  // 42 — failed order with insufficient stock
  inventoryStore.reset();
  orderStore.reset();
  await runScenario("Failed order — insufficient stock (SKU-300 x50)", {
    productId: "SKU-300",
    quantity: 50,
    customerId: "CUST-2",
  });

  // 43 — service unavailable
  inventoryStore.reset();
  orderStore.reset();
  inventoryStore.setAvailable(false);
  await runScenario("Failed order — inventory unavailable", {
    productId: "SKU-200",
    quantity: 1,
    customerId: "CUST-3",
  });
  inventoryStore.setAvailable(true);

  logger.info("Final orders", orderStore.list());
  logger.info("Final stock", inventoryStore.snapshot());
  logger.info("Mini Synapse scenario runner finished");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
