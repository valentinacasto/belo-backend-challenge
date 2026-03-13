import type { PoolClient } from "pg";
import type { Transaction, TransactionStatus } from "../types/index.js";
import { query } from "../db/index.js";

async function runQuery(
  client: PoolClient | undefined,
  text: string,
  params: unknown[]
) {
  if (client) return client.query<Record<string, unknown>>(text, params);
  return query<Record<string, unknown>>(text, params);
}

function rowToTransaction(row: Record<string, unknown>): Transaction {
  return {
    id: String(row.id),
    origin: String(row.origin),
    destination: String(row.destination),
    amount: Number(row.amount),
    status: row.status as TransactionStatus,
    date: row.date instanceof Date ? row.date : new Date(String(row.date)),
  };
}

export class TransactionRepository {
  private async findByIdInternal(
    id: string,
    options?: { client?: PoolClient; forUpdate?: boolean }
  ): Promise<Transaction | null> {
    const { client, forUpdate = false } = options ?? {};
    const sql = forUpdate
      ? "SELECT id, origin, destination, amount, status, date FROM transactions WHERE id = $1 FOR UPDATE"
      : "SELECT id, origin, destination, amount, status, date FROM transactions WHERE id = $1";

    const result = client
      ? await client.query<Record<string, unknown>>(sql, [id])
      : await query<Record<string, unknown>>(sql, [id]);
    const row = result.rows[0];
    if (!row) return null;
    return rowToTransaction(row);
  }

  async create(
    data: {
      origin: string;
      destination: string;
      amount: number;
      status?: TransactionStatus;
    },
    client?: PoolClient
  ): Promise<Transaction> {
    const status = data.status ?? "PENDING";
    const result = await runQuery(
      client,
      `INSERT INTO transactions (origin, destination, amount, status)
       VALUES ($1, $2, $3, $4)
       RETURNING id, origin, destination, amount, status, date`,
      [data.origin, data.destination, data.amount, status]
    );
    return rowToTransaction(result.rows[0]!);
  }

  async findById(id: string, client?: PoolClient): Promise<Transaction | null> {
    if (client) return this.findByIdInternal(id, { client });
    return this.findByIdInternal(id);
  }

  /** Find by id and lock row for update (use inside a transaction). */
  async findByIdForUpdate(id: string, client: PoolClient): Promise<Transaction | null> {
    return this.findByIdInternal(id, { client, forUpdate: true });
  }

  /**
   * Paginated list and total in one query (COUNT(*) OVER()).
   */
  async findByUserIdWithTotal(
    userId: string,
    options: { limit: number; offset: number } = { limit: 20, offset: 0 },
    client?: PoolClient
  ): Promise<{ transactions: Transaction[]; total: number }> {
    const result = await runQuery(
      client,
      `SELECT id, origin, destination, amount, status, date,
              COUNT(*) OVER()::int AS total
       FROM transactions
       WHERE origin = $1 OR destination = $1
       ORDER BY date DESC
       LIMIT $2 OFFSET $3`,
      [userId, options.limit, options.offset]
    );
    const rows = result.rows;
    const total = rows.length > 0 ? Number(rows[0]?.total ?? 0) : 0;
    const transactions = rows.map(rowToTransaction);
    return { transactions, total };
  }

  async updateStatus(
    id: string,
    status: TransactionStatus,
    client?: PoolClient
  ): Promise<Transaction | null> {
    const result = await runQuery(
      client,
      "UPDATE transactions SET status = $1 WHERE id = $2 RETURNING id, origin, destination, amount, status, date",
      [status, id]
    );
    const row = result.rows[0];
    if (!row) return null;
    return rowToTransaction(row);
  }
}

export const defaultTransactionRepository = new TransactionRepository();

export const create = defaultTransactionRepository.create.bind(defaultTransactionRepository);
export const findById = defaultTransactionRepository.findById.bind(defaultTransactionRepository);
export const findByIdForUpdate = defaultTransactionRepository.findByIdForUpdate.bind(
  defaultTransactionRepository
);
export const findByUserIdWithTotal = defaultTransactionRepository.findByUserIdWithTotal.bind(
  defaultTransactionRepository
);
export const updateStatus = defaultTransactionRepository.updateStatus.bind(
  defaultTransactionRepository
);
