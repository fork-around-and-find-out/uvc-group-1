# Webshop frontend

The GIFTS-4-U webshop, built with Svelte 5 and SvelteKit (NFR16), based on the high-fidelity prototype in [products/prototype](../../../products/prototype/prototype.md).

There is no backend connection yet: the pages use sample data (`src/lib/sampleData.ts`). The products match the webshop-service seed. Logging in, registering, placing an order and returning an item only show the next page for now. Up to 10,000 of a product can be ordered at once, so businesses (B2B) can order large quantities.

## Run it

```bash
cd code/frontend/webshop
npm install
npm run dev      # http://localhost:5174
npm test         # all tests: the smoke tests (every page renders, the cart works) and the tests that click and type
npm run check    # type check
npm run build    # production build into build/
```

## Pages

| URL | Page |
| --- | --- |
| `/` | Shop: one card per customizable product and per ready-made design, filter on personalised or ready-made |
| `/personalise/shirt` | A customizable product: choose its size and colour, enter your text and its colour, choose a quantity, add to cart |
| `/products/02-L-W-01` | A ready-made design: choose a quantity, add to cart. A blank's SKU (e.g. `/products/02-L-W-00`) goes to its product's page (`/personalise/mug`) |
| `/cart` | Cart with the order summary and Go to checkout |
| `/checkout` | Checkout: delivery address, payment method (bank transfer, credit card or Wero) and Place order |
| `/login`, `/register` | Log in, and register as a consumer (B2C) or business (B2B) |
| `/orders` | My orders |
| `/orders/ORD-1842` | One order: progress, delay message, gift, shipment and summary |
| `/orders/ORD-5530/return` | Return an item |
| `/orders/ORD-5530/return/confirmation` | Return confirmation |
| any unknown URL | Error page ("Page not found") |

## Personalising a product

Every blank in the catalog is one size and colour of a product, with its own SKU: type-size-colour-design, e.g. `03-M-W-00` is a medium white shirt. The shop groups the blanks per product, so there is one Shirt card instead of one card per size and colour. On the product's page (`/personalise/shirt`) the customer chooses:

- **Size and colour:** only those the catalog has. The colours follow the size: the large shirt only comes in white, so choosing Large leaves White only, and a colour the new size doesn't come in is cleared. The names come from the blank's title ("Shirt · Medium · White"), as a letter can mean two colours (B is Black for a shirt, Blue for a cushion).
- **Your text:** at most 30 letters. The page shows how many are used while typing ("8 / 30 letters"), and the field takes no more.
- **Text colour:** only colours that can be read on the chosen product colour. The letters need a contrast of at least 4.5 : 1 with the product (WCAG's minimum for text), so a black mug offers White and Light blue, and a white mug offers Black, Blue and Pink. A text colour that can't be read on a newly chosen product colour is cleared. The shades used for this are estimates in `COLOUR_SHADES` (`src/lib/customization.ts`) until PRINTZ and the supplier give the exact colours.

Nothing is chosen when the page opens. Add to cart only adds the product once every field is filled in. Otherwise it highlights each missing field with what to do, until that field is filled in, and keeps what was already entered. The cart gets the chosen blank (e.g. `03-L-W-00`) with its text and text colour.

The rules are in `src/lib/customization.ts`; the page is `src/routes/personalise/[product]/+page.svelte`.

## Tests

`npm test` runs two groups of tests (Vitest projects, see `vite.config.ts`):

- **server:** `*.test.ts`. They render the pages on the server and check the HTML, like `smoke.test.ts`.
- **dom:** `*.dom.test.ts`. They run in jsdom, a browser-like page, and use Testing Library to click and type like a customer, like `customization.dom.test.ts`. Use these when the test is about what happens as the customer types or clicks.

## Where things are

```text
src/
  routes/            one folder per page (+page.svelte); +layout.svelte is the header, +error.svelte the error page
  lib/components/    small reusable parts: Pill, ProductPreview
  lib/customization.ts the customizable products: their sizes and colours, and which fields are missing
  lib/sampleData.ts  the sample products and orders
  lib/cart.svelte.ts the shopping cart, shared by all pages (kept in memory only)
  app.css            the styles from the prototype
  smoke.test.ts      the smoke tests
  customization.dom.test.ts the tests for personalising a product
```
