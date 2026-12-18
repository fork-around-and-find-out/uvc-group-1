# PRINTZ Service

REST API foundation for the PRINTZ print shop: it keeps track of print orders and their status. Built on Node.js, Express, Prisma 7, and TypeScript with a SQLite database.

> Part of the GIFTS-4-U backend. Clients reach this service through the [api-gateway-service](../api-gateway-service) under `/printz` (e.g. `GET http://localhost:3000/printz/orders`). The service is self-contained and also runs on its own.

## Quick Start

### Prerequisites

- Node.js 24
- npm

### Installation

```bash
# Create your local environment file
cp .env.example .env

# Installs dependencies and generates the Prisma client (postinstall)
npm install

# Create the database and run migrations
npm run prisma:migrate

# Seed with sample data
npm run prisma:seed

npm run dev
```

The API will be available at `http://localhost:4005`.

### Build for Production

```bash
npm run build
npm start
```

### Docker

`.env` is not baked into the image (it is listed in `.dockerignore`), so all environment variables must be passed in at `docker run` time:

```bash
docker build -t printz-service .
docker run -p 4005:4005 \
  -e PORT=4005 \
  -e DATABASE_URL=file:/data/database.sqlite \
  -e SEED_DATABASE=true \
  -v $(pwd)/data:/data \
  printz-service
```

`entrypoint.sh` runs `prisma migrate deploy` before starting the compiled server. With `SEED_DATABASE=true` it also runs the seed script, which **replaces all statuses and orders** with the sample data on every start — leave it unset to keep your data.

---

## Domain Model

Based on `products/erd.png`.

```mermaid
erDiagram
    PRINTZ_STATUS ||--o{ PRINTZ_ORDER : has
    PRINTZ_ORDER ||--o{ PRINTZ_STATUS_CHANGE : has
    PRINTZ_STATUS {
        int    id PK
        string label
        string description
        int    delay
    }
    PRINTZ_ORDER {
        int id PK
        int gfu_order_id
        string sku
        int status FK
    }
    PRINTZ_STATUS_CHANGE {
        int      id PK
        int      order_id FK
        string   previous_status
        string   new_status
        datetime changed_at
    }
```

- **printz_status** — the stages a print order goes through. `delay` is the extra delay (in days) a status adds.
- **printz_order** — a print order. `gfu_order_id` is the order id in the webshop service; it is a reference across services, **not** a database relation. `sku` is the product it prints: PRINTZ gets one order per product of a customer order. `status` points to `printz_status.id`.
- **printz_status_change** — the status history of an order. The labels are copied, so the history stays readable. `changed_at` is stored in UTC and shown in CET.

### Linked to the customer order (US-012)

- Every production order carries its GIFTS-4-U order number (`gfuOrderId`), its `sku`, and `customerOrderUrl`: the customer order in the webshop through the gateway, e.g. `/webshop/orders/1`.
- `GET /orders?gfuOrderId=1` lists all production orders of one customer order. The webshop uses it to show them, with their current status, on `GET /webshop/orders/1`.
- `POST /orders` needs `{ "gfuOrderId": 1, "sku": "02-L-W-00" }`.

### Production status (US-029)

PRINTZ has exactly four statuses, in this order: `Received` (pending: waiting to be produced), `In Production`, `Delayed` (adds 2 days) and `Ready for Pickup`, the last one. DHL sets an order it delivers to `Received` by that label, so keep it.

- `POST /orders/:id/status` with `{ "statusId": 2 }` changes the status. Only one of the four can be chosen: an unknown id gives 404, the status the order already has gives 409.
- One exception: a new order is already `Received` while its products are still at the warehouse. When DHL delivers them and sets `Received`, that is stored and sent to the Control Tower as the order's first change, so the Control Tower shows that PRINTZ has the order. After that first change, `Received` on a `Received` order gives 409 too.
- Every change is stored with its time. `GET /orders/:id/status-changes` gives the history, oldest first, with `changedAt` in CET (Europe/Amsterdam, so CEST in summer), e.g. `2026-12-10T15:03:00+01:00`.
- Every change is sent to the Control Tower (`POST /status-changes`) as `{ "orderId": <gfuOrderId>, "author": "PRINTZ", "lastStatus", "newStatus" }`, plus `delayDays` when the new status has a delay. When two PRINTZ orders of one GFU order are delayed at the same time, only the first sends it.
- When the last PRINTZ order of a GFU order reaches `Ready for Pickup`, DHL is booked (`POST /orders`, route `PRINTZ - customer`) to bring it to the customer. The webshop gives the delivery address and the number of products: the parcel weighs 250 g per product, in a standard box, or on a pallet when there are more than 40 (`src/lib/parcel.ts`).
- The change is saved first: if the Control Tower or DHL is down or refuses, that is logged and the request still succeeds.

---

## Project Structure

