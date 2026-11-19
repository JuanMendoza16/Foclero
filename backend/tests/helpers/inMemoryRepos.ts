import crypto from 'node:crypto';
import { ConflictError } from '../../src/domain/errors.js';
import type { User } from '../../src/domain/types.js';
import type { CreateUserInput, UserRepository } from '../../src/repositories/userRepository.js';

export class InMemoryUserRepository implements UserRepository {
  private readonly users = new Map<string, User>();

  async findByEmail(email: string): Promise<User | null> {
    for (const user of this.users.values()) {
      if (user.email === email) {
        return user;
      }
    }
    return null;
  }

  async findById(id: string): Promise<User | null> {
    return this.users.get(id) ?? null;
  }

  async create(input: CreateUserInput): Promise<User> {
    if (await this.findByEmail(input.email)) {
      throw new ConflictError('Email is already registered');
    }
    const user: User = {
      id: crypto.randomUUID(),
      name: input.name,
      email: input.email,
      passwordHash: input.passwordHash,
      role: input.role,
      createdAt: new Date(),
    };
    this.users.set(user.id, user);
    return user;
  }
}
