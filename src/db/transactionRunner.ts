import type { PoolClient } from "pg";
import { getClient } from "./index.js";

/**
 * Runs work in a database transaction and guarantees commit/rollback/release.
 * Services can stay database-agnostic by depending on this boundary.
 */
export async function runInTransaction<T>(
  work: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await getClient();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
