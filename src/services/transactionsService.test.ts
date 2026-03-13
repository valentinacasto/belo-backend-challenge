import {
  jest,
  beforeEach,
  describe,
  it,
  expect,
} from "@jest/globals";
import type { PoolClient } from "pg";
import {
  InsufficientBalanceError,
  TransactionNotFoundError,
  InvalidTransitionError,
  InvariantViolationError,
} from "../exceptions/index.js";

const mockClient = {
  query: jest.fn(),
  release: jest.fn(),
} as unknown as PoolClient;

const userRepoMocks = {
  getAccountWithBalance: jest.fn(),
  findIdAndBalanceByAccountNumber: jest.fn(),
  updateBalance: jest.fn(),
};
const txRepoMocks = {
  create: jest.fn(),
  findById: jest.fn(),
  findByIdForUpdate: jest.fn(),
  updateStatus: jest.fn(),
  findByUserIdWithTotal: jest.fn(),
};
const balanceOpsRepoMocks = {
  record: jest.fn().mockImplementation(() => Promise.resolve()),
};

jest.unstable_mockModule("../db/transactionRunner.js", () => ({
  runInTransaction: jest.fn(),
}));

jest.unstable_mockModule("../repositories/userRepository.js", () => ({
  getAccountWithBalance: userRepoMocks.getAccountWithBalance,
  findIdAndBalanceByAccountNumber: userRepoMocks.findIdAndBalanceByAccountNumber,
  updateBalance: userRepoMocks.updateBalance,
  findById: jest.fn(),
  findByAccountNumber: jest.fn(),
  create: jest.fn(),
  defaultUserRepository: userRepoMocks,
}));

jest.unstable_mockModule("../repositories/transactionRepository.js", () => ({
  create: txRepoMocks.create,
  findById: txRepoMocks.findById,
  findByIdForUpdate: txRepoMocks.findByIdForUpdate,
  updateStatus: txRepoMocks.updateStatus,
  findByUserIdWithTotal: txRepoMocks.findByUserIdWithTotal,
  defaultTransactionRepository: txRepoMocks,
}));

jest.unstable_mockModule(
  "../repositories/balanceOperationsRepository.js",
  () => ({
    record: balanceOpsRepoMocks.record,
    defaultBalanceOperationsRepository: balanceOpsRepoMocks,
  })
);

const { runInTransaction } = await import("../db/transactionRunner.js");
const userRepository = await import("../repositories/userRepository.js");
const transactionRepository = await import(
  "../repositories/transactionRepository.js"
);
const balanceOperationsRepository = await import(
  "../repositories/balanceOperationsRepository.js"
);
const {
  createTransaction,
  getTransactionsByUserId,
  approveTransaction,
  rejectTransaction,
} = await import("./transactionsService.js");

const runInTransactionMock = runInTransaction as jest.MockedFunction<
  typeof runInTransaction
>;
const userRepo = userRepository as jest.Mocked<typeof userRepository>;
const txRepo = transactionRepository as jest.Mocked<
  typeof transactionRepository
>;

beforeEach(() => {
  jest.clearAllMocks();
  runInTransactionMock.mockImplementation(async (work) =>
    work(mockClient as never)
  );
});

