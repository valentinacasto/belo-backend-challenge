import { Router } from "express";
import {
  usersController,
  type IUsersController,
} from "../controllers/usersController.js";
import { authMiddleware } from "../middleware/authMiddleware.js";

export function createUsersRouter(controller: IUsersController = usersController): Router {
  const router = Router();
  router.use(authMiddleware);
  router.get("/", controller.get);
  return router;
}

const router = createUsersRouter();
export default router;
