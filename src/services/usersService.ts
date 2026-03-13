import type { User } from "../types/index.js";
import {
  defaultUserRepository,
  type UserRepository,
} from "../repositories/userRepository.js";

export type UserLookupBy = { id?: string; accountNumber?: string; email?: string };

export interface IUsersService {
  findUser(by: UserLookupBy): Promise<User | null>;
}

export class UsersService implements IUsersService {
  constructor(private readonly userRepository: UserRepository) {}

  /** Find user by exactly one of id, accountNumber, or email. */
  findUser = async (by: UserLookupBy): Promise<User | null> => {
    if (by.id) return this.userRepository.findById(by.id);
    if (by.accountNumber) return this.userRepository.findByAccountNumber(by.accountNumber);
    if (by.email) return this.userRepository.findByEmail(by.email);
    return null;
  };
}

export const defaultUsersService = new UsersService(defaultUserRepository);
export const findUser = defaultUsersService.findUser.bind(defaultUsersService);
