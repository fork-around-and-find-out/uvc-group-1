# GIFTS-4-U system tests

System tests: the complete, deployed application, used from the outside the way a real user or client would use it. Every test is a story of the people who use GIFTS-4-U: a customer in the webshop, and the staff of the warehouse, DHL, PRINTZ and Hong Kong in their own portal. Each of them only clicks and types in their portal, in a real browser; the services pass the order on between them, and the tests check that it arrives everywhere it should, the Control Tower included.

They test nothing in isolation and fake nothing: the backend and the six portals run in Docker, built from the code on the branch, and the portals reach the backend only through the API gateway. Next to them, each service's unit tests (`npm test`) and API tests (`npm run test:api`) check one service at a time (see [../backend/README.md](../backend/README.md#tests)).

## What they test

| File | Story | Issues |
| --- | --- | --- |
| [deployment.spec.ts](tests/deployment.spec.ts) | The deployment is complete: the gateway reaches every service, and every portal opens with the data of the services it shows | |
| [order-flow.spec.ts](tests/order-flow.spec.ts) | A customer orders a personalised mug and pays by card. The warehouse picks and packs it, DHL brings it to PRINTZ, PRINTZ prints it, DHL delivers it, and the customer confirms it arrived. The Control Tower shows who has the order at every step | #244, US-004, US-033, US-038 – US-041 |
| [reorder-flow.spec.ts](tests/reorder-flow.spec.ts) | A business orders more shirts than the warehouse has. The warehouse reorders them through the Control Tower; Hong Kong prepares the purchase order, DHL brings it to the warehouse, and after the reception the waiting order moves on to Picking | #245, US-003, US-015 – US-018, US-035, US-037 |
| [exception-flows.spec.ts](tests/exception-flows.spec.ts) | Hong Kong reports an exception on a restock, and DHL a staff shortage on the way to PRINTZ. The Control Tower gets a task, and the customer sees the new expected delivery and why | #246, US-019, US-020, US-025 – US-027 |
| [return-flow.spec.ts](tests/return-flow.spec.ts) | A customer returns a delivered order; the Control Tower gets a task that says why and what comes back | #247, FR28 |
| [bank-transfer.spec.ts](tests/bank-transfer.spec.ts) | An order paid by bank transfer waits until the webshop's staff see the payment; a late payment adds 2 days. Only staff accounts can log in as staff | US-007, US-014 |

## Run them

You need Docker (Docker Desktop on Windows and macOS) and Node.js 24. From this folder (`code/system-tests`):

```bash
npm ci                              # once: Playwright, the test runner
npx playwright install chromium     # once: the browser the tests use
npm run deploy                      # builds and starts the whole application, and waits until it is ready
npm test                            # runs every system test (about a minute)
npm run undeploy                    # stops it and removes its databases
```

The first `npm run deploy` builds every image and takes a few minutes; after that, unchanged services come from Docker's cache. Run it again after you change code, so the tests use your changes.

The tests can run again and again on one deployment: every test registers a new customer and only looks at its own orders. `npm test -- tests/order-flow.spec.ts` runs one file, and `npm test -- --headed` opens the browser so you can watch.

### When a test fails

- The test's output names the step that failed and what the page showed instead.
- `npm run report` opens the HTML report. A failed test has a screenshot and a trace: `npx playwright show-trace <trace.zip>` replays every click, with the page and its network requests at each moment.
- `npm run logs` shows the logs of every service.
- "The application is not deployed": run `npm run deploy` first.

## The deployment

`npm run deploy` runs `docker compose up --build --detach --wait` with two files: the backend of [../backend/docker-compose.yml](../backend/docker-compose.yml), and [docker-compose.system-test.yml](docker-compose.system-test.yml), which adds the six portals. Each portal is built for production with [frontend.Dockerfile](frontend.Dockerfile) and served as static files by nginx, the way it would be deployed.

It runs next to the stack of `npm run dev` in `code/frontend`, never instead of it: it has its own project name (`gifts-4-u-system-test`), so its own containers and databases, and its own ports.

| | `npm run dev` | System tests |
| --- | --- | --- |
| API gateway | http://localhost:3000 | http://localhost:3100 |
| Control tower | http://localhost:5173 | http://localhost:5273 |
| Webshop | http://localhost:5174 | http://localhost:5274 |
| Warehouse | http://localhost:5175 | http://localhost:5275 |
| DHL | http://localhost:5176 | http://localhost:5276 |
| PRINTZ | http://localhost:5177 | http://localhost:5277 |
| Hong Kong | http://localhost:5178 | http://localhost:5278 |

The portals call the gateway at `VITE_API_URL`, which is baked into their build: `http://localhost:3100`. You can open them yourself while the deployment runs, e.g. to see what a test did.

## Write a test

Tests are written with [Playwright](https://playwright.dev/docs/writing-tests). Look at [order-flow.spec.ts](tests/order-flow.spec.ts) first.

- **People.** A test asks for the people it needs: `customer`, `webshopStaff`, `warehouse`, `dhl`, `printz`, `hongKong` and `controlTower` ([tests/support/fixtures.ts](tests/support/fixtures.ts)). Each is a page in the browser; the webshop's staff have a browser of their own.
- **What they do.** [tests/support/webshop.ts](tests/support/webshop.ts) has what a customer and the webshop's staff do, [tests/support/partners.ts](tests/support/partners.ts) what the warehouse, DHL, PRINTZ and Hong Kong do, and [tests/support/controlTower.ts](tests/support/controlTower.ts) where the Control Tower shows an order and its tasks. Add a helper there when a step is needed in more than one test.
- **Steps.** Split a story into `test.step`s that say what happens, so a failure says where the story broke.
- **Only through the portals.** Find things like their users do: by their label, role or text (`getByLabel('Quantity')`, `getByRole('button', { name: 'Place order' })`). Check what a person would see, not the services' responses.
- **Waiting.** The portals of the warehouse, DHL, PRINTZ and Hong Kong load their data once, when they open, so the helpers open them again until what another organisation did shows up (`reloadUntil`). The Control Tower loads everything again every 5 seconds, so its pages can stay open; a Playwright `expect` waits up to 15 seconds.
- **Independent.** Every test registers its own customer and orders its own product, so it doesn't depend on another test or on the seed. A test that needs a restock orders far more than the warehouse has, so it is short also when the tests run again.

The tests run one at a time ([playwright.config.ts](playwright.config.ts)): they share one deployment, and two order flows at once would change the portals' tables and the stock under each other.

## In GitHub Actions

The **System tests** workflow ([../../.github/workflows/system-tests.yml](../../.github/workflows/system-tests.yml)) runs them on every push and pull request: it deploys the application on the runner and runs `npm test`. When a test fails, the report (with its traces) is attached to the run as `system-test-report`, and the logs of every service are printed.
