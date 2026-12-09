# Webshop frontend

The GIFTS-4-U webshop, built with Svelte 5 and SvelteKit (NFR16), based on the high-fidelity prototype in [products/prototype](../../../products/prototype/prototype.md).

There is no backend connection yet: the pages use sample data (`src/lib/sampleData.ts`). The products match the webshop-service seed. Logging in, registering, placing an order and returning an item only show the next page for now. Up to 10,000 of a product can be ordered at once, so businesses (B2B) can order large quantities.

## Run it

```bash
cd code/frontend/webshop
npm install
npm run dev      # http://localhost:5174
npm test         # smoke tests: every page renders, the cart works
npm run check    # type check
npm run build    # production build into build/
```

## Pages

| URL | Page |
| --- | --- |
| `/` | Shop: all products, filter on personalised or ready-made |
| `/products/02-L-W-00` | A product: add your own text and colour, choose a quantity, add to cart |
| `/cart` | Cart with the order summary and Go to checkout |
| `/checkout` | Checkout: delivery address, payment method (bank transfer, credit card or Wero) and Place order |
| `/login`, `/register` | Log in, and register as a consumer (B2C) or business (B2B) |
| `/orders` | My orders |
| `/orders/ORD-1842` | One order: progress, delay message, gift, shipment and summary |
| `/orders/ORD-5530/return` | Return an item |
| `/orders/ORD-5530/return/confirmation` | Return confirmation |
| any unknown URL | Error page ("Page not found") |

## Where things are

```text
src/
  routes/            one folder per page (+page.svelte); +layout.svelte is the header, +error.svelte the error page
  lib/components/    small reusable parts: Pill, ProductPreview
  lib/sampleData.ts  the sample products and orders
  lib/cart.svelte.ts the shopping cart, shared by all pages (kept in memory only)
  app.css            the styles from the prototype
  smoke.test.ts      the smoke tests
```
