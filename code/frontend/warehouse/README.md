# Warehouse frontend

The GIFTS-4-U warehouse frontend, built with Svelte 5 and SvelteKit (NFR16).

The orders, their statuses and the stock come from the [warehouse-service](../../backend/warehouse-service), through the API gateway: the orders page calls `GET /warehouse/orders` and `GET /warehouse/statuses` and changes a status with `POST /warehouse/orders/:id/status`, the stock page `GET /warehouse/stock`. The warehouse only stores SKUs, so the product names come from the webshop's catalog (`GET /webshop/products`). When the warehouse can't be reached, the pages still open, empty, and say so; without the webshop they show the SKUs without product names.

## Run it

Start the backend first, so there are orders and stock to show:

```bash
cd code/backend
docker compose up -d   # the API gateway on http://localhost:3000, with the warehouse- and webshop-service behind it
```

Then the frontend:

```bash
cd code/frontend/warehouse
npm install
npm run dev      # http://localhost:5175
npm test         # smoke tests: both pages render, the filters work, loading from the backend works
npm run check    # type check
npm run build    # production build into build/
```

The frontend calls the gateway at `http://localhost:3000`. To use another address, set `VITE_API_URL`, e.g. `VITE_API_URL=http://localhost:3001 npm run dev`.

## Pages

| URL | Page |
| --- | --- |
| `/` | Tiles with the number of orders, orders that need stock, delayed orders and orders ready for pickup; then the orders: order number, SKU, product, quantity and status (with the delay of statuses that take longer), with a filter per status and a dropdown to change an order's status. A product that isn't in stock shows "Waiting for stock"; until it is, the order can only be Received or Delayed |
| `/stock` | Tiles with the number of SKUs, units in stock, SKUs below the reorder point and out of stock; then the quantity in stock and reorder point per SKU, with a "Below reorder point" filter. Orders from the webshop are subtracted from the stock when they are created, so there is no separate "reserved" stock. |
| `/purchase-orders` | Tiles with the number of purchase orders, on the way, to confirm and received; then the purchase orders from Hong Kong, from the Control Tower (`GET /control-tower/purchase-orders`): SKU, product, quantity, the order that waits for it (or "Stock"), status and expected arrival. Once DHL delivered one, Confirm reception adds it to the stock (`POST /warehouse/purchase-orders/:id/receive`) |

## Where things are

```text
src/
  routes/            one folder per page: +page.ts loads the data from the backend, +page.svelte shows it;
                     +layout.svelte is the sidebar with the menu
  lib/components/    Pill (status label) and FilterChips
  lib/api.ts         the requests to the warehouse- and webshop-service, through the API gateway
  lib/warehouse.ts   the Order and StockItem types and the filter functions
  app.css            the styles: a dashboard layout with a dark slate sidebar, tiles and table cards
  smoke.test.ts      the smoke tests
```