import bcrypt from 'bcryptjs';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { ConflictError, UnauthorizedError } from '../domain/errors.js';
import type { PublicUser, Role, User } from '../domain/types.js';
import type { UserRepository } from '../repositories/userRepository.js';

export interface AuthTokenPayload {
  sub: string;
  role: Role;
}

export interface AuthResult {
  token: string;
  user: PublicUser;
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  role: Role;
}

export interface LoginInput {
  email: string;
  password: string;
}

function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt.toISOString(),
  };
}

export class AuthService {
  constructor(
    private readonly userRepo: UserRepository,
    private readonly jwtSecret: string,
    private readonly jwtExpiresIn: string = '8h',
    private readonly saltRounds: number = 10,
  ) {}

  async register(input: RegisterInput): Promise<AuthResult> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const existing = await this.userRepo.findByEmail(normalizedEmail);
    if (existing) {
      throw new ConflictError('Email is already registered');
    }

    const passwordHash = await bcrypt.hash(input.password, this.saltRounds);
    const user = await this.userRepo.create({
      name: input.name.trim(),
      email: normalizedEmail,
      passwordHash,
      role: input.role,
    });

    const token = this.signToken(user);
    return { token, user: toPublicUser(user) };
  }

  async login(input: LoginInput): Promise<AuthResult> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const user = await this.userRepo.findByEmail(normalizedEmail);
    if (!user) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const valid = await bcrypt.compare(input.password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const token = this.signToken(user);
    return { token, user: toPublicUser(user) };
  }

  async me(userId: string): Promise<PublicUser> {
    const user = await this.userRepo.findById(userId);
    if (!user) {
      throw new UnauthorizedError('User session is no longer valid');
    }
    return toPublicUser(user);
  }

  verifyToken(token: string): { id: string; role: Role } {
    try {
      const decoded = jwt.verify(token, this.jwtSecret) as Partial<AuthTokenPayload>;
      if (
        !decoded.sub ||
        (decoded.role !== 'DOCENTE' && decoded.role !== 'ESTUDIANTE')
      ) {
        throw new UnauthorizedError('Invalid authentication token');
      }
      return { id: decoded.sub, role: decoded.role };
    } catch {
      throw new UnauthorizedError('Invalid or expired authentication token');
    }
  }

  private signToken(user: User): string {
    const payload: AuthTokenPayload = {
      sub: user.id,
      role: user.role,
    };
    return jwt.sign(payload, this.jwtSecret, {
      expiresIn: this.jwtExpiresIn as SignOptions['expiresIn'],
    });
  }
}
