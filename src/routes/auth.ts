import { Router } from "express";
import {
  authController,
  type IAuthController,
} from "../controllers/authController.js";

export function createAuthRouter(controller: IAuthController = authController): Router {
  const router = Router();
  router.post("/login", controller.login);
  return router;
}

const router = createAuthRouter();
export default router;
