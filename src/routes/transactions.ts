import { Router } from "express";
import {
  transactionsController,
  type ITransactionsController,
} from "../controllers/transactionsController.js";
import { authMiddleware } from "../middleware/authMiddleware.js";

export function createTransactionsRouter(
  controller: ITransactionsController = transactionsController
): Router {
  const router = Router();
  router.use(authMiddleware);
  router.post("/", controller.create);
  router.get("/", controller.list);
  router.patch("/:id/approve", controller.approve);
  router.patch("/:id/reject", controller.reject);
  return router;
}

const router = createTransactionsRouter();
export default router;
