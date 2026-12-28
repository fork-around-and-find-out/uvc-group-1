# Control Tower frontend

The GIFTS-4-U Control Tower, built with Svelte 5 and SvelteKit (NFR16), based on the high-fidelity prototype in [products/prototype](../../../products/prototype/prototype.md).

The orders, tasks and status changes come from the [control-tower-service](../../backend/control-tower-service), through the API gateway: when the Control Tower opens it calls `GET /control-tower/organizations`, `/control-tower/orders`, `/control-tower/tasks` and `/control-tower/status-changes` at the same time. The customer details (name, email, phone, B2B or B2C) and what each order contains (SKU, product, quantity) come from the [webshop-service](../../backend/webshop-service): `GET /webshop/customers` and `GET /webshop/orders`. A Control Tower order has the same id as its webshop order, and its `customer` is a webshop customer id. Without the webshop the orders and tasks are still shown, without customer details and products. The DHL shipments come from the [dhl-service](../../backend/dhl-service): `GET /dhl/orders`; its expected delivery date is DHL's own, for the end of that route ("Not known" until DHL is on its way). Only the route to the customer shows the date of the Control Tower order (a shipment's `gfuOrderId` is that order's id), so it is the same as on the Orders page. Without the dhl-service the DHL page says so and shows no shipments. The PRINTZ production orders come from the [printz-service](../../backend/printz-service): `GET /printz/orders`. PRINTZ keeps one SKU per order and no quantity, so the products and quantities are those of the webshop order, and the expected delivery date is that of the Control Tower order. The stock on the Dashboard comes from the warehouse: `GET /control-tower/stock`. Without PRINTZ or the warehouse only that page or card says so. Resolving a task calls `DELETE /control-tower/tasks/<id>`. When the backend can't be reached, the pages still open and say so above the page.

All of this is loaded again every 5 seconds, on every page, so an open page shows new statuses, tasks and shipments without a reload. The purchase orders, the sales trends and the Stock page's table are loaded when their page opens.

