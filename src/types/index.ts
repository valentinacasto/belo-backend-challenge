export type TransactionStatus = "PENDING" | "CONFIRMED" | "REJECTED";

export interface User {
  id: string;
  accountNumber: string;
  name: string;
  email: string;
  balance: number;
}

export interface Transaction {
  id: string;
  origin: string;
  destination: string;
  amount: number;
  status: TransactionStatus;
  date: Date;
}

export interface CreateTransactionInput {
  origin: string;
  destination: string;
  amount: number;
}

/** JWT payload and req.user after auth middleware */
export interface AuthUser {
  userId: string;
  accountNumber: string;
}
