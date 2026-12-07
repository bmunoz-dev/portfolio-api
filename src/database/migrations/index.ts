import { CreateContactMessages1795828113046 } from './1795828113046-CreateContactMessages.js';
import { CreateActivitySnapshots1795828304184 } from './1795828304184-CreateActivitySnapshots.js';
import { CreateProjectSnapshots1796688000000 } from './1796688000000-CreateProjectSnapshots.js';

// New migrations must be registered here by hand: DatabaseModule and
// data-source.ts both read this array.
export const migrations = [
  CreateContactMessages1795828113046,
  CreateActivitySnapshots1795828304184,
  CreateProjectSnapshots1796688000000,
];
