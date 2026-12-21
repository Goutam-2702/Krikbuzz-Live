import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient, Role, MatchStatus } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Running Krikbuzz Live database seed...');

  // 1. Seed idempotent demo match (never overwrites existing data)
  const demoMatch = await prisma.match.upsert({
    where: { id: 'demo' },
    update: {},
    create: {
      id: 'demo',
      title: 'Mumbai Mavericks vs Bengaluru Strikers (Demo)',
      team1: 'Mumbai Mavericks',
      team2: 'Bengaluru Strikers',
      status: MatchStatus.UPCOMING,
      currentInnings: 1,
    },
  });

  console.log(`Demo match ready: ${demoMatch.id} (${demoMatch.title})`);

  // 2. Seed administrator only when valid environment variables are provided
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD?.trim();

  if (adminEmail && adminPassword) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(adminEmail)) {
      console.warn('Skipping admin bootstrap: ADMIN_EMAIL is not a valid email address.');
    } else if (adminPassword.length < 8) {
      console.warn('Skipping admin bootstrap: ADMIN_PASSWORD must be at least 8 characters.');
    } else {
      const existingAdmin = await prisma.user.findUnique({
        where: { email: adminEmail },
      });

      if (existingAdmin) {
        console.log(`Admin account already exists for ${adminEmail}; skipping overwrite.`);
      } else {
        const passwordHash = await bcrypt.hash(adminPassword, 12);
        const admin = await prisma.user.create({
          data: {
            name: 'Krikbuzz Admin',
            email: adminEmail,
            passwordHash,
            role: Role.ADMIN,
          },
        });
        console.log(`Admin account bootstrapped: ${admin.email}`);
      }
    }
  } else {
    console.log('No ADMIN_EMAIL / ADMIN_PASSWORD configured; skipping admin bootstrap.');
  }

  console.log('Seed completed.');
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
