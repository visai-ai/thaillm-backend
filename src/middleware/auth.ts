import { Context, Next } from "hono";
import { UNAUTHORIZED } from "../constants/http-status";
import { authService } from "../service/authService";
import { extractTokenFromHeaders } from "../util/authUtils";
import { AppError } from "../util/error";

export interface UserAuth {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  name: string;
  roles: string[];
  isActive: boolean;
  emailVerified: boolean;
  verifiedAt: string | null;
  acceptTermOfUseAt: string | null;
  createdAt: string;
  updatedAt: string;
}
export const authRequired = async (c: Context, next: Next) => {
  const authHeader = c.req.header("Authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return c.json(AppError.AUTHORIZATION_REQUIRED.toJSON(), UNAUTHORIZED);
  }

  const token = extractTokenFromHeaders(c) as string;
  const validation = await authService.validateSession(token);

  if (!validation || !validation.user) {
    return c.json(AppError.INVALID_TOKEN.toJSON(), UNAUTHORIZED);
  }

  // Block inactive (banned) users
  if (validation.user.isActive === false) {
    return c.json(AppError.FORBIDDEN.toJSON(), UNAUTHORIZED);
  }

  // Attach user to context for downstream handlers
  c.set("user", validation.user as UserAuth);
  await next();
};

export const adminRequired = async (c: Context, next: Next) => {
  const user = c.get("user") as UserAuth | undefined;
  if (!user || !user.roles?.includes("admin")) {
    return c.json(AppError.FORBIDDEN.toJSON(), 403);
  }
  await next();
};

export const apiKeyRequired = async (c: Context, next: Next) => {
  const apiKey = c.req.header("x-api-key") || c.req.header("X-API-KEY");
  if (!apiKey || apiKey !== process.env.INTERNAL_AI_API_KEY) {
    return c.json({ message: "Invalid or missing API key" }, 401);
  }
  await next();
};
