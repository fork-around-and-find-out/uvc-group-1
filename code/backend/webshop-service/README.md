# Webshop Service

The GIFTS-4-U webshop REST API: customers, their orders, the parts of each order (with a custom text and image), and customer reports about defective parts. Built on Node.js, Express, Prisma 7, and TypeScript with a SQLite database.

> Part of the GIFTS-4-U backend. The service is self-contained and runs on its own; it is not routed through the [api-gateway-service](../api-gateway-service) yet.

**Status:** the database schema, sample data, request validation and the response/error format are in place. Apart from `GET /health`, no endpoints exist yet — see [Adding a New Route](#adding-a-new-route).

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

The API will be available at `http://localhost:4008`.

### Build for Production

```bash
npm run build
npm start
```

### Docker

`.env` is not baked into the image (it is listed in `.dockerignore`), so all environment variables must be passed in at `docker run` time. The final image only contains the compiled `dist/`, the generated Prisma client (for the seed script), production `node_modules` (plus the `prisma` and `tsx` CLIs), `prisma/`, `prisma.config.ts`, and `entrypoint.sh`. The image pre-creates `/data` for a mounted SQLite file:

```bash
docker build -t webshop-service .
docker run -p 4008:4008 \
  -e DATABASE_URL=file:/data/database.sqlite \
  -e PORT=4008 \
  -e SEED_DATABASE=true \
  -v $(pwd)/data:/data \
  webshop-service
```

`entrypoint.sh` runs `prisma migrate deploy` before starting the compiled server, so migrations apply automatically on container start. With `SEED_DATABASE=true` it also runs the seed script, which **replaces all data** (customers, orders, order parts, texts, images, defects and reports) with the sample data on every start — leave it unset to keep your data.

To run it together with the other services, use the `docker-compose.yml` in [`code/backend`](..) (service `webshop-service`, port 4008).

---

## Domain Model

```mermaid
erDiagram
    CUSTOMER ||--o{ ORDER : places
    ORDER_STATUS ||--o{ ORDER : "is status of"
    ORDER ||--o{ ORDER_PART : contains
    ORDER_PART ||--o| ORDER_PART_TEXT : has
    ORDER_PART ||--o| IMAGE : has
    ORDER_PART ||--o{ ORDER_REPORT : "is reported in"
    ORDER_DEFECT ||--o{ ORDER_REPORT : "is reported as"

    CUSTOMER {
        int      id PK
        string   username
        string   password_hash
        string   email UK
        string   phone
        string   type "B2B | B2C"
    }
    ORDER {
        int      id PK
        int      customer_id FK
        string   payment_method "bank-transfer | credit-card | wero"
        int      price_cents
        int      status_id FK
        datetime estimated_delivery_time "nullable"
        datetime created_at
        datetime updated_at
    }
    ORDER_STATUS {
        int      id PK
        string   label
        string   description
    }
    ORDER_PART {
        int      id PK
        int      order_id FK
        string   sku "e.g. 02-L-W-00"
        int      quantity
    }
    ORDER_PART_TEXT {
        int      id PK
        int      order_part_id FK, UK
        string   color
        string   size
        string   text
    }
    IMAGE {
        int      id PK
        int      order_part_id FK, UK
        string   path
    }
    ORDER_REPORT {
        int      order_part_id PK, FK
        int      order_defect_id PK, FK
        string   additional_info "nullable"
    }
    ORDER_DEFECT {
        int      id PK
        string   label
    }
```

- Table and column names in the database are snake_case (`order_parts.order_id`); the Prisma models, request bodies and responses use camelCase (`orderPart.orderId`).
- Prices are stored as whole cents (`price_cents`), so no rounding errors creep in.
- An order part has at most one text and one image (`order_part_id` is unique in both tables).
- An order report has no id of its own: it is identified by its order part and defect together, so each defect can be reported once per order part.
- Customers only store a bcrypt hash of their password (`password_hash`), never the password itself.

---

## Project Structure

```text
src/
├── server.ts              # App setup: middleware, /health, 404 and error handlers
├── generated/
│   └── prisma/            # Generated Prisma client (git-ignored, do not edit)
├── lib/
│   ├── apiResponse.ts     # sendData / sendError: the { meta, data } and { meta, error } envelopes
│   └── prisma.ts          # Shared Prisma client (SQLite adapter)
├── middleware/
│   └── errorHandling.ts   # HttpError, asyncHandler wrapper, 404 handler, central error handler
├── types/
│   └── index.ts           # Shapes of the records the API returns (Customer, Order, ...)
└── validation/
    └── schemas.ts         # Zod schemas for every resource, path ids and pagination

prisma/
├── schema.prisma          # Prisma data model (8 tables, see Domain Model)
├── seed.ts                # Replaces all data with the sample data
└── migrations/

data/                      # Local SQLite database (git-ignored, only .gitkeep is committed)

prisma.config.ts           # Prisma 7 configuration
tsconfig.json              # TypeScript config (ESM, NodeNext, src/ → dist/)
eslint.config.js           # ESLint flat config (npm run lint)
.env.example               # Template for your local .env
.gitignore / .dockerignore # Keep .env, data, dist and src/generated out of git and the image
Dockerfile                 # Multi-stage Debian-slim build for the production image
entrypoint.sh              # Runs pending migrations (and optionally the seed), then starts the server
test-api.js                # API smoke test (npm run test:api)
```

The Prisma client is generated into `src/generated/prisma` (configured via `output` in `schema.prisma`). It is recreated on every `npm install` and is not committed, so run `npm run prisma:generate` after changing the schema.

---

## API Reference

Base URL: `http://localhost:4008`

### Response format

Every response except `/health` is wrapped in an envelope with the same `meta` block (built by `src/lib/apiResponse.ts`). Successful responses carry `data`:

```json
{
  "meta": {
    "originalRequestURI": "http://localhost:4008/customers?limit=2",
    "apiVersionNo": 1,
    "messageID": "3f1c6a52-8d1e-4b7a-9a43-2f0c1e5d7b90",
    "limit": 2,
    "offset": 0,
    "language": "en"
  },
  "data": [ ... ]
}
```

- `originalRequestURI` is the URI the client called. Behind a proxy it is rebuilt from the `X-Forwarded-Proto` and `X-Forwarded-Host` headers.
- `messageID` is a new UUID for every response.
- `limit` and `offset` are only filled in on list responses; everywhere else they are `null`.
- `language` is always `en` for now.

### Endpoints

| Method | Path | Description |
| --- | --- | --- |
| GET | `/health` | Liveness check |

```http
GET /health
→ { "status": "ok", "service": "webshop-service", "environment": "development" }
```

### Validation rules

The Zod schemas in `src/validation/schemas.ts` are ready for the upcoming endpoints. Each resource has a `create...InputSchema` (required fields) and an `update...InputSchema` (every field optional).

| Field | Rule |
| --- | --- |
| `:id` path parameters | Positive whole number |
| `?limit` / `?offset` | `limit` 1–100, optional (without it everything from `offset` on is returned); `offset` ≥ 0, default 0 |
| `type` (customer) | `B2B` or `B2C` |
| `email` | Valid email, trimmed and lower-cased; unique per customer |
| `phone` | 6 to 15 digits, optionally starting with `+` |
| `password` | 8 to 72 characters (bcrypt ignores everything past 72 bytes); login only requires it to be non-empty |
| `paymentMethod` | `bank-transfer`, `credit-card` or `wero` |
| `priceCents` | Whole number ≥ 0 |
| `estimatedDelivery` | ISO date string or timestamp; `null` on update clears it |
| `sku` | Product number, size, color initial and variant, e.g. `02-L-W-00` (upper-cased) |
| `quantity` | Whole number ≥ 1 |
| `additionalInfo` (report) | Optional; `null` on update clears it |

---

## Error Responses

All errors return the same `meta` block with an `error` object instead of `data`:

```json
{
  "meta": { "originalRequestURI": "...", "apiVersionNo": 1, "messageID": "...", "limit": null, "offset": null, "language": "en" },
  "error": {
    "code": "NOT_FOUND",
    "message": "Customer not found"
  }
}
```

| Status | Code | Meaning |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | Request failed Zod validation, or the body is not valid JSON |
| 401 | `UNAUTHORIZED` | Not logged in |
| 403 | `FORBIDDEN` | Logged in, but not allowed |
| 404 | `NOT_FOUND` | Resource or path does not exist |
| 409 | `CONFLICT` | Clashes with existing data (e.g. an email that is already registered) |
| 413 | `PAYLOAD_TOO_LARGE` | Request body too large |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | Request body in an unsupported format |
| 502 | `BAD_GATEWAY` | A service this one depends on gave an invalid response |
| 503 | `SERVICE_UNAVAILABLE` | A service this one depends on is unavailable |
| 500 | `INTERNAL_ERROR` | Server or database error (also any other 5xx) |

Any other 4xx status gets the code `REQUEST_ERROR`. Only the first Zod issue is sent back as the message. Unexpected errors are logged on the server and answered with a generic message, so database details don't leak to clients.

---

## Adding a New Route

Every route follows the same three-file pattern: service → router → mount. Routes go in `src/routes/` and services in `src/services/` (neither folder exists yet).

### Request flow

```mermaid
sequenceDiagram
    participant Client
    participant server.ts
    participant routes/customers.ts
    participant asyncHandler
    participant CustomerService
    participant Prisma
    participant SQLite

    Client->>server.ts: HTTP request
    server.ts->>routes/customers.ts: app.use('/customers', customersRouter)
    routes/customers.ts->>asyncHandler: wraps route handler
    asyncHandler->>CustomerService: customerService.getAll(pagination)
    CustomerService->>Prisma: prisma.customer.findMany(...)
    Prisma->>SQLite: SELECT ...
    SQLite-->>Prisma: row data
    Prisma-->>CustomerService: typed objects
    CustomerService-->>asyncHandler: result
    asyncHandler-->>Client: sendData(req, res, result) → { meta, data }
```

### Error flow

When anything throws, `asyncHandler` forwards it to the central error handler — no per-route try/catch needed.

```mermaid
sequenceDiagram
    participant asyncHandler
    participant errorHandling.ts
    participant Client

    asyncHandler->>errorHandling.ts: next(err)
    note over errorHandling.ts: HttpError → its own status<br/>ZodError → 400 VALIDATION_ERROR<br/>invalid JSON body → 400 VALIDATION_ERROR<br/>anything else → logged, 500 INTERNAL_ERROR
    errorHandling.ts-->>Client: { "meta": { ... }, "error": { "code": "...", "message": "..." } }
```

This service uses native ESM, so relative imports end in `.js` (TypeScript resolves `./CustomerService.js` to `CustomerService.ts`).

### Example: `CustomerService` + `customers` route

**1. The service** at `src/services/CustomerService.ts`:

```ts
import { prisma } from '../lib/prisma.js';
import type { PaginationQuery } from '../validation/schemas.js';

// The password hash must never leave the server
const omitPassword = { passwordHash: true } as const;

export class CustomerService {
  async getAll({ limit, offset }: PaginationQuery) {
    return prisma.customer.findMany({ omit: omitPassword, orderBy: { id: 'asc' }, take: limit, skip: offset });
  }

  async getById(id: number) {
    return prisma.customer.findUnique({ where: { id }, omit: omitPassword });
  }
}

export const customerService = new CustomerService();
```

Exported from `src/services/index.ts`:

```ts
export { customerService } from './CustomerService.js';
```

**2. The route** at `src/routes/customers.ts`:

```ts
import { Router } from 'express';
import { customerService } from '../services/index.js';
import { asyncHandler, HttpError } from '../middleware/errorHandling.js';
import { sendData } from '../lib/apiResponse.js';
import { idSchema, paginationQuerySchema } from '../validation/schemas.js';

export const customersRouter = Router();

customersRouter.get('/', asyncHandler(async (req, res) => {
  const pagination = paginationQuerySchema.parse(req.query);
  const customers = await customerService.getAll(pagination);
  sendData(req, res, customers, { pagination });
}));

customersRouter.get('/:id', asyncHandler(async (req, res) => {
  const id = idSchema('Customer id').parse(req.params.id);
  const customer = await customerService.getById(id);
  if (!customer) throw new HttpError(404, 'Customer not found');
  sendData(req, res, customer);
}));
```

**3. Mounted** in `src/server.ts`, before the 404 and error handlers:

```ts
import { customersRouter } from './routes/customers.js';

app.use('/customers', customersRouter);

app.use(notFoundHandler);
app.use(errorHandler);
```

Then add a test for the new endpoint to `test-api.js`.

---

## Available Scripts

```bash
npm run dev              # Start dev server with hot reload (tsx watch)
npm run build            # Compile TypeScript
npm start                # Run compiled build

npm run prisma:migrate   # Run database migrations
npm run prisma:seed      # Replace all data with the sample data
npm run prisma:generate  # Regenerate Prisma client after schema changes
npm run prisma:studio    # Open Prisma Studio GUI
npm run type-check       # TypeScript check without building
npm run lint             # Lint with ESLint
npm test                 # Run unit tests (Jest)
npm run test:api         # Smoke-test the API against a running server
```

---

## Environment Variables

Copy `.env.example` to `.env` and adjust as needed. `.env` is git-ignored; never commit real secrets.

```env
# Database
DATABASE_URL="file:./data/database.sqlite"

# Server
PORT=4008
NODE_ENV=development
```

In Docker, `SEED_DATABASE=true` additionally seeds the database on start (see [Docker](#docker)).

---

## Dependencies

### Production

- **express** — web framework
- **@prisma/client** (v7) — database ORM
- **@prisma/adapter-better-sqlite3** — SQLite driver for Prisma 7
- **better-sqlite3** — SQLite native driver
- **zod** — runtime validation
- **cors** — CORS middleware
- **dotenv** — environment variable loading
- **jest** — test runner for `npm test`

### Development

- **prisma** (v7) — CLI for migrations and codegen
- **typescript** — TypeScript compiler
- **tsx** — TypeScript/ESM runner with watch mode, used for `npm run dev` and the seed script
- **eslint**, **@eslint/js**, **typescript-eslint**, **globals** — linting
- **@types/\*** — type definitions for Node, Express, cors and better-sqlite3

This service uses native ESM (`"type": "module"` + `moduleResolution: NodeNext`), like every service in the backend.

---

## Sample Data

`npm run prisma:seed` deletes everything and fills the database with:

- 3 order statuses: `delivered`, `in transit` and `processed`
- 5 customers: 1 B2B and 4 B2C
- 3 orders, one for each payment method and status, each with one order part that has a text and an image
- 3 order defects: `Damaged`, `Not Received` and `Incorrect Quantity`
- 1 order report: 20 of the 20,000 coffee cups in order 1 arrived shattered

The seed sets the ids itself (starting at 1), so the sample data can be referred to by id in tests.

---

## Security Notes

- Only a bcrypt hash of each customer's password is stored; keep `passwordHash` out of responses (the `Customer` type in `src/types/index.ts` leaves it out, and the example service above omits it)
- Input is validated with Zod before it reaches the database
- Unexpected errors are logged, not sent to the client
- Prisma uses parameterized queries (SQL injection safe)
- CORS enabled — restrict origins before deploying to production

---

## License

MIT
