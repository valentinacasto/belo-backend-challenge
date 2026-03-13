import type { Request, Response } from "express";
import {
  defaultUsersService,
  type IUsersService,
} from "../services/usersService.js";

export interface IUsersController {
  get(req: Request, res: Response): Promise<void>;
}

export class UsersController implements IUsersController {
  constructor(private readonly usersService: IUsersService) {}

  get = async (req: Request, res: Response): Promise<void> => {
    try {
      const id = typeof req.query.id === "string" ? req.query.id : undefined;
      const accountNumber =
        typeof req.query.accountNumber === "string" ? req.query.accountNumber : undefined;
      const email = typeof req.query.email === "string" ? req.query.email : undefined;

      const provided = [id, accountNumber, email].filter(Boolean);
      if (provided.length !== 1) {
        res.status(400).json({
          error:
            "Exactly one query parameter is required: id, accountNumber, or email",
        });
        return;
      }

      const by = id
        ? { id }
        : accountNumber
          ? { accountNumber }
          : { email: email! };
      const user = await this.usersService.findUser(by);
      if (!user) {
        res.status(404).json({ error: "User not found" });
        return;
      }
      res.json(user);
    } catch {
      res.status(500).json({ error: "Failed to get user" });
    }
  };
}

export const usersController = new UsersController(defaultUsersService);
export const get = usersController.get;
