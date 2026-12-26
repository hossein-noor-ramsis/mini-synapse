# Mini Synapse

A lightweight Enterprise Service Bus (ESB) inspired by **Apache Synapse**, plus two **MCP servers** and two **AI agents** that collaborate through the bus.

## Architecture (Apache Synapse mapping)

| Apache Synapse | Mini Synapse |
| --- | --- |
| Message Context | `Message` — payload, headers, properties, fault |
| Mediator | `Mediator` — Log / Property / Transform / Fault |
| Sequence | `Sequence` — ordered mediator chain |
| Endpoint | `Endpoint` — destination handler (agent / MCP / local) |
| Proxy Service | `SynapseEngine` HTTP proxies (`/proxy/...`) |
| Routing | `Router` — action / header based dispatch |

```text
Customer request
      │
      ▼
┌─────────────┐     Mini Synapse      ┌──────────────────┐
│ Order Agent │ ────────────────────► │ Inventory Agent  │
│ + Order MCP │   Message / Router    │ + Inventory MCP  │
└─────────────┘ ◄──────────────────── └──────────────────┘
   create_order                        check_stock
                                       reserve_stock
```

### Flow

1. **Order Agent** receives a place-order request.
2. It sends a `check_and_reserve` **Message** into **Mini Synapse**.
3. **Router** matches the route → `to-inventory` sequence → `inventory-agent` endpoint.
4. **Inventory Agent** calls Inventory MCP tools (`check_stock`, then `reserve_stock`).
5. Result returns through Synapse to the Order Agent.
6. On success, Order Agent calls Order MCP `create_order`.
7. Every hop is logged (`Logger` + `LogMediator`).

## Project structure

```text
mini-synapse/
├── src/
│   ├── synapse/          # ESB core
│   ├── services/
│   │   ├── order/        # Order MCP server + store
│   │   └── inventory/    # Inventory MCP server + store
│   ├── agents/           # Order & Inventory agents + prompts
│   ├── bootstrap.ts      # Wiring
│   └── main.ts           # Scenario runner
├── tests/
├── package.json
├── tsconfig.json
└── README.md
```

## Prerequisites

- Node.js 18+
- npm

## Install

```bash
npm install
```

## Run scenarios (Phase 5–6)

```bash
npm start
```

Runs three demos:

1. Successful order (enough stock)
2. Failed order (insufficient stock)
3. Failed order (inventory service unavailable)

## Run MCP servers independently (Phase 3)

```bash
npm run mcp:order
npm run mcp:inventory
```

Each server speaks MCP over **stdio** and exposes:

| Server | Tools | Input | Output |
| --- | --- | --- | --- |
| Order | `create_order` | `productId`, `quantity`, `customerId`, `reservationId?` | order record / error |
| Inventory | `check_stock` | `productId`, `quantity` | `{ available, sufficient, ... }` |
| Inventory | `reserve_stock` | `productId`, `quantity` | `{ success, reservationId, remaining, ... }` |

## Tests

```bash
npm test
```

Covers Mini Synapse core, MCP tool stores, routing, and full agent collaboration.

## Agent system prompts

Defined in `src/agents/prompts.ts`:

- **Order Agent** — never create an order without a reservation; talk to inventory only via Synapse.
- **Inventory Agent** — always use MCP tools; never invent stock numbers.

## Cursor usage notes

Suggested prompt sequence used while building this project:

1. Set up Node + TypeScript + Express + MCP SDK + Vitest.
2. Implement Synapse concepts: Message, Mediator, Sequence, Endpoint, Router, Engine.
3. Build Order / Inventory MCP servers with the tools above.
4. Build agents with system prompts and Synapse messaging.
5. Wire the order scenario and add Vitest coverage.
6. Document architecture and run instructions in README.

## Scripts

| Script | Purpose |
| --- | --- |
| `npm start` | Run collaboration scenarios |
| `npm test` | Vitest suite |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm run mcp:order` | Start Order MCP (stdio) |
| `npm run mcp:inventory` | Start Inventory MCP (stdio) |
