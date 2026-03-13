import "dotenv/config";
import express from "express";
import swaggerUi from "swagger-ui-express";
import { createAuthRouter } from "./routes/auth.js";
import { createTransactionsRouter } from "./routes/transactions.js";
import { createUsersRouter } from "./routes/users.js";
import { openApiDocument } from "./docs/openapi.js";
import { initSchema, seedUsers } from "./db/init.js";
import { logger } from "./logger.js";
import { TransactionsController } from "./controllers/transactionsController.js";
import { TransactionsService } from "./services/transactionsService.js";
import { AuthController } from "./controllers/authController.js";
import { UsersController } from "./controllers/usersController.js";
import { AuthService } from "./services/authService.js";
import { UsersService } from "./services/usersService.js";
import { runInTransaction } from "./db/transactionRunner.js";
import { defaultUserRepository } from "./repositories/userRepository.js";
import { defaultTransactionRepository } from "./repositories/transactionRepository.js";
import { defaultBalanceOperationsRepository } from "./repositories/balanceOperationsRepository.js";

const app = express();
app.use(express.json());

const txService = new TransactionsService({
  runInTransaction,
  userRepository: defaultUserRepository,
  transactionRepository: defaultTransactionRepository,
  balanceOperationsRepository: defaultBalanceOperationsRepository,
});
const transactionsController = new TransactionsController(txService);
const transactionsRouter = createTransactionsRouter(transactionsController);
const authService = new AuthService(defaultUserRepository);
const authController = new AuthController(authService);
const authRouter = createAuthRouter(authController);
const usersService = new UsersService(defaultUserRepository);
const usersController = new UsersController(usersService);
const usersRouter = createUsersRouter(usersController);

app.use("/auth", authRouter);
app.use("/transactions", transactionsRouter);
app.use("/users", usersRouter);

app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(openApiDocument));

const port = process.env.PORT ?? 3000;

async function start() {
  try {
    logger.info("Initializing database schema");
    await initSchema();
    logger.info("Seeding users");
    await seedUsers();
    app.listen(port, () => {
      logger.info("Server ready", { port, url: `http://localhost:${port}` });
    });
  } catch (err) {
    logger.error("Failed to start server", {
      error: err instanceof Error ? err.message : String(err),
    });
    process.exit(1);
  }
}

start();
