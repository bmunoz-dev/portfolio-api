// Este contenido se repite como respaldo en el frontend
// (portfolio/content/<lang>/hero.json y los JSON de perfil y stack).
// Al editarlo hay que actualizar los dos.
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
