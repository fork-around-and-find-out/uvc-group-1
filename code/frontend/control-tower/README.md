# Control Tower frontend

The GIFTS-4-U Control Tower, built with Svelte 5 and SvelteKit (NFR16), based on the high-fidelity prototype in [products/prototype](../../../products/prototype/prototype.md).

The purchase orders on the Dashboard and the Hong Kong page come from the Hong Kong service, through the API gateway (`GET http://localhost:3000/hong-kong/orders`). Start the gateway and `hong-kong-service` first (see [code/backend/README.md](../../backend/README.md)); set `VITE_API_URL` to use a gateway somewhere else. When the service can't be reached, those pages say so instead of showing the list. Every other page still shows the sample data from the prototype (`src/lib/sampleData.ts`).

## Run it

```bash
cd code/frontend/control-tower
npm install
npm run dev      # http://localhost:5173
npm test         # smoke tests (every page renders) and the purchase order tests
npm run check    # type check
npm run build    # production build into build/
```

## Pages

| URL | Page |
| --- | --- |
| `/` | Dashboard, with the alert popup and the late purchase orders from the Hong Kong service |
| `/orders` | All orders with SKU, current owner and any delay, with filters; the search box in the header opens `/orders?q=...` |
| `/tasks` | Tasks & exceptions, business (B2B) orders first, each with a Resolve button |
| `/stock` | Blank product inventory |
| `/stock/inbound` | Purchase orders on their way from Hong Kong |
| `/organisations/hong-kong` | Hong Kong Novelty Goods Inc.: every purchase order from the Hong Kong service with its number, SKU, quantity, status and expected arrival; late ones are highlighted, and the Expected arrival column sorts |
| `/organisations/printz` | PRINTZ |
| `/organisations/dhl` | DHL, with DHL International and DHL Netherlands shown separately and the dimensions of each parcel |

Each organisation page shows that organisation's name and colours in the header, so it is always clear whose page you are on.

## Where things are

```text
src/
  routes/            one folder per page (+page.svelte); +layout.svelte is the header around every page
  lib/components/    small reusable parts: Card, Pill, StatCard, FilterChips, AlertPopup, ...
  lib/sampleData.ts  the sample data from the prototype
  lib/purchaseOrders.ts loads the purchase orders from the Hong Kong service API, and sorts them
  lib/tasks.svelte.ts the open tasks; resolving one removes it on every page (in memory only)
  app.css            the styles from the prototype
  smoke.test.ts      the smoke tests
  purchaseOrders.test.ts the purchase order tests (US-017), with purchaseOrders.fixtures.ts as API data
```

`AlertPopup.svelte` is the template for alerts: they always appear in the same place, top right under the header.
