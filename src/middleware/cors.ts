import { config } from "../config/env";

export function corsHeaders(origin: string | null): Headers {
  const headers = new Headers();

  const allowedOrigins = config.cors.allowedOrigins;

  // Check if origin is allowed
  if (
    allowedOrigins.includes("*") ||
    (origin && allowedOrigins.includes(origin))
  ) {
    headers.set("Access-Control-Allow-Origin", origin || "*");
    headers.set(
      "Access-Control-Allow-Methods",
      "GET, POST, PATCH, DELETE, OPTIONS"
    );
    headers.set(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization"
    );
    headers.set("Access-Control-Max-Age", "86400");
    headers.set("Access-Control-Allow-Credentials", "true");
  }

  return headers;
}

export function handleCorsPreflightRequest(request: Request): Response {
  const origin = request.headers.get("Origin");
  const headers = corsHeaders(origin);

  return new Response(null, {
    status: 204,
    headers,
  });
}

export function addCorsHeaders(response: Response, origin: string | null): Response {
  const headers = corsHeaders(origin);

  // Copy CORS headers to response
  headers.forEach((value, key) => {
    response.headers.set(key, value);
  });

  return response;
}
