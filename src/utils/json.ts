/**
 * Convert BigInt values to strings for JSON serialization
 */
export function serializeForJson(obj: any): any {
  if (obj === null || obj === undefined) {
    return obj;
  }

  if (typeof obj === "bigint") {
    return obj.toString();
  }

  if (Array.isArray(obj)) {
    return obj.map(serializeForJson);
  }

  if (typeof obj === "object") {
    const serialized: any = {};
    for (const key in obj) {
      if (Object.prototype.hasOwnProperty.call(obj, key)) {
        serialized[key] = serializeForJson(obj[key]);
      }
    }
    return serialized;
  }

  return obj;
}

/**
 * Create a JSON response with BigInt serialization support
 */
export function jsonResponse(data: any, init?: ResponseInit): Response {
  const serialized = serializeForJson(data);
  return Response.json(serialized, init);
}
