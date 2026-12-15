# DHL frontend

The DHL shipment portal, built with Svelte 5 and SvelteKit (NFR16), in DHL's own colours.

The orders come from the [dhl-service](../../backend/dhl-service), through the API gateway (`GET /dhl/orders`). The page only shows the orders DHL still has: received, being processed or shipped, not delivered or cancelled. When the dhl-service can't be reached, the page still opens, empty, and says so.

- **International** is worked out from the route: only "Hong Kong - warehouse" crosses a border. What DHL brings from there is a purchase order of GIFTS-4-U, shown as `PO-100005`; the other routes have the customer's order number. Only these orders go through customs, so only they can be set to "Stuck in customs".
- **Fragile** is the order's `fragile` field in the dhl-service.

## Run it

Start the backend first, so there are orders to show:

```bash
cd code/backend
docker compose up -d   # the API gateway on http://localhost:3000, with the dhl-service behind it
```

Then the frontend:

```bash
cd code/frontend/dhl
npm install
npm run dev      # http://localhost:5176
npm test         # smoke tests: the page renders, the tags and filters are right, loading from the backend works
npm run check    # type check
npm run build    # production build into build/
```

The frontend calls the gateway at `http://localhost:3000`. To use another address, set `VITE_API_URL`, e.g. `VITE_API_URL=http://localhost:3001 npm run dev`.

## Page

| URL | Page |
| --- | --- |
| `/` | Tiles with the number of shipments, international, delayed and fragile ones; then the orders DHL currently has: DHL and GFU order number, route, dimensions and weight, status, and the international/domestic and fragile tags, with filters for each tag |

## Where things are

```text
src/
  routes/            +page.ts loads the orders from the backend, +page.svelte is the orders page;
                     +layout.svelte is the DHL sidebar
  lib/components/    Pill (status and tag label) and FilterChips
  lib/api.ts         the request to the dhl-service, through the API gateway
  lib/dhl.ts         the DhlOrder type, and the filter and format functions
  app.css            the styles in DHL's colours: a dashboard layout with a yellow sidebar, tiles and one table card
  smoke.test.ts      the smoke tests
```
