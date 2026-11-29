import { initializeDatabase } from './db.js';
import { seedDatabase } from './seed.js';

initializeDatabase();
const result = seedDatabase();
console.log(result.message);
