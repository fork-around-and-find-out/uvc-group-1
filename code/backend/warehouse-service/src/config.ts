// Every setting this service reads from its environment, in one place. The defaults are for npm run dev.
import 'dotenv/config';

export const config = {
  port: Number(process.env.PORT) || 4003,
  nodeEnv: process.env.NODE_ENV || 'development',
  databaseUrl: process.env.DATABASE_URL || 'file:./data/database.sqlite',
  controlTowerServiceUrl: process.env.CONTROL_TOWER_SERVICE_URL || 'http://localhost:4000',
  // Through the gateway
  dhlServiceUrl: process.env.DHL_SERVICE_URL || 'http://localhost:3000/dhl',
};
