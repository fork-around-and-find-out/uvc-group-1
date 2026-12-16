import express from 'express';
import cors from 'cors';
import { authProxy, AUTH_PATHS } from './routes/auth.js';
import { serviceProxies, SERVICE_ROUTES } from './routes/services.js';
import { errorHandler } from './middleware/errorHandling.js';
import { config } from './config.js';

const app = express();

// No express.json(): the gateway doesn't read request bodies, it streams them to the services unchanged,
// so each service validates its own bodies (a malformed JSON body gets that service's own 400)
app.use(cors());

app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'api-gateway-service',
    environment: config.nodeEnv,
    upstreams: {
      'auth-service': config.authServiceUrl,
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

app.listen(config.port, () => {
  console.log(`API gateway running at http://localhost:${config.port}`);
  console.log(`Environment: ${config.nodeEnv}`);
  AUTH_PATHS.forEach((path) => console.log(`→ ${path.padEnd(16)} → ${config.authServiceUrl}`));
  SERVICE_ROUTES.forEach(({ prefix, target }) => console.log(`→ ${`${prefix}/*`.padEnd(16)} → ${target}`));
});
