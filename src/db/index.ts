import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

const TRANSIENT_IDLE_ERROR_CODES = new Set([
  'ECONNRESET',
  'EPIPE',
  'ETIMEDOUT',
  '57P01', // admin_shutdown
  '57P02', // crash_shutdown
  '57P03', // cannot_connect_now
  '08003', // connection_does_not_exist
  '08006', // connection_failure
]);

function isExpectedIdleTermination(err: NodeJS.ErrnoException & { code?: string }): boolean {
  const message = (err?.message || '').toLowerCase();
  if (
    message.includes('connection terminated unexpectedly') ||
    message.includes('connection terminated') ||
    message.includes('terminating connection due to administrator command') ||
    message.includes('client has encountered a connection error')
  ) {
    return true;
  }
  return Boolean(err?.code && TRANSIENT_IDLE_ERROR_CODES.has(err.code));
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env.SQL_HOST,
      user: process.env.SQL_USER,
      password: process.env.SQL_PASSWORD,
      database: process.env.SQL_DB_NAME,
      max: 10,
      idleTimeoutMillis: 5000,
      connectionTimeoutMillis: 15000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10000,
      allowExitOnIdle: true,
    });

    // pg.Pool automatically evicts terminated idle clients and creates a fresh
    // connection on the next query. Handle idle disconnects cleanly (e.g. Cloud SQL
    // scale-to-zero) without crashing or dumping raw socket internals to stderr.
    global._postgresPool.on('error', (err: NodeJS.ErrnoException & { code?: string }) => {
      if (isExpectedIdleTermination(err)) {
        console.log(
          `[SQL Pool] Idle client disconnected (${err?.code || err?.message || 'closed'}); pool will reconnect on next query.`
        );
        return;
      }
      console.warn(
        `[SQL Pool] Idle client warning (${err?.code || 'UNKNOWN'}): ${err?.message || 'Unknown pool error'}`
      );
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const sqlDb = drizzle(pool, { schema });
