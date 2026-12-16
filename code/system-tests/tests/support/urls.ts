// Where the deployed application is (docker-compose.system-test.yml): the gateway, and the six portals that call it
export const GATEWAY_URL = 'http://localhost:3100';

export const PORTALS = {
	controlTower: 'http://localhost:5273',
	webshop: 'http://localhost:5274',
	warehouse: 'http://localhost:5275',
	dhl: 'http://localhost:5276',
	printz: 'http://localhost:5277',
	hongKong: 'http://localhost:5278'
} as const;
