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
npm test         # all tests: smoke, delivery time and personalising; some click and type (see Tests)
npm run check    # type check
npm run build    # production build into build/
```

The frontend calls the gateway at `http://localhost:3000`. To use another address, set `VITE_API_URL`, e.g. `VITE_API_URL=http://localhost:3001 npm run dev`.

## Pages

| URL | Page |
| --- | --- |
| `/` | Shop: one card per customizable product and per ready-made design, with their stock; filter on personalised or ready-made |
| `/personalise/shirt` | A customizable product: choose its size and colour (with the stock of that blank), enter your text and its colour, choose a quantity, add to cart |
| `/products/02-L-W-01` | A ready-made design and its stock: choose a quantity, add to cart. A blank's SKU (e.g. `/products/02-L-W-00`) goes to its product's page (`/personalise/mug`) |
| `/cart` | Cart with the order summary and Go to checkout |
| `/checkout` | Checkout: each product with its quantity and estimated delivery time, delivery address, payment method (bank transfer, credit card or Wero) and Place order |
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
- **Text colour:** any of the text colours, on any product colour. When the letters have less than 4.5 : 1 contrast with the product (WCAG's minimum for text), the page warns that they may be hard to read and suggests colours that stand out more, e.g. for blue letters on a black mug: "White or light blue would stand out more." It's only a warning: the customer can still add it to the cart, and the text colour stays chosen when the product colour changes. The shades used for this are estimates in `COLOUR_SHADES` (`src/lib/customization.ts`) until PRINTZ and the supplier give the exact colours.

Nothing is chosen when the page opens. Add to cart only adds the product once every field is filled in. Otherwise it highlights each missing field with what to do, until that field is filled in, and keeps what was already entered. The cart gets the chosen blank (e.g. `03-L-W-00`) with its text and text colour.

The page gets the products from the webshop-service (`GET /webshop/products`) and the stock of every blank from the warehouse (`GET /warehouse/stock`), at the same time. Once a size and colour are chosen it shows the stock of that blank; one that is out of stock can still be ordered, with a longer delivery time at checkout (US-075). Like on a ready-made product's page, a note under the quantity reassures the customer when the warehouse has too few of that blank for it, together with the same blank already in their cart. In the shop, a customizable product's card sums up the stock of all its sizes and colours: "In stock", "Some sizes or colours out of stock", "Out of stock" or "Stock unknown".

The rules are in `src/lib/customization.ts`; the page is `src/routes/personalise/[product]/+page.svelte`.

## Delivery time

The checkout (the page where the order is created) shows an estimated delivery date for each product; the product pages don't. When the checkout opens it asks the warehouse how many of each product it has, once. The estimate then follows the quantity: changing it on the checkout recalculates the date straight away, without asking the warehouse again.

- **The warehouse has enough:** the standard legs, 5 working days (NFR3).
- **The warehouse has too few:** first restocking from Hong Kong, 15 days (14 days plus 1 day processing in Hong Kong, FR32), then the 5 working days.
- **The warehouse doesn't answer** (it can't be reached, gives an error or takes more than 2 seconds): counted as too few, so the webshop never promises a date it can't keep (US-007). The checkout says the stock couldn't be checked.
- Items of the same product (e.g. two mugs with different texts) share the warehouse's stock, so their quantities are added up.
- The product pages (a ready-made design's and the personalise page, for the chosen size and colour) already tell the customer when the product has to be restocked, counting what's in their cart the same way, and point to the checkout for the date. They and the checkout go by `shortageOf` (`src/lib/stock.ts`), so they always agree; only unknown stock differs: the product pages say nothing, the checkout counts it as too few.
- Working days are Monday to Friday; public holidays aren't skipped, as it isn't decided yet whether they count (US-040). The restocking days are calendar days. Dates are counted and shown in CET (NFR7).

The rules are in `src/lib/delivery.ts`. They match the webshop-service's `DeliveryService` (`code/backend/webshop-service/src/services/DeliveryService.ts`), except for its busy periods, which the checkout doesn't add yet; change both together.

## Tests

`npm test` runs two groups of tests (Vitest projects, see `vite.config.ts`):

- **server:** `*.test.ts`. They render the pages on the server and check the HTML, or test the rules and the pages' loads with a fake API gateway (`gateway.fixture.ts`), like `smoke.test.ts`.
- **dom:** `*.dom.test.ts`. They run in jsdom, a browser-like page, and use Testing Library to click and type like a customer, like `customization.dom.test.ts`. Use these when the test is about what happens as the customer types or clicks.

The tests use the webshop-service's products from `catalog.fixture.ts`.

## Where things are

```text
src/
  routes/               one folder per page (+page.svelte); +layout.svelte is the header, +error.svelte the error page
  lib/components/       small reusable parts: Pill, ProductPreview, StockLevel, RestockNote, DeliveryTime
  lib/api.ts            requests to the backend, through the API gateway
  lib/customization.ts  the customizable products: their sizes, colours and stock, and which fields are missing
  lib/stock.ts          whether the warehouse has too few for an order, so it has to be restocked first
  lib/delivery.ts       the estimated delivery time
  lib/sampleData.ts     the sample orders for the order pages, and shared settings (delivery cost, payment methods, ...)
  lib/cart.svelte.ts    the shopping cart, shared by all pages (kept in memory only)
  app.css               the styles from the prototype
  *.test.ts             the tests; *.dom.test.ts the ones that click and type (see Tests)
  *.fixture.ts          what the tests share: the products, and a fake API gateway
```
