# GIFTS-4-U backend

The microservice backend of the GIFTS-4-U platform: one service per organisation in the supply chain, an auth service, and an API gateway that is the single entry point for every client.

## Services

| Service | Port | Through the gateway | Description |
| --- | --- | --- | --- |
| [api-gateway-service](api-gateway-service/) | 3000 | — | The single entry point: forwards each path prefix to its service. See [api-gateway-service/README.md](api-gateway-service/README.md). |
| [auth-service](auth-service/) | 4001 | `/auth/*` | JWT auth API: register, login, me. See [auth-service/README.md](auth-service/README.md). |
| [control-tower-service](control-tower-service/) | 4000 | `/control-tower/*` | Orders, the organisations that hold them, tasks, status history and control tower staff. See [control-tower-service/README.md](control-tower-service/README.md). |
| [hong-kong-service](hong-kong-service/) | 4002 | `/hong-kong/*` | The Hong Kong supplier's orders, order statuses and stock. See [hong-kong-service/README.md](hong-kong-service/README.md). |
| [warehouse-service](warehouse-service/) | 4003 | `/warehouse/*` | Warehouse orders, order statuses and stock levels. See [warehouse-service/README.md](warehouse-service/README.md). |
| [dhl-service](dhl-service/) | 4004 | `/dhl/*` | DHL shipping orders and their statuses. See [dhl-service/README.md](dhl-service/README.md). |
| [printz-service](printz-service/) | 4005 | `/printz/*` | PRINTZ print orders and their statuses. See [printz-service/README.md](printz-service/README.md). |
| [webshop-service](webshop-service/) | 4008 | `/webshop/*` | Product catalog, customers, orders, order parts, reports and returns. See [webshop-service/README.md](webshop-service/README.md). |

Every service follows the same setup, and is self-contained so it can be taken out of this folder on its own:

- Node.js 24, TypeScript, native ESM (`"type": "module"`, `moduleResolution: NodeNext`), `tsx` for hot reload
- Its own `package.json` + `package-lock.json`, `tsconfig.json`, `.env.example`, `.gitignore`, `.dockerignore` and `Dockerfile`
- The same npm scripts: `dev`, `build`, `start`, `lint`, `type-check` and `test:api` (plus `prisma:*` for services with a database)
- Services with a database generate their Prisma client into `src/generated/prisma` on `npm install` and keep their SQLite file in `data/`
- Tests in a `tests/` folder, run with `npm test` (auth-service and api-gateway-service have none yet)

