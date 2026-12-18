# Control tower service

Express + Prisma/SQLite API for the control tower. It keeps track of orders, the
organizations that hold them, the tasks per order, each order's status history and
the control tower staff, plus validation schemas and sample seed data.

> Part of the GIFTS-4-U backend. Clients reach this service through the
> [api-gateway-service](../api-gateway-service) under `/control-tower`
> (e.g. `GET http://localhost:3000/control-tower/orders`). It also runs on its own.

## Local development

```bash
cp .env.example .env
npm install
npm run prisma:migrate
npm run prisma:seed
npm run dev
```

The service listens on port `4000` by default. Routes live in `src/routes/`, the
database logic in `src/services/`, and both are registered in `src/server.ts`.

Run `npm run build` for a production build. With the service running and the database
seeded, `npm run test:api` checks every route.

## API

Every response has a `meta` block (`originalRequestURI`, `apiVersionNo`, `messageID`,
`limit`, `offset`, `language`) plus either `data` or `error: { code, message }`.
List routes accept `?limit=` (at most 100) and `?offset=`. Updates (`PATCH`) only change
the fields that are sent.

| Method | Route | Description |
| --- | --- | --- |
| GET | `/health` | Service health check |
| GET | `/organizations` | All organizations |
| GET | `/organizations/:id` | One organization |
| POST | `/organizations` | Create an organization: `{ "name": "DHL" }` |
| PATCH | `/organizations/:id` | Update an organization: `{ "name": "DHL Express" }` |
| GET | `/orders` | All orders |
| GET | `/orders/:id` | One order |
| POST | `/orders` | Create an order: `{ "customer": 1001, "currentOwner": 2, "status": "PICKING", "estimatedDeliveryTime": "2027-01-15T10:30:00Z" }`. `id` is optional (the webshop sends its own order id, so it's the same in every service; an id that already exists returns 409). Without `currentOwner` the order starts at the Webshop |
| PATCH | `/orders/:id` | Update an order's `customer`, `currentOwner` or `estimatedDeliveryTime` |
| GET | `/tasks` | All tasks |
| GET | `/tasks/:id` | One task |
| POST | `/tasks` | Create a task: `{ "orderId": 1, "description": "Pack items into box", "action": "PACK" }` |
| PATCH | `/tasks/:id` | Update a task's `orderId`, `description` or `action` |
| DELETE | `/tasks/:id` | Delete a task (the Control Tower's Resolve button); sends back the deleted task |
| GET | `/delays` | Every delay reported on an order, oldest first: `{ "orderId": 4, "author": "DHL", "days": 1, "reason": "stuck in customs", "purchaseOrderId": 7, "reportedAt": "..." }`; see [Delays](#delays) |
| GET | `/status-changes` | All status changes |
| GET | `/status-changes/:id` | One status change |
| POST | `/status-changes` | Record a status change: `{ "orderId": 1, "author": "Warehouse", "lastStatus": "CREATED", "newStatus": "PICKING" }`. `author` is the sending organization's `name`, matched exactly (case included); the status change stores that organization's id. If it is not the order's `currentOwner`, the order's owner becomes `author`. Optional: `delayDays` (at most 365, see [Delays](#delays)), `withCustomer: true` once the customer has the order, which removes the tasks about its delays, and `note` (at most 500 characters), what staff need to know. A `newStatus` of `return requested` (sent by the webshop, FR28) adds one `RETURN` task for the order, with the `note`: the reason and the products that come back |
| PATCH | `/status-changes/:id` | Update a status change's `orderId`, `author` (an organization name), `lastStatus` or `newStatus` |
| GET | `/staff` | All staff members (passwords are never returned) |
| GET | `/staff/:id` | One staff member |
| POST | `/staff` | Create a staff member: `{ "username": "jdoe", "password": "password123", "role": "operator" }` |
| PATCH | `/staff/:id` | Update a staff member's `username`, `password` or `role` |
| GET | `/purchase-orders` | All purchase orders, with `sent: false` for the ones Hong Kong hasn't received |
| POST | `/purchase-orders` | Start the Reorder stock flow: `{ "sku": "02-L-W-01", "quantity": 100, "orderId": 4, "shortfall": 60 }`. `orderId` is the customer order that waits for the stock; leave it out when the purchase order only refills the stock. That order gets a task (`RESTOCK`) with the SKU, how many it is short (`shortfall`, or else the `quantity`) and the purchase order; the task goes once the warehouse reports `Picking` for the order. The purchase order gets a restock order number and requested date, and is sent to the Hong Kong service (`HONG_KONG_SERVICE_URL`, default `http://localhost:4002`); if that fails it stays `sent: false` |
| POST | `/purchase-orders/:id/resend` | Send a purchase order that wasn't sent again; `409` if it was already sent |
| GET | `/purchase-orders/:id` | One purchase order with its `expectedArrival`, its status history in `statusChanges` and the `exceptions` Hong Kong reported, oldest first. The list, `GET /purchase-orders`, has the `exceptions` too |
| POST | `/purchase-orders/:id/status` | Hong Kong, DHL or the warehouse reports a status change: `{ "author": "Hong Kong", "status": "Preparing", "delayDays": 0, "changedAt": "2026-12-10T13:20:00+01:00", "expectedArrival": "2026-12-25T13:00:00+01:00" }`. The status must be one of Hong Kong's (`Confirmed`, `Preparing`, `Ready for pickup`), DHL's (`Picked up`, `Processing`, `In transit`, `Staff shortage`, `Road accident`, `Stuck in customs`, `Delivered`) or `Received`, which the warehouse sends. `changedAt` is saved in CET. DHL leaves `expectedArrival` out: then `delayDays` is added to the one the purchase order has. `409` for one of Hong Kong's statuses once DHL has it, and for any status once it is `Received`; the author must be an organization name exactly as in the seed (`404` otherwise) |
| POST | `/purchase-orders/:id/exceptions` | Hong Kong reports an exception: `{ "type": "Incident", "description": "Fire in the factory", "delayDays": 5, "reportedAt": "2026-12-10T13:20:00+01:00", "expectedArrival": "2026-12-30T13:00:00+01:00" }`. The type must be `Out of stock`, `Unable to fulfil` or `Incident`; the purchase order keeps the new expected arrival. `409` once DHL has it |

### Delays

A service reports a delay as `delayDays`: with a status of an order (`POST /status-changes`), or with a status or an
exception of a purchase order. For every delay of an order the Control Tower

- moves the order's expected delivery that many days later;
- saves the delay with who reported it and why (`GET /delays`). The webshop reads these to tell the customer why the
  order is late;
- adds a `CONTACT` task with the type of delay, who reported it, the order and why, e.g. "Shipping delay at DHL on order #2 (road accident): 1 day later, now expected on 21 December 2026".

Resolving the task only removes the task, not the delay. The tasks that are still there go once the customer has the
order (`withCustomer`): DHL sends that when it delivers to the customer, and the webshop when the customer confirms it.

A delay on a purchase order, by Hong Kong or by DHL on the way to the warehouse, counts for the order that waits for its
stock (its `orderId`), until the warehouse reports `Picking`. An order that waits for several purchase orders waits for the
slowest one, so only the days that make the longest delay longer are added. A purchase order without an `orderId` only
refills the stock, so only its own `expectedArrival` moves.

Errors: `400` for invalid input, `404` for an unknown order, organization, task, status
change, staff member or purchase order (also when a body refers to one), and `409` when a staff username
is already taken, a purchase order was already sent, or a status doesn't fit a purchase order anymore.

## Sample data

The seed replaces everything, purchase orders included. Every order and purchase order in it is in the other services'
seeds too, at the same stage, so each one can be taken through the rest of the flow in the portals:

- **113 orders**, the webshop seed's, with the same ids, customers and expected deliveries. Each one has the status
  changes the services would have sent it so far (the webshop's `placed` and `processed` first), and its status and
  owner are those of its last one:
  - `1`: DHL `picked up` (booked to take the mugs from the warehouse to PRINTZ)
  - `2`: DHL `in transit` (on its way from PRINTZ to the customer)
  - `3`: Warehouse `Received`: it waits for purchase order `100005`, and has a `RESTOCK` task for it
  - `4`–`113`: DHL `delivered`, all 13 status changes of the flow, with the same hours as in the other seeds
- **5 purchase orders**: `100001`–`100004` refill the products below their re-order threshold in the warehouse seed, up
  to the threshold; `100005` has the 5 cushions order `3` waits for. Hong Kong's seed has the same ones (`100003` is
  ready, and DHL's seed has its shipment); the warehouse seed has the stock they refill. Hong Kong expects each one 15
  days after it was requested.

The expected deliveries count from the hand-over to the warehouse: 94 hours when nothing is delayed (DHL to PRINTZ in a
day, PRINTZ prints it, DHL to the customer in 2 days); order `3` has 15 more days for Hong Kong.
