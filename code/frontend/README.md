# GIFTS-4-U frontends

One frontend per organisation, each a Svelte 5 / SvelteKit app with its own README:

| Frontend | Folder | URL |
| --- | --- | --- |
| Control tower | [control-tower/](control-tower/) | http://localhost:5173 |
| Webshop | [webshop/](webshop/) | http://localhost:5174 |
| Warehouse | [warehouse/](warehouse/) | http://localhost:5175 |
| DHL | [dhl/](dhl/) | http://localhost:5176 |
| PRINTZ | [printz/](printz/) | http://localhost:5177 |
| Hong Kong | [hong-kong/](hong-kong/) | http://localhost:5178 |

Every frontend talks to the backend through the API gateway at http://localhost:3000 (see [../backend/README.md](../backend/README.md)).

## Start everything with one command

Start Docker Desktop first, then:

```bash
cd code/frontend
npm run dev
```

This does two things, in this order:

1. **Starts the backends in Docker**: the API gateway and every service, built from the code on the branch you are on (`docker compose up -d --build --wait`). It waits until every service is healthy. The first build takes a few minutes; after that, unchanged services come from the cache.
2. **Starts all six frontends.** Their output goes to the same terminal, and each line starts with the frontend's name in its own colour. A frontend that has no `node_modules` yet gets `npm install` first.

When everything is up, open the URLs in the table above.

Like a normal `docker compose up`, every start seeds the databases with their sample data again (see `SEED_DATABASE` in [../backend/docker-compose.yml](../backend/docker-compose.yml)).

### Stopping

| What | How |
| --- | --- |
| Stop the frontends | `Ctrl+C` in the terminal running `npm run dev` |
| Stop the backends | `npm run down` (in `code/frontend`) |

`Ctrl+C` leaves the backends running in Docker, so the next `npm run dev` starts quicker. Run `npm run down` when you are done.

### Options

| Command | What it does |
| --- | --- |
| `npm run dev` | Backends + all frontends |
| `npm run dev -- --no-backend` | Only the frontends, for when the backends are already running |
| `npm run down` | Stops the backends (`docker compose down`) |

### When something goes wrong

- **"The backends did not start. Is Docker Desktop running?"** Docker isn't running, or a service failed its health check. The frontends start anyway, but they show a notice that their service could not be reached. Start Docker Desktop and run `npm run dev` again, or see `docker compose logs <service>` in `code/backend`.
- **A frontend says its port is in use.** A dev server is still running from an earlier start (or from `npm run dev` inside one frontend's folder). Stop it and try again.

The launcher is [dev-all.mjs](dev-all.mjs). It uses only Node, so `code/frontend` needs no `npm install`. To run, test or build a single frontend, see that frontend's README.
