# Webshop frontend

The GIFTS-4-U webshop, built with Svelte 5 and SvelteKit (NFR16), based on the high-fidelity prototype in [products/prototype](../../../products/prototype/prototype.md).

The shop page (`/`) and the product pages (`/products/<sku>`) get their products from the webshop-service's products table and their stock from the warehouse-service, all through the API gateway: the shop calls `GET /webshop/products` and `GET /warehouse/stock`, a product page `GET /webshop/products/<sku>` and `GET /warehouse/stock/<sku>`. A product the warehouse doesn't list shows "Out of stock"; when the warehouse doesn't answer (it can't be reached, gives an error or takes more than 2 seconds) the pages show "Stock unknown". A product page reassures the customer when the warehouse has too few for the quantity they choose, together with what's already in their cart: it can still be ordered, as we restock it first, which takes a little longer ("Out of stock right now, but you can still order it…", or "We have 62 in stock, so we’ll restock the rest for you…"; US-075). The checkout asks the warehouse for its stock too (`GET /warehouse/stock`), to show each product's estimated delivery time; see [Delivery time](#delivery-time). The order pages still use sample data (`src/lib/sampleData.ts`). Logging in, registering, placing an order and returning an item only show the next page for now. Up to 100,000 of a product can be ordered at once, so businesses (B2B) can order large quantities.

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
npm test         # smoke tests (every page renders, the cart works) and the delivery time tests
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
| `/checkout` | Checkout: each product with its quantity and estimated delivery time, delivery address, payment method (bank transfer, credit card or Wero) and Place order |
| `/login`, `/register` | Log in, and register as a consumer (B2C) or business (B2B) |
| `/orders` | My orders |
| `/orders/ORD-1842` | One order: progress, delay message, gift, shipment and summary |
| `/orders/ORD-5530/return` | Return an item |
| `/orders/ORD-5530/return/confirmation` | Return confirmation |
| any unknown URL | Error page ("Page not found") |

## Delivery time

The checkout (the page where the order is created) shows an estimated delivery date for each product; the product pages don't. When the checkout opens it asks the warehouse how many of each product it has, once. The estimate then follows the quantity: changing it on the checkout recalculates the date straight away, without asking the warehouse again.

- **The warehouse has enough:** the standard legs, 5 working days (NFR3).
- **The warehouse has too few:** first restocking from Hong Kong, 15 days (14 days plus 1 day processing in Hong Kong, FR32), then the 5 working days.
- **The warehouse doesn't answer** (it can't be reached, gives an error or takes more than 2 seconds): counted as too few, so the webshop never promises a date it can't keep (US-007). The checkout says the stock couldn't be checked.
- Items of the same product (e.g. two mugs with different texts) share the warehouse's stock, so their quantities are added up.
- The product page already tells the customer when the product has to be restocked, counting what's in their cart the same way, and points to the checkout for the date. Both go by `shortageOf` (`src/lib/stock.ts`), so they always agree; only unknown stock differs: the product page says nothing, the checkout counts it as too few.
- Working days are Monday to Friday; public holidays aren't skipped, as it isn't decided yet whether they count (US-040). The restocking days are calendar days. Dates are counted and shown in CET (NFR7).

The rules are in `src/lib/delivery.ts`. They match the webshop-service's `DeliveryService` (`code/backend/webshop-service/src/services/DeliveryService.ts`), except for its busy periods, which the checkout doesn't add yet; change both together.

## Where things are

```text
src/
  routes/               one folder per page (+page.svelte); +layout.svelte is the header, +error.svelte the error page
  lib/components/       small reusable parts: Pill, ProductPreview, StockLevel, RestockNote, DeliveryTime
  lib/api.ts            requests to the backend, through the API gateway
  lib/stock.ts          whether the warehouse has too few for an order, so it has to be restocked first
  lib/delivery.ts       the estimated delivery time
  lib/sampleData.ts     the sample orders for the order pages, and shared settings (delivery cost, payment methods, ...)
  lib/cart.svelte.ts    the shopping cart, shared by all pages (kept in memory only)
  app.css               the styles from the prototype
  smoke.test.ts         the smoke tests
  delivery-time.test.ts the delivery time tests
```
