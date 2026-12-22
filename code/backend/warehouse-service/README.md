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
with the delay of the new status). The status an order already has is refused (`409`). At Ready for pickup the order is
sent to DHL: 250 g per product, in a standard box, or on a pallet when there are more than 40 (`src/lib/parcel.ts`).
`Delayed` (2 days) can be set at any point; its delay is added to the order's expected delivery in the Control Tower.

When the stock doesn't cover a part of a new order, the part is reordered through the Control Tower, with the
order's id as `orderId` and how many are short as `shortfall`, and waits (`inStock: false`). Until all its parts are
in stock, an order can only be Received or Delayed (`409` for the other statuses). Once DHL has delivered the purchase
order, `POST /purchase-orders/:id/receive` confirms the reception (`409` before that, or when it was already received):
the Control Tower gets the status `Received` (author `Warehouse`), the full quantity is added to stock, and the waiting
parts take it, oldest order first. An order whose parts are all in stock again moves to Picking. The purchase orders
themselves live in the Control Tower (`GET /purchase-orders` there).

A product below its re-order threshold is reordered up to the threshold. The warehouse checks this for the products of
every new order, after every reception and when a threshold is set. It counts the purchase orders that are still on
their way, except what waiting orders will take of them, so nothing is reordered twice. Such a reorder has no
`orderId`: no customer waits for it.

When a new order takes a product from above its re-order threshold to at or below it, the warehouse asks the Control
Tower for a stock task (`POST /stock-tasks`), after the reorder so the task can name the purchase order. Only the order
that crosses the threshold does, not every order below it. If that fails the order stays and it is only logged.

The seed replaces all orders and resets the stock, so no order from before it still waits for stock. Four products are
below their threshold; the Control Tower and Hong Kong seeds have a purchase order for each of them.

Run `npm run build` for a production build. With the service running, `npm run test:api`
checks its health and not-found responses.