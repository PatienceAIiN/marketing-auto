const { Pool } = require('pg');

let pool;

function sanitizeConnectionString(cs) {
  // Remove unsupported pg params that NeonDB sometimes appends
  try {
    const url = new URL(cs);
    url.searchParams.delete('channel_binding');
    return url.toString();
  } catch {
    return cs;
  }
}

function getPool() {
  if (!pool) {
    const raw = process.env.DATABASE_URL;
    if (!raw) throw new Error('DATABASE_URL environment variable is not set');

    const connectionString = sanitizeConnectionString(raw);

    pool = new Pool({
      connectionString,
      ssl: { rejectUnauthorized: false },
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 15000,
    });

    pool.on('error', (err) => {
      console.error('[DB] Idle client error:', err.message);
    });
  }
  return pool;
}

async function query(text, params) {
  const start = Date.now();
  try {
    const res = await getPool().query(text, params);
    if (process.env.LOG_QUERIES === 'true') {
      console.log('[DB]', text.substring(0, 80).replace(/\s+/g, ' '), `(${Date.now() - start}ms)`);
    }
    return res;
  } catch (err) {
    console.error('[DB] Query error:', err.message, '\nSQL:', text.substring(0, 200));
    throw err;
  }
}

async function getClient() {
  return getPool().connect();
}

async function testConnection() {
  const result = await query('SELECT 1 as connected');
  return result.rows[0].connected === 1;
}

module.exports = { query, getClient, testConnection, getPool };
