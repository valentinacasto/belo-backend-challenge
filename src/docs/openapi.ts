/**
 * OpenAPI 3.0 specification for the Transactions API.
 */
export const openApiDocument = {
  openapi: "3.0.3",
  info: {
    title: "Belo Transactions API",
    description:
      "Simulates transactions between users. Transactions are atomic when confirmed (amount ≤ 50000 are auto-confirmed).",
    version: "1.0.0",
  },
  servers: [
    { url: "http://localhost:3000", description: "Local" },
  ],
  paths: {
    "/transactions": {
      post: {
        summary: "Create a transaction",
        description:
          "Creates a PENDING transaction (or CONFIRMED when amount ≤ 50000). Origin and destination are **account numbers** (e.g. ACC001, ACC002).",
        operationId: "createTransaction",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["origin", "destination", "amount"],
                properties: {
                  origin: {
                    type: "string",
                    example: "ACC001",
                    description: "Origin account number",
                  },
                  destination: {
                    type: "string",
                    example: "ACC002",
                    description: "Destination account number",
                  },
                  amount: {
                    type: "number",
                    minimum: 0.01,
                    example: 100.5,
                    description: "Amount to transfer",
                  },
                },
              },
            },
          },
        },
        responses: {
          "201": {
            description: "Transaction created",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Transaction" },
              },
            },
          },
          "400": {
            description: "Invalid body or insufficient balance",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
          "404": {
            description: "Origin or destination account not found",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
          "500": {
            description: "Server error",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
        },
      },
      get: {
        summary: "List transactions by user",
        description:
          "Returns transactions where the user is origin or destination, sorted by date descending, with pagination. If userId is omitted, the authenticated user's id is used.",
        operationId: "listTransactions",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "userId",
            in: "query",
            required: false,
            schema: { type: "string", format: "uuid" },
            description: "User ID (UUID). Optional; defaults to authenticated user id.",
          },
          {
            name: "page",
            in: "query",
            required: false,
            schema: { type: "integer", minimum: 1, default: 1 },
            description: "Page number (1-based)",
          },
          {
            name: "size",
            in: "query",
            required: false,
            schema: { type: "integer", minimum: 1, maximum: 100, default: 10 },
            description: "Page size",
          },
        ],
        responses: {
          "200": {
            description: "Paginated list",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    transactions: {
                      type: "array",
                      items: { $ref: "#/components/schemas/Transaction" },
                    },
                    total: { type: "integer" },
                    page: { type: "integer" },
                    size: { type: "integer" },
                    totalPages: { type: "integer" },
                  },
                },
              },
            },
          },
          "400": {
            description: "Invalid pagination parameters or missing auth context",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
          "403": {
            description: "Attempt to list transactions for a different user",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
          "401": {
            description: "Missing or invalid token",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
          "500": {
            description: "Server error",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
        },
      },
    },
    "/transactions/{id}/approve": {
      patch: {
        summary: "Approve a transaction",
        description:
          "Confirms a PENDING transaction: atomically debits origin, credits destination, sets status to CONFIRMED, and records balance operations.",
        operationId: "approveTransaction",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string", format: "uuid" },
            description: "Transaction ID",
          },
        ],
        responses: {
          "200": {
            description: "Transaction approved",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Transaction" },
              },
            },
          },
          "400": {
            description: "Insufficient balance",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
          "404": {
            description: "Transaction not found",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
          "409": {
            description: "Transaction is not PENDING",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
          "500": {
            description: "Server error",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
          "401": {
            description: "Missing or invalid token",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
        },
      },
    },
    "/transactions/{id}/reject": {
      patch: {
        summary: "Reject a transaction",
        description: "Sets a PENDING transaction status to REJECTED.",
        operationId: "rejectTransaction",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string", format: "uuid" },
            description: "Transaction ID",
          },
        ],
        responses: {
          "200": {
            description: "Transaction rejected",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Transaction" },
              },
            },
          },
          "404": {
            description: "Transaction not found",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
          "409": {
            description: "Transaction is not PENDING",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
          "500": {
            description: "Server error",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
          "401": {
            description: "Missing or invalid token",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
        },
      },
    },
    "/users": {
      get: {
        summary: "Find user by id, accountNumber, or email",
        description:
          "Returns one user. Requires exactly one query parameter: id (UUID), accountNumber (e.g. ACC001), or email. Requires JWT (Authorize with Bearer token).",
        operationId: "getUser",
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: "id",
            in: "query",
            required: false,
            schema: { type: "string", format: "uuid" },
            description: "User ID",
          },
          {
            name: "accountNumber",
            in: "query",
            required: false,
            schema: { type: "string", example: "ACC001" },
            description: "Account number",
          },
          {
            name: "email",
            in: "query",
            required: false,
            schema: { type: "string", format: "email", example: "julia@example.com" },
            description: "Email",
          },
        ],
        responses: {
          "200": {
            description: "User found",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/User" },
              },
            },
          },
          "400": {
            description: "None or more than one of id, accountNumber, email provided",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
          "401": {
            description: "Missing or invalid token",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
          "404": {
            description: "User not found",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
          "500": {
            description: "Server error",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Error" },
              },
            },
          },
        },
      },
    },
  },
  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
        description: "JWT from POST /auth/login",
      },
    },
    schemas: {
      User: {
        type: "object",
        properties: {
          id: { type: "string", format: "uuid" },
          accountNumber: { type: "string" },
          name: { type: "string" },
          email: { type: "string", format: "email" },
          balance: { type: "number" },
        },
      },
      Transaction: {
        type: "object",
        properties: {
          id: { type: "string", format: "uuid" },
          origin: { type: "string", format: "uuid", description: "Origin user ID" },
          destination: {
            type: "string",
            format: "uuid",
            description: "Destination user ID",
          },
          amount: { type: "number" },
          status: {
            type: "string",
            enum: ["PENDING", "CONFIRMED", "REJECTED"],
          },
          date: { type: "string", format: "date-time" },
        },
      },
      Error: {
        type: "object",
        properties: {
          error: { type: "string" },
        },
      },
    },
  },
} as const;