describe("createTransaction", () => {
  it("throws when origin and destination are the same", async () => {
    await expect(
      createTransaction({
        origin: "ACC001",
        destination: "ACC001",
        amount: 100,
      })
    ).rejects.toThrow("Origin and destination must be different");
  });

  it("throws when amount is zero or negative", async () => {
    await expect(
      createTransaction({
        origin: "ACC001",
        destination: "ACC002",
        amount: 0,
      })
    ).rejects.toThrow("Amount must be positive");

    await expect(
      createTransaction({
        origin: "ACC001",
        destination: "ACC002",
        amount: -10,
      })
    ).rejects.toThrow("Amount must be positive");
  });

  it("creates PENDING transaction when amount > 50000", async () => {
    const created = {
      id: "tx-1",
      origin: "user-1",
      destination: "user-2",
      amount: 60000,
      status: "PENDING" as const,
      date: new Date(),
    };
    userRepo.getAccountWithBalance.mockResolvedValue({
      id: "user-1",
      availableBalance: 100000,
    });
    userRepo.findIdAndBalanceByAccountNumber.mockResolvedValue({
      id: "user-2",
      balance: 500,
    });
    txRepo.create.mockResolvedValue(created);

    const result = await createTransaction({
      origin: "ACC001",
      destination: "ACC002",
      amount: 60000,
    });

    expect(result).toEqual(created);
    expect(result.status).toBe("PENDING");
    expect(runInTransactionMock).toHaveBeenCalled();
    expect(userRepo.getAccountWithBalance).toHaveBeenCalledWith(
      "ACC001",
      mockClient
    );
    expect(txRepo.create).toHaveBeenCalledWith(
      { origin: "user-1", destination: "user-2", amount: 60000 },
      mockClient
    );
  });

  it("throws InsufficientBalanceError when origin available balance is too low", async () => {
    userRepo.getAccountWithBalance.mockResolvedValue({
      id: "user-1",
      availableBalance: 50,
    });
    userRepo.findIdAndBalanceByAccountNumber.mockResolvedValue({
      id: "user-2",
      balance: 500,
    });

    await expect(
      createTransaction({
        origin: "ACC001",
        destination: "ACC002",
        amount: 60000,
      })
    ).rejects.toThrow(InsufficientBalanceError);
  });

  it("creates and confirms transaction when amount <= 50000", async () => {
    const created = {
      id: "tx-1",
      origin: "user-1",
      destination: "user-2",
      amount: 100,
      status: "PENDING" as const,
      date: new Date(),
    };
    const confirmed = { ...created, status: "CONFIRMED" as const };
    userRepo.getAccountWithBalance.mockResolvedValue({
      id: "user-1",
      availableBalance: 1000,
    });
    userRepo.findIdAndBalanceByAccountNumber.mockResolvedValue({
      id: "user-2",
      balance: 500,
    });
    txRepo.create.mockResolvedValue(created);
    userRepo.updateBalance
      .mockResolvedValueOnce({ updated: true, newBalance: 900 })
      .mockResolvedValueOnce({ updated: true, newBalance: 600 });
    txRepo.updateStatus.mockResolvedValue(confirmed);

    const result = await createTransaction({
      origin: "ACC001",
      destination: "ACC002",
      amount: 100,
    });

    expect(result.status).toBe("CONFIRMED");
    expect(userRepo.updateBalance).toHaveBeenCalledWith(
      "user-1",
      -100,
      mockClient
    );
    expect(userRepo.updateBalance).toHaveBeenCalledWith(
      "user-2",
      100,
      mockClient
    );
    expect(balanceOperationsRepository.record).toHaveBeenCalledTimes(2);
    expect(txRepo.updateStatus).toHaveBeenCalledWith(
      "tx-1",
      "CONFIRMED",
      mockClient
    );
  });
});

describe("getTransactionsByUserId", () => {
  it("returns paginated transactions and total", async () => {
    const transactions = [
      {
        id: "tx-1",
        origin: "user-1",
        destination: "user-2",
        amount: 50,
        status: "CONFIRMED" as const,
        date: new Date(),
      },
    ];
    txRepo.findByUserIdWithTotal.mockResolvedValue({
      transactions,
      total: 1,
    });

    const result = await getTransactionsByUserId("user-1", {
      page: 1,
      size: 10,
    });

    expect(result.transactions).toEqual(transactions);
    expect(result.total).toBe(1);
    expect(result.page).toBe(1);
    expect(result.size).toBe(10);
    expect(result.totalPages).toBe(1);
    expect(txRepo.findByUserIdWithTotal).toHaveBeenCalledWith("user-1", {
      limit: 10,
      offset: 0,
    });
  });
});