```text
src/
├── server.ts              # App setup: middleware, 404 handler, error handler
├── generated/
│   └── prisma/            # Generated Prisma client (git-ignored, do not edit)
├── lib/
│   ├── apiResponse.ts     # Response envelope: meta block, sendData, sendError
│   ├── cet.ts             # toCet(): a date as an ISO timestamp in CET
│   └── prisma.ts          # Shared Prisma client (SQLite adapter)
├── middleware/
│   ├── errorHandling.ts   # HttpError, asyncHandler, notFoundHandler, errorHandler
│   └── requestLogger.ts   # Request logging middleware
├── services/
│   └── OrderService.ts    # Order and status database logic
├── validation/
│   └── schemas.ts         # Zod schemas for ids, pagination, statuses and orders
└── types/
    └── index.ts           # PrintzStatus, PrintzOrder and PrintzStatusChange interfaces

tests/                     # Jest tests (npm test), on their own database with the other services faked

prisma/
├── schema.prisma          # Prisma data model (PrintzStatus, PrintzOrder, PrintzStatusChange)
├── seed.ts                # Database seed script
└── migrations/

data/                      # Local SQLite database (git-ignored, only .gitkeep is committed)

prisma.config.ts           # Prisma 7 configuration
Dockerfile                 # Multi-stage Debian-slim build for the production image
entrypoint.sh              # Runs pending migrations (and optionally the seed), then starts the server
test-api.js                # API smoke test (npm run test:api)
```

---

## API

Base URL: `http://localhost:4005` (or `http://localhost:3000/printz` through the gateway)

```http
GET /health
→ { "status": "ok", "service": "printz-service", "environment": "development" }
```

### Incoming blank items (US-039)

PRINTZ doesn't store or fetch shipments: DHL owns them. A production order and the DHL shipment of its blank items share the GFU order id, so a client reads both through the gateway:

```http
GET /printz/orders?gfuOrderId=1
→ [{ "id": 1, "gfuOrderId": 1, "status": { "label": "Delayed", ... } }]

GET /dhl/orders?route=warehouse - PRINTZ&gfuOrderId=1
→ [{ "gfuOrderId": 1, "orderStatus": { "label": "staff shortage", ... }, "pickupDate": "...", "expectedDeliveryDate": "..." }]
```

DHL calculates `expectedDeliveryDate`, and a delay is a DHL status with a delay, such as `staff shortage`; see the [DHL README](../dhl-service/README.md).

### Confirming reception of blank items (US-040)

Reception is a status change too. When the blank items arrive, the DHL shipment is moved to `delivered`:

```http
POST /dhl/orders/:id/status
{ "statusId": 7 }
```

DHL sends that change to the Control Tower with DHL as the author, and sets the PRINTZ orders of that GFU order to `Received`.

Every response uses the envelope from `src/lib/apiResponse.ts`:

```json
{
  "meta": {
    "originalRequestURI": "http://localhost:4005/...",
    "apiVersionNo": 1,
    "messageID": "uuid",
    "limit": null,
    "offset": null,
    "language": "en"
  },
  "data": { }
}
```

Errors replace `data` with `error`:

```json
{ "meta": { }, "error": { "code": "NOT_FOUND", "message": "Not found" } }
```

| Status | Code | Meaning |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | Request failed Zod validation or the body is not valid JSON |
| 404 | `NOT_FOUND` | Route or resource does not exist |
| 500 | `INTERNAL_ERROR` | Unexpected server or database error (details are logged, not sent) |

Throw `new HttpError(status, message)` from a route wrapped in `asyncHandler` to send any other error.

---

## Available Scripts

```bash
npm run dev              # Start dev server with hot reload (tsx watch)
npm run build            # Compile TypeScript
npm start                # Run compiled build

npm run prisma:migrate   # Run database migrations
npm run prisma:seed      # Seed sample data
npm run prisma:generate  # Regenerate Prisma client after schema changes
npm run prisma:studio    # Open Prisma Studio GUI
npm run type-check       # TypeScript check without building
npm run lint             # ESLint
npm test                 # Jest tests (no running server or other services needed)
npm run test:api         # Smoke-test the API against a running server
```

---

## Environment Variables

Copy `.env.example` to `.env`. `.env` is git-ignored; never commit real secrets.

```env
DATABASE_URL="file:./data/database.sqlite"
PORT=4005
NODE_ENV=development
CONTROL_TOWER_SERVICE_URL=http://localhost:4000
DHL_SERVICE_URL=http://localhost:4004
```

---

## Sample Data

The seed script creates the 4 statuses with fixed ids (1 Received, 2 In Production, 3 Delayed with a delay of 2, 4 Ready for Pickup) and 113 orders, one for every order of the webshop seed (same ids, products and customer type): 1 and 3 are `Received` without any status change yet (they haven't reached PRINTZ: DHL is bringing 1 from the warehouse, 3 waits at the warehouse for its cushions; DHL delivering them hands them over, and they go on from there), 2 is `Ready for Pickup` (the Control Tower has it with DHL on its way to the customer), and the older orders 4–113 are `Ready for Pickup` with the status changes of their production, made with the same hours as the Control Tower seed.

---

## License

MIT
