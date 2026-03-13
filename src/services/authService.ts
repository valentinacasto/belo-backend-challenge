import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import type { AuthUser } from "../types/index.js";
import { InvalidCredentialsError } from "../exceptions/index.js";
import {
  defaultUserRepository,
  type UserRepository,
} from "../repositories/userRepository.js";
import { logger } from "../logger.js";

const JWT_SECRET = process.env.JWT_SECRET ?? "dev-secret-change-in-production";
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN ?? "7d";

export interface LoginInput {
  email: string;
  password: string;
}

export interface LoginResult {
  token: string;
  user: AuthUser;
}

export interface IAuthService {
  login(input: LoginInput): Promise<LoginResult>;
}

export class AuthService implements IAuthService {
  constructor(private readonly userRepository: UserRepository) {}

  login = async (input: LoginInput): Promise<LoginResult> => {
    const user = await this.userRepository.findByEmailWithPassword(input.email);
    if (!user) {
      logger.warn("Login failed: invalid credentials");
      throw new InvalidCredentialsError();
    }
    const valid = await bcrypt.compare(input.password, user.passwordHash);
    if (!valid) {
      logger.warn("Login failed: invalid credentials");
      throw new InvalidCredentialsError();
    }
    const payload: AuthUser = { userId: user.id, accountNumber: user.accountNumber };
    const token = jwt.sign(
      payload,
      JWT_SECRET as string,
      { expiresIn: JWT_EXPIRES_IN } as jwt.SignOptions
    );
    logger.info("Login success", { userId: user.id, accountNumber: user.accountNumber });
    return { token, user: payload };
  };
}

export const defaultAuthService = new AuthService(defaultUserRepository);

export const login = defaultAuthService.login.bind(defaultAuthService);
