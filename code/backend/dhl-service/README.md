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
        int    printz_order_id
        date   expected_delivery_date
        int    reported_delay_days
        string delay_reason
        date   delivered_at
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
| `orders` | A shipment for a GFU order, travelling along a route leg (e.g. `Hong Kong - warehouse`). Blank items on the `warehouse - PRINTZ` leg carry `printz_order_id`, the production order in the PRINTZ service (a reference across services, not a database relation). `expected_delivery_date` already includes every reported delay; `reported_delay_days` is their sum and `delay_reason` the reason for the latest one. `delivered_at` is when the receiver confirmed the delivery (e.g. PRINTZ confirming reception of blank items), null until then |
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

Every order is returned with its full status in `orderStatus`.

| Method | Route | Description |
| --- | --- | --- |
| GET | `/orders` | All orders, *paged*. Filter with `?route=warehouse - PRINTZ` and/or `?printzOrderId=3` |
| GET | `/orders/:id` | One order |
| POST | `/orders` | Create an order; it starts at the initial status (the one with the lowest id): `{ "gfuOrderId": 42, "route": "warehouse - PRINTZ", "weightGrams": 1500, "heightMillimeters": 200, "widthMillimeters": 300, "depthMillimeters": 100 }` |
| POST | `/orders/:id/status` | Move an order to another status: `{ "statusId": 2 }` |
| POST | `/orders/:id/delay` | DHL reports a delay: `{ "delayDays": 3, "reason": "Storm at the hub" }` (`reason` optional). The expected delivery date moves back by `delayDays` and `reportedDelayDays` goes up by the same amount. 409 if the order has no expected delivery date |
| POST | `/orders/:id/delivery` | The receiver confirms the order arrived (no body): the status becomes `delivered` and `deliveredAt` is set to now. 409 if the delivery was already confirmed, the order is already `delivered` or it is `cancelled` |
| GET | `/statuses` | All statuses |

### Validation rules

The request bodies are defined in `src/validation/schema.ts`:

| Schema | Fields |
| --- | --- |
| `createOrderInputSchema` | `gfuOrderId`, `route`, `weightGrams`, `heightMillimeters`, `widthMillimeters`, `depthMillimeters` (all required, whole numbers); optional `printzOrderId` and `expectedDeliveryDate` (ISO date, e.g. `"2026-12-20"`) |
| `orderFilterQuerySchema` | `?route=` and `?printzOrderId=` on `GET /orders`, both optional |
| `reportDelayInputSchema` | `delayDays` (required, at least 1), `reason` (optional) |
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
```

In Docker, `SEED_DATABASE=true` additionally seeds the database on start (see [Docker](#docker)).

---

## Sample Data

The seed script creates:

- **5 statuses**: `received`, `processing`, `shipped`, `delivered`, `cancelled`, with fixed ids 1–5
- **25 orders** with GFU order ids `100001`–`100025`, each on a random route leg (`Hong Kong - warehouse`, `warehouse - PRINTZ`, `PRINTZ - customer`), a random status, random dimensions and an expected delivery date 1–14 days from today
- **4 blank-item shipments** on `warehouse - PRINTZ` (GFU order ids `200001`–`200004`), linked to PRINTZ production orders 1–4; the one for production order 3 already has a 2-day delay, and the one for production order 4 is already delivered and confirmed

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
