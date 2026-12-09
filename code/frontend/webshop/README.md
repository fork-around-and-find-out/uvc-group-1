# Webshop frontend

The GIFTS-4-U webshop, built with Svelte 5 and SvelteKit (NFR16), based on the high-fidelity prototype in [products/prototype](../../../products/prototype/prototype.md).

The shop page (`/`) and the product pages (`/products/<sku>`) get their products from the webshop-service's products table and their stock from the warehouse-service, all through the API gateway: the shop calls `GET /webshop/products` and `GET /warehouse/stock`, a product page `GET /webshop/products/<sku>` and `GET /warehouse/stock/<sku>`. A product the warehouse doesn't list shows "Out of stock"; when the warehouse doesn't answer (it can't be reached, gives an error or takes more than 2 seconds) the pages show "Stock unknown". A product page reassures the customer when the warehouse has too few for the quantity they choose: it can still be ordered, as we restock it first, which takes a little longer ("Out of stock right now, but you can still order it…", or "We have 62 in stock, so we’ll restock the rest for you…"; US-075). The order pages still use sample data (`src/lib/sampleData.ts`). Logging in, registering, placing an order and returning an item only show the next page for now. Up to 100,000 of a product can be ordered at once, so businesses (B2B) can order large quantities.

## Run it

Start the backend first, so the shop has products to show (without it the shop page says the products couldn't be loaded, and a product page shows "Something went wrong"):

```bash
cd code/backend
docker compose up -d   # the API gateway on http://localhost:3000, with the webshop- and warehouse-service behind it
```

Then the frontend:

```bash
cd code/frontend/webshop
npm install
npm run dev      # http://localhost:5174
npm test         # smoke tests: every page renders, the cart works
npm run check    # type check
npm run build    # production build into build/
```

The frontend calls the gateway at `http://localhost:3000`. To use another address, set `VITE_API_URL`, e.g. `VITE_API_URL=http://localhost:3001 npm run dev`.

## Pages

| URL | Page |
| --- | --- |
| `/` | Shop: all products with their stock, filter on personalised or ready-made |
| `/products/02-L-W-00` | A product and its stock: add your own text and colour, choose a quantity, add to cart |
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
  lib/components/    small reusable parts: Pill, ProductPreview, StockLevel
  lib/api.ts         requests to the backend, through the API gateway
  lib/sampleData.ts  the sample orders for the order pages, and shared settings (delivery cost, payment methods, ...)
  lib/cart.svelte.ts the shopping cart, shared by all pages (kept in memory only)
  app.css            the styles from the prototype
  smoke.test.ts      the smoke tests
```
