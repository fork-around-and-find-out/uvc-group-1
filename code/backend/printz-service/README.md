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
        int status FK
    }
```

- **printz_status** — the stages a print order goes through. `delay` is the extra delay (in days) a status adds.
- **printz_order** — a print order. `gfu_order_id` is the order id in the webshop service; it is a reference across services, **not** a database relation. `status` points to `printz_status.id`.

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

The DHL service owns the shipments; PRINTZ reads them from `GET $DHL_SERVICE_URL/orders?route=warehouse - PRINTZ` and only keeps the ones linked to a production order (`printzOrderId`).

| Method | Route | Description |
| --- | --- | --- |
| GET | `/incoming-shipments` | Every shipment of blank items on its way from the warehouse, with its `productionOrder` (or `null` if PRINTZ doesn't know that order), latest `dhlStatus` and `expectedDeliveryDate`. 503 if the DHL service is unavailable |
| GET | `/orders/:id` | The production order, now with `incomingShipments`: the shipments on their way to it, or `null` if the DHL service is unavailable |

A delay reported to DHL (`POST /orders/:id/delay` on the DHL service) is already included in `expectedDeliveryDate`, and the shipment shows `delayed: true`, `reportedDelayDays` and `delayReason`:

```json
{
  "dhlOrderId": 29,
  "printzOrderId": 3,
  "dhlStatus": { "id": 3, "label": "shipped", "description": "Order has left the warehouse", "delayDays": 30 },
  "expectedDeliveryDate": "2026-12-13T00:00:00.000Z",
  "delayed": true,
  "reportedDelayDays": 2,
  "delayReason": "Traffic jam on the A58",
  "received": false,
  "receivedAt": null,
  "receivedAtCet": null,
  "productionOrder": { "id": 3, "gfuOrderId": 3, "statusId": 3, "status": { "id": 3, "label": "Quality check", "description": "The print is being checked for defects", "delay": 0 } }
}
```

### Confirming reception of blank items (US-040)

| Method | Route | Description |
| --- | --- | --- |
| POST | `/incoming-shipments/:id/reception` | PRINTZ confirms the blank items arrived (no body; `:id` is the shipment's `dhlOrderId`). PRINTZ calls `POST $DHL_SERVICE_URL/orders/:id/delivery`, which sets the DHL status to `delivered` and stores the moment. Returns the shipment with `received: true`, `receivedAt` (ISO, UTC) and `receivedAtCet` (e.g. `"9 December 2026 at 14:03:12 CET"`) |

- 404 if the DHL order doesn't exist or isn't a shipment of blank items to PRINTZ (`warehouse - PRINTZ` with a `printzOrderId`)
- 409 if the reception was already confirmed, or the shipment is no longer on its way (already `delivered` or `cancelled` at DHL)
- 503 if the DHL service is unavailable

Confirmed shipments stay in `GET /incoming-shipments` and on their production order, with `received: true`.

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
| 409 | `CONFLICT` | The reception of a shipment was already confirmed, or it is no longer on its way |
| 502 | `BAD_GATEWAY` | The DHL service answered a reception confirmation unexpectedly |
| 503 | `SERVICE_UNAVAILABLE` | The DHL service could not be reached (`/incoming-shipments` routes) |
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
npm run test:api         # Smoke-test the API against a running server (the US-039 and US-040 tests also need the DHL service running)
```

---

## Environment Variables

Copy `.env.example` to `.env`. `.env` is git-ignored; never commit real secrets.

```env
DATABASE_URL="file:./data/database.sqlite"
PORT=4005
NODE_ENV=development
DHL_SERVICE_URL=http://localhost:4004
```

---

## Sample Data

The seed script creates 6 statuses with fixed ids (1 Received, 2 Printing, 3 Quality check, 4 Delayed with a delay of 2, 5 Ready for pickup, 6 Picked up) and 6 orders with fixed ids 1–6 (webshop order ids 1–6), each in a different status. The DHL seed links its blank-item shipments to production orders 1–4.

---

## License

MIT
