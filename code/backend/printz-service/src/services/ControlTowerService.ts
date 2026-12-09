// The Control Tower keeps the status history of every GIFTS-4-U order (POST /status-changes).
// Each change has an author: the organization that made it, so the Control Tower knows who sent it.
const CONTROL_TOWER_SERVICE_URL = process.env.CONTROL_TOWER_SERVICE_URL || 'http://localhost:4000';
// A slow Control Tower shouldn't hold up PRINTZ
const TIMEOUT_MS = 2000;
// PRINTZ's name in the Control Tower's organizations: ['Hong Kong', 'Warehouse', 'Webshop', 'DHL', 'PRINTZ']
export const AUTHOR_NAME = 'PRINTZ';

// The Control Tower reseeds its organizations, so their ids can change: PRINTZ's id is looked up by name
let authorId: number | undefined;

async function request(path: string, init: RequestInit = {}) {
  const res = await fetch(`${CONTROL_TOWER_SERVICE_URL}${path}`, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`${init.method ?? 'GET'} ${path} returned ${res.status}`);
  return res.json() as Promise<{ data?: unknown }>;
}

async function getAuthorId(): Promise<number> {
  if (authorId !== undefined) return authorId;
  const body = await request('/organizations');
  const organizations = Array.isArray(body.data) ? body.data as { id: number; name: string }[] : [];
  const printz = organizations.find((organization) => organization.name === AUTHOR_NAME);
  if (!printz) throw new Error(`no organization named ${AUTHOR_NAME}`);
  authorId = printz.id;
  return authorId;
}

export class ControlTowerService {
  // Tells the Control Tower that PRINTZ changed the status of a GFU order.
  // Returns false when it fails, so PRINTZ keeps working without the Control Tower.
  async reportStatusChange(gfuOrderId: number, lastStatus: string, newStatus: string): Promise<boolean> {
    try {
      const author = await getAuthorId();
      await request('/status-changes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId: gfuOrderId, author, lastStatus, newStatus }),
      });
      return true;
    } catch (err) {
      // The id may be out of date after a Control Tower reseed, so look it up again next time
      authorId = undefined;
      const reason = err instanceof Error ? (err.cause as { code?: string } | undefined)?.code ?? err.message : err;
      console.warn(`Could not send status change of GFU order ${gfuOrderId} to the Control Tower at ${CONTROL_TOWER_SERVICE_URL} (${reason})`);
      return false;
    }
  }
}

export const controlTowerService = new ControlTowerService();
