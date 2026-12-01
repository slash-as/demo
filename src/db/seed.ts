import type { Database } from 'sql.js';

/**
 * Seed vuoto per il legacy SQLite demo.
 * Gli stub accounts e i demo data sono stati rimossi dal database principale.
 */

// Funzione vuota: non inserisce più dati demo
export function seedDatabase(_db: Database): void {
  console.log('Seed vuoto: i demo data non vengono più inseriti.');
  // Non fare nulla
}