/**
 * Elimina tutti i post e commenti dal database.
 * Lascia gli utenti (incluso hvh) e il resto.
 */
import pg from 'pg';

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
});

try {
  await pool.query('BEGIN');

  const deleted = await pool.query(
    'DELETE FROM nebula.posts RETURNING id, user_id, content'
  );
  await pool.query('COMMIT');

  console.log('Post eliminati:', deleted.rowCount);
  console.table(deleted.rows);

  const counts = await pool.query(`
    SELECT
      (SELECT COUNT(*)::int FROM nebula.users) AS users,
      (SELECT COUNT(*)::int FROM nebula.posts) AS posts,
      (SELECT COUNT(*)::int FROM nebula.comments) AS comments,
      (SELECT COUNT(*)::int FROM nebula.likes) AS likes,
      (SELECT COUNT(*)::int FROM nebula.follows) AS follows,
      (SELECT COUNT(*)::int FROM neon_auth."user") AS auth_users
  `);
  console.table(counts.rows);

  console.log('Fatto: rimossi tutti i post e commenti.');
} catch (error) {
  await pool.query('ROLLBACK');
  console.error('Errore:', error);
  process.exit(1);
} finally {
  await pool.end();
}