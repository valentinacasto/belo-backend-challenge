import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import type { Request, Response } from "express";
import type { ITransactionsService } from "../services/transactionsService.js";

const mockJson = jest.fn();
const mockStatus = jest.fn().mockReturnValue({ json: mockJson });

function mockRes(): Response {
  return { status: mockStatus, json: mockJson } as unknown as Response;
}

const createTransactionMock = jest.fn<ITransactionsService["createTransaction"]>();
const getTransactionsByUserIdMock = jest.fn<
  ITransactionsService["getTransactionsByUserId"]
>();
const approveTransactionMock = jest.fn<ITransactionsService["approveTransaction"]>();
const rejectTransactionMock = jest.fn<ITransactionsService["rejectTransaction"]>();

jest.unstable_mockModule("../services/transactionsService.js", () => ({
  createTransaction: createTransactionMock,
  getTransactionsByUserId: getTransactionsByUserIdMock,
  approveTransaction: approveTransactionMock,
  rejectTransaction: rejectTransactionMock,
  defaultTransactionsService: {
    createTransaction: createTransactionMock,
    getTransactionsByUserId: getTransactionsByUserIdMock,
    approveTransaction: approveTransactionMock,
    rejectTransaction: rejectTransactionMock,
  },
}));

const { create, list, approve, reject } = await import(
  "./transactionsController.js"
);
const {
  InsufficientBalanceError,
  TransactionNotFoundError,
  InvalidTransitionError,
  AccountNotFoundError,
} = await import("../exceptions/index.js");

const service = {
  createTransaction: createTransactionMock,
  getTransactionsByUserId: getTransactionsByUserIdMock,
  approveTransaction: approveTransactionMock,
  rejectTransaction: rejectTransactionMock,
};

beforeEach(() => {
  jest.clearAllMocks();
  mockStatus.mockReturnValue({ json: mockJson });
});

describe("transactionsController.create", () => {
  it("returns 201 and transaction when body is valid", async () => {
    const transaction = {
      id: "tx-1",
      origin: "user-1",
      destination: "user-2",
      amount: 100,
      status: "PENDING" as const,
      date: new Date(),
    };
    service.createTransaction.mockResolvedValue(transaction);

    const req = {
      body: { origin: "ACC001", destination: "ACC002", amount: 100 },
      user: { userId: "user-1", accountNumber: "ACC001" },
    } as unknown as Request;
    const res = mockRes();

    await create(req, res);

    expect(service.createTransaction).toHaveBeenCalledWith({
      origin: "ACC001",
      destination: "ACC002",
      amount: 100,
    });
    expect(mockStatus).toHaveBeenCalledWith(201);
    expect(mockJson).toHaveBeenCalledWith(transaction);
  });

  it("returns 400 when body is invalid", async () => {
    // Missing destination and amount
    const req = {
      body: { origin: "ACC001" },
      user: { userId: "user-1", accountNumber: "ACC001" },
    } as unknown as Request;
    const res = mockRes();

    await create(req, res);

    expect(service.createTransaction).not.toHaveBeenCalled();
    expect(mockStatus).toHaveBeenCalledWith(400);
    expect(mockJson).toHaveBeenCalledWith(
      expect.objectContaining({ error: expect.any(String) })
    );
  });

  it("returns 400 on InsufficientBalanceError", async () => {
    service.createTransaction.mockRejectedValue(
      new InsufficientBalanceError()
    );

    const req = {
      body: { origin: "ACC001", destination: "ACC002", amount: 100 },
      user: { userId: "user-1", accountNumber: "ACC001" },
    } as unknown as Request;
    const res = mockRes();

    await create(req, res);

    expect(mockStatus).toHaveBeenCalledWith(400);
    expect(mockJson).toHaveBeenCalledWith({ error: "Insufficient balance" });
  });

  it("returns 404 when account not found", async () => {
    service.createTransaction.mockRejectedValue(new AccountNotFoundError("origin"));

    const req = {
      body: { origin: "ACC001", destination: "ACC002", amount: 100 },
      user: { userId: "user-1", accountNumber: "ACC001" },
    } as unknown as Request;
    const res = mockRes();

    await create(req, res);

    expect(mockStatus).toHaveBeenCalledWith(404);
  });

  it("returns 403 when origin does not match authenticated account", async () => {
    const req = {
      body: { origin: "ACC999", destination: "ACC002", amount: 100 },
      user: { userId: "user-1", accountNumber: "ACC001" },
    } as unknown as Request;
    const res = mockRes();

    await create(req, res);

    expect(service.createTransaction).not.toHaveBeenCalled();
    expect(mockStatus).toHaveBeenCalledWith(403);
  });
});