Besides the service folders, this folder only holds this README, the `docker-compose.yml` that runs the services together, `docker-compose.test.yml`, which also publishes every service on its own port for the API tests (see [Tests](#tests)), and the code style files `.editorconfig` and `.prettierrc.json` (see [Code style](#code-style)).

## How requests reach a service

Clients only talk to the gateway on port 3000. Several services have the same routes (`/orders`, `/statuses`, `/stock`), so each one has its own prefix, which the gateway strips before forwarding:

```text
GET http://localhost:3000/dhl/orders?limit=5   →   dhl-service      GET /orders?limit=5
GET http://localhost:3000/webshop/products     →   webshop-service  GET /products
POST http://localhost:3000/auth/login          →   auth-service     POST /auth/login   (no prefix to strip)
```

`/<prefix>/health` reaches a service's own health check, and `GET /health` on the gateway lists every service URL it forwards to. Responses keep the gateway's address in `meta.originalRequestURI`. See [api-gateway-service/README.md](api-gateway-service/README.md#routing) for the details.

In Docker Compose, only the gateway is published on your machine; the other services can only be reached on the compose network, so every request goes through the gateway. Services that call each other do so directly on that network: the webshop reads stock levels from `http://warehouse-service:4003`.

## Getting started

To start the backends together with every frontend, run `npm run dev` in `code/frontend` instead (see [../frontend/README.md](../frontend/README.md)). It runs the Docker Compose stack below for you.

### With Docker Compose

From this folder (`code/backend`):

```bash
docker compose up --build
```

The first build takes a few minutes. Every service has a health check, and the gateway only starts once all of them pass it, so as soon as the gateway logs `API gateway running at http://localhost:3000`, everything is ready:

```bash
curl http://localhost:3000/health
curl http://localhost:3000/webshop/products
curl 'http://localhost:3000/dhl/orders?limit=5'
curl http://localhost:3000/control-tower/tasks
```

Stop the stack with `Ctrl+C` (or `docker compose down` if you started it with `-d`). Databases live in named Docker volumes, one per service; `docker compose down -v` removes them. On every start (`SEED_DATABASE` in `docker-compose.yml`), each service is seeded with its sample data and `auth-service` creates the demo users below; the comment above each `SEED_DATABASE` says which data that replaces. Set it to `"false"` for a service to keep your data.

`docker compose up --build -d --wait` starts everything in the background and returns once every service is healthy. `docker compose ps` shows each container's health (`starting`, `healthy` or `unhealthy`).

A service that crashes is restarted automatically (`restart: on-failure`). If a service never passes its health check, the gateway doesn't start (the other services keep running): compose names the container that failed, and `docker compose logs <service>` shows why.

To call a service directly while debugging, give it a `ports:` entry in `docker-compose.yml`, e.g. `- "4004:4004"` under `dhl-service`.

### Locally with npm

Run each service you need in its own terminal. The ports in every `.env.example` match the gateway's defaults, so the gateway finds them without further setup:

```bash
# Every service with a database: auth, control-tower, hong-kong, warehouse, dhl, printz and webshop
cd <service>
cp .env.example .env
npm install            # also generates the Prisma client
npm run prisma:migrate
npm run prisma:seed    # sample data (demo users for auth-service)
npm run dev

# api-gateway-service (port 3000)
cd api-gateway-service
cp .env.example .env
npm install
npm run dev
```

A service that isn't running only makes its own prefix return `502`; the rest of the gateway keeps working.

### Demo users

The auth-service seed creates three accounts for local development (see [auth-service/README.md](auth-service/README.md#demo-users)):

| Email | Password | Role |
| --- | --- | --- |
| `student@example.com` | `supersecret1` | `USER` |
| `staff@example.com` | `supersecret1` | `STAFF` |
| `admin@example.com` | `supersecret1` | `ADMIN` |

```bash
curl -X POST http://localhost:3000/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"student@example.com","password":"supersecret1"}'
```

Any other email has to be registered first with `POST /auth/register`, which always gives the role `USER`. `STAFF` and `ADMIN` can open the webshop's staff page (<http://localhost:5174/staff>); the webshop's customers have their own accounts, in the webshop-service.

### Checking the stack

Check everything end to end with `npm run test:api` in `api-gateway-service`: it calls every service's health check through its prefix, forwards a query string and a request body, and runs the auth flow. Each service also has its own `npm run test:api`, which calls that service on its own port, so run those with the service started locally (`npm run dev`).

## Code style

Every service is written in the same style, so code looks the same whichever service you open (#261).

- **ESLint.** Every service has the same `eslint.config.js`. Besides the recommended JavaScript and TypeScript rules, it asks for `===` instead of `==` (`eqeqeq`), `const` for anything that isn't reassigned, no `var`, shorthand properties (`{ pagination }`, not `{ pagination: pagination }`), template strings instead of `+` on strings, and `import type` for imports that are only types. Run it with `npm run lint`; `npx eslint . --fix` fixes most of it. When you change the rules, copy the file to every service.
- **Formatting.** `.prettierrc.json` in this folder is the shared format: 2 spaces, single quotes, semicolons, trailing commas, at most 120 characters a line. Editors with the Prettier extension pick it up for every service, and `.editorconfig` sets the indentation and line endings for other editors. Format a file you change with `npx prettier --write <file>`.
- **Same layout.** Code goes in the same folders in every service: `routes/` (Express routers, one file per resource), `services/` (the logic, one class per resource, exported as an instance from `services/index.ts`), `validation/schemas.ts` (the Zod schemas), `middleware/` (such as `errorHandling.ts`), `lib/` (helpers such as `prisma.ts` and `apiResponse.ts`) and `types/`.
- **Naming.** Files with a class are `PascalCase` (`OrderService.ts`), other files `camelCase` (`purchaseOrders.ts`). Routes are plural and kebab-case (`/purchase-orders`). Unused parameters start with `_` (`_req`).

The **Set Up (Build and Lint) Backend Service Checks** workflow runs `npm run lint` for every service, so a pull request that breaks these rules fails.

## Tests

A service has two kinds of tests:

- `npm test` runs the tests in its `tests/` folder. They need no running server or other service: those that use a database make their own, and the other services are faked.
- `npm run test:api` calls every route of the running service on its own port (its `test-api.js`), see [Checking the stack](#checking-the-stack). The webshop-service's is the exception: it starts its own server on a throwaway database, next to fake versions of the other services.

The **Tests** workflow ([`.github/workflows/tests.yml`](../../.github/workflows/tests.yml)) runs both for every service on every push and pull request, one job per service, so each one passes or fails on its own:

- **Unit tests** (e.g. "Unit tests dhl-service") installs the service and runs `npm test`. A service without a `test` script passes with a "No tests" warning.
- **API tests** (e.g. "API tests dhl-service") starts the whole backend, freshly seeded, with `docker compose -f docker-compose.yml -f docker-compose.test.yml up --build -d --wait`, and runs the service's `npm run test:api` (the webshop-service's needs no backend, see above). Its output, a line per check, is added to the run's summary page, and when the job fails, the backend's logs are printed after it.

Put a new service's tests in its `tests/` folder and add it to both matrices in the workflow, like in `backend-set-up.yaml`.

Beyond a single service, the system tests in [../system-tests](../system-tests/README.md) deploy the whole application, these services and the six portals, and use it through the portals in a browser. The **System tests** workflow runs them on every push and pull request.
