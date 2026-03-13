import type { Request, Response } from "express";
import {
  InsufficientBalanceError,
  TransactionNotFoundError,
  InvalidTransitionError,
  AccountNotFoundError,
  ValidationError,
  InvariantViolationError,
} from "../exceptions/index.js";
import {
  defaultTransactionsService,
  type ITransactionsService,
} from "../services/transactionsService.js";

export interface ITransactionsController {
  create(req: Request, res: Response): Promise<void>;
  list(req: Request, res: Response): Promise<void>;
  approve(req: Request, res: Response): Promise<void>;
  reject(req: Request, res: Response): Promise<void>;
}

function sendTransactionError(res: Response, error: unknown, fallbackMessage: string): void {
  if (error instanceof ValidationError || error instanceof InsufficientBalanceError) {
    res.status(400).json({ error: error.message });
    return;
  }
  if (error instanceof AccountNotFoundError || error instanceof TransactionNotFoundError) {
    res.status(404).json({ error: error.message });
    return;
  }
  if (error instanceof InvalidTransitionError) {
    res.status(409).json({ error: error.message });
    return;
  }
  if (error instanceof InvariantViolationError) {
    res.status(500).json({ error: "Transaction state became inconsistent" });
    return;
  }
  res.status(500).json({ error: fallbackMessage });
}

function parsePositiveIntQueryParam(
  value: unknown
): number | undefined {
  if (value == null) return undefined;
  if (typeof value !== "string" || !/^\d+$/.test(value)) return Number.NaN;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1) return Number.NaN;
  return parsed;
}

export class TransactionsController implements ITransactionsController {
  constructor(private readonly transactionsService: ITransactionsService) {}

  create = async (req: Request, res: Response): Promise<void> => {
    try {
      const { origin, destination, amount } = req.body as {
        origin?: string;
        destination?: string;
        amount?: number;
      };
      if (!req.user) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }

      if (
        typeof origin !== "string" ||
        typeof destination !== "string" ||
        typeof amount !== "number"
      ) {
        res.status(400).json({
          error: "Missing or invalid body: origin, destination (account numbers, strings) and amount (number) required",
        });
        return;
      }
      if (origin !== req.user.accountNumber) {
        res.status(403).json({ error: "You can only create transfers from your own account" });
        return;
      }

      const transaction = await this.transactionsService.createTransaction({
        origin,
        destination,
        amount,
      });
      res.status(201).json(transaction);
    } catch (e) {
      sendTransactionError(res, e, "Failed to create transaction");
    }
  };

  list = async (req: Request, res: Response): Promise<void> => {
    try {
      const userId = (typeof req.query.userId === "string" && req.query.userId)
        ? req.query.userId
        : req.user?.userId;
      if (!userId) {
        res.status(400).json({ error: "Query parameter userId is required or you must be authenticated" });
        return;
      }
      if (req.user && req.user.userId !== userId) {
        res.status(403).json({ error: "You can only list your own transactions" });
        return;
      }
      const page = parsePositiveIntQueryParam(req.query.page);
      const size = parsePositiveIntQueryParam(req.query.size);
      if (Number.isNaN(page) || Number.isNaN(size)) {
        res.status(400).json({ error: "page and size must be positive integers" });
        return;
      }
      const result = await this.transactionsService.getTransactionsByUserId(userId, {
        page: page ?? 1,
        size: size ?? 10,
      });
      res.json(result);
    } catch {
      res.status(500).json({ error: "Failed to list transactions" });
    }
  };

  approve = async (req: Request, res: Response): Promise<void> => {
    try {
      const id = typeof req.params.id === "string" ? req.params.id : req.params.id?.[0];
      if (!id) {
        res.status(400).json({ error: "Transaction id is required" });
        return;
      }
      const transaction = await this.transactionsService.approveTransaction(id);
      res.json(transaction);
    } catch (e) {
      sendTransactionError(res, e, "Failed to approve transaction");
    }
  };

  reject = async (req: Request, res: Response): Promise<void> => {
    try {
      const id = typeof req.params.id === "string" ? req.params.id : req.params.id?.[0];
      if (!id) {
        res.status(400).json({ error: "Transaction id is required" });
        return;
      }
      const transaction = await this.transactionsService.rejectTransaction(id);
      res.json(transaction);
    } catch (e) {
      sendTransactionError(res, e, "Failed to reject transaction");
    }
  };
}

export const transactionsController = new TransactionsController(defaultTransactionsService);

export const create = transactionsController.create;
export const list = transactionsController.list;
export const approve = transactionsController.approve;
export const reject = transactionsController.reject;
