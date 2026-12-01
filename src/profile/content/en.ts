// Este contenido se repite como respaldo en el frontend
// (portfolio/content/<lang>/hero.json y los JSON de perfil y stack).
// Al editarlo hay que actualizar los dos.
import type { ProfileContent } from '../profile.types.js';

export const en: ProfileContent = {
  whoami: {
    headline: ['Bayrol Muñoz', 'Backend.'],
    data: {
      name: 'Bayrol Muñoz',
      role: 'Backend developer',
      city: 'Medellín, CO',
      startsWith: 'the data',
      experience: 'Home Power, since Jul 2026',
    },
  },
  stack: {
    headline: ['NestJS + TS', 'PostgreSQL.'],
    data: {
      languages: ['TypeScript', 'SQL'],
      frameworks: ['NestJS', 'Express', 'React'],
      data: ['PostgreSQL', 'TypeORM', 'Prisma', 'Drizzle'],
      testing: ['Vitest', 'Playwright'],
    },
  },
  availability: {
    headline: ['Medellín', 'Hybrid.'],
    data: {
      available: true,
      modes: ['on-site', 'hybrid'],
      city: 'Medellín',
      contact: '/contact',
    },
  },
  drops: {
    headline: ['Nexus Soft', '+2 drops.'],
    data: {
      items: [
        {
          title: 'Nexus Soft',
          key: 'multi-tenant with RLS',
          metric: '66 specs delivered',
        },
        { title: 'andERP', key: 'expenses and fees' },
        {
          title: 'Portafolio + API',
          key: 'this site',
          metric: '100 on accessibility',
        },
      ],
    },
  },
};