describe("approveTransaction", () => {
  it("returns confirmed transaction when PENDING", async () => {
    const pending = {
      id: "tx-1",
      origin: "user-1",
      destination: "user-2",
      amount: 100,
      status: "PENDING" as const,
      date: new Date(),
    };
    const confirmed = { ...pending, status: "CONFIRMED" as const };
    txRepo.findByIdForUpdate.mockResolvedValue(pending);
    userRepo.updateBalance
      .mockResolvedValueOnce({ updated: true, newBalance: 900 })
      .mockResolvedValueOnce({ updated: true, newBalance: 600 });
    txRepo.updateStatus.mockResolvedValue(confirmed);

    const result = await approveTransaction("tx-1");

    expect(result.status).toBe("CONFIRMED");
    expect(txRepo.findByIdForUpdate).toHaveBeenCalledWith("tx-1", mockClient);
    expect(txRepo.updateStatus).toHaveBeenCalledWith(
      "tx-1",
      "CONFIRMED",
      mockClient
    );
  });

  it("throws TransactionNotFoundError when transaction does not exist", async () => {
    txRepo.findByIdForUpdate.mockResolvedValue(null);

    await expect(approveTransaction("tx-missing")).rejects.toThrow(
      TransactionNotFoundError
    );
  });

  it("throws InvalidTransitionError when transaction is not PENDING", async () => {
    txRepo.findByIdForUpdate.mockResolvedValue({
      id: "tx-1",
      origin: "user-1",
      destination: "user-2",
      amount: 100,
      status: "CONFIRMED",
      date: new Date(),
    });

    await expect(approveTransaction("tx-1")).rejects.toThrow(
      InvalidTransitionError
    );
  });

  it("throws InsufficientBalanceError when debit fails", async () => {
    txRepo.findByIdForUpdate.mockResolvedValue({
      id: "tx-1",
      origin: "user-1",
      destination: "user-2",
      amount: 100,
      status: "PENDING",
      date: new Date(),
    });
    userRepo.updateBalance.mockResolvedValue({
      updated: false,
      reason: "INSUFFICIENT_FUNDS",
    });

    await expect(approveTransaction("tx-1")).rejects.toThrow(
      InsufficientBalanceError
    );
  });

  it("throws InvariantViolationError when debit user is missing", async () => {
    txRepo.findByIdForUpdate.mockResolvedValue({
      id: "tx-1",
      origin: "user-missing",
      destination: "user-2",
      amount: 100,
      status: "PENDING",
      date: new Date(),
    });
    userRepo.updateBalance.mockResolvedValue({
      updated: false,
      reason: "USER_NOT_FOUND",
    });

    await expect(approveTransaction("tx-1")).rejects.toThrow(
      InvariantViolationError
    );
  });
});

describe("rejectTransaction", () => {
  it("returns rejected transaction when PENDING", async () => {
    const pending = {
      id: "tx-1",
      origin: "user-1",
      destination: "user-2",
      amount: 100,
      status: "PENDING" as const,
      date: new Date(),
    };
    const rejected = { ...pending, status: "REJECTED" as const };
    txRepo.findByIdForUpdate.mockResolvedValue(pending);
    txRepo.updateStatus.mockResolvedValue(rejected);

    const result = await rejectTransaction("tx-1");

    expect(result.status).toBe("REJECTED");
    expect(txRepo.findByIdForUpdate).toHaveBeenCalledWith("tx-1", mockClient);
    expect(txRepo.updateStatus).toHaveBeenCalledWith("tx-1", "REJECTED", mockClient);
  });

  it("throws TransactionNotFoundError when transaction does not exist", async () => {
    txRepo.findByIdForUpdate.mockResolvedValue(null);

    await expect(rejectTransaction("tx-missing")).rejects.toThrow(
      TransactionNotFoundError
    );
  });

  it("throws InvalidTransitionError when transaction is not PENDING", async () => {
    txRepo.findByIdForUpdate.mockResolvedValue({
      id: "tx-1",
      origin: "user-1",
      destination: "user-2",
      amount: 100,
      status: "CONFIRMED",
      date: new Date(),
    });

    await expect(rejectTransaction("tx-1")).rejects.toThrow(
      InvalidTransitionError
    );
  });
});
