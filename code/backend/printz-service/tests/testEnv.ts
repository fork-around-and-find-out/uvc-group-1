import path from 'node:path';

// A separate database file, so the tests never touch data/database.sqlite
export const TEST_DATABASE_URL = `file:${path.resolve('data/test.sqlite').replace(/\\/g, '/')}`;

// fetch is mocked in the tests, so these never have to exist
export const CONTROL_TOWER_SERVICE_URL = 'http://control-tower.test';
export const DHL_SERVICE_URL = 'http://dhl.test';
export const WEBSHOP_SERVICE_URL = 'http://webshop.test';
