import { createProxyMiddleware } from 'http-proxy-middleware';
import type { ServerResponse } from 'http';

const target = process.env.AUTH_SERVICE_URL || 'http://localhost:4001';

export const AUTH_PATHS = ['/auth'];

export const authProxy = createProxyMiddleware({
  target,
  changeOrigin: true,
  pathFilter: (path) => AUTH_PATHS.some((prefix) => path.startsWith(prefix)),
  on: {
    error: (_err, _req, res) => {
      const response = res as ServerResponse;
      response.writeHead(502, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ error: 'auth-service is unavailable' }));
    },
  },
});
