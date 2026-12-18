# DHL Service

A REST microservice that simulates DHL shipping: it tracks shipping **orders** (one per GFU order) and the **statuses** they move through. Built on Node.js, Express, Prisma 7, and TypeScript with a SQLite database.

> Part of the GIFTS-4-U backend. Clients reach this service through the [api-gateway-service](../api-gateway-service) under `/dhl` (e.g. `GET http://localhost:3000/dhl/orders`). The service is self-contained and also runs on its own.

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

# Seed with sample statuses and orders
npm run prisma:seed

npm run dev
```

The API will be available at `http://localhost:4004`.

### Build for Production

```bash
npm run build
npm start
```

### Docker

`.env` is not baked into the image (it is listed in `.dockerignore`), so all environment variables must be passed in at `docker run` time. The image pre-creates `/data` for a mounted SQLite file:

```bash
docker build -t dhl-service .
docker run -p 4004:4004 \
  -e PORT=4004 \
  -e DATABASE_URL=file:/data/database.sqlite \
  -e SEED_DATABASE=true \
  -v $(pwd)/data:/data \
  dhl-service
```

`entrypoint.sh` runs `prisma migrate deploy` before starting the compiled server, so migrations apply automatically on container start. With `SEED_DATABASE=true` it also runs the seed script, which **replaces all orders and statuses** with the sample data on every start. Leave it unset to keep your data.

---

## Domain Model

Every order has one current status. Physical dimensions are stored as whole numbers in grams and millimeters.

```mermaid
erDiagram
    STATUS ||--o{ ORDER : "has"
    ORDER {
        int    id PK
        int    gfu_order_id
        string route
        int    status_id FK
        int    weight_grams
        int    height_millimeters
        int    width_millimeters
        int    depth_millimeters
        date   pickup_date
        int    delay_days
    }
    STATUS {
        int    id PK
        string label
        string description
        int    delay_days
    }
```

| Table | Purpose |
| --- | --- |
| `orders` | A shipment for a GFU order, travelling along a route leg (e.g. `Hong Kong - warehouse`), with its weight, dimensions and whether it is `fragile`. Blank items on the `warehouse - PRINTZ` leg have the same GFU order id as their production order in the PRINTZ service. `pickup_date` is when DHL picked the order up, and `delay_days` all its delays since then, added together |
| `statuses` | The lifecycle steps an order goes through; `delayDays` is the simulated time (in days) before the next step |

---

## Project Structure

```text
src/
├── server.ts              # App setup: middleware, route mounting, error handler
├── generated/
│   └── prisma/            # Generated Prisma client (git-ignored, do not edit)
├── lib/
│   ├── apiResponse.ts     # Response envelope: sendData / sendError + meta block
│   └── prisma.ts          # Shared Prisma client (SQLite adapter)
├── middleware/
│   ├── errorHandling.ts   # asyncHandler, HttpError, central error handler
│   └── requestLogger.ts   # Request logging middleware
├── routes/
│   ├── orders.ts          # /orders
│   └── statuses.ts        # /statuses
├── services/
│   ├── OrderService.ts    # Order and status database logic
│   └── index.ts           # Service exports
├── types/
│   └── index.ts           # Order and Status interfaces
└── validation/
    └── schema.ts          # Zod schemas for ids, pagination, orders and statuses

prisma/
├── schema.prisma          # Prisma data model (Order, Status)
├── seed.ts                # Database seed script
└── migrations/

data/                      # Local SQLite database (git-ignored, only .gitkeep is committed)

prisma.config.ts           # Prisma 7 configuration
tsconfig.json              # TypeScript config (ESM, NodeNext, src/ → dist/)
.env.example               # Template for your local .env
Dockerfile                 # Multi-stage build for the production image
entrypoint.sh              # Runs pending migrations (and optionally the seed), then starts the server
test-api.js                # API smoke test (npm run test:api)
```

The Prisma client is generated into `src/generated/prisma`. It is recreated on every `npm install` and is not committed, so run `npm run prisma:generate` after changing the schema.

---

## API Reference

Base URL: `http://localhost:4004` (or `http://localhost:3000/dhl` through the gateway)

### Response envelope

Responses sent through `src/lib/apiResponse.ts` carry the same `meta` block, whether they hold data or an error:

```json
{
  "meta": {
    "originalRequestURI": "http://localhost:4004/orders?limit=10",
    "apiVersionNo": 1,
    "messageID": "0b6f2c1e-...",
    "limit": 10,
    "offset": 0,
    "language": "en"
  },
  "data": [ ... ]
}
```

