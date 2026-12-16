// Every setting this service reads from its environment, in one place. The defaults are for npm run dev.
import 'dotenv/config';

export const config = {
  port: Number(process.env.PORT) || 4008,
  nodeEnv: process.env.NODE_ENV || 'development',
  databaseUrl: process.env.DATABASE_URL || 'file:./data/database.sqlite',
  // Optional: without it the staff routes answer 503
  jwtSecret: process.env.JWT_SECRET,
  controlTowerServiceUrl: process.env.CONTROL_TOWER_SERVICE_URL || 'http://localhost:4000',
  warehouseServiceUrl: process.env.WAREHOUSE_SERVICE_URL || 'http://localhost:4003',
  dhlServiceUrl: process.env.DHL_SERVICE_URL || 'http://localhost:4004',
  printzServiceUrl: process.env.PRINTZ_SERVICE_URL || 'http://localhost:4005',
  staffEmail: process.env.STAFF_EMAIL || 'hello@gifts-4-u.com',
  // Extra days for restocking from Hong Kong, set by hand
  supplierDelayDays: Math.max(0, Number(process.env.SUPPLIER_DELAY_DAYS) || 0),
};
