import { createProxyMiddleware } from 'http-proxy-middleware';
import type { ServerResponse } from 'http';
import { config } from '../config.js';

// Each domain service is reached under its own prefix, because several of them have the same
// routes (/orders, /statuses, /stock). The gateway strips the prefix before forwarding:
// GET /dhl/orders?limit=5 → dhl-service GET /orders?limit=5
export interface ServiceRoute {
  name: string;
  prefix: string;
  target: string;
}

export const SERVICE_ROUTES: ServiceRoute[] = [
  { name: 'control-tower-service', prefix: '/control-tower', target: config.controlTowerServiceUrl },
  { name: 'hong-kong-service', prefix: '/hong-kong', target: config.hongKongServiceUrl },
  { name: 'warehouse-service', prefix: '/warehouse', target: config.warehouseServiceUrl },
  { name: 'dhl-service', prefix: '/dhl', target: config.dhlServiceUrl },
  { name: 'printz-service', prefix: '/printz', target: config.printzServiceUrl },
  { name: 'webshop-service', prefix: '/webshop', target: config.webshopServiceUrl },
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
