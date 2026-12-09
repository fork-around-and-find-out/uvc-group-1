# Control Tower frontend

The GIFTS-4-U Control Tower, built with Svelte 5 and SvelteKit (NFR16), based on the high-fidelity prototype in [products/prototype](../../../products/prototype/prototype.md).

The sales trends on the Dashboard come from the webshop service, through the API gateway (`GET http://localhost:3000/webshop/reports/sales-trends`). Start the gateway and `webshop-service` first (see [code/backend/README.md](../../backend/README.md)); set `VITE_API_URL` to use a gateway somewhere else. When the service can't be reached, the Dashboard says so instead of showing the table. Everything else still shows the sample data from the prototype (`src/lib/sampleData.ts`).

## Run it

```bash
cd code/frontend/control-tower
npm install
npm run dev      # http://localhost:5173
npm test         # smoke tests (every page renders) and the sales trend tests
npm run check    # type check
npm run build    # production build into build/
```

## Pages

| URL | Page |
| --- | --- |
| `/` | Dashboard, with the alert popup and the sales trends: units sold per product per week or per month, for the last 4 weeks, 3 months or 12 months (`/?period=4w`, `3m` or `12m`) |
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
  lib/salesTrends.ts loads the sales trends from the webshop service API, and formats weeks and months
  lib/tasks.svelte.ts the open tasks; resolving one removes it on every page (in memory only)
  app.css            the styles from the prototype
  smoke.test.ts      the smoke tests
  salesTrends.test.ts the sales trend tests (US-031), with salesTrends.fixtures.ts as API data
```

`AlertPopup.svelte` is the template for alerts: they always appear in the same place, top right under the header.
