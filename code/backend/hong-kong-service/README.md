# Hong Kong service

Express + Prisma/SQLite foundation for the Hong Kong API data model. It includes
database models for orders (the purchase orders from GIFTS-4-U), order statuses, and stock,
plus validation schemas and sample seed data.

> Part of the GIFTS-4-U backend. Clients reach this service through the
> [api-gateway-service](../api-gateway-service) under `/hong-kong`
> (e.g. `GET http://localhost:3000/hong-kong/stock`). It also runs on its own.

## Local development

```bash
cp .env.example .env
npm install
npm run prisma:migrate
npm run prisma:seed
npm run dev
```

The service listens on port `4002` by default. Routes live in `src/routes/`, the
database logic in `src/services/`, and both are registered in `src/server.ts`.

Run `npm run build` for a production build. `npm test` runs the unit tests (no database
needed). With the service running and the database seeded, `npm run test:api` checks every route.

## API

Every response has a `meta` block (`originalRequestURI`, `apiVersionNo`, `messageID`,
`limit`, `offset`, `language`) plus either `data` or `error: { code, message }`.
List routes accept `?limit=` (at most 100) and `?offset=`.

| Method | Route | Description |
| --- | --- | --- |
| GET | `/health` | Service health check |
| GET | `/orders` | All purchase orders with their latest status and `late` flag |
| GET | `/orders/:id` | One purchase order with its latest status and `late` flag |
| POST | `/orders` | Create a purchase order: `{ "gfuOrderId": 100010, "sku": "HK-ITEM-001", "quantity": 200, "expectedArrival": "2026-12-24", "statusId": 1 }` |
| POST | `/orders/:id/status` | Change an order's status: `{ "statusId": 3 }` |
| GET | `/statuses` | All order statuses |
| GET | `/stock` | All stock items |
| GET | `/stock/:sku` | One stock item, e.g. `/stock/HK-ITEM-001` |

Each order has `gfuOrderId` (the purchase order number), `sku`, `quantity`, `expectedArrival`
(midnight UTC of that day), `statusId` and `status`. `late` is not stored but worked out on every
read: it is `true` when the expected arrival date (in CET) has passed and the status is not one
with `received: true` (`Received at warehouse`). The statuses are the ones from FR14: Ordered,
Shipped, In customs (Hong Kong), In customs (Netherlands) and Received at warehouse.

Errors: `400` for invalid input, `404` for an unknown order, status or SKU, and `409`
when an order with the same `gfuOrderId` already exists.
