# Warehouse frontend

The GIFTS-4-U warehouse frontend, built with Svelte 5 and SvelteKit (NFR16).

There is no backend connection yet: both pages use sample data (`src/lib/sampleData.ts`). The order numbers and statuses follow the warehouse-service seed. The warehouse-service doesn't store SKUs and quantities per order yet, so those come from the sample data for now.

## Run it

```bash
cd code/frontend/warehouse
npm install
npm run dev      # http://localhost:5175
npm test         # smoke tests: both pages render, the filters work
npm run check    # type check
npm run build    # production build into build/
```

## Pages

| URL | Page |
| --- | --- |
| `/` | Orders: order number, SKU, product, quantity, status and expected dispatch, with a filter per status |
| `/stock` | Stock: the quantity in stock and reorder point per SKU, with a "Below reorder point" filter. Orders from the webshop are subtracted from the stock when they are created (backend work for later), so there is no separate "reserved" stock. |

## Where things are

```text
src/
  routes/            one folder per page (+page.svelte); +layout.svelte is the header
  lib/components/    Pill (status label) and FilterChips
  lib/sampleData.ts  the sample orders and stock, and the filter functions
  app.css            the styles
  smoke.test.ts      the smoke tests
```
