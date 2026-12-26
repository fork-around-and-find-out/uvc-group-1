import { TEST_DATABASE_URL, CONTROL_TOWER_SERVICE_URL, PRINTZ_SERVICE_URL } from './testEnv.js';

// Runs in every test worker before the test file, so before the service and Prisma read these
process.env.DATABASE_URL = TEST_DATABASE_URL;
process.env.CONTROL_TOWER_SERVICE_URL = CONTROL_TOWER_SERVICE_URL;
process.env.PRINTZ_SERVICE_URL = PRINTZ_SERVICE_URL;
