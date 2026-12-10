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
```

- **printz_status** — the stages a print order goes through. `delay` is the extra delay (in days) a status adds.
- **printz_order** — a print order. `gfu_order_id` is the order id in the webshop service; it is a reference across services, **not** a database relation. `sku` is the product it prints: PRINTZ gets one order per product of a customer order. `status` points to `printz_status.id`.

### Linked to the customer order (US-012)

- Every production order carries its GIFTS-4-U order number (`gfuOrderId`), its `sku`, and `customerOrderUrl`: the customer order in the webshop through the gateway, e.g. `/webshop/orders/1`.
- `GET /orders?gfuOrderId=1` lists all production orders of one customer order. The webshop uses it to show them, with their current status, on `GET /webshop/orders/1`.
- `POST /orders` needs `{ "gfuOrderId": 1, "sku": "02-L-W-00" }`.

---

## Project Structure

```text
src/
├── server.ts              # App setup: middleware, 404 handler, error handler
├── generated/
│   └── prisma/            # Generated Prisma client (git-ignored, do not edit)
├── lib/
│   ├── apiResponse.ts     # Response envelope: meta block, sendData, sendError
│   └── prisma.ts          # Shared Prisma client (SQLite adapter)
├── middleware/
│   ├── errorHandling.ts   # HttpError, asyncHandler, notFoundHandler, errorHandler
│   └── requestLogger.ts   # Request logging middleware
├── services/
│   ├── OrderService.ts    # Order and status database logic
│   └── ControlTowerService.ts # Sends status changes to the Control Tower
├── validation/
│   └── schemas.ts         # Zod schemas for ids, pagination, statuses and orders
└── types/
    └── index.ts           # PrintzStatus and PrintzOrder interfaces

prisma/
├── schema.prisma          # Prisma data model (PrintzStatus, PrintzOrder)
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
GET /printz/orders/3
→ { "id": 3, "gfuOrderId": 3, "status": { "label": "Quality check", ... } }

GET /dhl/orders?route=warehouse - PRINTZ&gfuOrderId=3
→ [{ "gfuOrderId": 3, "orderStatus": { "label": "delayed", ... }, "pickupDate": "...", "expectedDeliveryDate": "..." }]
```

DHL calculates `expectedDeliveryDate`, and a delay is the DHL status `delayed`; see the [DHL README](../dhl-service/README.md).

### Confirming reception of blank items (US-040)

Reception is a status change too. When the blank items arrive, the DHL shipment is moved to `delivered`:

```http
POST /dhl/orders/:id/status
{ "statusId": 4 }
```

DHL sends that change to the Control Tower with DHL as the author.

### Status changes go to the Control Tower

Every PRINTZ status change (`POST /orders/:id/status`) is also sent to the Control Tower (`POST /status-changes`) with the GFU order id, the old and new status, and PRINTZ as the `author`. PRINTZ's organization id is looked up by its name, `PRINTZ`. If the Control Tower can't be reached, the status still changes and a warning is logged.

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
npm run test:api         # Smoke-test the API against a running server
```

---

## Environment Variables

Copy `.env.example` to `.env`. `.env` is git-ignored; never commit real secrets.

```env
DATABASE_URL="file:./data/database.sqlite"
PORT=4005
NODE_ENV=development
# Where status changes are sent
CONTROL_TOWER_SERVICE_URL=http://localhost:4000
```

---

## Sample Data

The seed script creates 6 statuses with fixed ids (1 Received, 2 Printing, 3 Quality check, 4 Delayed with a delay of 2, 5 Ready for pickup, 6 Picked up) and 6 orders (webshop order ids 1–6), each in a different status and with a SKU. Orders 1–3 match the webshop seed's orders and products. The DHL seed has blank-item shipments for GFU orders 1–4.

---

## License

MIT
