import type { PoolClient } from "pg";
import { query } from "../db/index.js";

export type OperationType = "DEBIT" | "CREDIT";

export class BalanceOperationsRepository {
  async record(
    data: {
      userId: string;
      transactionId: string;
      operationType: OperationType;
      amount: number;
      balanceAfter: number;
    },
    client?: PoolClient
  ): Promise<void> {
    const params = [
      data.userId,
      data.transactionId,
      data.operationType,
      data.amount,
      data.balanceAfter,
    ];
    const sql = `INSERT INTO balance_operations (user_id, transaction_id, operation_type, amount, balance_after)
       VALUES ($1, $2, $3, $4, $5)`;
    if (client) {
      await client.query(sql, params);
    } else {
      await query(sql, params);
    }
  }
}

export const defaultBalanceOperationsRepository = new BalanceOperationsRepository();
export const record = defaultBalanceOperationsRepository.record.bind(
  defaultBalanceOperationsRepository
);
