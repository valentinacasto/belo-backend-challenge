import pg from "pg";

const { Pool } = pg;

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

export { pool };

export async function query<T extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<pg.QueryResult<T>> {
  return pool.query<T>(text, params);
}

/** Get a client from the pool for running a transaction (BEGIN/COMMIT/ROLLBACK). */
export function getClient(): Promise<pg.PoolClient> {
  return pool.connect();
}
