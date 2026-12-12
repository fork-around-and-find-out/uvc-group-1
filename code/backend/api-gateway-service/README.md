# api-gateway-service

A single entry point that proxies incoming HTTP traffic to the backend services in this repo. It does not hold any data or state of its own — it's a thin routing layer built on Express and [http-proxy-middleware](https://github.com/chimurai/http-proxy-middleware).

> Part of the GIFTS-4-U backend. The service is self-contained: it only needs the URLs of the services it proxies to.

## Quick Start

### Prerequisites

- Node.js 24 (current LTS)
- npm
- The services you want to reach running locally (see each service's README). A service that isn't running only makes its own prefix return `502`; the rest keep working.

### Installation

```bash
# Create your local environment file
cp .env.example .env

npm install
npm run dev
```

The gateway will be available at <http://localhost:3000>.

### Build for Production

```bash
npm run build
npm start
```

### Docker

The `Dockerfile` is a multi-stage build on `node:24-bookworm-slim` (the same base as the other services); the final image only contains the compiled `dist/` and production `node_modules`. `.env` is excluded from the image (see `.dockerignore`), so pass it in at runtime:

```bash
docker build -t api-gateway-service .
docker run -p 3000:3000 --env-file .env api-gateway-service
```

Inside a container, `localhost` refers to the container itself, not your machine. If the services run on your host, override the upstream URLs with `host.docker.internal` (one `-e` per service, see [Environment Variables](#environment-variables)):

```bash
docker run -p 3000:3000 --env-file .env \
  -e AUTH_SERVICE_URL=http://host.docker.internal:4001 \
  -e WEBSHOP_SERVICE_URL=http://host.docker.internal:4008 \
  api-gateway-service
```

To run the gateway together with every service, use the [`docker-compose.yml`](../docker-compose.yml) in `code/backend` instead.

---

## Project Structure

```text
src/
├── server.ts               # Loads .env, mounts the proxies, /health and the 404 handler
├── middleware/
│   └── errorHandling.ts    # asyncHandler wrapper + central error handler
├── routes/
│   ├── auth.ts             # /auth → auth-service
│   └── services.ts         # /control-tower, /hong-kong, /warehouse, /dhl, /printz, /webshop → their service
└── validation/
    └── schemas.ts          # Placeholder for gateway-level request validation

tsconfig.json               # TypeScript config (ESM, NodeNext, src/ → dist/)
.env.example                # Template for your local .env
.gitignore / .dockerignore  # Keep .env, node_modules and dist out of git and the image
Dockerfile                  # Multi-stage Debian-slim build for the production image
test-api.js                 # Smoke test through the gateway (npm run test:api)
```

This service uses native ESM, so relative imports end in `.js` (TypeScript resolves `./routes/services.js` to `services.ts`).

---

## Routing

| Path | Proxied to | Example |
| --- | --- | --- |
| `/auth/*` | `auth-service` (`AUTH_SERVICE_URL`), path unchanged | `POST /auth/login` → `POST /auth/login` |
| `/control-tower/*` | `control-tower-service` (`CONTROL_TOWER_SERVICE_URL`) | `GET /control-tower/tasks` → `GET /tasks` |
| `/hong-kong/*` | `hong-kong-service` (`HONG_KONG_SERVICE_URL`) | `GET /hong-kong/stock` → `GET /stock` |
| `/warehouse/*` | `warehouse-service` (`WAREHOUSE_SERVICE_URL`) | `GET /warehouse/stock/02-L-W-00` → `GET /stock/02-L-W-00` |
| `/dhl/*` | `dhl-service` (`DHL_SERVICE_URL`) | `GET /dhl/orders?limit=5` → `GET /orders?limit=5` |
| `/printz/*` | `printz-service` (`PRINTZ_SERVICE_URL`) | `GET /printz/orders` → `GET /orders` |
| `/webshop/*` | `webshop-service` (`WEBSHOP_SERVICE_URL`) | `GET /webshop/products` → `GET /products` |
| `/health` | handled locally, reports gateway status and configured upstreams | |

Requests to any other path receive a `404`. A service that can't be reached gives `502` with `{ "error": "<service> is unavailable" }`.

Several services have the same routes (`/orders`, `/statuses`, `/stock`), so each domain service gets its own prefix, which the gateway strips before forwarding. `/<prefix>/health` reaches that service's own health check. The gateway also sends `X-Forwarded-Host`, `X-Forwarded-Proto` and `X-Forwarded-Prefix`, so the `meta.originalRequestURI` in a service's response is the URL the client called (`http://localhost:3000/dhl/orders?limit=5`), not the service's internal one.

This is a pass-through proxy — it doesn't re-implement each route, it just forwards matching paths (any method) to the upstream service and streams back its response, including error responses. Each upstream service is the source of truth for its own request validation and business logic.

The gateway doesn't parse request bodies (there is no `express.json()`): it streams them to the service unchanged. A malformed JSON body therefore gets the service's own `400` response, and body size limits are the service's. If you ever add a gateway route that reads a body, add `express.json()` to that route only; mounted globally, it would drain the request stream before the proxies forward it.

See `src/routes/services.ts` / `src/routes/auth.ts` for the proxy definitions and `src/server.ts` for how they're mounted. To add a service, add one line to `SERVICE_ROUTES` in `src/routes/services.ts`, its URL to `.env.example`, and the service to `docker-compose.yml`.

---

## Authentication

`auth-service` issues and verifies JWTs (`POST /auth/register`, `POST /auth/login`, `GET /auth/me`) — the gateway just proxies `/auth` through to it without checking anything itself.

The gateway passes the `Authorization` header on, and the service that owns a route checks the token itself, locally (holding the same `JWT_SECRET` as `auth-service`) rather than calling back to `auth-service` on every request — no network call, no hard runtime dependency on `auth-service` being up. The webshop-service does this for the routes only its staff can use (`src/middleware/requireStaff.ts` there).

Don't check it here by URL instead: the proxy tidies paths up after the gateway's own routes have looked at them (`/webshop//orders/1/status` and `/webshop/orders\1\status` both reach the webshop-service as `/orders/1/status`), so such a check can be walked around.

Every other route is still public, including reading the webshop's orders and customers, which the Control Tower and PRINTZ frontends do without a token.

---

## Environment Variables

Configuration is read from a `.env` file in the service folder, loaded via `import 'dotenv/config'` as the very first import in `src/server.ts` — the route modules read the upstream URLs when they are imported, so `.env` must be loaded before them. `.env` is git-ignored, so each developer keeps their own copy. Create it from the committed template:

```bash
cp .env.example .env
```

`.env.example` contains:

```env
# Server
PORT=3000
NODE_ENV=development

# Downstream services
AUTH_SERVICE_URL=http://localhost:4001
CONTROL_TOWER_SERVICE_URL=http://localhost:4000
HONG_KONG_SERVICE_URL=http://localhost:4002
WAREHOUSE_SERVICE_URL=http://localhost:4003
DHL_SERVICE_URL=http://localhost:4004
PRINTZ_SERVICE_URL=http://localhost:4005
WEBSHOP_SERVICE_URL=http://localhost:4008
```

| Variable | Description | Default if unset |
| --- | --- | --- |
| `PORT` | Port the gateway listens on | `3000` |
| `NODE_ENV` | Runtime environment | `development` |
| `AUTH_SERVICE_URL` | Base URL of `auth-service` | `http://localhost:4001` |
| `CONTROL_TOWER_SERVICE_URL` | Base URL of `control-tower-service` | `http://localhost:4000` |
| `HONG_KONG_SERVICE_URL` | Base URL of `hong-kong-service` | `http://localhost:4002` |
| `WAREHOUSE_SERVICE_URL` | Base URL of `warehouse-service` | `http://localhost:4003` |
| `DHL_SERVICE_URL` | Base URL of `dhl-service` | `http://localhost:4004` |
| `PRINTZ_SERVICE_URL` | Base URL of `printz-service` | `http://localhost:4005` |
| `WEBSHOP_SERVICE_URL` | Base URL of `webshop-service` | `http://localhost:4008` |

When you add a new variable, add it to `.env.example` too (with a safe placeholder value, never a real secret) so others know it exists.

---

## Dependencies

### Production

- **express** — web framework
- **http-proxy-middleware** — request proxying
- **cors** — CORS middleware
- **dotenv** — loads `.env`

### Development

- **typescript** — TypeScript compiler
- **tsx** — TypeScript/ESM runner with watch mode, used for `npm run dev`

This service uses native ESM (`"type": "module"` + `moduleResolution: NodeNext`), like every service in this backend.

---

## Available Scripts

```bash
npm run dev           # Start dev server with hot reload (tsx watch)
npm run build         # Compile TypeScript
npm start             # Run compiled build
npm run type-check    # TypeScript check without building
npm run test:api      # Smoke-test the gateway (every service must be running)
```

---

## License

MIT
