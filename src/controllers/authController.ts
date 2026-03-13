import type { Request, Response } from "express";
import { InvalidCredentialsError } from "../exceptions/index.js";
import {
  defaultAuthService,
  type IAuthService,
} from "../services/authService.js";

export interface IAuthController {
  login(req: Request, res: Response): Promise<void>;
}

export class AuthController implements IAuthController {
  constructor(private readonly authService: IAuthService) {}

  login = async (req: Request, res: Response): Promise<void> => {
    try {
      const { email, password } = req.body as { email?: string; password?: string };
      if (typeof email !== "string" || typeof password !== "string") {
        res.status(400).json({ error: "email and password (strings) required" });
        return;
      }
      const result = await this.authService.login({ email, password });
      res.json(result);
    } catch (e) {
      if (e instanceof InvalidCredentialsError) {
        res.status(401).json({ error: "Invalid email or password" });
        return;
      }
      res.status(500).json({ error: "Login failed" });
    }
  };
}

export const authController = new AuthController(defaultAuthService);
export const login = authController.login;
