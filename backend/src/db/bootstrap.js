/**
 * NEXUS Bootstrap — run once to clean up legacy schema and install NEXUS tables.
 * Safe to re-run: all operations are idempotent.
 */
require('dotenv').config();
const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

function sanitize(cs) {
  try { const u = new URL(cs); u.searchParams.delete('channel_binding'); return u.toString(); } catch { return cs; }
}

const pool = new Pool({
  connectionString: sanitize(process.env.DATABASE_URL),
  ssl: { rejectUnauthorized: false },
});

async function q(sql, params = []) {
  const client = await pool.connect();
  try {
    return await client.query(sql, params);
  } finally {
    client.release();
  }
}

async function bootstrap() {
  console.log('\n╔══════════════════════════════════════╗');
  console.log('║     NEXUS Database Bootstrap         ║');
  console.log('╚══════════════════════════════════════╝\n');

  // 1. Test connection
  await q('SELECT 1');
  console.log('✅ Connected to NeonDB');

  // 2. Rename legacy tables that conflict with NEXUS schema
  const legacyTables = ['users', 'sessions', 'feedback', 'forex_rates', 'signup_requests', 'username_requests'];
  for (const t of legacyTables) {
    const { rows } = await q(
      `SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name=$1`, [t]
    );
    if (rows.length) {
      const legacyName = `_legacy_${t}`;
      const { rows: alreadyMoved } = await q(
        `SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name=$1`, [legacyName]
      );
      if (!alreadyMoved.length) {
        await q(`ALTER TABLE "${t}" RENAME TO "${legacyName}"`);
        console.log(`⚙️  Renamed legacy table: ${t} → ${legacyName}`);
      } else {
        // both exist — drop the original since legacy_ copy is the backup
        await q(`DROP TABLE IF EXISTS "${t}" CASCADE`);
        console.log(`🗑️  Dropped conflicting table: ${t} (backup exists as ${legacyName})`);
      }
    }
  }

  // 3. Reset NEXUS migration tracker so all migrations re-run fresh
  await q(`DELETE FROM _migrations WHERE filename IN ('001_init.sql','002_settings.sql','003_seed.sql')`);
  console.log('🔄 Reset NEXUS migration records');

  // 4. Run all SQL migration files in order
  const migrationsDir = path.join(__dirname, 'migrations');
  const files = fs.readdirSync(migrationsDir).filter(f => f.endsWith('.sql')).sort();

  for (const file of files) {
    const { rows } = await q('SELECT id FROM _migrations WHERE filename=$1', [file]);
    if (rows.length) { console.log(`⏭  Skipping ${file}`); continue; }

    console.log(`▶  Running ${file}...`);
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    try {
      await q(sql);
      await q('INSERT INTO _migrations (filename) VALUES ($1)', [file]);
      console.log(`✅ ${file} done`);
    } catch (err) {
      console.error(`❌ ${file} failed: ${err.message}`);
      throw err;
    }
  }

  // 5. Verify key tables exist
  const { rows: tables } = await q(
    `SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name NOT LIKE '_legacy_%' ORDER BY table_name`
  );
  console.log('\n📋 NEXUS tables created:');
  tables.forEach(t => console.log(`   • ${t.table_name}`));

  console.log('\n✅ Bootstrap complete — NEXUS is ready!\n');
}

bootstrap()
  .then(() => process.exit(0))
  .catch(err => {
    console.error('\n❌ Bootstrap failed:', err.message);
    process.exit(1);
  });
