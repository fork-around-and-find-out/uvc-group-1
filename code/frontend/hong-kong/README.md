# Hong Kong frontend

The supplier portal of Hong Kong Novelty Goods Inc., built with Svelte 5 and SvelteKit (NFR16), in Hong Kong's own teal.

The page reads its data through the API gateway (`http://localhost:3000`, or `VITE_API_URL`):

- the purchase orders and the statuses (with their delay in days) from the hong-kong-service (`/hong-kong/orders`, `/hong-kong/statuses`);
- the product names from the webshop (`/webshop/products`), matched on SKU.

When the hong-kong-service is down the page says so. When only the webshop is down, the orders are still shown, with just their SKU.

The hong-kong-service does not store a requested or expected shipping date, so those are not shown. A status can have a delay; the page shows it under the status ("+5 days delay").

Stock is not shown: as Mike said, we only model what is connected to GIFTS-4-U.

## Run it

```bash
cd code/frontend/hong-kong
npm install
npm run dev      # http://localhost:5178
npm test         # smoke tests against a fake gateway: loading, rendering, numbers, delays, filters, services down
npm run check    # type check
npm run build    # production build into build/
```

## Page

| URL | Page |
| --- | --- |
| `/` | Purchase orders from GIFTS-4-U: Hong Kong and GIFTS-4-U order number, SKU and product, quantity and status (with any delay), with a filter per status |

The two order numbers get different prefixes so they are never mixed up: `HKN-1` is Hong Kong's own number, `PO-100001` is the GIFTS-4-U purchase order.

## Where things are

```text
src/
  routes/            +page.svelte is the orders page; +layout.svelte is the Hong Kong header
  lib/components/    Pill (status label) and FilterChips
  routes/+page.ts    loads the orders, statuses and product names
  lib/api.ts         the calls to the API gateway
  lib/hongKong.ts    turns the API data into purchase orders; the number formats and the filter function
  app.css            the styles in Hong Kong's teal
  smoke.test.ts      the smoke tests
```
