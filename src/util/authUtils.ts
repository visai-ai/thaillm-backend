import { Context } from 'hono';

/**
 * Extracts the token from the Authorization header in the request.
 * @param c - The Hono context object.
 * @returns The extracted token or null if not found.
 */
export function extractTokenFromHeaders(c: Context): string | null {
  const authHeader = c.req.header('Authorization') || c.req.header('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.substring(7); // Remove 'Bearer ' prefix
  }
  return null; // No valid token found
}
