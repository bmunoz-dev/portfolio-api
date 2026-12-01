// This content is duplicated as a fallback in the frontend
// (portfolio/content/<lang>/hero.json and its profile and stack JSON).
// When editing it, update both.
import type { ProfileContent } from '../profile.types.js';

export const es: ProfileContent = {
  whoami: {
    headline: ['Bayrol Muñoz', 'Backend.'],
    data: {
      name: 'Bayrol Muñoz',
      role: 'Desarrollador backend',
      city: 'Medellín, CO',
      startsWith: 'los datos',
      experience: 'Home Power, desde jul 2026',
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
    headline: ['Medellín', 'Híbrido.'],
    data: {
      available: true,
      modes: ['presencial', 'híbrido'],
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
          key: 'multiempresa con RLS',
          metric: '66 specs entregadas',
        },
        { title: 'andERP', key: 'egresos y honorarios' },
        {
          title: 'Portafolio + API',
          key: 'este sitio',
          metric: '100 en accesibilidad',
        },
      ],
    },
  },
};
