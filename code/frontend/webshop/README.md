# Webshop frontend

The GIFTS-4-U webshop, built with Svelte 5 and SvelteKit (NFR16), based on the high-fidelity prototype in [products/prototype](../../../products/prototype/prototype.md).

The shop page (`/`) and the product pages (`/products/<sku>`) get their products from the webshop-service's products table and their stock from the warehouse-service, all through the API gateway: the shop calls `GET /webshop/products` and `GET /warehouse/stock`, a product page `GET /webshop/products/<sku>` and `GET /warehouse/stock/<sku>`. A product the warehouse doesn't list shows "Out of stock"; when the warehouse doesn't answer (it can't be reached, gives an error or takes more than 2 seconds) the pages show "Stock unknown". A product page reassures the customer when the warehouse has too few for the quantity they choose, together with what's already in their cart: it can still be ordered, as we restock it first, which takes a little longer ("Out of stock right now, but you can still order it…", or "We have 62 in stock, so we’ll restock the rest for you…"; US-075). The checkout asks the warehouse for its stock too (`GET /warehouse/stock`), to show each product's estimated delivery time; see [Delivery time](#delivery-time). Logging in, registering, placing an order, My orders, an order's page, confirming receipt and returning an item all use the webshop-service; see [Account and orders](#account-and-orders). The staff page (`/staff`) changes an order's status; see [Staff page](#staff-page). Up to 100,000 of a product can be ordered at once, so businesses (B2B) can order large quantities.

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
| `/checkout` | Checkout: each product with its quantity and estimated delivery time, when the whole order arrives, delivery address, payment method (bank transfer, credit card or Wero) and Place order, once logged in |
| `/login`, `/register` | Log in as a customer or as staff (`/login?as=staff` opens with staff chosen), and register as a consumer (B2C) or business (B2B), which the customer has to choose; `?next=/checkout` goes back to the checkout afterwards |
| `/orders` | My orders: the logged-in customer's orders, newest first, with their status, latest update and expected delivery |
| `/orders/12` | One order: status, latest update, progress, delays, products, summary, Confirm receipt and Return an item |
| `/orders/12/return` | Return an item: how many of each product, the reason and a description |
| `/orders/12/return/confirmation` | Return confirmation |
| `/staff` | For the GIFTS-4-U staff, once logged in as staff: every order, with a dropdown to change its status |
| any unknown URL | Error page ("Page not found") |

## Account and orders

- **Register and log in** (`/register`, `/login`) call the webshop-service. Registering asks whether the customer orders as a consumer or a business, with neither chosen, so they have to pick one (US-007); every order keeps that type (`customerType`), and the staff page shows it (`POST /webshop/customers`, `POST /webshop/customers/login`) and show its message when it refuses, e.g. "Invalid email or password" or "Username is already taken". Spaces and dashes in the phone number are left out, as the webshop-service takes digits only. The logged-in customer is remembered in the browser's localStorage (`src/lib/session.svelte.ts`), so a reload keeps them logged in; Log out in the header forgets them. The webshop-service has no sessions or tokens for customers yet, so this only remembers who logged in.
- **Seeded customers** log in with their email and the password `dolphin67`, e.g. `studentlukas@hz.nl` (B2B, order 1), `studentandrei@hz.nl` (order 2) or `studentdarina@hz.nl` (order 3). All five are listed in the webshop-service README, under Sample Data.
- **Checkout** places the order for the logged-in customer. Without one it asks to log in or register, and comes back to the checkout with the cart still filled. The cart is kept in the browser's localStorage (`src/lib/cart.svelte.ts`), so a reload or a typed address keeps it; placing the order empties it. The delivery address is sent along as one line ("Jan Jansen, Dorpsstraat 1, 1234 AB Amsterdam, Netherlands"). Paid by card or Wero, the order goes to production straight away; paid by bank transfer, it waits at "Placed" until the staff see the payment.
- **My orders** (`/orders`) lists the customer's orders (`GET /webshop/customers/:id/orders`); an order's page (`/orders/:id`) shows one (`GET /webshop/orders/:id`), with its status, progress (Ordered, In production, Shipped, Delivered: blue up to the step the order is at), products and total. The status stays Processed while the order is at the warehouse and PRINTZ, until DHL brings it to the customer; what they are doing (e.g. "Our warehouse: Picking") is the latest update.
- **Latest update and expected delivery** (US-008, US-042): each time My orders or an order's page loads, the webshop-service asks the Control Tower for the order's latest status, its delays and its expected delivery (the order's `tracking` and `estimatedDelivery`). My orders shows under the status who reported the latest update and when, e.g. "DHL: Road accident, 14 Dec 2026, 10:32 CET", and an Expected delivery column with the days of delay. The order's page shows the latest update the same way, and when the order is delayed a message listing each delay with the reason ("DHL reported a delay of 1 day (stuck in customs)"); the webshop-service emails the customer about it too. Hong Kong's delay on restocking a product shows as "Our supplier in Hong Kong reported a delay of 3 days"; its own statuses don't show. The webshop shows as GIFTS-4-U. Times are in CET (CEST in summer, NFR7), written by `src/lib/orders.ts`. Without the Control Tower, the update isn't shown and the date is the webshop's own.
- **Confirm receipt** shows on an order that is in transit or delivered (`POST /webshop/orders/:id/confirm-receipt`). In transit and delivered come from DHL, and the expected delivery (with the delays DHL, PRINTZ and the warehouse reported) from the Control Tower: each time orders are read, the webshop-service asks them. My orders and an order's page ask again every 10 seconds while they are open, and as soon as the customer comes back to the tab (`src/lib/refresh.ts`), so they show it without a reload.
- **Return an item** (`/orders/:id/return`) works once the order is delivered, received or has an issue reported. The customer chooses how many of each product go back, a reason and a description (`POST /webshop/orders/:id/return`); everything in full returns the whole order. To try it on the sample data: in the DHL portal set the shipment of order 2 to Delivered, and log in as `studentandrei@hz.nl`; or return one of the seeded customers' older orders (4–113), which are delivered already. The photo isn't sent: the webshop-service can't store photos yet.

## Staff page

`/staff` lists every order (`GET /webshop/orders`), newest first, with a dropdown that only offers the statuses the webshop-service accepts next (`src/lib/staffStatuses.ts`):

- While the order is at the webshop: the statuses after the one it has, so Placed offers Payment delayed (+2 days) and Processed, and Payment delayed only Processed (it can't go back, so its 2 days are added once). Processed is the webshop's last status: it hands the order to the warehouse and creates its production order at PRINTZ, and the page says so. An order without products (only possible through the API) can't be Processed; the row says "Needs a product first".
- Once it went to the warehouse: nothing. In transit and Delivered come from DHL (the webshop-service reads them each time the page loads), so the row says "Comes from DHL".
- After that the customer moves the order on (confirm receipt, report a problem, return).

Change sends `POST /webshop/orders/:id/status`. The webshop-service sends every change to the Control Tower; Payment delayed also moves the expected delivery 2 days later there and in the webshop.

The staff log in on the same page as customers (`/login`) by choosing Staff, with an account of the auth-service (`POST /auth/login`), apart from the webshop's customers: seeded is `staff@example.com`, password `supersecret1`. Only the roles `STAFF` and `ADMIN` get in, and registering never gives those. The token is kept in localStorage next to the customer's login, so both can be logged in at once. Each time the page loads it asks the auth-service whether the token is still good (`GET /auth/me`); if not, also for a logged-in customer, it goes to the login page with Staff chosen. The Staff link only shows in the header once logged in as staff. Change sends the token along, and the webshop-service refuses it without one, so hiding the page isn't what protects the orders.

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
- The whole order arrives with its slowest product, so under the total the checkout shows "Your order arrives:" with the latest of the products' dates (US-006, `orderDelivery`).
- The product pages (a ready-made design's and the personalise page, for the chosen size and colour) already tell the customer when the product has to be restocked, counting what's in their cart the same way, and point to the checkout for the date. They and the checkout go by `shortageOf` (`src/lib/stock.ts`), so they always agree; only unknown stock differs: the product pages say nothing, the checkout counts it as too few.
- Working days are Monday to Friday, except the Dutch public holidays that the Algemene termijnenwet lists: New Year's Day, Easter Monday, King's Day, Liberation Day, Ascension Day, Whit Monday, Christmas and Boxing Day (US-040). The webshop-service skips the same days. The restocking days are calendar days. Dates are counted and shown in CET (NFR7).

The rules are in `src/lib/delivery.ts`. They match the webshop-service's `DeliveryService` (`code/backend/webshop-service/src/services/DeliveryService.ts`), except for its busy periods, which the checkout doesn't add yet; change both together.

## Tests

`npm test` runs two groups of tests (Vitest projects, see `vite.config.ts`):

- **server:** `*.test.ts`. They render the pages on the server and check the HTML, or test the rules and the pages' loads with a fake API gateway (`gateway.fixture.ts`), like `smoke.test.ts`.
- **dom:** `*.dom.test.ts`. They run in jsdom, a browser-like page, and use Testing Library to click and type like a customer, like `customization.dom.test.ts`. Use these when the test is about what happens as the customer types or clicks.

The tests use the webshop-service's products from `catalog.fixture.ts`, and its statuses and orders from `orders.fixture.ts`.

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
  lib/cart.svelte.ts    the shopping cart, shared by all pages (kept in localStorage)
  lib/refresh.ts        asks again every 10 seconds while My orders or an order's page is open
  app.css               the styles from the prototype
  *.test.ts             the tests; *.dom.test.ts the ones that click and type (see Tests)
  *.fixture.ts          what the tests share: the products, and a fake API gateway
```
