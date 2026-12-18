# Webshop Service

The GIFTS-4-U webshop REST API: the product catalog with stock levels and delivery times, customers, their orders, the parts of each order (with a custom text and image), and customer reports and returns. Built on Node.js, Express, Prisma 7, and TypeScript with a SQLite database.

> Part of the GIFTS-4-U backend. Clients reach this service through the [api-gateway-service](../api-gateway-service) under `/webshop` (e.g. `GET http://localhost:3000/webshop/products`); the service also runs on its own. It reads stock levels from the warehouse-service, and whether an order is in transit or delivered from the dhl-service, and keeps working when those are not running (stock shown as unknown, orders keeping their status).

**Status:** the endpoints for every requirement owned by the Webshop in [UVC-Requirements.md](../../../products/UVC-Requirements.md) are in place (FR19–FR28, FR57, NFR9, NFR10) — see [Requirements coverage](#requirements-coverage) for what is still open.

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

`.env` is not baked into the image (it is listed in `.dockerignore`), so all environment variables must be passed in at `docker run` time. The final image only contains the compiled `dist/`, the generated Prisma client (for the seed script), production `node_modules` (plus the `prisma` and `tsx` CLIs), `prisma/`, `prisma.config.ts`, `public/` (the images of the sample orders), and `entrypoint.sh`. The image pre-creates `/data` for a mounted SQLite file:

```bash
docker build -t webshop-service .
docker run -p 4008:4008 \
  -e DATABASE_URL=file:/data/database.sqlite \
  -e PORT=4008 \
  -e SEED_DATABASE=true \
  -v $(pwd)/data:/data \
  webshop-service
```

`entrypoint.sh` runs `prisma migrate deploy` before starting the compiled server, so migrations apply automatically on container start. With `SEED_DATABASE=true` it also runs the seed script, which **replaces all data** (products, customers, orders, order parts, texts, images, defects and reports) with the sample data on every start — leave it unset to keep your data.

To run it together with the other services, use the `docker-compose.yml` in [`code/backend`](..) (service `webshop-service`). There it is not published on your machine: reach it through the gateway at `http://localhost:3000/webshop`.

---

## Domain Model

```mermaid
erDiagram
    CUSTOMER ||--o{ ORDER : places
    ORDER_STATUS ||--o{ ORDER : "is status of"
    ORDER ||--o{ ORDER_PART : contains
    PRODUCT ||--o{ ORDER_PART : "is ordered as"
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
        string   customer_type "B2B | B2C, the customer's type when ordering"
        string   payment_method "bank-transfer | credit-card | wero"
        int      price_cents
        int      status_id FK
        datetime estimated_delivery_time "nullable"
        string   delivery_address "nullable, as filled in at checkout"
        datetime created_at
        datetime updated_at
    }
    ORDER_STATUS {
        int      id PK
        string   label
        string   description
        int      delay "days it adds to the delivery"
    }
    PRODUCT {
        string   sku PK "e.g. 02-L-W-00"
        string   title "at most 50 characters"
        string   summary "at most 100 characters"
        int      price_cents
        string   image_path
        boolean  customizable "false for pre-made"
    }
    ORDER_PART {
        int      id PK
        int      order_id FK
        string   sku FK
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
- Customers only store a hash of their password (`password_hash`), never the password itself (see [Security Notes](#security-notes)).
- There is one product per SKU; the first part of a SKU is the product number: `01` teddy bear, `02` mug, `03` shirt, `06` cushion. Every order part must refer to a product. Stock levels are not stored here: they come from the warehouse-service.
- Returns are stored as order reports with the defect `Return`, so each returned part keeps its SKU, quantity and reason without a new table.
- An order stores its customer's type (`customer_type`) when it is placed (US-007), so a business order stays B2B (and its reports keep their priority) when the customer later changes their type. The migration `20261211170307_add_order_customer_type` fills it in for existing orders from their customer.

---

## Project Structure

```text
src/
├── server.ts              # App setup: middleware, /health, routers, 404 and error handlers
├── routes/                # One Express router per resource: parses input, calls a service, sends the envelope
│   ├── customers.ts
│   ├── products.ts
│   ├── orders.ts
│   ├── orderParts.ts
│   ├── orderPartTexts.ts
│   ├── images.ts
│   ├── orderStatuses.ts
│   ├── orderDefects.ts
│   ├── orderReports.ts
│   └── reports.ts         # Sales trends (US-031)
├── services/              # Business rules and database access; index.ts exports the ones the routes use
│   ├── CustomerService.ts       # Register, log in (bcrypt password hashes), "My Orders"
│   ├── ProductService.ts        # Product catalog with stock status and delivery time per product
│   ├── OrderService.ts          # Orders, delays, confirming receipt, returns
│   ├── OrderPartService.ts      # Parts of an order; moves the order's delivery date when needed
│   ├── OrderPartTextService.ts
│   ├── ImageService.ts
│   ├── OrderStatusService.ts    # Status labels the order flow uses
│   ├── OrderDefectService.ts    # Defect labels the report rules use
│   ├── OrderReportService.ts    # Problem reports and their priority
│   ├── DeliveryService.ts       # Delivery time from stock, supplier delay and busy periods
│   ├── StockService.ts          # Reads stock levels from the warehouse-service
│   ├── SalesTrendService.ts     # Sales trends per product from the orders (US-031)
│   ├── ShipmentService.ts       # Reads in transit and delivered from the dhl-service
│   ├── OrderSyncService.ts      # Brings orders up to date from DHL and the Control Tower when they are read and every 30 seconds, and emails the customer about a delay
│   └── NotificationService.ts   # Delay emails and B2B alerts for reports and delays (written to the log for now)
├── generated/
│   └── prisma/            # Generated Prisma client (git-ignored, do not edit)
├── lib/
│   ├── apiResponse.ts     # sendData / sendError: the { meta, data } and { meta, error } envelopes
│   ├── delays.ts          # The text of a delay, and which delays moved an order's date (tests/delays.test.ts)
│   ├── salesTrends.ts     # Units sold per product in the last 4 weeks, 3 months and 12 months (tests/salesTrends.test.ts: npm test)
│   └── prisma.ts          # Shared Prisma client (SQLite adapter)
├── middleware/
│   ├── requireStaff.ts    # Checks the staff's token (signed by the auth-service) on the staff's routes
│   └── errorHandling.ts   # HttpError, asyncHandler wrapper, 404 handler, central error handler
├── types/
│   └── index.ts           # Shapes of the records the API returns (Customer, Order, ...)
└── validation/
    └── schemas.ts         # Zod schemas for every resource, path ids and pagination

prisma/
├── schema.prisma          # Prisma data model (9 tables, see Domain Model)
├── seed.ts                # Replaces all data with the sample data
└── migrations/

public/images/             # The images of the sample orders, as files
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

Base URL: `http://localhost:4008` (or `http://localhost:3000/webshop` through the gateway)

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

The routes marked **Staff** need the token of a staff account: log in at the auth-service (`POST /auth/login`, e.g. the seeded `staff@example.com`) and send `Authorization: Bearer <token>`. Without a valid token they answer 401, with one that isn't `STAFF` or `ADMIN` 403. Everything else is open.

List endpoints marked *paged* accept `?limit=` and `?offset=`. Dates are sent as ISO strings in UTC; frontends show them in CET (NFR7). The `FR`/`NFR` numbers refer to [UVC-Requirements.md](../../../products/UVC-Requirements.md).

| Method | Path | Description |
| --- | --- | --- |
| GET | `/health` | Liveness check |
| GET | `/customers` | All customers, *paged* |
| GET | `/customers/:id` | One customer |
| GET | `/customers/:id/orders` | "My Orders": the customer's orders, newest first, with status and expected delivery (FR20), *paged*. In transit and delivered are read from DHL first, the expected delivery from the Control Tower, and each has its `tracking` from the Control Tower (US-042; see [Order flow](#business-rules)) |
| POST | `/customers` | Register as a Consumer (`B2C`) or Business (`B2B`) (FR22) |
| POST | `/customers/login` | Check an email and password; returns the customer |
| PATCH | `/customers/:id` | Update a customer; a new `password` is hashed again |
| GET | `/products` | The catalog with stock and delivery time per product (FR23, FR24, FR57); `?type=customizable` or `?type=pre-made`, *paged* |
| GET | `/products/:sku` | One product; `?quantity=` (default 1) gives the delivery time for that many |
| POST | `/products` | **Staff.** Add a product; the title is at most 50 characters (NFR9) and the summary at most 100 (NFR10) |
| PATCH | `/products/:sku` | **Staff.** Change a product's title, summary, price, image or `customizable`; the SKU stays |
| GET | `/orders` | All orders with customer, status and parts (SKU, quantity, product), *paged*; the Control Tower shows these. In transit and delivered are read from DHL first |
| GET | `/orders/:id` | One order with its customer, status, and parts with product, text, image and reports (FR20), plus its `productionOrders` at PRINTZ with SKU and current status (US-012; `null` when PRINTZ can't be reached) and its `tracking` from the Control Tower (US-042). In transit and delivered are read from DHL first |
| POST | `/orders` | **Staff.** Place an order; without `estimatedDelivery` it gets the standard delivery time; the new order and its status are also sent to the Control Tower |
| POST | `/orders/place` | Place an order with all its parts at once (FR27): customized parts need `customization` (color, size, text) and can have an `imagePath` (FR19). `deliveryAddress` is mandatory, as one line; PRINTZ reads it from the order when it books DHL. The order starts as `placed` and gets its price and estimated delivery from the products. It is sent to the Control Tower (`POST /orders` with the same id, as `CREATED`, then the status change to `placed`). Paid by `credit-card` or `wero` it moves on to `processed` straight away, which hands it to the warehouse and PRINTZ; paid by `bank-transfer` it waits at `placed` (see [Order flow](#business-rules)) |
| POST | `/orders/:id/status` | **Staff.** Move an order to another status, `{ "statusId": 8 }`: the webshop's staff. Only moves along the order flow are allowed, and never to `in transit` or `delivered`, which come from DHL (409 otherwise); each is sent to the Control Tower, and reaching `processed` hands the order to the warehouse and PRINTZ |
| PATCH | `/orders/:id` | **Staff.** Update an order; moving `estimatedDelivery` later needs a `delayReason` and emails the customer (FR21); a new `statusId` follows the same rules as `POST /orders/:id/status` |
| POST | `/orders/:id/confirm-receipt` | Confirm a shipped order arrived correctly (FR25) |
| POST | `/orders/:id/return` | Return a delivered order, in full or `parts` of it (FR28) |
| GET | `/order-parts/:id` | One order part with its text, image and reports |
| POST | `/order-parts` | Add a product to an order; any number per order (FR27); the SKU must be in the catalog |
| PATCH | `/order-parts/:id` | Change a part's SKU or quantity |
| GET | `/order-part-texts/:id` | One customization text |
| POST | `/order-part-texts` | Add the color, size and letters to print on a part (FR19) |
| PATCH | `/order-part-texts/:id` | Change a customization text |
| GET | `/images/:id` | One customization image |
| GET | `/images/<file>` | The image file of a sample order (`public/images`), e.g. `/images/02lw00.jpg`; PRINTZ links to it |
| POST | `/images` | Add the path of an image to print on a part (FR19) |
| PATCH | `/images/:id` | Change an image path |
| GET | `/order-statuses` | All order statuses, in the order an order goes through them, each with its `delay` in days |
| GET | `/order-statuses/:id` | One order status |
| POST | `/order-statuses` | **Staff.** Add an order status (labels are unique; `delay` defaults to 0) |
| PATCH | `/order-statuses/:id` | **Staff.** Change an order status you added; the eight order flow statuses can't be changed (409) |
| GET | `/order-defects` | All defects a part can be reported for |
| GET | `/order-defects/:id` | One defect |
| POST | `/order-defects` | **Staff.** Add a defect (labels are unique) |
| PATCH | `/order-defects/:id` | **Staff.** Change a defect you added; the four order flow defects can't be changed (409) |
| GET | `/order-reports` | All reports, B2B first, each with `priority`, *paged* |
| GET | `/order-reports/:orderPartId/:orderDefectId` | One report |
| POST | `/order-reports` | Report a part as damaged, not received or the wrong quantity (FR26) |
| PATCH | `/order-reports/:orderPartId/:orderDefectId` | Change a report's `additionalInfo` |
| GET | `/reports/sales-trends` | Units sold per product in the last 4 weeks, 3 months and 12 months: total, average and trend (FR9), and the date of the last sale (US-032) |

```http
GET /health
→ { "status": "ok", "service": "webshop-service", "environment": "development" }

POST /customers
{ "username": "Emma", "password": "supersecret1", "email": "emma@example.com", "phone": "+31612345678", "type": "B2C" }

POST /products
{ "sku": "02-L-W-02", "title": "\"World's Best Dad\" mug", "summary": "A white 330 ml mug with a ready-made \"World's Best Dad\" print.", "priceCents": 1600, "imagePath": "images/products/02lw02.jpg", "customizable": false }

POST /orders                 { "customerId": 6, "statusId": 3, "paymentMethod": "wero", "priceCents": 1800 }
POST /orders/place           { "customerId": 6, "paymentMethod": "wero", "deliveryAddress": "Jan Jansen, Dorpsstraat 1, 1234 AB Amsterdam, Netherlands", "parts": [{ "sku": "02-L-W-00", "quantity": 1, "customization": { "color": "white", "size": "L", "text": "Emma's morning magic" } }, { "sku": "02-L-W-01", "quantity": 2 }] }
POST /order-parts            { "orderId": 4, "sku": "02-L-W-00", "quantity": 1 }
POST /order-part-texts       { "orderPartId": 4, "color": "white", "size": "L", "text": "Emma's morning magic" }
PATCH /orders/4              { "estimatedDelivery": "2026-12-30", "delayReason": "Printer fault at PRINTZ" }
POST /orders/4/status        { "statusId": 8 }
POST /orders/4/return        { "reason": "Wrong photo printed", "parts": [{ "orderPartId": 4, "quantity": 1 }] }
POST /order-reports          { "orderPartId": 4, "orderDefectId": 1, "additionalInfo": "1 of 1 arrived cracked" }

GET /products/02-L-W-00?quantity=100
→ "data": {
    "sku": "02-L-W-00", "title": "Mug · Large · White", "summary": "...", "priceCents": 1800,
    "imagePath": "images/products/02lw00.jpg", "customizable": true,
    "stock": { "quantity": 38, "status": "low stock" },
    "delivery": { "quantity": 100, "estimatedDelivery": "2026-12-30T11:18:32.198Z", "includesRestock": true, "busyPeriod": "Christmas rush" }
  }
```

### Business rules

**Products and delivery time (FR23, FR24, FR57, NFR9, NFR10).** The `products` table holds one row per SKU: customizable blanks (SKUs ending in `-00`) and pre-made designs (`customizable: false`). `POST` and `PATCH /products` reject a title over 50 characters (NFR9) or a summary over 100 (NFR10). Stock comes from the warehouse-service (`GET /stock/:sku` → `{ data: { quantity, threshold } }`); `stock.status` is `in stock`, `low stock` (at or below the threshold), `out of stock`, or `unknown` when the warehouse can't be reached or doesn't know the SKU. The delivery time is:

- 5 working days for dispatch (NFR3): Monday to Friday, except the Dutch public holidays that the Algemene termijnenwet lists (New Year's Day, Easter Monday, King's Day, Liberation Day, Ascension Day, Whit Monday, Christmas and Boxing Day; US-040). The webshop's frontend skips the same days;
- plus 15 days of restocking from Hong Kong (FR32) and `SUPPLIER_DELAY_DAYS`, when the warehouse has fewer than ordered **or the stock is unknown**, so the webshop never promises a date it can't keep;
- plus the extra working days of a running busy period. For now only the Christmas rush (15 Dec – 31 Dec, +3 working days) is set, in `DeliveryService.ts`.

**Orders (FR19, FR20, FR27).** An order without `estimatedDelivery` gets the standard delivery time. Every part must refer to a product in the catalog (404 otherwise). Adding or changing a part moves the order's date later when that product takes longer (an order arrives when its slowest product does), never earlier. A part of a pre-made product can't get a text or image.

**Delays (FR21).** `PATCH /orders/:id` with an `estimatedDelivery` later than the current one is a delay: `delayReason` is then required, and the customer is emailed the reason with the new and old date (in CET). Setting the first date, an earlier date, or `null` sends nothing. A new date (also one that a new part moves later) is sent to the Control Tower as `PATCH /orders/:id { estimatedDeliveryTime }`, as the webshop reads the expected delivery back from there.

**Order flow.** An order moves through these statuses, in this order:

| Status | Who sets it | Delay | Moves on to |
| --- | --- | --- | --- |
| `placed` | `POST /orders/place` | 0 | `payment delayed` or `processed` |
| `payment delayed` | The webshop's staff, when a bank transfer is late | 2 days | `processed` (not back to `placed`, so the 2 days are added once) |
| `processed` | Placing an order paid by card or Wero, or the staff once a bank transfer arrives. The webshop's **last** status: reaching it hands the order to the warehouse (`POST /orders { id, parts: [{ id, sku, quantity }] }` at the warehouse-service) and creates its production order at PRINTZ (see below), once | 0 | `in transit` or `delivered` |
| `in transit` | Read from DHL (see below), once DHL left with the order's shipment to the customer | 0 | `delivered` |
| `delivered` | Read from DHL, once DHL delivered that shipment | 0 | the customer's actions below |

Statuses are changed with `POST /orders/:id/status` (or `statusId` in `PATCH /orders/:id`), and only along this flow (409 otherwise):

- the webshop's own statuses (`placed`, `payment delayed`, `processed`) only while the order is still at the webshop, and only forward. The Control Tower adds the 2 days of `payment delayed` too and can't take days off, so the order can't go back to `placed` and be delayed again;
- `processed` only for an order with at least one product, as the warehouse and PRINTZ refuse an order without any;
- never `in transit` or `delivered`;
- the customer's statuses only through the customer's own actions.
 A status with a `delay` moves the order's `estimatedDelivery` that many days later and emails the customer the status's description as the reason (FR21).

**In transit and delivered come from DHL.** DHL doesn't tell the webshop; the webshop asks DHL (`src/services/ShipmentService.ts`):

- Whenever orders are read (`GET /orders`, `GET /orders/:id`, `GET /customers/:id/orders`, and before a status change, confirm receipt, a return or a problem report), the orders that are `processed` or `in transit` are checked against DHL's shipments: one request to DHL's `GET /orders`, filtered by `gfuOrderId` for a single order.
- Only DHL's shipment on the route `PRINTZ - customer` counts. Its other routes bring products to the warehouse and to PRINTZ, so their "delivered" doesn't mean the customer has the order. If DHL booked that route twice, the newest shipment counts.
- DHL's `delivered` makes the order `delivered`. DHL's `in transit`, or any other status once the shipment has a `pickupDate` (so also a delay on the way), makes it `in transit`. Before that the order stays `processed`: PRINTZ books DHL as soon as the order is ready, and DHL starts every booking at `picked up` while the parcel is still at PRINTZ. A `cancelled` shipment changes nothing.
- Orders only move forward, and only if nobody changed their status in the meantime (so a confirm receipt is never undone).
- These changes aren't sent to the Control Tower: DHL already sent them there, and sent again with the webshop as the author they would make the Control Tower think the webshop has the order.
- When DHL can't be reached, the orders keep their status and a warning is logged once.

**The expected delivery comes from the Control Tower.** The other services report their delays (e.g. DHL's road accident, PRINTZ's delay, Hong Kong's on the stock an order waits for) to the Control Tower, which moves its expected delivery; they don't tell the webshop. So at the same reads as above, and every 30 seconds for all the orders that are on their way, the webshop asks the Control Tower for the expected delivery of the orders that aren't delivered yet (`src/services/OrderSyncService.ts`, at the same time as DHL):

- One request: `GET /orders/:id` for a single order, `GET /orders` for several.
- The Control Tower only moves dates later, so the later of the two dates is kept, and saved in the webshop. A delay that the Control Tower missed while it was down isn't undone.
- The Control Tower's order must be for the same customer, so an order it kept from before the webshop was seeded again is ignored.
- When the Control Tower can't be reached, the webshop's own date is shown and a warning is logged once.
- **When the date moves to a later day, the customer gets one email (FR21)** with the old and new date and the reason: the newest delays that together make up the days it moved, e.g. "DHL reported a delay of 1 day (stuck in customs)". The webshop's own delays aren't in it: those are emailed when the webshop moves the date itself. A date that moved without a delay sends no email.
- **A delayed B2B order also emails GIFTS-4-U's staff (US-026, NFR1)** at `STAFF_EMAIL`, with the order number, the customer, its status, the reason, the days and the new and old date.

**The latest status and delays come from the Control Tower too (US-042).** `GET /orders/:id` and `GET /customers/:id/orders` also give each order its `tracking`, read at the same time from the Control Tower's lists (`GET /status-changes`, `/delays`, `/organizations`):

```json
"tracking": {
  "latest": { "status": "road accident", "organization": "DHL", "changedAt": "2026-12-14T09:32:00.000Z" },
  "delays": [
    { "organization": "Hong Kong", "days": 3, "reason": "Incident: Fire in the factory", "reportedAt": "2026-12-11T08:00:00.000Z" },
    { "organization": "DHL", "days": 1, "reason": "road accident", "reportedAt": "2026-12-14T09:32:00.000Z" }
  ]
}
```

- `latest` is the newest status change any service reported on the order (the webshop, the warehouse, DHL or PRINTZ), as that service names it; `null` when there is none yet.
- `delays` are all its delays, oldest first, with who reported them and why; `reason` is `null` when the service didn't say. They stay when the Control Tower's staff resolve the task about a delay. One from before the order was placed is skipped: it is for an older order with the same id, from before the webshop was seeded again.
- `tracking` is `null` when the Control Tower can't be reached.

**Delays in the restocking are delays of the order.** Hong Kong, and DHL while it brings the products to the warehouse, report on the purchase orders the warehouse makes when it has too few of a product, not on customer orders. The Control Tower knows which order waits for them and adds them to that order's delays (see its README), so the webshop reads them like any other delay. Hong Kong's status changes aren't shown as the order's status.

Every status change the webshop's staff or the customer make (see below; not the ones read from DHL) is sent to the Control Tower as `POST /status-changes { orderId, author: "Webshop", lastStatus, newStatus }`, with `delayDays` when the new status has a delay; the Control Tower then moves its expected delivery too and adds a task for its staff. `received` goes with `withCustomer: true`, so the Control Tower closes the tasks about the order's delays. `return requested` goes with a `note` holding the reason and how many of each product come back, e.g. `Damaged: the print is smudged (returns 1 of 1 × 03-M-B-00)`, so the Control Tower's task for the return says what to arrange. A Control Tower that can't be reached only gets the change logged: the webshop keeps the new status.

Reaching `processed` also creates the order's production order at PRINTZ, as `POST /orders { gfuOrderId, sku }` at the printz-service:

- One per webshop order, for every order (ready-made products too, as the warehouse ships every order to PRINTZ). The PRINTZ page lists all of the webshop order's products under it.
- PRINTZ takes one SKU: the first personalised product's, or the first product's when nothing is personalised.
- It is skipped when PRINTZ already has an order with that `gfuOrderId`. A PRINTZ that can't be reached or refuses it only gets it logged.
- PRINTZ starts it at its first status, `Received`, while the products are still at the warehouse. When DHL later delivers them to PRINTZ it sets that status again, and PRINTZ then tells the Control Tower that it has the order.

Customers then move orders on themselves:

| Action | Allowed when the order is | Sets the status to | Rules |
| --- | --- | --- | --- |
| Confirm receipt (FR25) | `in transit`, `delivered` | `received` | Only once; `updatedAt` records when |
| Report a problem (FR26) | `in transit`, `delivered`, `issue reported` | `issue reported` | `Not Received` only once the order is `delivered` or its expected date has passed; `Damaged` and `Incorrect Quantity` need `additionalInfo` saying how many are affected; each defect once per part; after confirming receipt, use a return instead |
| Return (FR28) | `delivered`, `received`, `issue reported` | `return requested` | Only once per order; without `parts` everything is returned in full; each part at most its ordered quantity |

All eight statuses come from the seed (see [Sample Data](#sample-data)). The order flow finds them by label, so their label and description can't be changed (`PATCH` returns 409), and if one is missing these actions fail with a 500 until the database is reseeded. The same goes for the four defects `Damaged`, `Not Received`, `Incorrect Quantity` and `Return`: they come from the seed and their label can't be changed (`PATCH` returns 409); returns fail with a 500 if `Return` is missing. Reports and their status change are saved in one transaction, so a failed save leaves the order as it was. Reports on orders placed by a Business account (the order's `customerType`) have `priority: true`, are listed first, and email an alert to `STAFF_EMAIL` (NFR1).

**Sales trends (FR9, US-031).** `GET /reports/sales-trends` is calculated from the orders every time it is called, so there is nothing to enter by hand. Every order line counts as units sold on the day the order was placed (`createdAt`), whatever the order's status. For every product it gives the `total` units sold and the `average` for three periods, counted back from now: the last 4 weeks (28 days, average per week), the last 3 months and the last 12 months (both since the same date that many months ago, average per month). Averages are rounded to 1 decimal. Each product also gets a `trend`: `up` when it sold more per week in the last 4 weeks than its weekly average over the last 12 months (total / 52), `down` when less, `flat` when the same (both rounded to 1 decimal). With fewer than 10 units sold in the last 12 months it is `too-few`, as one order would already turn the trend around, and without any `none`. Each product also has `lastSoldAt`, when it was last ordered, for the dead stock on the Control Tower's Dashboard (US-032); `null` when it didn't sell in the last 12 months. Every product is listed, also one that didn't sell (0 everywhere), most sold in the last 12 months first:

```http
GET /reports/sales-trends
→ "data": {
    "to": "2026-12-09T15:05:51.821Z",
    "from": { "last4Weeks": "2026-11-11T15:05:51.821Z", "last3Months": "2026-09-09T15:05:51.821Z", "last12Months": "2025-12-09T15:05:51.821Z" },
    "products": [{
      "sku": "02-L-W-01", "title": "\"Best Boss\" mug",
      "last4Weeks": { "total": 11, "average": 2.8 },
      "last3Months": { "total": 36, "average": 12 },
      "last12Months": { "total": 140, "average": 11.7 },
      "trend": "up",
      "lastSoldAt": "2026-12-08T09:12:00.000Z"
    }, ...]
  }
```

**Emails.** No mail transport is installed yet, so `NotificationService.send()` writes each email to the server log. Replace its body with a real transport (for example nodemailer) to send them.

### Requirements coverage

| Requirement | Where | Open |
| --- | --- | --- |
| FR9 sales trends | `GET /reports/sales-trends` | With `lastSoldAt` per product for the dead stock (US-032) |
| FR19 customizable products | `/order-parts`, `/order-part-texts`, `/images` | Sizes and colors aren't checked against the options a product offers |
| FR20 delivery time of an order | `/orders/:id`, `/customers/:id/orders` | |
| US-007 customer type on every order | `customerType` on `/orders` | |
| US-008, US-042 latest status, delays and expected delivery from the Control Tower | `tracking` and `estimatedDelivery` on `/orders/:id`, `/customers/:id/orders` | |
| FR21 delay email | `PATCH /orders/:id`, and every delay the Control Tower has | Emails go to the log until a mail transport is added |
| FR22 register as Consumer or Business | `POST /customers` | Login returns the customer, not a token: only the staff have one, from the auth-service |
| FR23 delivery time per product | `/products` | Supplier delay is a setting; busy periods are fixed in code |
| FR24 stock per product | `/products` | Read from the warehouse-service's `GET /stock/:sku`. Its sample data has no SKUs in common with this service's yet, so seeded products show stock as `unknown` |
| FR25 confirm receipt | `POST /orders/:id/confirm-receipt` | |
| FR26 report a problem | `POST /order-reports` | No follow-up task in the Control Tower yet |
| FR27 multiple products per order | `POST /order-parts` | |
| FR28 return an order | `POST /orders/:id/return` | No return instructions or DHL pickup yet |
| FR57 pre-made products | `/products?type=pre-made` | Prices and summaries in the seed are sample data |
| NFR9, NFR10 title and summary length | `POST` and `PATCH /products` | |
| NFR11 image at most 2 MB | | Images are stored as paths; enforcing it needs an upload endpoint |

Only the customer who placed an order should confirm or report on it (use case B1); that needs customers to log in with a token, which only the staff do so far.

### Validation rules

The Zod schemas in `src/validation/schemas.ts` validate every request body. Each resource has a `create...InputSchema` (required fields) and an `update...InputSchema` (every field optional); a few route-specific schemas build on them in the route files.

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
| `additionalInfo` (report) | Optional; `null` on update clears it. Required for `Damaged` and `Incorrect Quantity` reports |
| `delayReason` (order update) | Optional, non-empty; required when `estimatedDelivery` moves later |
| `reason` (return) | Non-empty |
| `parts` (return) | Optional list of `{ orderPartId, quantity }`, at least one |
| `?type` (products) | `customizable` or `pre-made` |
| `?quantity` (product) | Whole number ≥ 1, default 1 |
| `:sku` path parameter | Same format as `sku`, upper-cased |
| `title` (product) | 1 to 50 characters (NFR9) |
| `summary` (product) | 1 to 100 characters (NFR10) |
| `customizable` (product) | `true` or `false`; `false` for pre-made products |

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
| 401 | `UNAUTHORIZED` | Wrong email or password, or no valid staff token on a staff route |
| 403 | `FORBIDDEN` | Logged in, but not as staff |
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

Every route follows the same three-file pattern: service → router → mount. Routes go in `src/routes/` and services in `src/services/`. Services hold the business rules and throw an `HttpError` (for example a 404 when a record doesn't exist), so routes only parse input and send the result.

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

A shortened version of the real files.

**1. The service** at `src/services/CustomerService.ts`:

```ts
import { prisma } from '../lib/prisma.js';
import { HttpError } from '../middleware/errorHandling.js';
import type { PaginationQuery } from '../validation/schemas.js';

// The password hash must never leave the server
export const omitPassword = { passwordHash: true } as const;

export class CustomerService {
  async getAll({ limit, offset }: PaginationQuery) {
    return prisma.customer.findMany({ omit: omitPassword, orderBy: { id: 'asc' }, take: limit, skip: offset });
  }

  async getById(id: number) {
    const customer = await prisma.customer.findUnique({ where: { id }, omit: omitPassword });
    if (!customer) throw new HttpError(404, 'Customer not found');
    return customer;
  }
}

export const customerService = new CustomerService();
```

Exported from `src/services/index.ts`:

```ts
export { customerService } from './CustomerService.js';
```

Services that use each other import the other file directly (`./CustomerService.js`), not `index.ts`.

**2. The route** at `src/routes/customers.ts`:

```ts
import { Router } from 'express';
import { customerService } from '../services/index.js';
import { asyncHandler } from '../middleware/errorHandling.js';
import { sendData } from '../lib/apiResponse.js';
import { idSchema, paginationQuerySchema } from '../validation/schemas.js';

export const customersRouter = Router();

// GET /customers
customersRouter.get('/', asyncHandler(async (req, res) => {
  const pagination = paginationQuerySchema.parse(req.query);
  const customers = await customerService.getAll(pagination);
  sendData(req, res, customers, { pagination });
}));

// GET /customers/:id
customersRouter.get('/:id', asyncHandler(async (req, res) => {
  const id = idSchema('Customer id').parse(req.params.id);
  const customer = await customerService.getById(id);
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

Services read their settings from `process.env` when they are imported, so `server.ts` loads `.env` with `import 'dotenv/config'` before importing the routes.

Then add a test for the new endpoint to `test-api.js`. Tests run in order; a test can `save` ids into `ctx` for the tests after it.

`npm run test:api` needs no running server: it starts its own webshop-service on a throwaway SQLite database (migrated and seeded), with fake Control Tower, warehouse, PRINTZ and DHL services in the same process, and removes it all afterwards. So it never leaves customers, orders, production orders or taken stock behind in a running stack, such as the one for a demo. Tests marked `fakes: true` set what the fakes answer (e.g. DHL's shipment) or check what they were sent.

`BASE_URL=http://localhost:4008 npm run test:api` tests a server that is already running instead, and skips the `fakes: true` tests. The test signs the staff's tokens itself, so set `JWT_SECRET` too when that server doesn't use the one from `.env.example`. That server keeps everything the test creates, and hands the test's paid orders to its warehouse and PRINTZ.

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
npm test                 # Run the unit tests in tests/ with Jest (ts-jest, ESM), the same setup as the other services
npm run test:api         # Smoke-test every endpoint on its own throwaway server (see below)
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

# Checks the staff's tokens: the same secret as the auth-service, which signs them
JWT_SECRET=dev-secret-change-in-production
```

`JWT_SECRET` has to be the auth-service's. Without it the service runs, but the staff's routes answer 503; add it to a `.env` from before the staff login.

In Docker, `SEED_DATABASE=true` additionally seeds the database on start (see [Docker](#docker)).

These are optional and not in `.env.example`:

| Variable | Default | Used for |
| --- | --- | --- |
| `WAREHOUSE_SERVICE_URL` | `http://localhost:4003` | Where stock levels are read (`GET /stock/:sku`). In Docker Compose use the service name, e.g. `http://warehouse-service:4003` |
| `DHL_SERVICE_URL` | `http://localhost:4004` | Where an order's shipments are read (`GET /orders?gfuOrderId=`, or `GET /orders` for a list), to know whether it is in transit or delivered. In Docker Compose: `http://dhl-service:4004` |
| `PRINTZ_SERVICE_URL` | `http://localhost:4005` | Where an order's production orders are read (`GET /orders?gfuOrderId=`) and created (`POST /orders`) when the order reaches `processed`. In Docker Compose: `http://printz-service:4005` |
| `CONTROL_TOWER_SERVICE_URL` | `http://localhost:4000` | Where new orders (`POST /orders`), every status change (`POST /status-changes`) and new expected deliveries (`PATCH /orders/:id`) are sent, and where the expected delivery is read (`GET /orders`). In Docker Compose: `http://control-tower-service:4000` |
| `SUPPLIER_DELAY_DAYS` | `0` | Days Hong Kong is running late, added to the restocking time |
| `STAFF_EMAIL` | `hello@gifts-4-u.com` | Where alerts about reports on and delays of B2B orders go |

---

## Dependencies

### Production

- **express** — web framework
- **@prisma/client** (v7) — database ORM
- **@prisma/adapter-better-sqlite3** — SQLite driver for Prisma 7
- **better-sqlite3** — SQLite native driver
- **zod** — runtime validation
- **bcryptjs** — password hashing (pure JavaScript bcrypt, the same as the auth-service)
- **jsonwebtoken** — checks the staff's tokens, the same as the auth-service signs them with
- **cors** — CORS middleware
- **dotenv** — environment variable loading
- **jest** — test runner for `npm test`

### Development

- **prisma** (v7) — CLI for migrations and codegen
- **typescript** — TypeScript compiler
- **tsx** — TypeScript/ESM runner with watch mode, used for `npm run dev` and the seed script
- **eslint**, **@eslint/js**, **typescript-eslint**, **globals** — linting
- **@types/\*** — type definitions for Node, Express, cors, better-sqlite3, bcryptjs and jsonwebtoken

This service uses native ESM (`"type": "module"` + `moduleResolution: NodeNext`), like every service in the backend.

---

## Sample Data

`npm run prisma:seed` deletes everything and fills the database with:

- 12 products: 9 customizable blanks (teddy bear, mugs, shirts and cushions in several sizes and colors) and 3 pre-made designs
- 8 order statuses, in flow order: `placed` (id 7), `payment delayed` (8, delay 2 days), `processed` (3), `in transit` (2), `delivered` (1), `received` (4), `issue reported` (5) and `return requested` (6). The ids are those from before `placed` and `payment delayed` were added, so data that refers to them keeps its meaning
- 5 customers: 1 B2B and 4 B2C
- 3 orders, one for each payment method, each with one order part that has a text and an image, and a delivery address. They are at the same stage as in the other services' seeds: order 1 `processed` (DHL is taking it to PRINTZ), order 2 `in transit` (DHL's last leg to the customer) and order 3 `processed` (it waits at the warehouse for cushions from Hong Kong). Their expected deliveries are the Control Tower seed's: in about 4 days, 1 day and 18 days
- 110 older, `delivered` orders (ids 4–113) of the 3 pre-made products, about two a week over the last 12 months (the newest 4 days ago), so the sales trends show numbers for every period. Their dates are counted back from the moment you seed. The Control Tower, the warehouse, DHL and PRINTZ have them too, so they can be confirmed, reported and returned like any delivered order
- 4 order defects: `Damaged` (id 1), `Not Received` (2), `Incorrect Quantity` (3) and `Return` (4); no order reports

The seed sets the ids itself (starting at 1), so the sample data can be referred to by id in tests.

The seeded customers all share one password, `dolphin67` (the seed stores only its bcrypt hash). They log in with their own email:

| Customer | Email | Type | Seeded order |
| --- | --- | --- | --- |
| Lukas (1) | `studentlukas@hz.nl` | B2B | 1, `processed`; delivered: 4, 9, 14, … |
| Tyrone (2) | `studenttyrone@hz.nl` | B2C | delivered: 5, 10, 15, … |
| Andrei (3) | `studentandrei@hz.nl` | B2C | 2, `in transit`; delivered: 6, 11, 16, … |
| Darina (4) | `studentdarina@hz.nl` | B2C | 3, `processed`; delivered: 7, 12, 17, … |
| Ula (5) | `studentula@hz.nl` | B2C | delivered: 8, 13, 18, … |

Upgrading a database from before the status delays: the `add_status_delay` migration gives every status a delay of 0 and adds `placed` and `payment delayed` (with the next free ids). Run `npm run prisma:seed` afterwards to get the fixed ids above.

Upgrading a database from before the `products` table: the `add_products` migration gives every SKU already used by an order part a placeholder product, so the new foreign key holds. Run `npm run prisma:seed` afterwards to get the real catalog.

---

## Security Notes

- Only a bcrypt hash of each customer's password is stored (cost 12, the same as the seed data)
- `passwordHash` never leaves the server: every query that returns a customer omits it (the `Customer` type in `src/types/index.ts` leaves it out too)
- A failed login takes as long whether or not the email exists, and says only "Invalid email or password"
- Only the staff can change an order's status or details, or the catalog: those routes check the auth-service's token (`src/middleware/requireStaff.ts`)
- Customers have no token yet: any client can read every customer and order, change a customer, and confirm, report on or return any order
- Input is validated with Zod before it reaches the database
- Unexpected errors are logged, not sent to the client
- Prisma uses parameterized queries (SQL injection safe)
- CORS enabled — restrict origins before deploying to production

---

## License

MIT
