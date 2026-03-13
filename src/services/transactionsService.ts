import type { Transaction, CreateTransactionInput } from "../types/index.js";
import { runInTransaction } from "../db/transactionRunner.js";
import {
  InsufficientBalanceError,
  TransactionNotFoundError,
  InvalidTransitionError,
  AccountNotFoundError,
  ValidationError,
  InvariantViolationError,
} from "../exceptions/index.js";
import {
  defaultUserRepository,
  type UpdateBalanceResult,
  type UserRepository,
} from "../repositories/userRepository.js";
import {
  defaultTransactionRepository,
  type TransactionRepository,
} from "../repositories/transactionRepository.js";
import {
  defaultBalanceOperationsRepository,
  type BalanceOperationsRepository,
} from "../repositories/balanceOperationsRepository.js";
import { logger } from "../logger.js";
import type { TransactionContext } from "../db/transactionContext.js";

const DEFAULT_PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 100;

type TransactionWork = <T>(work: (tx: TransactionContext) => Promise<T>) => Promise<T>;

export interface TransactionsServiceDependencies {
  runInTransaction: TransactionWork;
  userRepository: UserRepository;
  transactionRepository: TransactionRepository;
  balanceOperationsRepository: BalanceOperationsRepository;
}

export interface ITransactionsService {
  createTransaction(input: CreateTransactionInput): Promise<Transaction>;
  getTransactionsByUserId(
    userId: string,
    pagination?: { page?: number; size?: number }
  ): Promise<{
    transactions: Transaction[];
    total: number;
    page: number;
    size: number;
    totalPages: number;
  }>;
  approveTransaction(id: string): Promise<Transaction>;
  rejectTransaction(id: string): Promise<Transaction>;
}

export class TransactionsService implements ITransactionsService {
  constructor(private readonly deps: TransactionsServiceDependencies) {}

  private async resolveParticipantsFromAccounts(
    originAccountNumber: string,
    destinationAccountNumber: string,
    amount: number,
    client: TransactionContext
  ): Promise<{ originUserId: string; destinationUserId: string }> {
    const origin = await this.deps.userRepository.getAccountWithBalance(originAccountNumber, client);
    const destination = await this.deps.userRepository.findIdAndBalanceByAccountNumber(
      destinationAccountNumber,
      client
    );
    if (!origin) throw new AccountNotFoundError("origin");
    if (!destination) throw new AccountNotFoundError("destination");
    if (origin.availableBalance < amount) {
      throw new InsufficientBalanceError();
    }
    return { originUserId: origin.id, destinationUserId: destination.id };
  }

  private checkBalanceUpdated(
    result: UpdateBalanceResult,
    context: string
  ): { updated: true; newBalance: number } {
    if (result.updated) return result;
    if (result.reason === "INSUFFICIENT_FUNDS") {
      throw new InsufficientBalanceError();
    }
    throw new InvariantViolationError(`${context}: user not found during balance update`);
  }

  private async applyTransferAndAudit(
    transactionId: string,
    originUserId: string,
    destinationUserId: string,
    amount: number,
    client: TransactionContext
  ): Promise<void> {
    const debitResult = await this.deps.userRepository.updateBalance(
      originUserId,
      -amount,
      client
    );
    const checkedDebit = this.checkBalanceUpdated(debitResult, "Transfer debit");
    await this.deps.balanceOperationsRepository.record(
      {
        userId: originUserId,
        transactionId,
        operationType: "DEBIT",
        amount,
        balanceAfter: checkedDebit.newBalance,
      },
      client
    );

    const creditResult = await this.deps.userRepository.updateBalance(
      destinationUserId,
      amount,
      client
    );
    const checkedCredit = this.checkBalanceUpdated(creditResult, "Transfer credit");
    await this.deps.balanceOperationsRepository.record(
      {
        userId: destinationUserId,
        transactionId,
        operationType: "CREDIT",
        amount,
        balanceAfter: checkedCredit.newBalance,
      },
      client
    );
  }

  private async confirmTransaction(
    transactionId: string,
    client: TransactionContext,
    context: string
  ): Promise<Transaction> {
    const updated = await this.deps.transactionRepository.updateStatus(
      transactionId,
      "CONFIRMED",
      client
    );
    if (!updated) {
      throw new InvariantViolationError(`${context}: failed to transition to CONFIRMED`);
    }
    return updated;
  }

  async createTransaction(input: CreateTransactionInput): Promise<Transaction> {
    if (input.origin === input.destination) {
      logger.warn("Create transaction rejected: origin equals destination", {
        origin: input.origin,
      });
      throw new ValidationError("Origin and destination must be different");
    }
    if (input.amount <= 0) {
      logger.warn("Create transaction rejected: invalid amount", { amount: input.amount });
      throw new ValidationError("Amount must be positive");
    }

    const autoConfirm = input.amount <= Number(process.env.AUTO_CONFIRM_MAX_AMOUNT ?? 50000);
    logger.info("Creating transaction", {
      origin: input.origin,
      destination: input.destination,
      amount: input.amount,
      autoConfirm,
    });

    if (autoConfirm) return this.createAndConfirmTransaction(input);
    return this.createPendingTransaction(input);
  }

