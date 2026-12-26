import { TEST_DATABASE_URL, HONG_KONG_SERVICE_URL, WAREHOUSE_SERVICE_URL } from './testEnv.js';

// Runs in every test worker before the test file, so before the service and Prisma read these
process.env.DATABASE_URL = TEST_DATABASE_URL;
process.env.HONG_KONG_SERVICE_URL = HONG_KONG_SERVICE_URL;
process.env.WAREHOUSE_SERVICE_URL = WAREHOUSE_SERVICE_URL;
