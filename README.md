# Belo Transactions API

Simulates transactions between users with a PostgreSQL backend.

## Quick start

**Requirements:** Docker Desktop (running).

```bash
git clone <repo-url>
cd belo-challenge
docker compose up -d
# run test suite in Docker
docker compose run --rm test
```

The API is at **http://localhost:3000**. The app waits for PostgreSQL, then creates tables and seeds two users (Julia, Juan). Login: `julia@example.com` / `password123` (see [Security](#security--authentication)). Stop: `docker compose down`. Reset DB: `docker compose down -v && docker compose up -d`.

---

## Security / Authentication

All **transaction endpoints** (`POST /transactions`, `GET /transactions`, `PATCH /transactions/:id/approve`, `PATCH /transactions/:id/reject`) require authentication. You must **login first** to get a JWT, then send it on every request.

1. **Login** – `POST /auth/login` with JSON body `{ "email": "...", "password": "..." }`. The response includes a `token` and `user` (userId, accountNumber).
2. **Use the token** – For every request to `/transactions`, add the header:  
   `Authorization: Bearer <token>`

**Test credentials** (same password for both):

| User  | Email              | Password    |
|-------|--------------------|-------------|
| Julia | julia@example.com   | password123 |
| Juan  | Juan@example.com    | password123 |

Example:

```bash
# 1. Login and copy the token from the response
curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"julia@example.com","password":"password123"}'

# 2. Call a transaction endpoint with the token
curl -X GET "http://localhost:3000/transactions?userId=<USER_UUID>" \
  -H "Authorization: Bearer <YOUR_TOKEN>"
```

Without a valid token (or with an invalid/expired one), transaction endpoints return **401 Unauthorized**.

## API documentation (OpenAPI / Swagger)

With the server running, open **http://localhost:3000/api-docs** for interactive Swagger UI (try the endpoints, see request/response schemas).

## Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/auth/login` | **No auth required.** Login with `{ "email", "password" }`; returns `{ token, user }`. Use the token in `Authorization: Bearer <token>` for all transaction endpoints. |
| `POST` | `/transactions` | Create a PENDING transaction (origin/destination = account numbers, amount). **Requires auth.** Validates accounts exist and origin has sufficient balance. |
| `GET` | `/transactions?userId=<uuid>&page=1&size=10` | List transactions (sorted by date desc), with pagination. **Requires auth.** If `userId` is omitted, uses the authenticated user's id; you may only list your own transactions. |
| `PATCH` | `/transactions/:id/approve` | Confirm transaction: atomically debits origin, credits destination, sets status to CONFIRMED. **Requires auth.** |
| `PATCH` | `/transactions/:id/reject` | Reject a PENDING transaction (status → REJECTED). **Requires auth.** |
| `GET` | `/users?id=<uuid>` or `/users?accountNumber=ACC001` or `/users?email=julia@example.com` | Find one user by exactly one of: `id`, `accountNumber`, or `email`. **Requires auth.** |

### POST /transactions

Body (JSON). Use **account numbers** for `origin` and `destination` (e.g. `ACC001`, `ACC002` from seed):

```json
{
  "origin": "ACC001",
  "destination": "ACC002",
  "amount": 100.50
}
```

### GET /transactions

Query: `userId` (optional) – UUID of the user. If omitted, the API uses the authenticated user's id. Optional: `page` (1-based, default 1), `size` (default 10, max 100).  
If `userId` is provided and is different from the authenticated user id, the API returns `403`.  
Response: `{ transactions, total, page, size, totalPages }`. Transactions are sorted by **date descending** (newest first).

### PATCH /transactions/:id/approve

No body. Returns the updated transaction. Fails with 400 if origin has insufficient balance at confirm time; 409 if the transaction is not PENDING.

### PATCH /transactions/:id/reject

No body. Returns the updated transaction. 409 if the transaction is not PENDING.

### GET /users

Requires JWT auth (`Authorization: Bearer <token>`).  
Provide **exactly one** query parameter:

- `id=<uuid>`
- `accountNumber=<string>` (e.g. `ACC001`)
- `email=<email>`

If none or more than one are provided, returns `400`. If not found, returns `404`.

## Data model

- **Users**: `id` (UUID), `accountNumber`, `name`, `email`, `balance` (≥ 0).
- **Transactions**: `id`, `origin`, `destination`, `amount`, `status` (PENDING | CONFIRMED | REJECTED), `date`.
- **balance_operations**: audit log of each debit/credit: `user_id`, `transaction_id`, `operation_type` (DEBIT|CREDIT), `amount`, `balance_after`, `created_at`.