describe("transactionsController.list", () => {
  it("returns 200 and paginated result when userId is provided and matches auth user", async () => {
    const result = {
      transactions: [],
      total: 0,
      page: 1,
      size: 10,
      totalPages: 0,
    };
    service.getTransactionsByUserId.mockResolvedValue(result);

    const req = {
      query: { userId: "user-1" },
      user: { userId: "user-1", accountNumber: "ACC001" },
    } as unknown as Request;
    const res = mockRes();

    await list(req, res);

    expect(service.getTransactionsByUserId).toHaveBeenCalledWith("user-1", {
      page: 1,
      size: 10,
    });
    expect(mockJson).toHaveBeenCalledWith(result);
  });

  it("uses req.user.userId when userId query is omitted", async () => {
    const result = {
      transactions: [],
      total: 0,
      page: 1,
      size: 10,
      totalPages: 0,
    };
    service.getTransactionsByUserId.mockResolvedValue(result);

    const req = {
      query: {},
      user: { userId: "user-1", accountNumber: "ACC001" },
    } as unknown as Request;
    const res = mockRes();

    await list(req, res);

    expect(service.getTransactionsByUserId).toHaveBeenCalledWith("user-1", {
      page: 1,
      size: 10,
    });
    expect(mockJson).toHaveBeenCalledWith(result);
  });

  it("returns 403 when userId does not match authenticated user", async () => {
    const req = {
      query: { userId: "other-user" },
      user: { userId: "user-1", accountNumber: "ACC001" },
    } as unknown as Request;
    const res = mockRes();

    await list(req, res);

    expect(service.getTransactionsByUserId).not.toHaveBeenCalled();
    expect(mockStatus).toHaveBeenCalledWith(403);
  });

  it("returns 400 when userId is missing and req.user is not set", async () => {
    const req = { query: {} } as unknown as Request;
    const res = mockRes();

    await list(req, res);

    expect(service.getTransactionsByUserId).not.toHaveBeenCalled();
    expect(mockStatus).toHaveBeenCalledWith(400);
  });

  it("returns 400 when pagination params are invalid", async () => {
    const req = {
      query: { userId: "user-1", page: "abc", size: "2" },
      user: { userId: "user-1", accountNumber: "ACC001" },
    } as unknown as Request;
    const res = mockRes();

    await list(req, res);

    expect(service.getTransactionsByUserId).not.toHaveBeenCalled();
    expect(mockStatus).toHaveBeenCalledWith(400);
    expect(mockJson).toHaveBeenCalledWith({
      error: "page and size must be positive integers",
    });
  });
});

describe("transactionsController.approve", () => {
  it("returns 200 and transaction on success", async () => {
    const transaction = {
      id: "tx-1",
      origin: "user-1",
      destination: "user-2",
      amount: 100,
      status: "CONFIRMED" as const,
      date: new Date(),
    };
    service.approveTransaction.mockResolvedValue(transaction);

    const req = { params: { id: "tx-1" } } as unknown as Request;
    const res = mockRes();

    await approve(req, res);

    expect(service.approveTransaction).toHaveBeenCalledWith("tx-1");
    expect(mockJson).toHaveBeenCalledWith(transaction);
  });

  it("returns 404 on TransactionNotFoundError", async () => {
    service.approveTransaction.mockRejectedValue(
      new TransactionNotFoundError()
    );

    const req = { params: { id: "tx-missing" } } as unknown as Request;
    const res = mockRes();

    await approve(req, res);

    expect(mockStatus).toHaveBeenCalledWith(404);
    expect(mockJson).toHaveBeenCalledWith({
      error: "Transaction not found",
    });
  });

  it("returns 409 on InvalidTransitionError", async () => {
    service.approveTransaction.mockRejectedValue(
      new InvalidTransitionError("Cannot approve")
    );

    const req = { params: { id: "tx-1" } } as unknown as Request;
    const res = mockRes();

    await approve(req, res);

    expect(mockStatus).toHaveBeenCalledWith(409);
    expect(mockJson).toHaveBeenCalledWith({ error: "Cannot approve" });
  });
});

describe("transactionsController.reject", () => {
  it("returns 200 and transaction on success", async () => {
    const transaction = {
      id: "tx-1",
      origin: "user-1",
      destination: "user-2",
      amount: 100,
      status: "REJECTED" as const,
      date: new Date(),
    };
    service.rejectTransaction.mockResolvedValue(transaction);

    const req = { params: { id: "tx-1" } } as unknown as Request;
    const res = mockRes();

    await reject(req, res);

    expect(service.rejectTransaction).toHaveBeenCalledWith("tx-1");
    expect(mockJson).toHaveBeenCalledWith(transaction);
  });

  it("returns 404 on TransactionNotFoundError", async () => {
    service.rejectTransaction.mockRejectedValue(
      new TransactionNotFoundError()
    );

    const req = { params: { id: "tx-missing" } } as unknown as Request;
    const res = mockRes();

    await reject(req, res);

    expect(mockStatus).toHaveBeenCalledWith(404);
  });
});
