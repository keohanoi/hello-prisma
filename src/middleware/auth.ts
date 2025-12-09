import { authenticate, AuthError } from "../services/auth.service";
import type { User } from "../../generated/prisma/client";
import type { Video } from "../../generated/prisma/client";
import { Context, Next } from 'hono';

// Base authentication function
export async function authenticateRequest(
  request: Request
): Promise<Omit<User, "passwordHash">> {
  const authHeader = request.headers.get("Authorization");

  if (!authHeader) {
    throw new AuthError("Authorization header required");
  }

  const token = authHeader.replace("Bearer ", "");

  if (!token) {
    throw new AuthError("Invalid authorization header format");
  }

  return await authenticate(token);
}

// Hono middleware wrapper
export async function requireAuth(c: Context, next: Next) {
  try {
    const user = await authenticateRequest(c.req.raw);
    c.set('user', user);
    await next();
  } catch (error) {
    if (error instanceof AuthError) {
      return c.json({ error: error.message }, error.statusCode);
    }
    return c.json({ error: 'Unauthorized' }, 401);
  }
}

export function getAuthToken(request: Request): string | null {
  const authHeader = request.headers.get("Authorization");

  if (!authHeader) {
    return null;
  }

  return authHeader.replace("Bearer ", "");
}

export function canAccessVideo(
  video: Video & { uploaderId: string },
  userId?: string
): boolean {
  // Public videos are accessible to everyone
  if (video.visibility === "PUBLIC") {
    return true;
  }

  // Unauthenticated users can't access non-public videos
  if (!userId) {
    return false;
  }

  // Owner can always access their own videos
  if (video.uploaderId === userId) {
    return true;
  }

  // Unlisted videos are accessible if you have the link
  if (video.visibility === "UNLISTED") {
    return true;
  }

  // Private videos are only accessible to the owner
  return false;
}

export function canModifyVideo(
  video: Video & { uploaderId: string },
  user: Omit<User, "passwordHash">
): boolean {
  // Owner can modify their videos
  if (video.uploaderId === user.id) {
    return true;
  }

  // Admins and moderators can modify any video
  if (user.role === "ADMIN" || user.role === "MODERATOR") {
    return true;
  }

  return false;
}

export function requireRole(
  user: Omit<User, "passwordHash">,
  allowedRoles: string[]
): void {
  if (!allowedRoles.includes(user.role)) {
    throw new AuthError("Insufficient permissions", 403);
  }
}
