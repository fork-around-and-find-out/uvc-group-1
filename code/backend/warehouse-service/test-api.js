const baseUrl = `http://localhost:${process.env.PORT || 4003}`;

async function main() {
  const healthResponse = await fetch(`${baseUrl}/health`);
  const health = await healthResponse.json();
  if (!healthResponse.ok || health.status !== 'ok' || health.service !== 'warehouse-service') {
    throw new Error(`Unexpected health response: ${JSON.stringify(health)}`);
  }

  const missingResponse = await fetch(`${baseUrl}/not-found`);
  const missing = await missingResponse.json();
  if (missingResponse.status !== 404 || missing.error?.code !== 'NOT_FOUND' || 
    missing.error?.message !== 'Not found' || typeof missing.meta?.messageID !== 'string') {
    throw new Error(`Unexpected not-found response: ${JSON.stringify(missing)}`);
  }
  console.log('Warehouse service API checks passed.');
}

main().catch((error) => {
  console.error('API test failed:', error);
  process.exitCode = 1;
});
