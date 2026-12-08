// Load .env before the route modules are evaluated: they read the *_SERVICE_URL variables at import time
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { authProxy, AUTH_PATHS } from './routes/auth.js';
import { serviceProxies, SERVICE_ROUTES } from './routes/services.js';
import { errorHandler } from './middleware/errorHandling.js';

const PORT = process.env.PORT || 3000;
const NODE_ENV = process.env.NODE_ENV || 'development';
const AUTH_SERVICE_URL = process.env.AUTH_SERVICE_URL || 'http://localhost:4001';

const app = express();

// No express.json(): the gateway doesn't read request bodies, it streams them to the services unchanged,
// so each service validates its own bodies (a malformed JSON body gets that service's own 400)
app.use(cors());

app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'api-gateway-service',
    environment: NODE_ENV,
    upstreams: {
      'auth-service': AUTH_SERVICE_URL,
      ...Object.fromEntries(SERVICE_ROUTES.map(({ name, target }) => [name, target])),
    },
  });
});

app.use(authProxy);
serviceProxies.forEach((proxy) => app.use(proxy));

app.use((_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`API gateway running at http://localhost:${PORT}`);
  console.log(`Environment: ${NODE_ENV}`);
  AUTH_PATHS.forEach((path) => console.log(`→ ${path.padEnd(16)} → ${AUTH_SERVICE_URL}`));
  SERVICE_ROUTES.forEach(({ prefix, target }) => console.log(`→ ${`${prefix}/*`.padEnd(16)} → ${target}`));
});
