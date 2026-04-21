import { Context } from "hono";
import appConfig from "../config/appConfig";
import logger from "../config/logger";
import { CONFLICT } from "../constants/http-status";
import { auth } from "../lib/auth";
import { userRepository } from "../repository";
import { sessionRepository } from "../repository/sessionRepository";
import { AppError, ErrorResponse, SignInError } from "../util/error";

export interface SignUpRequest {
  email: string;
  password: string;
}

export interface SignInRequest {
  email: string;
  password: string;
}

// Legacy interfaces for backward compatibility
export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
}

export interface RefreshTokenRequest {
  refreshToken: string;
}

export interface SignUpResponse {
  token: null;
  user: {
    id: string;
    email: string;
    name: string;
    image: string | null | undefined;
    emailVerified: boolean;
    createdAt: Date;
    updatedAt: Date;
  };
}

export class AuthService {
  /**
   * Sign up a new user using better-auth
   */
  async signUp(request: SignUpRequest) {
    try {
      // find user if already exists
      const existingUser = await userRepository.findByEmail(request.email);
      if (existingUser) {
        throw new ErrorResponse({
          error: "User already exists",
          code: "USER_ALREADY_EXISTS",
          httpStatus: CONFLICT,
        });
      }

      // Create a name from the email
      const nameParts = request.email.split("@");
      const name = nameParts[0] || request.email;

      logger.info(
        { email: request.email },
        "Attempting to sign up new user with better-auth"
      );

      const result = (await auth.api.signUpEmail({
        body: {
          email: request.email,
          password: request.password,
          firstName: name,
          lastName: "",
          name: name,
        },
      })) as SignUpResponse;

      logger.info(
        { userId: result?.user?.id, email: request.email },
        "Successfully created user with better-auth"
      );

      return result;
    } catch (error) {
      logger.error(
        { error, email: request.email },
        "Better-auth sign up error"
      );
      throw error;
    }
  }

  /**
   * Sign in a user using better-auth
   */
  async signIn(request: SignInRequest) {
    try {
      const result = await auth.api.signInEmail({
        body: {
          email: request.email,
          password: request.password,
        },
      });

      // After successful auth provider sign-in, ensure user is active in our DB
      const completeUser = await userRepository.findByEmail(request.email);
      if (completeUser?.isActive === false) {
        throw AppError.FORBIDDEN;
      }

      return result;
    } catch (error) {
      // Handle better-auth errors
      if (error && typeof error === "object" && "body" in error) {
        const err = error as {
          body?: {
            code?: string;
            error?: string;
          };
        };
        if (err.body?.code === "INVALID_EMAIL_OR_PASSWORD") {
          throw AppError.INVALID_CREDENTIALS;
        }
      }
      logger.error(
        { error, email: request.email },
        "Better-auth sign in error"
      );
      throw SignInError.create();
    }
  }

  async verifyEmail(token: string) {
    try {
      const result = await auth.api.verifyEmail({
        query: {
          token: token,
        },
      });
      console.log("Email verification result:", result);
      return result;
    } catch (error) {
      logger.error(
        { error, token: token.substring(0, 10) + "..." },
        "Better-auth email verification error"
      );
      throw error;
    }
  }

  async sendVerificationEmail(email: string) {
    try {
      const result = await auth.api.sendVerificationEmail({
        body: {
          email: email,
          callbackURL: appConfig.frontendEmailVerificationCallbackURL,
        },
      });
      return result;
    } catch (error) {
      logger.error(
        { error, email: email },
        "Better-auth resend verification email error"
      );
      throw error;
    }
  }

  /**
   * Send password reset email using better-auth
   */
  async forgetPassword(email: string) {
    try {
      // Use the configured callback URL (which already includes base path)
      const redirectTo = appConfig.frontendResetPasswordCallbackURL;

      const result = await auth.api.requestPasswordReset({
        body: {
          email: email,
          redirectTo: redirectTo,
        },
      });
      return result;
    } catch (error) {
      logger.error(
        { error, email: email },
        "Better-auth request password reset error"
      );
      throw error;
    }
  }

  /**
   * Reset password using token from email
   */
  async resetPassword(token: string, newPassword: string) {
    try {
      const result = await auth.api.resetPassword({
        body: {
          token: token,
          newPassword: newPassword,
        },
      });
      return result;
    } catch (error) {
      logger.error(
        { error, token: token.substring(0, 10) + "..." },
        "Better-auth reset password error"
      );
      throw error;
    }
  }

  /**
   * Sign out a user using better-auth
   */
  async signOut(headers: Record<string, string>) {
    try {
      const result = await auth.api.signOut({
        headers: new Headers(headers),
      });

      return result;
    } catch (error) {
      logger.error({ error }, "Better-auth sign out error");
      throw error;
    }
  }

