# Hong Kong service

Express + Prisma/SQLite foundation for the Hong Kong API data model. It includes
database models for request metadata, languages, orders, order statuses, and
stock, plus validation schemas and sample seed data.

## Local development

```bash
cp .env.example .env
npm install
npm run prisma:migrate
npm run prisma:seed
npm run dev
```

The service listens on port `4002` by default and currently exposes `GET /health`.
Unknown paths return a JSON 404 response. Create feature routes in `src/routes/`
and register them in `src/server.ts`.

Run `npm run build` for a production build. With the service running, `npm run test:api`
checks its health and not-found responses.
