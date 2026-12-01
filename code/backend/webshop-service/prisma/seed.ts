import 'dotenv/config';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';

const adapter = new PrismaBetterSqlite3({
  url: process.env.DATABASE_URL || 'file:./data/database.sqlite',
});
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('Starting database seed...');

  await prisma.customer.deleteMany();

  await prisma.customer.createMany({
    data: [
      { id: 0, username: 'Lukas', passwordHash: '$2a$12$vr8loI2d9oKF8nfLnrIgE.aViqf6KciqFyV.wA2wjqTu0Mwn/4A1e', email: 'studentlukas@hz.nl', phone: '+310613371337', type: 'B2B' },
      { id: 1, username: 'Tyrone', passwordHash: '$2a$12$vr8loI2d9oKF8nfLnrIgE.aViqf6KciqFyV.wA2wjqTu0Mwn/4A1e', email: 'studenttyrone@hz.nl', phone: '+310613371337', type: 'B2C' },
      { id: 2, username: 'Andrei', passwordHash: '$2a$12$vr8loI2d9oKF8nfLnrIgE.aViqf6KciqFyV.wA2wjqTu0Mwn/4A1e', email: 'studentandrei@hz.nl', phone: '+310613371337', type: 'B2C' },
      { id: 3, username: 'Darina', passwordHash: '$2a$12$vr8loI2d9oKF8nfLnrIgE.aViqf6KciqFyV.wA2wjqTu0Mwn/4A1e', email: 'studentdarina@hz.nl', phone: '+310613371337', type: 'B2C' },
      { id: 4, username: 'Ula', passwordHash: '$2a$12$vr8loI2d9oKF8nfLnrIgE.aViqf6KciqFyV.wA2wjqTu0Mwn/4A1e', email: 'studentula@hz.nl', phone: '+310613371337', type: 'B2C' },
    ],
  });

  console.log('Database seeded successfully.');
  console.log('Created 5 customers.');
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });