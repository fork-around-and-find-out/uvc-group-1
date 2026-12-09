# PRINTZ frontend

The PRINTZ production portal, built with Svelte 5 and SvelteKit (NFR16), in PRINTZ's own purple.

There is no backend connection yet: the page uses sample data (`src/lib/sampleData.ts`). The statuses follow the printz-service, plus one new status, "Awaiting blanks". The printz-service only stores the GFU order number and the status for now, so it needs the SKU, quantity, customisation, arrival date and the "Awaiting blanks" status before the frontend can be connected.

## Run it

```bash
cd code/frontend/printz
npm install
npm run dev      # http://localhost:5177
npm test         # smoke tests: the page renders, the filters work
npm run check    # type check
npm run build    # production build into build/
```

## Page

| URL | Page |
| --- | --- |
| `/` | Orders sent to PRINTZ: PRINTZ and GFU order number, SKU and product, quantity, customisation, arrival at PRINTZ and status, with filters for blanks on their way, at PRINTZ, picked up, and customised |

How the table follows the issue:

- The webshop sends an order to PRINTZ as soon as it is placed, so the blanks may still be on their way: those orders have the status **Awaiting blanks**. The status is the one source of truth: "Arrival at PRINTZ" shows **Expected** only for orders awaiting blanks and **Arrived** for all others, so the two never contradict each other.
- Ready-made products are sent too, shown as "No customisation (ready-made)".
- PRINTZ has one order per product: GFU order 100001 has a PRINTZ order for the teddy bears and one for the mugs.

## Where things are

```text
src/
  routes/            +page.svelte is the orders page; +layout.svelte is the PRINTZ header
  lib/components/    Pill (status label) and FilterChips
  lib/sampleData.ts  the sample orders and the filter function
  app.css            the styles in PRINTZ's purple
  smoke.test.ts      the smoke tests
```
