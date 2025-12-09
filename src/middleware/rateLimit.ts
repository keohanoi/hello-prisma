import { config } from "../config/env";
import { Context, Next } from 'hono';

interface RateLimitRecord {
  count: number;
  resetAt: number;
}

const rateLimitStore = new Map<string, RateLimitRecord>();

export class RateLimitError extends Error {
  constructor(message: string = "Rate limit exceeded") {
    super(message);
    this.name = "RateLimitError";
  }
}

function getClientIdentifier(request: Request): string {
  // Try to get user ID from Authorization header
  const authHeader = request.headers.get("Authorization");
  if (authHeader) {
    return `user:${authHeader}`;
  }

  // Fall back to IP address
  const forwardedFor = request.headers.get("X-Forwarded-For");
  if (forwardedFor) {
    return `ip:${forwardedFor.split(",")[0]!.trim()}`;
  }

  // Default identifier
  return "ip:unknown";
}

export function rateLimit(maxRequests: number, windowMs: number) {
  return async (request: Request): Promise<void> => {
    const identifier = getClientIdentifier(request);
    const now = Date.now();

    const record = rateLimitStore.get(identifier);

    if (!record || record.resetAt < now) {
      // Create new record or reset expired one
      rateLimitStore.set(identifier, {
        count: 1,
        resetAt: now + windowMs,
      });
      return;
    }

    if (record.count >= maxRequests) {
      const retryAfter = Math.ceil((record.resetAt - now) / 1000);
      throw new RateLimitError(
        `Rate limit exceeded. Try again in ${retryAfter} seconds.`
      );
    }

    record.count++;
  };
}

// Pre-configured rate limiters
export const apiRateLimit = rateLimit(
  config.rateLimit.maxRequests,
  config.rateLimit.windowMs
);

export const uploadRateLimit = rateLimit(
  config.rateLimit.uploadMax,
  config.rateLimit.windowMs
);

// Hono middleware wrappers
export async function honoApiRateLimit(c: Context, next: Next) {
  try {
    await apiRateLimit(c.req.raw);
    await next();
  } catch (error) {
    if (error instanceof RateLimitError) {
      return c.json({ error: error.message }, 429);
    }
    throw error;
  }
}

export async function honoUploadRateLimit(c: Context, next: Next) {
  try {
    await uploadRateLimit(c.req.raw);
    await next();
  } catch (error) {
    if (error instanceof RateLimitError) {
      return c.json({ error: error.message }, 429);
    }
    throw error;
  }
}

// Cleanup old entries periodically (every 10 minutes)
setInterval(() => {
  const now = Date.now();
  for (const [key, record] of rateLimitStore.entries()) {
    if (record.resetAt < now) {
      rateLimitStore.delete(key);
    }
  }
}, 10 * 60 * 1000);
