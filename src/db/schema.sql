-- Users table (password: bcrypt hash for login)
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_number VARCHAR(50) NOT NULL UNIQUE,
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  balance DECIMAL(20, 2) NOT NULL DEFAULT 0 CHECK (balance >= 0)
);

-- Migration: add password_hash if missing (existing DB from before JWT). Nullable so existing rows don't break; seedUsers backfills.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'users' AND column_name = 'password_hash'
  ) THEN
    ALTER TABLE users ADD COLUMN password_hash VARCHAR(255);
  END IF;
END $$;

-- Transactions table
CREATE TABLE IF NOT EXISTS transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  origin UUID NOT NULL REFERENCES users(id),
  destination UUID NOT NULL REFERENCES users(id),
  amount DECIMAL(20, 2) NOT NULL CHECK (amount > 0),
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'CONFIRMED', 'REJECTED')),
  date TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_transactions_origin ON transactions(origin);
CREATE INDEX IF NOT EXISTS idx_transactions_destination ON transactions(destination);
CREATE INDEX IF NOT EXISTS idx_transactions_status ON transactions(status);

-- Audit: clear record of each balance-changing operation and its effect
CREATE TABLE IF NOT EXISTS balance_operations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  transaction_id UUID NOT NULL REFERENCES transactions(id),
  operation_type VARCHAR(10) NOT NULL CHECK (operation_type IN ('DEBIT', 'CREDIT')),
  amount DECIMAL(20, 2) NOT NULL CHECK (amount > 0),
  balance_after DECIMAL(20, 2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_balance_operations_user_id ON balance_operations(user_id);
CREATE INDEX IF NOT EXISTS idx_balance_operations_transaction_id ON balance_operations(transaction_id);
