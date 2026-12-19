// Every setting this service reads from its environment, in one place. The defaults are for npm run dev.
import 'dotenv/config';

export const config = {
  port: Number(process.env.PORT) || 4000,
  nodeEnv: process.env.NODE_ENV || 'development',
  databaseUrl: process.env.DATABASE_URL || 'file:./data/database.sqlite',
  hongKongServiceUrl: process.env.HONG_KONG_SERVICE_URL || 'http://localhost:4002',
  warehouseServiceUrl: process.env.WAREHOUSE_SERVICE_URL || 'http://localhost:4003',
};
