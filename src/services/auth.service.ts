import { prisma } from "../../lib/prisma";
import { config } from "../config/env";
import type { User } from "../../generated/prisma/client";

export class AuthError extends Error {
  constructor(message: string, public statusCode: number = 401) {
    super(message);
    this.name = "AuthError";
  }
}

export interface RegisterInput {
  email: string;
  password: string;
  name?: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface AuthResponse {
  token: string;
  user: Omit<User, "passwordHash">;
}

export async function register(input: RegisterInput): Promise<AuthResponse> {
  // Check if user already exists
  const existing = await prisma.user.findUnique({
    where: { email: input.email },
  });

  if (existing) {
    throw new AuthError("User with this email already exists", 409);
  }

  // Hash password using Bun's built-in password hashing
  const passwordHash = await Bun.password.hash(input.password);

  // Create user
  const user = await prisma.user.create({
    data: {
      email: input.email,
      passwordHash,
      name: input.name,
    },
  });

  // Create session
  const { token } = await createSession(user.id);

  // Return user without password hash
  const { passwordHash: _, ...userWithoutPassword } = user;

  return {
    token,
    user: userWithoutPassword,
  };
}

export async function login(input: LoginInput): Promise<AuthResponse> {
  // Find user
  const user = await prisma.user.findUnique({
    where: { email: input.email },
  });

  if (!user) {
    throw new AuthError("Invalid credentials");
  }

  // Verify password
  const valid = await Bun.password.verify(input.password, user.passwordHash);

  if (!valid) {
    throw new AuthError("Invalid credentials");
  }

  // Create session
  const { token } = await createSession(user.id);

  // Return user without password hash
  const { passwordHash: _, ...userWithoutPassword } = user;

  return {
    token,
    user: userWithoutPassword,
  };
}

export async function logout(token: string): Promise<void> {
  await prisma.session.delete({
    where: { token },
  });
}

export async function authenticate(
  token: string
): Promise<Omit<User, "passwordHash">> {
  const session = await prisma.session.findUnique({
    where: { token },
    include: { user: true },
  });

  if (!session) {
    throw new AuthError("Invalid or expired session");
  }

  if (session.expiresAt < new Date()) {
    // Session expired, delete it
    await prisma.session.delete({ where: { id: session.id } });
    throw new AuthError("Session expired");
  }

  // Return user without password hash
  const { passwordHash: _, ...userWithoutPassword } = session.user;
  return userWithoutPassword;
}

async function createSession(userId: string): Promise<{ token: string }> {
  const token = crypto.randomUUID();
  const expiresAt = new Date(
    Date.now() + config.auth.sessionDurationHours * 60 * 60 * 1000
  );

  await prisma.session.create({
    data: {
      userId,
      token,
      expiresAt,
    },
  });

  return { token };
}

export async function getCurrentUser(
  token: string | null | undefined
): Promise<Omit<User, "passwordHash"> | null> {
  if (!token) {
    return null;
  }

  try {
    return await authenticate(token);
  } catch (error) {
    return null;
  }
}
