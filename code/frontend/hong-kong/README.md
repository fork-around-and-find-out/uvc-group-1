# Hong Kong frontend

The supplier portal of Hong Kong Novelty Goods Inc., built with Svelte 5 and SvelteKit (NFR16), in Hong Kong's own teal.

There is no backend connection yet: the page uses sample data (`src/lib/sampleData.ts`). The order numbers and statuses follow the hong-kong-service. The hong-kong-service doesn't store the SKU, quantity and dates per order yet, and has no "Out of stock" status yet, so those come from the sample data for now.

Stock is not shown: as Mike said, we only model what is connected to GIFTS-4-U. An order can get the status "Out of stock", which delays it; the backend will handle that.

## Run it

```bash
cd code/frontend/hong-kong
npm install
npm run dev      # http://localhost:5178
npm test         # smoke tests: the page renders, the numbers, delays and filters are right
npm run check    # type check
npm run build    # production build into build/
```

## Page

| URL | Page |
| --- | --- |
| `/` | Purchase orders from GIFTS-4-U: Hong Kong and GIFTS-4-U order number, SKU and product, quantity, requested date, expected shipping (with any delay) and status, with a filter per status |

The two order numbers get different prefixes so they are never mixed up: `HKN-58201` is Hong Kong's own number, `PO-100001` is the GIFTS-4-U purchase order.

## Where things are

```text
src/
  routes/            +page.svelte is the orders page; +layout.svelte is the Hong Kong header
  lib/components/    Pill (status label) and FilterChips
  lib/sampleData.ts  the sample purchase orders, the number formats and the filter function
  app.css            the styles in Hong Kong's teal
  smoke.test.ts      the smoke tests
```
