import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { signSessionToken, type SessionPayload } from '../../lib/jwt';
import { badRequest, conflict, unauthorized, notFound } from '../../core/errors';
import type { ApiConfig } from '../../config';

export interface PublicUser {
  id: string;
  email: string;
  name: string | null;
}

export interface RegisterInput {
  email: string;
  name?: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export const USER_SELECT = {
  id: true,
  email: true,
  name: true,
} as const;

export class AuthService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly config: ApiConfig
  ) {}

  async register(input: RegisterInput): Promise<PublicUser> {
    const email = input.email.toLowerCase().trim();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw conflict('Email already registered');

    const user = await this.prisma.user.create({
      data: {
        email,
        name: input.name?.trim() || email.split('@')[0],
        hashedPassword: await bcrypt.hash(input.password, 12),
      },
      select: USER_SELECT,
    });
    return user;
  }

  async login(
    input: LoginInput
  ): Promise<{ user: PublicUser; token: string }> {
    const email = input.email.toLowerCase().trim();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user?.hashedPassword) throw unauthorized('Invalid email or password');

    const valid = await bcrypt.compare(input.password, user.hashedPassword);
    if (!valid) throw unauthorized('Invalid email or password');

    const token = this.issueToken({ id: user.id, email: user.email });
    return { user: { id: user.id, email: user.email, name: user.name }, token };
  }

  private issueToken(user: { id: string; email: string }): string {
    return signSessionToken({ sub: user.id, email: user.email }, this.config);
  }

  async me(session: SessionPayload): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: session.sub },
      select: USER_SELECT,
    });
    if (!user) throw notFound('User not found');
    return user;
  }
}

export function validatePassword(value: string): string {
  if (value.length < 8) throw badRequest('Password must be at least 8 characters');
  return value;
}