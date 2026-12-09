# Control Tower frontend

The GIFTS-4-U Control Tower, built with Svelte 5 and SvelteKit (NFR16), based on the high-fidelity prototype in [products/prototype](../../../products/prototype/prototype.md).

There is no backend connection yet: every page shows the sample data from the prototype (`src/lib/sampleData.ts`).

## Run it

```bash
cd code/frontend/control-tower
npm install
npm run dev      # http://localhost:5173
npm test         # smoke tests: every page renders without crashing
npm run check    # type check
npm run build    # production build into build/
```

## Pages

| URL | Page |
| --- | --- |
| `/` | Dashboard, with the alert popup |
| `/orders` | All orders with SKU, current owner and any delay, with filters; the search box in the header opens `/orders?q=...` |
| `/tasks` | Tasks & exceptions, business (B2B) orders first, each with a Resolve button |
| `/stock` | Blank product inventory |
| `/stock/inbound` | Purchase orders on their way from Hong Kong |
| `/organisations/hong-kong` | Hong Kong Novelty Goods Inc.: the inbound shipments (purchase orders on their way) |
| `/organisations/printz` | PRINTZ |
| `/organisations/dhl` | DHL, with DHL International and DHL Netherlands shown separately and the dimensions of each parcel |

Each organisation page shows that organisation's name and colours in the header, so it is always clear whose page you are on.

## Where things are

```text
src/
  routes/            one folder per page (+page.svelte); +layout.svelte is the header around every page
  lib/components/    small reusable parts: Card, Pill, StatCard, FilterChips, AlertPopup, ...
  lib/sampleData.ts  the sample data from the prototype
  lib/tasks.svelte.ts the open tasks; resolving one removes it on every page (in memory only)
  app.css            the styles from the prototype
  smoke.test.ts      the smoke tests
```

`AlertPopup.svelte` is the template for alerts: they always appear in the same place, top right under the header.
