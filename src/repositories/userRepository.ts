import type { PoolClient } from "pg";
import type { User } from "../types/index.js";
import { query } from "../db/index.js";

function rowToUser(row: Record<string, unknown>): User {
  return {
    id: String(row.id),
    accountNumber: String(row.account_number),
    name: String(row.name),
    email: String(row.email),
    balance: Number(row.balance),
  };
}

async function runQuery(
  client: PoolClient | undefined,
  text: string,
  params: unknown[]
) {
  if (client) return client.query<Record<string, unknown>>(text, params);
  return query<Record<string, unknown>>(text, params);
}

/** Update balance by delta. Returns updated and new balance (for audit). */
export type UpdateBalanceResult =
  | { updated: true; newBalance: number }
  | { updated: false; reason: "INSUFFICIENT_FUNDS" | "USER_NOT_FOUND" };

export class UserRepository {
  async findById(id: string, client?: PoolClient): Promise<User | null> {
    const result = await runQuery(
      client,
      "SELECT id, account_number, name, email, balance FROM users WHERE id = $1",
      [id]
    );
    const row = result.rows[0];
    if (!row) return null;
    return rowToUser(row);
  }

  async findByAccountNumber(
    accountNumber: string,
    client?: PoolClient
  ): Promise<User | null> {
    const result = await runQuery(
      client,
      "SELECT id, account_number, name, email, balance FROM users WHERE account_number = $1",
      [accountNumber]
    );
    const row = result.rows[0];
    if (!row) return null;
    return rowToUser(row);
  }

  /** By email, returns User without password. */
  async findByEmail(email: string): Promise<User | null> {
    const result = await query<Record<string, unknown>>(
      "SELECT id, account_number, name, email, balance FROM users WHERE email = $1",
      [email]
    );
    const row = result.rows[0];
    if (!row) return null;
    return rowToUser(row);
  }

  /** For login: returns user id, account number, email and password hash. */
  async findByEmailWithPassword(
    email: string
  ): Promise<{ id: string; accountNumber: string; email: string; passwordHash: string } | null> {
    const result = await query<Record<string, unknown>>(
      "SELECT id, account_number, email, password_hash FROM users WHERE email = $1",
      [email]
    );
    const row = result.rows[0];
    if (!row) return null;
    return {
      id: String(row.id),
      accountNumber: String(row.account_number),
      email: String(row.email),
      passwordHash: String(row.password_hash),
    };
  }

  /** For transaction creation: only id and balance needed. With client, locks row (FOR UPDATE). */
  async findIdAndBalanceByAccountNumber(
    accountNumber: string,
    client?: PoolClient
  ): Promise<{ id: string; balance: number } | null> {
    const sql = client
      ? "SELECT id, balance FROM users WHERE account_number = $1 FOR UPDATE"
      : "SELECT id, balance FROM users WHERE account_number = $1";
    const result = await runQuery(client, sql, [accountNumber]);
    const row = result.rows[0];
    if (!row) return null;
    return { id: String(row.id), balance: Number(row.balance) };
  }

  /** Available balance = current balance - sum of PENDING transactions. */
  async getAccountWithBalance(
    accountNumber: string,
    client: PoolClient
  ): Promise<{ id: string; availableBalance: number } | null> {
    const result = await client.query<Record<string, unknown>>(
      `SELECT u.id,
              (u.balance - COALESCE(
                (SELECT SUM(t.amount) FROM transactions t WHERE t.origin = u.id AND t.status = 'PENDING'),
                0
              ))::numeric AS available_balance
       FROM users u
       WHERE u.account_number = $1
       FOR UPDATE`,
      [accountNumber]
    );
    const row = result.rows[0];
    if (!row) return null;
    return {
      id: String(row.id),
      availableBalance: Number(row.available_balance),
    };
  }

  /** Update balance by delta. Returns updated and new balance (for audit). */
  async updateBalance(
    userId: string,
    delta: number,
    client: PoolClient
  ): Promise<UpdateBalanceResult> {
    const result = await client.query<Record<string, unknown>>(
      "UPDATE users SET balance = balance + $1 WHERE id = $2 AND (balance + $1) >= 0 RETURNING id, balance",
      [delta, userId]
    );
    const row = result.rows[0];
    if (row) return { updated: true, newBalance: Number(row.balance) };

    const userExists = await client.query<Record<string, unknown>>(
      "SELECT 1 FROM users WHERE id = $1",
      [userId]
    );
    if (userExists.rowCount === 0) {
      return { updated: false, reason: "USER_NOT_FOUND" };
    }
    return { updated: false, reason: "INSUFFICIENT_FUNDS" };
  }
}

export const defaultUserRepository = new UserRepository();

export const findById = defaultUserRepository.findById.bind(defaultUserRepository);
export const findByAccountNumber = defaultUserRepository.findByAccountNumber.bind(
  defaultUserRepository
);
export const findByEmail = defaultUserRepository.findByEmail.bind(defaultUserRepository);
export const findByEmailWithPassword = defaultUserRepository.findByEmailWithPassword.bind(
  defaultUserRepository
);
export const findIdAndBalanceByAccountNumber =
  defaultUserRepository.findIdAndBalanceByAccountNumber.bind(defaultUserRepository);
export const getAccountWithBalance = defaultUserRepository.getAccountWithBalance.bind(
  defaultUserRepository
);
export const updateBalance = defaultUserRepository.updateBalance.bind(defaultUserRepository);
