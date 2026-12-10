# PRINTZ frontend

The PRINTZ production portal, built with Svelte 5 and SvelteKit (NFR16), in PRINTZ's own purple.

The orders and their statuses come from the [printz-service](../../backend/printz-service), through the API gateway (`GET /printz/orders`). The printz-service only stores the GFU order number and the status, so what to print comes from the [webshop-service](../../backend/webshop-service): for each PRINTZ order the page asks for the webshop order with the same GFU number (`GET /webshop/orders/<gfuOrderId>`), all at the same time, and shows its products with their SKU, quantity and customisation (text, text colour and image).

When the printz-service can't be reached, the page still opens, empty, and says so. Without the webshop it shows the orders and their statuses, without products. A PRINTZ order whose GFU order the webshop doesn't have is shown with its status and "Not found in the webshop".

## Run it

Start the backend first, so there are orders to show:

```bash
cd code/backend
docker compose up -d   # the API gateway on http://localhost:3000, with the printz- and webshop-service behind it
```

Then the frontend:

```bash
cd code/frontend/printz
npm install
npm run dev      # http://localhost:5177
npm test         # smoke tests: the page renders, the filters work, loading from the backend works
npm run check    # type check
npm run build    # production build into build/
```

The frontend calls the gateway at `http://localhost:3000`. To use another address, set `VITE_API_URL`, e.g. `VITE_API_URL=http://localhost:3001 npm run dev`.

## Page

| URL | Page |
| --- | --- |
| `/` | Orders sent to PRINTZ: PRINTZ and GFU order number, SKU and product, quantity, customisation and status, with filters for at PRINTZ, picked up, and customised |

- PRINTZ prints every product of an order: a GFU order with several products has one row per product, all with the same PRINTZ order number and status.
- Ready-made products are sent too, shown as "No customisation (ready-made)".
- An order is at PRINTZ until its status is "Picked up" (collected by DHL).

## Where things are

```text
src/
  routes/            +page.ts loads the orders from the backend, +page.svelte is the orders page;
                     +layout.svelte is the PRINTZ header
  lib/components/    Pill (status label) and FilterChips
  lib/api.ts         the requests to the printz- and webshop-service, through the API gateway
  lib/printz.ts      the rows the page shows (one per product) and the filter function
  app.css            the styles in PRINTZ's purple
  smoke.test.ts      the smoke tests
```