The sales trends on the Dashboard come from the webshop service, through the API gateway (`GET /webshop/reports/sales-trends`): one compact row per product with the total and average units sold in the last 4 weeks (per week), the last 3 months and the last 12 months (per month), and a trend (up, down or steady compared with the product's usual week; "Too few sales" below 10 units in the last 12 months, "No sales" without any). It shows the top 5 by units sold in the last 12 months, with a button to show all products. When the service can't be reached, the Dashboard says so instead of showing the table.

Under it, the dead stock (US-032) lists the products in the warehouse that haven't sold in the last 90 days, so the CEO can stop re-ordering them: SKU, product name, quantity in stock and date of last sale, the most stock first. The period can be set from 1 to 365 days (the sales trends give the last sale of the last 12 months). Products with nothing in stock are left out, as they take up no space. The stock comes from the warehouse, the last sale from the sales trends.

The purchase orders to Hong Kong on the Dashboard and the Hong Kong page come from the control-tower-service too (`GET /control-tower/purchase-orders`): Hong Kong reports every status change and its expected arrival (in CET) to the Control Tower, and DHL does the same while it brings the purchase order to the warehouse. Every purchase order shows what it is for: the customer order that waits for it, or "Stock". The pages that show purchase orders get them again every 5 seconds. A purchase order is late when its expected arrival has passed and the warehouse hasn't marked it "Received" yet. When they can't be loaded, those pages say so instead of showing the list.

Each purchase order also lists the exceptions Hong Kong reported on it (US-020): type, description, delay and time reported, in CET. An exception stays open until Hong Kong has the order ready for pickup; a purchase order with an open exception is highlighted.

The Dashboard's stock watch shows the four products that are the emptiest compared to their re-order threshold, with the purchase order that restocks them, and the alert popup lists every product that is out of stock or below its threshold. Their names come from the sales trends.

As soon as an organisation reports a delay (US-026), the Dashboard pops up an alert with the order number, its owner, status, B2B or B2C, who reported it and why, how many days and the new expected delivery; the page of the organisation that reported it (Hong Kong, PRINTZ or DHL) shows the same alert. The delays come from the control-tower-service (`GET /control-tower/delays`) and refresh every 5 seconds with the rest. It is one alert for all the delays, so it doesn't cover the page: the newest delay in full, and the other delayed orders ("+2 more delayed orders: #115, #117"). Only orders the customer doesn't have yet count; with a B2B order among them the alert is red, and the next delay pops it up again. Every delay also has a task on the Tasks page.

The inbound shipments and the organisations' contact details are still the sample data from the prototype (`src/lib/sampleData.ts`): they belong to the other services.

## Run it

Start the backend first, so there are orders and tasks to show:

```bash
cd code/backend
docker compose up -d   # the API gateway on http://localhost:3000, with the control-tower- and webshop-service behind it
```

Then the frontend:

```bash
cd code/frontend/control-tower
npm install
npm run dev      # http://localhost:5173
npm test         # smoke tests (every page renders, loading from the backend, refreshing and resolving tasks work), the sales trend tests and the purchase order tests
npm run check    # type check
npm run build    # production build into build/
```

The frontend calls the gateway at `http://localhost:3000`. To use another address, set `VITE_API_URL`, e.g. `VITE_API_URL=http://localhost:3001 npm run dev`.

## Pages

| URL | Page |
| --- | --- |
| `/` | Dashboard: open, projected late and delivered orders, the late purchase orders to Hong Kong, the sales trends (the top 5 products with the total and average units sold in the last 4 weeks, 3 months and 12 months and their trend; "Show all" lists every product), the dead stock (products in stock not sold in a period you set, 90 days to start), orders by status (click a status to see its orders and their current owner), open tasks, the stock watch and the latest status changes, with the alert popup for products that run low |
| `/orders` | All orders with their customer (and email and phone links), SKU, product, current owner, status and expected delivery (and how many days late it is projected to be), with filters (B2B, B2C, needs attention, each status); the search box in the header opens `/orders?q=...` |
| `/tasks` | Tasks & exceptions, business (B2B) customers first, then overdue orders, then projected late orders, each with a Resolve button |
| `/stock` | Blank product inventory |
| `/stock/inbound` | The purchase orders the warehouse hasn't received yet, the first to arrive first: number, SKU, quantity, what it is for, latest status and expected arrival, and the dimensions and weight once DHL has it (`GET /dhl/orders`) |
| `/organisations/hong-kong` | Hong Kong Novelty Goods Inc.: every purchase order with its number, SKU, quantity, latest status, expected arrival and supplier exceptions; late ones and ones with an open exception highlighted, sortable by expected arrival |
| `/organisations/printz` | PRINTZ: every production order with its order number, products (quantity, name and SKU), expected delivery date and latest PRINTZ status, filterable on in production and needs attention (delayed) |
| `/organisations/dhl` | DHL shipments on all three routes (Hong Kong → Warehouse, Warehouse → PRINTZ, PRINTZ → Customer), filterable by route, with the order number, route, latest DHL status, expected delivery date and whether the shipment is international |

Each organisation page shows that organisation's name and colours in the sidebar, so it is always clear whose page you are on. Its Problems box lists the tasks of the orders that organisation has right now.

An order is delivered once DHL delivered it or the customer confirmed that it arrived (`received` from the Webshop; the warehouse and PRINTZ have a `Received` too, for an order that just came in there). Every other order is open, and can be:

- **Projected late** (yellow): it will arrive after its deadline, 5 days after it was placed (the webshop's `createdAt`). It arrives at its estimated delivery time, or later when that has passed. Without the order date (the webshop can't be reached) it is projected late once its estimated delivery time has passed.
- **Overdue** (a red "Late" pill): its estimated delivery time has passed and the customer doesn't have it yet.

On the Dashboard, tasks of overdue orders and of business customers are High; all others, also those of projected late orders, are Medium.

## Where things are

```text
src/
  routes/                   one folder per page (+page.svelte); +layout.svelte is the sidebar around every page
                            and refreshes the data, +layout.ts loads it from the backend
  lib/delays.ts             turns the reported delays into the delay alerts (US-026)
  lib/components/           small reusable parts: Card, Pill, StatCard, Icon, ShipmentTracker, FilterChips, AlertPopup, ...
  lib/api.ts                the requests to the control-tower-, webshop-, dhl- and printz-service, through the API gateway
  lib/controlTower.svelte.ts the orders, tasks, status changes, shipments, production orders and stock, shared by
                            every page; resolving a task deletes it in the backend and removes it on every page
  lib/salesTrends.ts        loads the sales summary from the webshop service API, and formats totals and averages
  lib/deadStock.ts          picks the dead stock: products in stock not sold in the chosen period (US-032)
  lib/purchaseOrders.ts     loads the purchase orders from the control-tower-service, works out which are late, sorts them
  lib/sampleData.ts         the sample data from the prototype, for what isn't connected yet
  app.css                   the styles: a soft, card-based dashboard with a sidebar, one accent colour per organisation
  smoke.test.ts             the smoke tests
  salesTrends.test.ts       the sales trend tests (US-031), with salesTrends.fixtures.ts as API data
  purchaseOrders.test.ts    the purchase order tests (US-017), with purchaseOrders.fixtures.ts as API data
  supplierExceptions.test.ts the supplier exception tests (US-020)
  reorderFlow.test.ts       the tests that follow a purchase order from Hong Kong to the warehouse
```

`AlertPopup.svelte` is the template for alerts: they always appear in the same place, top right under the page title (at the top of the page on small screens).
