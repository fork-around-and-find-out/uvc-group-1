# Hong Kong frontend

The supplier portal of Hong Kong Novelty Goods Inc., built with Svelte 5 and SvelteKit (NFR16), in Hong Kong's own teal.

The page reads its data through the API gateway (`http://localhost:3000`, or `VITE_API_URL`):

- the purchase orders (with their reported delay and expected arrival) and the statuses from the hong-kong-service (`/hong-kong/orders`, `/hong-kong/statuses`);
- the product names from the webshop (`/webshop/products`), matched on SKU.

When the hong-kong-service is down the page says so. When only the webshop is down, the orders are still shown, with just their SKU.

Every order shows its expected arrival in CET and any delay Hong Kong reported ("+5 days delay"). Each order has a status dropdown (Confirmed, Preparing, Ready for pickup) and a Report delay button; both save straight to the hong-kong-service (`POST /hong-kong/orders/:id/status`; a delay is sent as `delayDays` with the status change, at most 365 days), which works out the new expected arrival. The Report exception button opens a form to report an exception (Out of stock, Unable to fulfil or Incident) with a description and the expected delay in days (`POST /hong-kong/orders/:id/exceptions`); the delay is added to the order and the exception goes on to the Control Tower.

Once DHL has an order, the page shows where it is under its status ("DHL: In transit", "Received by GIFTS-4-U"), from the Control Tower (`GET /control-tower/purchase-orders`). Hong Kong is done with it then, so its status, Report delay and Report exception are off. When the Control Tower can't be reached, only that line is missing.

Stock is not shown: as Mike said, we only model what is connected to GIFTS-4-U.

## Run it

```bash
cd code/frontend/hong-kong
npm install
npm run dev      # http://localhost:5178
npm test         # smoke tests against a fake gateway: loading, rendering, numbers, delays, dates, filters, saving, services down
npm run check    # type check
npm run build    # production build into build/
```

## Page

| URL | Page |
| --- | --- |
| `/` | Tiles with the number of orders, units ordered, delayed orders and orders ready for pickup; then the purchase orders from GIFTS-4-U: Hong Kong and GIFTS-4-U order number, SKU and product, quantity, status (with any delay, and DHL's status once DHL has it) and expected arrival, with a filter per status; change the status or report a delay per order |

The two order numbers get different prefixes so they are never mixed up: `HKN-1` is Hong Kong's own number, `PO-100001` is the GIFTS-4-U purchase order.

## Where things are

```text
src/
  routes/            +page.svelte is the orders page; +layout.svelte is the Hong Kong sidebar
  lib/components/    Pill (status label) and FilterChips
  routes/+page.ts    loads the orders, statuses and product names
  lib/api.ts         the calls to the API gateway
  lib/hongKong.ts    turns the API data into purchase orders; the number formats and the filter function
  app.css            the styles in Hong Kong's teal: a dashboard layout with a sidebar, tiles and one table card
  smoke.test.ts      the smoke tests
```
