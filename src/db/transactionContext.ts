import type { PoolClient } from "pg";

/**
 * App-level transaction context abstraction.
 * Current implementation uses pg PoolClient.
 */
export type TransactionContext = PoolClient;
