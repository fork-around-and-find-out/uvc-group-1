# Warehouse service

Express + Prisma/SQLite foundation for the Warehouse API data model. It includes
database models for orders, order statuses, and stock, plus validation schemas
and sample seed data.

> Part of the GIFTS-4-U backend. Clients reach this service through the
> [api-gateway-service](../api-gateway-service) under `/warehouse`
> (e.g. `GET http://localhost:3000/warehouse/stock`). It also runs on its own.

## Local development

```bash
cp .env.example .env
npm install
npm run prisma:migrate
npm run prisma:seed
npm run dev
```

The service listens on port `4003` by default and exposes `GET /health`, `/orders`,
`/statuses`, `/stock` and `/purchase-orders`. Unknown paths return a JSON 404 response. Routes live in
`src/routes/` and are registered in `src/server.ts`.

An order goes through Received → Picking → Packed → Ready for pickup. A new order starts at Received, which is
sent to the Control Tower too, so it shows that the warehouse has the order; if that fails it is logged and the
order is still saved. `POST /orders/:id/status`
with `{ "statusId": 5 }` changes the status and sends it to the Control Tower (author `Warehouse`,
with the delay of the new status). At Ready for pickup the order is sent to DHL. `Delayed` (2 days) can be
set at any point; its delay is added to the order's expected delivery in the Control Tower.

When the stock doesn't cover a part of a new order, the part is reordered through the Control Tower, with the
order's id as `orderId`, and waits (`inStock: false`). A reorder that only brings the stock back to its threshold
has no `orderId`: no customer waits for it. Once the purchase order has arrived, `POST /purchase-orders/:id/receive` confirms
the reception: the Control Tower gets the status `Received` (author `Warehouse`), the full quantity is added
to stock, and the waiting parts take it, oldest order first. An order whose parts are all in stock again
moves to Picking. The purchase orders themselves live in the Control Tower (`GET /purchase-orders` there).

Run `npm run build` for a production build. With the service running, `npm run test:api`
checks its health and not-found responses.