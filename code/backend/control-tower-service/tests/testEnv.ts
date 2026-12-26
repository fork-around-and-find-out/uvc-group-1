import path from 'node:path';

// A separate database file, so the tests never touch data/database.sqlite
export const TEST_DATABASE_URL = `file:${path.resolve('data/test.sqlite').replace(/\\/g, '/')}`;

// fetch is mocked in the tests, so these never have to exist
export const HONG_KONG_SERVICE_URL = 'http://hong-kong.test';
export const WAREHOUSE_SERVICE_URL = 'http://warehouse.test';
