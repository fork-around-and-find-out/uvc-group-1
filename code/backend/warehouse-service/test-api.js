const baseUrl = `http://localhost:${process.env.PORT || 4003}`;

async function request(method, path, body) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: response.status, body: await response.json() };
}

async function main() {
  const health = await request('GET', '/health');
  if (health.status !== 200 || health.body.status !== 'ok' || health.body.service !== 'warehouse-service') {
    throw new Error(`Unexpected health response: ${JSON.stringify(health.body)}`);
  }

  const missing = await request('GET', '/not-found');
  if (missing.status !== 404 || missing.body.error?.code !== 'NOT_FOUND' ||
    missing.body.error?.message !== 'Not found' || typeof missing.body.meta?.messageID !== 'string') {
    throw new Error(`Unexpected not-found response: ${JSON.stringify(missing.body)}`);
  }

  // Order statuses
  // 100001 is one of the seeded orders
  const statuses = (await request('GET', '/statuses')).body.data;
  for (const label of ['Picking', 'Packed', 'Ready for pickup']) {
    const status = statuses.find((item) => item.label === label);
    if (!status) {
      throw new Error(`Status ${label} is missing, did you run the seed?`);
    }

    const changed = await request('POST', '/orders/100001/status', { statusId: status.id });
    if (changed.status !== 200 || changed.body.data.status.label !== label) {
      throw new Error(`Could not set ${label}: ${JSON.stringify(changed.body)}`);
    }
  }

  const unknown = await request('POST', '/orders/100001/status', { statusId: 999 });
  if (unknown.status !== 404) {
    throw new Error(`Unknown status was accepted: ${JSON.stringify(unknown.body)}`);
  }

  // Delays
  const delayed = await request('POST', '/orders/100001/status', { statusId: statuses[0].id, delayDays: 2 });
  if (delayed.status !== 200) {
    throw new Error(`Status change with a delay failed: ${JSON.stringify(delayed.body)}`);
  }

  const negative = await request('POST', '/orders/100001/status', { statusId: statuses[0].id, delayDays: -1 });
  if (negative.status !== 400) {
    throw new Error(`Negative delay was accepted: ${JSON.stringify(negative.body)}`);
  }

  console.log('Warehouse service API checks passed.');
}

main().catch((error) => {
  console.error('API test failed:', error);
  process.exitCode = 1;
});