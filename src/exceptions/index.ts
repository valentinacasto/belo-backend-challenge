export class InsufficientBalanceError extends Error {
  readonly statusCode = 400;
  constructor() {
    super("Insufficient balance");
    this.name = "InsufficientBalanceError";
  }
}

export class TransactionNotFoundError extends Error {
  readonly statusCode = 404;
  constructor() {
    super("Transaction not found");
    this.name = "TransactionNotFoundError";
  }
}

export class InvalidTransitionError extends Error {
  readonly statusCode = 409;
  constructor(message: string) {
    super(message);
    this.name = "InvalidTransitionError";
  }
}

export class InvalidCredentialsError extends Error {
  readonly statusCode = 401;
  constructor() {
    super("Invalid email or password");
    this.name = "InvalidCredentialsError";
  }
}

export class AccountNotFoundError extends Error {
  readonly statusCode = 404;
  constructor(accountType: "origin" | "destination") {
    super(`${accountType} account not found`);
    this.name = "AccountNotFoundError";
  }
}

export class ValidationError extends Error {
  readonly statusCode = 400;
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

export class InvariantViolationError extends Error {
  readonly statusCode = 500;
  constructor(message: string) {
    super(message);
    this.name = "InvariantViolationError";
  }
}