`limit` and `offset` are only set on paged list responses and are `null` otherwise. List endpoints accept `?limit=` (1–100) and `?offset=` (default `0`).

### Health

```http
GET /health
→ { "status": "ok", "service": "dhl-service", "environment": "development" }
```

### Orders and statuses

Every order is returned with its full status in `orderStatus` and an `expectedDeliveryDate`. That date is not stored but calculated on every read (`src/lib/expectedDelivery.ts`): pickup date + transit days of the route (`Hong Kong - warehouse` 14, the 2 weeks of FR32; `warehouse - PRINTZ` 1, `PRINTZ - customer` 2) + the order's `delayDays`. It is `null` before pickup or for an unknown route.

A delay is a status change: move the order to a status with a delay (`staff shortage`, `road accident` or `stuck in customs`) with `POST /orders/:id/status`. Its days are added to the order's `delayDays` and stay there when the order moves on, so the expected delivery doesn't jump back. The first move to `in transit` sets `pickupDate` to now; a delay before that is in the pickup date already, so `delayDays` starts at 0 again.

- The status an order already has is refused (`409`), so its delay isn't added twice.
- Only orders from Hong Kong cross a border: `stuck in customs` is refused (`409`) on the other two routes.

Every new order and status change is also sent to the Control Tower (`POST /status-changes`) with the GFU order id, the old and new status, `DHL` as the `author` and the status's `delayDays` when it has one. `delivered` on `PRINTZ - customer` also gets `withCustomer: true`: the Control Tower then closes the tasks about the order's delays. On `Hong Kong - warehouse` the GFU order id is a purchase order, so the status goes to that purchase order instead (`POST /purchase-orders/:id/status`, e.g. `In transit`), where a delay moves its expected arrival. When an order on `warehouse - PRINTZ` is `delivered`, PRINTZ sets its order to `Received`; the warehouse confirms the reception of a purchase order itself. If another service can't be reached, the status still changes and an error is logged.

| Method | Route | Description |
| --- | --- | --- |
| GET | `/orders` | All orders, *paged*. Filter with `?route=warehouse - PRINTZ` and/or `?gfuOrderId=3`, e.g. the blank items on their way to PRINTZ for a GFU order |
| GET | `/orders/:id` | One order |
| POST | `/orders` | Create an order; it starts at the initial status (the one with the lowest id): `{ "gfuOrderId": 42, "route": "warehouse - PRINTZ", "weightGrams": 1500, "heightMillimeters": 200, "widthMillimeters": 300, "depthMillimeters": 100, "fragile": true }`; `fragile` is optional and false by default |
| POST | `/orders/:id/status` | Move an order to another status: `{ "statusId": 2 }`; `409` for the status it already has, and for `stuck in customs` on a route that isn't from Hong Kong. Every change is sent to the Control Tower: to the customer order, or on `Hong Kong - warehouse` to the purchase order. Once `delivered` on `warehouse - PRINTZ`, PRINTZ's orders are set to Received; on `Hong Kong - warehouse` the warehouse confirms the reception itself |
| GET | `/statuses` | All statuses |

### Validation rules

The request bodies are defined in `src/validation/schema.ts`:

| Schema | Fields |
| --- | --- |
| `createOrderInputSchema` | `gfuOrderId`, `route`, `weightGrams`, `heightMillimeters`, `widthMillimeters`, `depthMillimeters` (all required, whole numbers); optional `pickupDate` (ISO date, e.g. `"2026-12-20"`); `fragile` (optional, true or false) |
| `orderFilterQuerySchema` | `?route=` and `?gfuOrderId=` on `GET /orders`, both optional |
| `changeOrderStatusInputSchema` | `statusId` (required) |
| `updateOrderInputSchema` | same as create minus `gfuOrderId`, plus `statusId`, all optional (no route uses it yet) |
| `createStatusInputSchema` | `label`, `description`, `delayDays` (all required; no route uses it yet) |
| `updateStatusInputSchema` | same as create, all optional (no route uses it yet) |

---

## Error Responses

Errors use the same envelope with an `error` object in place of `data`:

```json
{
  "meta": { ... },
  "error": { "code": "NOT_FOUND", "message": "Not found" }
}
```

| Status | Code | Meaning |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | Request failed Zod validation or the body is not valid JSON |
| 404 | `NOT_FOUND` | Resource does not exist |
| 409 | `CONFLICT` | Request conflicts with existing data |
| 500 | `INTERNAL_ERROR` | Unexpected server or database error (details are logged, not sent) |

Throw `new HttpError(status, message)` from a route or service to return any other status.

---

## Adding a Route

