# DHL frontend

The DHL shipment portal, built with Svelte 5 and SvelteKit (NFR16), in DHL's own colours.

There is no backend connection yet: the page uses sample data (`src/lib/sampleData.ts`). Routes, statuses, weights and dimensions follow the dhl-service. Two things are not in the dhl-service:

- **International** is worked out from the route: only "Hong Kong - warehouse" crosses a border.
- **Fragile** is only in the sample data for now; the dhl-service needs a field for it before the frontend can be connected.

## Run it

```bash
cd code/frontend/dhl
npm install
npm run dev      # http://localhost:5176
npm test         # smoke tests: the page renders, the tags and filters are right
npm run check    # type check
npm run build    # production build into build/
```

## Page

| URL | Page |
| --- | --- |
| `/` | The orders DHL currently has: DHL and GFU order number, route, dimensions and weight, status, and the international/domestic and fragile tags, with filters for each tag |

## Where things are

```text
src/
  routes/            +page.svelte is the orders page; +layout.svelte is the DHL header
  lib/components/    Pill (status and tag label) and FilterChips
  lib/sampleData.ts  the sample orders, and the filter and format functions
  app.css            the styles in DHL's colours
  smoke.test.ts      the smoke tests
```
