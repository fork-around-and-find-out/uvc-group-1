# Hong Kong service

Express + Prisma/SQLite foundation for the Hong Kong API data model. It includes
database models for orders, order statuses, and stock, plus validation schemas
and sample seed data.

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

Run `npm run build` for a production build. With the service running and the database
seeded, `npm run test:api` checks every route. `npm test` checks the expected arrival calculation and the booking at DHL.

## API

Every response has a `meta` block (`originalRequestURI`, `apiVersionNo`, `messageID`,
`limit`, `offset`, `language`) plus either `data` or `error: { code, message }`.
List routes accept `?limit=` (at most 100) and `?offset=`.

| Method | Route | Description |
| --- | --- | --- |
| GET | `/health` | Service health check |
| GET | `/orders` | All orders with their status |
| GET | `/orders/:id` | One order with its status |
| POST | `/orders` | Create an order: `{ "gfuOrderId": 100005, "sku": "02-L-W-00", "quantity": 3, "statusId": 1, "requestedDate": "2026-12-10T12:00:00Z" }` (the SKU must exist in stock) |
| POST | `/orders/:id/status` | Change an order's status: `{ "statusId": 3 }`. A delay is reported with it: `{ "statusId": 2, "delayDays": 3 }`. The days are added to the delay already reported and the expected arrival is calculated again; at most 365 days at a time |
| POST | `/orders/:id/exceptions` | Report an exception: `{ "type": "Incident", "description": "Fire in the factory", "delayDays": 5 }`. The type must be `Out of stock`, `Unable to fulfil` or `Incident`; the delay is added to the order like a reported delay |
| GET | `/statuses` | All order statuses: Confirmed, Preparing and Ready for pickup |
| GET | `/stock` | All stock items, each with `sku`, `quantity` and `fragile` (only the mugs, `02-*`, are fragile in the seed). On Ready for pickup the order's SKU decides whether DHL gets it as fragile |
| GET | `/stock/:sku` | One stock item, e.g. `/stock/02-L-W-00` |

Errors: `400` for invalid input, `404` for an unknown order, status or SKU, and `409`
when an order with the same `gfuOrderId` already exists, or when an order is changed or gets an exception once it is
`Ready for pickup` (DHL has it then, and the Control Tower refuses the change too).

Every order has an `expectedArrival` in CET: the requested date + 14 days shipping + 1 day turnaround + the reported `delayDays`.

Every time an order is created or its status changes, Hong Kong sends the status and the expected arrival with the time in CET to the Control Tower (`CONTROL_TOWER_SERVICE_URL`, default `http://localhost:4000`). Every exception is sent there too, with its CET time and the new expected arrival.

Every status update to the Control Tower has `author: "Hong Kong"` (its name in the Control Tower seed) and the `delayDays` reported with that status change (0 when there is none). When an order moves to `Ready for pickup`, the last status, and only then, Hong Kong creates a normal DHL order (route `Hong Kong - warehouse`, `DHL_SERVICE_URL`, default `http://localhost:4004`) so DHL can pick it up. It weighs 250 g per product, on a standard pallet. Hong Kong books it after the status was sent, so DHL's own status comes last in the Control Tower, and not again when DHL already has a shipment for the order.

The seed replaces all orders with the five purchase orders of the Control Tower seed (`100001`–`100005`), with ids
`1`–`5`, the same products, quantities, requested dates and statuses: `100003` is `Ready for pickup` (DHL's seed has its
shipment), `100002` is `Preparing`, the others are `Confirmed`. `100005` has the cushions the webshop's order 3 waits for.
