import { prisma } from '../src/lib/prisma.js';

// The organizations of the seed; other services identify themselves by these names
export const ORGANIZATION_NAMES = ['Hong Kong', 'Warehouse', 'Webshop', 'DHL', 'PRINTZ'] as const;
export type OrganizationName = (typeof ORGANIZATION_NAMES)[number];

// Empties every table, children before parents so no foreign key is in the way
export async function resetDatabase() {
  await prisma.statusChange.deleteMany();
  await prisma.task.deleteMany();
  await prisma.delay.deleteMany();
  await prisma.order.deleteMany();
  await prisma.organization.deleteMany();
  await prisma.controlTowerStaff.deleteMany();
  await prisma.purchaseOrderStatusChange.deleteMany();
  await prisma.purchaseOrderException.deleteMany();
  await prisma.purchaseOrder.deleteMany();
  await prisma.stockTask.deleteMany();
}

// The seeded organizations, by name
export async function createOrganizations() {
  const organizations = {} as Record<OrganizationName, { id: number; name: string }>;
  for (const name of ORGANIZATION_NAMES) {
    organizations[name] = await prisma.organization.create({ data: { name } });
  }
  return organizations;
}

// An order that is expected on 20 December 2026, 11:00 Dutch time, unless it says otherwise
export async function createOrder(
  currentOwner: number,
  data: { id?: number; customer?: number; status?: string; estimatedDeliveryTime?: Date } = {},
) {
  return prisma.order.create({
    data: {
      customer: 1,
      status: 'CREATED',
      estimatedDeliveryTime: new Date('2026-12-20T10:00:00Z'),
      ...data,
      currentOwner,
    },
  });
}

export const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
