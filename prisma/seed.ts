import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

async function main() {
  const user = await prisma.user.upsert({
    where: { email: 'demo@pagewright.dev' },
    update: {
      hashedPassword: await hashPassword('demo1234'),
    },
create: {
      name: 'Demo User',
      email: 'demo@pagewright.dev',
      hashedPassword: await hashPassword('demo1234'),
    },
  });

  const site = await prisma.site.upsert({
    where: { id: 'demo-site' },
    update: {},
    create: {
      id: 'demo-site',
      slug: 'demo-site',
      name: 'My First Site',
      description: 'A demo site created by the seed script',
      userId: user.id,
      settings: {
        globalColors: {
          background: '#FFFFFF',
          text: '#111827',
          primary: '#3B82F6',
          secondary: '#8B5CF6',
          accent: '#F59E0B',
        },
        globalTypography: {
          headingFont: 'Inter, sans-serif',
          bodyFont: 'Inter, sans-serif',
        },
      },
    },
  });

  const homePage = await prisma.page.upsert({
    where: { id: 'demo-home' },
    update: {},
    create: {
      id: 'demo-home',
      siteId: site.id,
      title: 'Home',
      slug: 'home',
      isHome: true,
      seo: {
        title: 'My First Site - Home',
        description: 'Welcome to my first Pagewright site',
      },
    },
  });

  const aboutPage = await prisma.page.upsert({
    where: { id: 'demo-about' },
    update: {},
    create: {
      id: 'demo-about',
      siteId: site.id,
      title: 'About',
      slug: 'about',
      seo: {
        title: 'About Us',
        description: 'Learn more about us',
      },
    },
  });

  const heroSection = await prisma.section.upsert({
    where: { id: 'demo-hero-section' },
    update: {},
    create: {
      id: 'demo-hero-section',
      pageId: homePage.id,
      sectionType: 'hero',
      sortOrder: 0,
      settings: {
        fullHeight: true,
        backgroundColor: '#1E3A5F',
        textColor: '#FFFFFF',
      },
    },
  });

  const column = await prisma.column.upsert({
    where: { id: 'demo-hero-column' },
    update: {},
    create: {
      id: 'demo-hero-column',
      sectionId: heroSection.id,
      gridRow: 1,
      gridCol: 1,
      span: 12,
      sortOrder: 0,
    },
  });

  await prisma.block.upsert({
    where: { id: 'demo-hero-heading' },
    update: {},
    create: {
      id: 'demo-hero-heading',
      columnId: column.id,
      blockType: 'headingBlock',
      sortOrder: 0,
      props: {
        text: 'Welcome to Pagewright',
        level: 1,
      },
      styles: { textAlign: 'center' },
    },
  });

  await prisma.block.upsert({
    where: { id: 'demo-hero-subtext' },
    update: {},
    create: {
      id: 'demo-hero-subtext',
      columnId: column.id,
      blockType: 'textBlock',
      sortOrder: 1,
      props: {
        content: '<p>Build beautiful websites visually, then publish them instantly.</p>',
      },
      styles: { textAlign: 'center' },
    },
  });

  await prisma.block.upsert({
    where: { id: 'demo-hero-button' },
    update: {},
    create: {
      id: 'demo-hero-button',
      columnId: column.id,
      blockType: 'buttonBlock',
      sortOrder: 2,
      props: {
        text: 'Get Started',
        url: '/about',
        variant: 'primary',
        size: 'lg',
      },
    },
  });

  console.log('Seed completed successfully');
  console.log({
    userId: user.id,
    siteId: site.id,
    pages: [homePage.id, aboutPage.id],
  });
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });