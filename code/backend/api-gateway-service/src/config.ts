// Every setting this service reads from its environment, in one place. The defaults are for npm run dev.
import 'dotenv/config';

export const config = {
  port: Number(process.env.PORT) || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',
  authServiceUrl: process.env.AUTH_SERVICE_URL || 'http://localhost:4001',
  controlTowerServiceUrl: process.env.CONTROL_TOWER_SERVICE_URL || 'http://localhost:4000',
  hongKongServiceUrl: process.env.HONG_KONG_SERVICE_URL || 'http://localhost:4002',
  warehouseServiceUrl: process.env.WAREHOUSE_SERVICE_URL || 'http://localhost:4003',
  dhlServiceUrl: process.env.DHL_SERVICE_URL || 'http://localhost:4004',
  printzServiceUrl: process.env.PRINTZ_SERVICE_URL || 'http://localhost:4005',
  webshopServiceUrl: process.env.WEBSHOP_SERVICE_URL || 'http://localhost:4008',
};
