import { createProxyMiddleware } from 'http-proxy-middleware';
import type { ServerResponse } from 'http';

// Each domain service is reached under its own prefix, because several of them have the same
// routes (/orders, /statuses, /stock). The gateway strips the prefix before forwarding:
// GET /dhl/orders?limit=5 → dhl-service GET /orders?limit=5
export interface ServiceRoute {
  name: string;
  prefix: string;
  target: string;
}

export const SERVICE_ROUTES: ServiceRoute[] = [
  { name: 'control-tower-service', prefix: '/control-tower', target: process.env.CONTROL_TOWER_SERVICE_URL || 'http://localhost:4000' },
  { name: 'hong-kong-service', prefix: '/hong-kong', target: process.env.HONG_KONG_SERVICE_URL || 'http://localhost:4002' },
  { name: 'warehouse-service', prefix: '/warehouse', target: process.env.WAREHOUSE_SERVICE_URL || 'http://localhost:4003' },
  { name: 'dhl-service', prefix: '/dhl', target: process.env.DHL_SERVICE_URL || 'http://localhost:4004' },
  { name: 'printz-service', prefix: '/printz', target: process.env.PRINTZ_SERVICE_URL || 'http://localhost:4005' },
  { name: 'webshop-service', prefix: '/webshop', target: process.env.WEBSHOP_SERVICE_URL || 'http://localhost:4008' },
];

// '/dhl' and '/dhl/orders' belong to the DHL service, '/dhlx' does not
const matchesPrefix = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

// '/dhl/orders?limit=5' → '/orders?limit=5', '/dhl' → '/', '/dhl?x=1' → '/?x=1'
const stripPrefix = (path: string, prefix: string) => {
  const rest = path.slice(prefix.length);
  return rest.startsWith('/') ? rest : `/${rest}`;
};

const createServiceProxy = ({ name, prefix, target }: ServiceRoute) =>
  createProxyMiddleware({
    target,
    changeOrigin: true,
    // Sends X-Forwarded-Host/-Proto, so a service's meta.originalRequestURI shows the gateway's address
    xfwd: true,
    pathFilter: (path) => matchesPrefix(path, prefix),
    pathRewrite: (path) => stripPrefix(path, prefix),
    on: {
      // ...and X-Forwarded-Prefix gives back the part of the path the gateway stripped
      proxyReq: (proxyReq) => {
        proxyReq.setHeader('X-Forwarded-Prefix', prefix);
      },
      error: (_err, _req, res) => {
        const response = res as ServerResponse;
        response.writeHead(502, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify({ error: `${name} is unavailable` }));
      },
    },
  });

export const serviceProxies = SERVICE_ROUTES.map(createServiceProxy);