  private async createPendingTransaction(input: CreateTransactionInput): Promise<Transaction> {
    return this.deps.runInTransaction(async (client) => {
      const participants = await this.resolveParticipantsFromAccounts(
        input.origin,
        input.destination,
        input.amount,
        client
      );
      const tx = await this.deps.transactionRepository.create(
        {
          origin: participants.originUserId,
          destination: participants.destinationUserId,
          amount: input.amount,
        },
        client
      );
      logger.info("Created PENDING transaction", {
        transactionId: tx.id,
        origin: input.origin,
        destination: input.destination,
        amount: input.amount,
      });
      return tx;
    }).catch((e) => {
      logger.warn("Create PENDING transaction failed", {
        origin: input.origin,
        destination: input.destination,
        amount: input.amount,
        error: e instanceof Error ? e.message : String(e),
      });
      throw e;
    });
  }

  private async createAndConfirmTransaction(input: CreateTransactionInput): Promise<Transaction> {
    return this.deps.runInTransaction(async (client) => {
      const participants = await this.resolveParticipantsFromAccounts(
        input.origin,
        input.destination,
        input.amount,
        client
      );
      const tx = await this.deps.transactionRepository.create(
        {
          origin: participants.originUserId,
          destination: participants.destinationUserId,
          amount: input.amount,
        },
        client
      );
      await this.applyTransferAndAudit(
        tx.id,
        participants.originUserId,
        participants.destinationUserId,
        input.amount,
        client
      );
      const confirmed = await this.confirmTransaction(
        tx.id,
        client,
        "Create and confirm transaction"
      );
      logger.info("Created and CONFIRMED transaction", {
        transactionId: tx.id,
        origin: input.origin,
        destination: input.destination,
        amount: input.amount,
      });
      return confirmed;
    }).catch((e) => {
      logger.warn("Create and confirm transaction failed", {
        origin: input.origin,
        destination: input.destination,
        amount: input.amount,
        error: e instanceof Error ? e.message : String(e),
      });
      throw e;
    });
  }

  async getTransactionsByUserId(
    userId: string,
    pagination?: { page?: number; size?: number }
  ): Promise<{
    transactions: Transaction[];
    total: number;
    page: number;
    size: number;
    totalPages: number;
  }> {
    const page = Math.max(1, pagination?.page ?? 1);
    const size = Math.min(MAX_PAGE_SIZE, Math.max(1, pagination?.size ?? DEFAULT_PAGE_SIZE));
    const offset = (page - 1) * size;
    const { transactions, total } = await this.deps.transactionRepository.findByUserIdWithTotal(
      userId,
      { limit: size, offset }
    );
    const totalPages = Math.ceil(total / size);
    logger.debug("List transactions", { userId, page, size, total });
    return { transactions, total, page, size, totalPages };
  }

  async approveTransaction(id: string): Promise<Transaction> {
    return this.deps.runInTransaction(async (client) => {
      const tx = await this.deps.transactionRepository.findByIdForUpdate(id, client);
      if (!tx) throw new TransactionNotFoundError();
      if (tx.status !== "PENDING") {
        throw new InvalidTransitionError(
          `Cannot approve transaction with status ${tx.status}`
        );
      }
      await this.applyTransferAndAudit(
        tx.id,
        tx.origin,
        tx.destination,
        tx.amount,
        client
      );
      const updated = await this.confirmTransaction(
        id,
        client,
        "Approve transaction"
      );
      logger.info("Transaction approved", {
        transactionId: id,
        amount: tx.amount,
      });
      return updated;
    }).catch((e) => {
      logger.warn("Approve transaction failed", {
        transactionId: id,
        error: e instanceof Error ? e.message : String(e),
      });
      throw e;
    });
  }

  async rejectTransaction(id: string): Promise<Transaction> {
    return this.deps.runInTransaction(async (client) => {
      const tx = await this.deps.transactionRepository.findByIdForUpdate(id, client);
      if (!tx) {
        logger.warn("Reject transaction failed: not found", { transactionId: id });
        throw new TransactionNotFoundError();
      }
      if (tx.status !== "PENDING") {
        logger.warn("Reject transaction failed: invalid status", {
          transactionId: id,
          status: tx.status,
        });
        throw new InvalidTransitionError(
          `Cannot reject transaction with status ${tx.status}`
        );
      }
      const updated = await this.deps.transactionRepository.updateStatus(id, "REJECTED", client);
      if (!updated) {
        throw new InvariantViolationError(
          "Transaction status update failed during rejection"
        );
      }
      logger.info("Transaction rejected", { transactionId: id });
      return updated;
    });
  }
}

export const defaultTransactionsService = new TransactionsService({
  runInTransaction,
  userRepository: defaultUserRepository,
  transactionRepository: defaultTransactionRepository,
  balanceOperationsRepository: defaultBalanceOperationsRepository,
});

export const createTransaction = defaultTransactionsService.createTransaction.bind(
  defaultTransactionsService
);
export const getTransactionsByUserId = defaultTransactionsService.getTransactionsByUserId.bind(
  defaultTransactionsService
);
export const approveTransaction = defaultTransactionsService.approveTransaction.bind(
  defaultTransactionsService
);
export const rejectTransaction = defaultTransactionsService.rejectTransaction.bind(
  defaultTransactionsService
);
