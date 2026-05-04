require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { query, testConnection } = require('./pool');

const MIGRATIONS_DIR = path.join(__dirname, 'migrations');

async function runMigrations() {
  console.log('🚀 Starting NEXUS database migrations...');

  try {
    await testConnection();
    console.log('✅ Database connected');
  } catch (err) {
    console.error('❌ Database connection failed:', err.message);
    process.exit(1);
  }

  // Create migrations tracking table
  await query(`
    CREATE TABLE IF NOT EXISTS _migrations (
      id SERIAL PRIMARY KEY,
      filename VARCHAR(255) UNIQUE NOT NULL,
      executed_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  const files = fs.readdirSync(MIGRATIONS_DIR)
    .filter(f => f.endsWith('.sql'))
    .sort();

  for (const file of files) {
    const { rows } = await query('SELECT id FROM _migrations WHERE filename = $1', [file]);

    if (rows.length > 0) {
      console.log(`⏭  Skipping ${file} (already executed)`);
      continue;
    }

    console.log(`▶  Running migration: ${file}`);
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');

    try {
      await query(sql);
      await query('INSERT INTO _migrations (filename) VALUES ($1)', [file]);
      console.log(`✅ Completed: ${file}`);
    } catch (err) {
      console.error(`❌ Failed: ${file}`, err.message);
      throw err;
    }
  }

  console.log('✅ All migrations completed successfully');
}

runMigrations()
  .then(() => process.exit(0))
  .catch(err => {
    console.error('Migration failed:', err);
    process.exit(1);
  });
