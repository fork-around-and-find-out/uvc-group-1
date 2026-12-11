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
`/statuses` and `/stock`. Unknown paths return a JSON 404 response. Routes live in
`src/routes/` and are registered in `src/server.ts`.

An order goes through Received → Picking → Packed → Ready for pickup. `POST /orders/:id/status`
with `{ "statusId": 5 }` changes the status and sends it to the Control Tower (author `Warehouse`,
with the delay of the new status). At Ready for pickup the order is sent to DHL. `Delayed` (2 days) can be
set at any point; its delay is added to the order's expected delivery in the Control Tower.

Run `npm run build` for a production build. With the service running, `npm run test:api`
checks its health and not-found responses.
