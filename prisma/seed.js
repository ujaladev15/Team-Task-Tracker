const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // Create organization
  const org = await prisma.organization.upsert({
    where: { name: 'Acme Corp' },
    update: {},
    create: { name: 'Acme Corp' },
  });

  // Create users
  const passwordHash = await bcrypt.hash('Password123!', 12);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@acme.com' },
    update: {},
    create: {
      email: 'admin@acme.com',
      password: passwordHash,
      name: 'Alice Admin',
      role: 'ADMIN',
      organizationId: org.id,
    },
  });

  const manager = await prisma.user.upsert({
    where: { email: 'manager@acme.com' },
    update: {},
    create: {
      email: 'manager@acme.com',
      password: passwordHash,
      name: 'Bob Manager',
      role: 'MANAGER',
      organizationId: org.id,
    },
  });

  const member = await prisma.user.upsert({
    where: { email: 'member@acme.com' },
    update: {},
    create: {
      email: 'member@acme.com',
      password: passwordHash,
      name: 'Carol Member',
      role: 'MEMBER',
      organizationId: org.id,
    },
  });

  // Create project
  const project = await prisma.project.upsert({
    where: { name_organizationId: { name: 'Alpha Project', organizationId: org.id } },
    update: {},
    create: {
      name: 'Alpha Project',
      description: 'Our first project',
      organizationId: org.id,
    },
  });

  // Create sample tasks
  await prisma.task.createMany({
    skipDuplicates: true,
    data: [
      {
        title: 'Set up CI/CD pipeline',
        description: 'Configure GitHub Actions for automated testing and deployment',
        priority: 'HIGH',
        status: 'IN_PROGRESS',
        assigneeId: member.id,
        creatorId: manager.id,
        projectId: project.id,
        dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
      {
        title: 'Write API documentation',
        description: 'Document all REST endpoints with Swagger',
        priority: 'MEDIUM',
        status: 'TODO',
        assigneeId: member.id,
        creatorId: admin.id,
        projectId: project.id,
        dueDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
      },
      {
        title: 'Database performance review',
        description: 'Audit slow queries and add missing indexes',
        priority: 'HIGH',
        status: 'TODO',
        assigneeId: manager.id,
        creatorId: admin.id,
        projectId: project.id,
        dueDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
      },
    ],
  });

  console.log('✅ Seed complete');
  console.log('\n📋 Test credentials:');
  console.log('  ADMIN:   admin@acme.com   / Password123!');
  console.log('  MANAGER: manager@acme.com / Password123!');
  console.log('  MEMBER:  member@acme.com  / Password123!');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