  async refreshSession(token: string) {
    try {
      // Get current session - this will automatically extend it if within updateAge
      const sessionResult = await this.getSessionByToken(token);

      logger.info({ sessionResult }, "Session result from getSession");

      if (!sessionResult || !sessionResult.session || !sessionResult.user) {
        logger.warn({ sessionResult }, "Invalid session result structure");
        throw new Error("No valid session to refresh");
      }

      logger.info(
        {
          sessionId: sessionResult.session.id,
          userId: sessionResult.user.id,
        },
        "Session refresh successful"
      );

      // Session is automatically extended by better-auth
      return {
        session: sessionResult.session,
        user: sessionResult.user,
        token: sessionResult.session.token || "",
      };
    } catch (error) {
      logger.error({ error, token }, "Session refresh error");
      throw error;
    }
  }

  /**
   * Refresh session using direct database lookup by token
   */
  async refreshSessionByToken(token: string) {
    try {
      logger.info(
        { token: token.substring(0, 10) + "..." },
        "Refreshing session by token"
      );

      const sessionData = await this.getSessionByToken(token);

      if (!sessionData) {
        throw new Error("Invalid or expired session token");
      }

      logger.info(
        {
          sessionId: sessionData.session.id,
          userId: sessionData.user.id,
        },
        "Session refresh by token successful"
      );

      return sessionData;
    } catch (error) {
      logger.error(
        { error, token: token.substring(0, 10) + "..." },
        "Session refresh by token error"
      );
      throw error;
    }
  }

  /**
   * Logout by invalidating session token using SessionRepository
   */
  async logoutByToken(token: string) {
    try {
      logger.info(
        { token: token.substring(0, 10) + "..." },
        "Logging out session by token"
      );

      const success = await sessionRepository.invalidateSession(token);

      if (!success) {
        logger.warn(
          { token: token.substring(0, 10) + "..." },
          "Session not found for logout"
        );
        return false;
      }

      logger.info(
        {
          token: token.substring(0, 10) + "...",
        },
        "Session logged out successfully"
      );

      return true;
    } catch (error) {
      logger.error(
        { error, token: token.substring(0, 10) + "..." },
        "Logout by token error"
      );
      throw error;
    }
  }

  /**
   * Set cookies from better-auth response to Hono context
   */
  setCookies(c: Context, result: any) {
    if (result && result.headers) {
      const setCookieHeader = result.headers["set-cookie"];
      if (setCookieHeader) {
        // Handle both single cookie and array of cookies
        const cookies = Array.isArray(setCookieHeader)
          ? setCookieHeader
          : [setCookieHeader];
        cookies.forEach((cookie) => {
          c.header("Set-Cookie", cookie);
        });
      }
    }
  }

  async validateSession(token: string) {
    try {
      const sessionResult = await this.getSessionByToken(token);
      if (!sessionResult) {
        logger.warn(
          { token: token.substring(0, 10) + "..." },
          "Session validation failed - no session found"
        );
        return null;
      }

      return {
        session: {
          ...sessionResult.session,
          isValid: true,
        },
        user: sessionResult.user,
      };
    } catch (error) {
      logger.error(
        { error, token: token.substring(0, 10) + "..." },
        "Session validation error"
      );
      return null;
    }
  }

  /**
   * Get session from SessionRepository by token
   */
  async getSessionByToken(token: string) {
    try {
      const sessionWithUser = await sessionRepository.findByTokenWithUser(
        token
      );

      if (!sessionWithUser) {
        logger.warn(
          { token: token.substring(0, 10) + "..." },
          "Session not found in database"
        );
        return null;
      }

      // Extend session only if last updated more than 24 hours ago
      const updatedAt = sessionWithUser.updatedAt
        ? new Date(sessionWithUser.updatedAt)
        : new Date(0);
      const hoursSinceUpdate =
        (Date.now() - updatedAt.getTime()) / (1000 * 60 * 60);
      if (hoursSinceUpdate >= 24) {
        await sessionRepository.extendSession(token, 7 * 24 * 60 * 60 * 1000);
      }

      return {
        session: {
          id: sessionWithUser.id,
          userId: sessionWithUser.userId,
          token: sessionWithUser.token,
          expiresAt: sessionWithUser.expiresAt,
          isValid: sessionWithUser.isValid,
          ipAddress: sessionWithUser.ipAddress,
          userAgent: sessionWithUser.userAgent,
          createdAt: sessionWithUser.createdAt,
          updatedAt: sessionWithUser.updatedAt,
        },
        user: sessionWithUser.user,
        token: sessionWithUser.token,
      };
    } catch (error) {
      logger.error({ error }, "Error getting session by token");
      return null;
    }
  }
}

export const authService = new AuthService();