Every route follows the same pattern: service → router → mount. Wrap handlers in `asyncHandler` so thrown errors reach the central error handler without a per-route try/catch. This service uses native ESM, so relative imports end in `.js`.

**1. The service** at `src/services/OrderService.ts`:

```ts
import { prisma } from '../lib/prisma.js';

export class OrderService {
  async getAll(limit: number | undefined, offset: number) {
    return prisma.order.findMany({ take: limit, skip: offset, include: { orderStatus: true } });
  }
}

export const orderService = new OrderService();
```

Exported from `src/services/index.ts`:

```ts
export { orderService } from './OrderService.js';
```

**2. The route** at `src/routes/orders.ts`:

```ts
import { Router } from 'express';
import { orderService } from '../services/index.js';
import { asyncHandler } from '../middleware/errorHandling.js';
import { paginationQuerySchema } from '../validation/schema.js';
import { sendData } from '../lib/apiResponse.js';

export const ordersRouter = Router();

ordersRouter.get('/', asyncHandler(async (req, res) => {
  const pagination = paginationQuerySchema.parse(req.query);
  const orders = await orderService.getAll(pagination.limit, pagination.offset);
  sendData(req, res, orders, { pagination });
}));
```

**3. Mounted** in `src/server.ts`, before the error handler:

```ts
import { ordersRouter } from './routes/orders.js';

app.use('/orders', ordersRouter);
```

---

## Available Scripts

```bash
npm run dev              # Start dev server with hot reload (tsx watch)
npm run build            # Compile TypeScript
npm start                # Run compiled build
npm run lint             # Lint with ESLint
npm test                 # Run Jest unit tests

npm run prisma:migrate   # Run database migrations
npm run prisma:seed      # Seed sample data
npm run prisma:generate  # Regenerate Prisma client after schema changes
npm run prisma:studio    # Open Prisma Studio GUI
npm run type-check       # TypeScript check without building
npm run test:api         # Smoke-test the API against a running server
```

---

## Environment Variables

Copy `.env.example` to `.env` and adjust as needed. `.env` is git-ignored; never commit real secrets.

```env
# Database
DATABASE_URL="file:./data/database.sqlite"

# Server
PORT=4004
NODE_ENV=development

# Control Tower, which DHL sends every status change to
CONTROL_TOWER_SERVICE_URL=http://localhost:4000

# Where a delivered order is handed over to, depending on its route
WAREHOUSE_SERVICE_URL=http://localhost:4003
PRINTZ_SERVICE_URL=http://localhost:4005
```

In Docker, `SEED_DATABASE=true` additionally seeds the database on start (see [Docker](#docker)).

---

## Sample Data

The seed script creates:

- **7 statuses**: `picked up`, `processing`, `in transit`, `staff shortage` (2 days delay), `road accident` (1 day), `stuck in customs` (1 day), `delivered`, with fixed ids 1–7
- **224 orders**, all of them in the Control Tower seed too, so every status change shows up in the Control Tower. The
  weights, sizes, fragile flags (only the mugs, `02-*`) and delivery addresses are the ones the warehouse, PRINTZ and the
  webshop send when they book DHL:
  - `1`: `warehouse - PRINTZ`, `picked up`, 20000 fragile mugs (set it to `in transit` and `delivered` to hand it to PRINTZ)
  - `2`: `warehouse - PRINTZ`, `delivered`, and `PRINTZ - customer`, `in transit`, picked up a day ago
  - `100003`: `Hong Kong - warehouse`, `picked up` (a purchase order: 3278 shirts that refill the warehouse's stock)
  - `4`–`113`: the webshop seed's older orders, two `delivered` shipments each (`warehouse - PRINTZ` and `PRINTZ - customer`)

  Order `3` has no shipment yet: it waits at the warehouse for its cushions from Hong Kong.

---

## Dependencies

### Production

- **express**: web framework
- **@prisma/client** (v7): database ORM
- **@prisma/adapter-better-sqlite3**: SQLite driver for Prisma 7
- **better-sqlite3**: SQLite native driver
- **zod**: runtime validation
- **cors**: CORS middleware
- **dotenv**: environment variable loading

### Development

- **prisma** (v7): CLI for migrations and codegen
- **typescript**: TypeScript compiler
- **tsx**: TypeScript/ESM runner with watch mode, used for `npm run dev` and the seed script
- **eslint** + **typescript-eslint**: linting

---

## Security Notes

- Prisma uses parameterized queries (SQL injection safe)
- Unexpected errors are logged server-side; clients only get a generic message
- CORS is open: restrict origins before deploying to production

---

## License

MIT
