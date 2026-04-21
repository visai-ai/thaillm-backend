import appConfig from "@/config/appConfig";
import { authRequired } from "@/middleware/auth";
import { OpenAPIHono } from "@hono/zod-openapi";
import { Context } from "hono";
import logger from "../../config/logger";
import {
  BAD_REQUEST,
  CONFLICT,
  INTERNAL_SERVER_ERROR,
  OK,
  UNAUTHORIZED,
} from "../../constants/http-status";
import { expiresIn } from "../../lib/auth";
import { userRepository } from "../../repository/userRepository";
import {
  authService,
  LoginRequest,
  RefreshTokenRequest,
  RegisterRequest,
} from "../../service/authService";
import { extractTokenFromHeaders } from "../../util/authUtils";
import { AppError, ErrorResponse, SignInError } from "../../util/error";
import {
  forgetPasswordRoute,
  getMeRoute,
  loginRoute,
  logoutRoute,
  refreshTokenRoute,
  RegisterResponseSchemaType,
  registerRoute,
  resetPasswordRoute,
  sendVerificationEmailRoute,
  UserProfileSchemaType,
  verifyEmailRoute,
} from "./schema";

const app = new OpenAPIHono();

app.openapi(loginRoute, async (c: Context) => {
  try {
    const body = (await c.req.json()) as LoginRequest;
    if (!body.email || !body.password) {
      const err = new ErrorResponse({
        error: "Email and password are required",
        code: "MISSING_CREDENTIALS",
        httpStatus: CONFLICT,
        details: [],
      });
      return c.json(err.toJSON(), CONFLICT);
    }

    const result = await authService.signIn(body);
    if (!result || !result.user) {
      logger.error("Login failed: Invalid credentials");
      const err = new ErrorResponse({
        error: "Invalid credentials",
        code: "INVALID_CREDENTIALS",
        httpStatus: UNAUTHORIZED,
        details: [],
      });
      return c.json(err.toJSON(), UNAUTHORIZED);
    }

    // Set cookies from better-auth response
    authService.setCookies(c, result);

    // Get complete user data from repository
    const completeUser = await userRepository.findById(result.user.id);

    if (!completeUser) {
      const err = new ErrorResponse({
        error: "User not found",
        code: "USER_NOT_FOUND",
        httpStatus: UNAUTHORIZED,
        details: [],
      });
      return c.json(err.toJSON(), UNAUTHORIZED);
    }

    // Transform better-auth response to match API schema
    const transformedResponse = {
      user: {
        id: completeUser.id,
        email: completeUser.email,
        firstName: completeUser.firstName,
        lastName: completeUser.lastName,
        roles: completeUser.roles,
        emailVerified: result.user.emailVerified,
      },
      token: result.token || "",
      refreshToken: result.token || "", // better-auth uses same token
      expiresIn: expiresIn,
    };

    return c.json(transformedResponse, OK);
  } catch (error) {
    if (error && error instanceof ErrorResponse) {
      if (error.code === SignInError.code) {
        return c.json(error.toJSON(), UNAUTHORIZED);
      }
      return c.json(error.toJSON(), UNAUTHORIZED);
    }
    logger.error({ error }, "Login error");
    const err = new ErrorResponse({
      error: "Failed to login",
      code: "LOGIN_FAILED",
      httpStatus: INTERNAL_SERVER_ERROR,
      details: [],
    });
    return c.json(err.toJSON(), INTERNAL_SERVER_ERROR);
  }
});

// register
app.openapi(registerRoute, async (c: Context) => {
  try {
    const body = (await c.req.json()) as RegisterRequest;

    if (!body.email || !body.password) {
      const err = AppError.MISSING_REQUIRED_FIELDS;
      err.error = "Email and password are required";
      return c.json(err.toJSON(), BAD_REQUEST);
    }

    if (body.password.length < 8) {
      return c.json(AppError.PASSWORD_TOO_SHORT.toJSON(), BAD_REQUEST);
    }

    const result = await authService.signUp({
      email: body.email,
      password: body.password,
    });

    if (!result || !result.user) {
      return c.json(AppError.USER_ALREADY_EXISTS.toJSON(), CONFLICT);
    }

    await authService.sendVerificationEmail(body.email);

    // Get complete user data from repository
    const completeUser = await userRepository.findById(result.user.id);
    // update accept_term_of_use_at
    if (completeUser && !completeUser.acceptTermOfUseAt) {
      completeUser.acceptTermOfUseAt = new Date().toISOString();
      await userRepository.update(completeUser.id, {
        acceptTermOfUseAt: completeUser.acceptTermOfUseAt,
      });
    }

    if (!completeUser) {
      return c.json(
        AppError.USER_DATA_RETRIEVAL_FAILED.toJSON(),
        INTERNAL_SERVER_ERROR
      );
    }

    // Transform better-auth response to match RegisterResponseSchema
    const transformedResponse: RegisterResponseSchemaType = {
      id: completeUser.id,
      email: completeUser.email,
      firstName: completeUser.firstName,
      lastName: completeUser.lastName,
      roles: completeUser.roles,
      createdAt: completeUser.createdAt ?? null,
      updatedAt: completeUser.updatedAt ?? null,
      verifiedAt: completeUser.verifiedAt ?? null,
      acceptTermOfUseAt: completeUser.acceptTermOfUseAt ?? null,
    };

    return c.json(transformedResponse, OK);
  } catch (error) {
    if (error instanceof ErrorResponse) {
      if (error.httpStatus === CONFLICT) {
        return c.json(error.toJSON(), CONFLICT);
      }
      if (error.httpStatus === BAD_REQUEST) {
        return c.json(error.toJSON(), BAD_REQUEST);
      }
    }
    return c.json(AppError.REGISTRATION_FAILED.toJSON(), INTERNAL_SERVER_ERROR);
  }
});

app.openapi(sendVerificationEmailRoute, async (c: Context) => {
  try {
    const body = (await c.req.json()) as { email: string };
    if (!body.email) {
      const err = new ErrorResponse({
        error: "Email is required",
        code: "EMAIL_REQUIRED",
        httpStatus: BAD_REQUEST,
        details: [],
      });
      return c.json(err.toJSON(), BAD_REQUEST);
    }
    // Use direct database lookup instead of header-based approach
    const user = await userRepository.findByEmail(body.email);
    if (!user) {
      // Return generic response to prevent email enumeration
      return c.json(
        {
          message:
            "If the email exists, a verification email has been sent",
        },
        OK
      );
    }
    // Send verification email using better-auth service
    const result = await authService.sendVerificationEmail(user.email);
    if (!result) {
      const err = new ErrorResponse({
        error: "Failed to send verification email",
        code: "EMAIL_VERIFICATION_FAILED",
        httpStatus: INTERNAL_SERVER_ERROR,
        details: [],
      });
      return c.json(err.toJSON(), INTERNAL_SERVER_ERROR);
    }
    return c.json(
      {
        message: "Send verification email sent successfully",
      },
      OK
    );
  } catch (error) {
    logger.error({ error }, "Send verification email error");
    const err = new ErrorResponse({
      error: "Failed to send verification email",
      code: "SEND_VERIFICATION_EMAIL_FAILED",
      httpStatus: INTERNAL_SERVER_ERROR,
      details: [],
    });
    return c.json(err.toJSON(), INTERNAL_SERVER_ERROR);
  }
});

app.openapi(verifyEmailRoute, async (c: Context) => {
  try {
    const token = c.req.query("token");
    const callbackURL = c.req.query("callbackURL");
    if (!token) {
      const err = new ErrorResponse({
        error: "Verification token is required",
        code: "VERIFICATION_TOKEN_REQUIRED",
        httpStatus: BAD_REQUEST,
        details: [],
      });
      return c.json(err.toJSON(), BAD_REQUEST);
    }
    // handle
    const result = await authService.verifyEmail(token);
    if (!result) {
      const err = new ErrorResponse({
        error: "Invalid or expired verification token",
        code: "INVALID_VERIFICATION_TOKEN",
        httpStatus: UNAUTHORIZED,
        details: [],
      });
      logger.error({ error: err }, "verifyEmail error");
      return c.redirect(appConfig.frontendEmailVerificationFailedCallbackURL);
    }
    if (callbackURL) {
      // Validate callback URL against allowed origins to prevent open redirect
      try {
        const parsedCallback = new URL(callbackURL);
        const allowedOrigin = new URL(appConfig.frontendBaseURL).origin;
        if (parsedCallback.origin !== allowedOrigin) {
          logger.warn({ callbackURL }, "Blocked redirect to disallowed origin");
          return c.redirect(appConfig.frontendEmailVerificationCallbackURL);
        }
      } catch {
        logger.warn({ callbackURL }, "Invalid callback URL format");
        return c.redirect(appConfig.frontendEmailVerificationCallbackURL);
      }
      logger.info(`Redirecting to callback URL: ${callbackURL}`);
      return c.redirect(callbackURL);
    }
    // Get complete user data from repository
    return c.json(
      {
        message: "Email verified successfully",
      },
      OK
    );
  } catch (error) {
    logger.error({ error }, "Verify email error");
    const err = new ErrorResponse({
      error: "Failed to verify email",
      code: "EMAIL_VERIFICATION_FAILED",
      httpStatus: INTERNAL_SERVER_ERROR,
      details: [],
    });
    return c.redirect(appConfig.frontendEmailVerificationFailedCallbackURL);
  }
});

app.openapi(refreshTokenRoute, async (c: Context) => {
  try {
    const body = (await c.req.json()) as RefreshTokenRequest;

    if (!body.refreshToken) {
      const err = new ErrorResponse({
        error: "Refresh token is required",
        code: "REFRESH_TOKEN_REQUIRED",
        httpStatus: BAD_REQUEST,
        details: [],
      });
      return c.json(err.toJSON(), BAD_REQUEST);
    }

    // Use direct database lookup instead of header-based approach
    const refreshResult = await authService.refreshSessionByToken(
      body.refreshToken
    );

    if (!refreshResult || !refreshResult.user) {
      const err = new ErrorResponse({
        error: "Invalid or expired refresh token",
        code: "INVALID_REFRESH_TOKEN",
        details: [],
        httpStatus: UNAUTHORIZED,
      });
      return c.json(err.toJSON(), UNAUTHORIZED);
    }

    // Get complete user data from repository
    const completeUser = await userRepository.findById(refreshResult.user.id);

    if (!completeUser) {
      const err = new ErrorResponse({
        error: "User not found",
        code: "USER_NOT_FOUND",
        details: [],
        httpStatus: UNAUTHORIZED,
      });
      return c.json(err.toJSON(), UNAUTHORIZED);
    }

    const transformedResponse = {
      user: {
        id: completeUser.id,
        email: completeUser.email,
        firstName: completeUser.firstName,
        lastName: completeUser.lastName,
        roles: completeUser.roles,
        emailVerified: refreshResult.user.emailVerified,
      },
      token: refreshResult.token,
      refreshToken: refreshResult.token, // In better-auth, same token is used
      expiresIn: expiresIn,
    };

    return c.json(transformedResponse, OK);
  } catch (error) {
    logger.error({ error }, "Refresh token error");
    const err = new ErrorResponse({
      error: "Failed to refresh token",
      code: "REFRESH_TOKEN_FAILED",
      httpStatus: INTERNAL_SERVER_ERROR,
      details: [],
    });
    return c.json(err.toJSON(), INTERNAL_SERVER_ERROR);
  }
});

app.openapi(logoutRoute, async (c: Context) => {
  try {
    logger.info("Logout attempt started");

    // Debug: Log all headers to see what's available
    const allHeaders: Record<string, string> = {};
    c.req.raw.headers.forEach((value, key) => {
      allHeaders[key] = value;
    });
    logger.info({ allHeaders }, "All request headers");

    // Try to get token from Authorization header first
    let token = "";
    const authHeader =
      c.req.header("Authorization") || c.req.header("authorization");

    logger.info(
      {
        authHeader: authHeader ? "present" : "missing",
      },
      "Auth header check"
    );

    if (authHeader && authHeader.startsWith("Bearer ")) {
      token = authHeader.substring(7); // Remove 'Bearer ' prefix
      logger.info(
        { tokenLength: token.length },
        "Token extracted from auth header"
      );
    } else {
      // Try to get token from request body as fallback
      try {
        const body = await c.req.json();
        if (body && body.token) {
          token = body.token;
          logger.info(
            { tokenLength: token.length },
            "Token extracted from request body"
          );
        }
      } catch (bodyError) {
        logger.debug("No valid JSON body provided");
      }
    }

    logger.info({ tokenPresent: !!token }, "Final token check");

    if (!token) {
      logger.warn("No token provided for logout");
      const err = new ErrorResponse({
        error: "Token required for logout (provide in Authorization header)",
        code: "TOKEN_REQUIRED",
        httpStatus: BAD_REQUEST,
        details: [],
      });
      return c.json(err.toJSON(), BAD_REQUEST);
    }
    logger.info(
      { token: token.substring(0, 10) + "..." },
      "Logout token received"
    );

    // Use direct database logout
    const success = await authService.logoutByToken(token);

    if (!success) {
      logger.warn(
        { token: token.substring(0, 10) + "..." },
        "Logout failed - invalid token"
      );
      const err = new ErrorResponse({
        error: "Invalid or already logged out token",
        code: "INVALID_TOKEN",
        httpStatus: UNAUTHORIZED,
        details: [],
      });
      return c.json(err.toJSON(), UNAUTHORIZED);
    }

    logger.info("Logout successful");
    return c.json({ message: "Logged out successfully" }, OK);
  } catch (error) {
    logger.error({ error }, "Logout error");
    return c.json(AppError.LOGOUT_FAILED.toJSON(), INTERNAL_SERVER_ERROR);
  }
});

/**
 * Get session endpoint
 */
export const getSession = async (c: Context) => {
  try {
    const headers = {
      authorization: c.req.header("Authorization") || "",
      cookie: c.req.header("Cookie") || "",
    };
    const token = extractTokenFromHeaders(c) as string;
    const result = await authService.getSessionByToken(token);

    if (!result || !result.session || !result.user) {
      return c.json(AppError.NO_ACTIVE_SESSION.toJSON(), UNAUTHORIZED);
    }

    // Get complete user data from repository
    const completeUser = await userRepository.findById(result.user.id);

    return c.json({
      success: true,
      session: {
        id: result.session.id,
        userId: result.session.userId,
        expiresAt: result.session.expiresAt,
      },
      user: {
        id: result.user.id,
        email: result.user.email,
        name: result.user.name,
        firstName: completeUser?.firstName,
        lastName: completeUser?.lastName,
        roles: completeUser?.roles,
        emailVerified: result.user.emailVerified,
      },
    });
  } catch (error) {
    logger.error({ error }, "Get session error");
    return c.json(AppError.GET_SESSION_FAILED.toJSON(), INTERNAL_SERVER_ERROR);
  }
};

/**
 * Validate session endpoint (alternative to validateToken)
 */
export const validateSession = async (c: Context) => {
  try {
    const headers = {
      authorization: c.req.header("Authorization") || "",
      cookie: c.req.header("Cookie") || "",
    };

    const token = extractTokenFromHeaders(c) as string;

    const result = await authService.validateSession(token);

    if (!result || !result.session.isValid || !result.user) {
      return c.json(
        { valid: false, ...AppError.INVALID_SESSION.toJSON() },
        UNAUTHORIZED
      );
    }

    // Get complete user data from repository
    const completeUser = await userRepository.findById(result.user.id);

    return c.json({
      valid: true,
      session: result.session,
      user: {
        id: result.user.id,
        email: result.user.email,
        name: result.user.name,
        firstName: completeUser?.firstName,
        lastName: completeUser?.lastName,
        roles: completeUser?.roles,
        emailVerified: result.user.emailVerified,
      },
    });
  } catch (error) {
    logger.error({ error }, "Validate session error");
    return c.json(
      {
        valid: false,
        error: "Session validation failed",
      },
      500
    );
  }
};

app.openapi(forgetPasswordRoute, async (c: Context) => {
  try {
    const body = (await c.req.json()) as { email: string };
    if (!body.email) {
      const err = new ErrorResponse({
        error: "Email is required",
        code: "EMAIL_REQUIRED",
        httpStatus: BAD_REQUEST,
        details: [],
      });
      return c.json(err.toJSON(), BAD_REQUEST);
    }

    // Check if user exists
    const user = await userRepository.findByEmail(body.email);
    if (!user) {
      // Don't reveal if user exists or not for security
      // Return success even if user doesn't exist
      return c.json(
        {
          message: "If the email exists, a password reset link has been sent",
        },
        OK
      );
    }

    // Send password reset email using better-auth service
    try {
      await authService.forgetPassword(body.email);
      return c.json(
        {
          message: "If the email exists, a password reset link has been sent",
        },
        OK
      );
    } catch (error) {
      logger.error({ error, email: body.email }, "Forget password error");
      // Still return success to prevent email enumeration
      return c.json(
        {
          message: "If the email exists, a password reset link has been sent",
        },
        OK
      );
    }
  } catch (error) {
    logger.error({ error }, "Forget password error");
    const err = new ErrorResponse({
      error: "Failed to send password reset email",
      code: "FORGET_PASSWORD_FAILED",
      httpStatus: INTERNAL_SERVER_ERROR,
      details: [],
    });
    return c.json(err.toJSON(), INTERNAL_SERVER_ERROR);
  }
});

app.openapi(resetPasswordRoute, async (c: Context) => {
  try {
    const body = (await c.req.json()) as { token: string; password: string };
    if (!body.token || !body.password) {
      const err = new ErrorResponse({
        error: "Token and password are required",
        code: "MISSING_REQUIRED_FIELDS",
        httpStatus: BAD_REQUEST,
        details: [],
      });
      return c.json(err.toJSON(), BAD_REQUEST);
    }

    if (body.password.length < 8) {
      return c.json(AppError.PASSWORD_TOO_SHORT.toJSON(), BAD_REQUEST);
    }

    // Reset password using better-auth service
    const result = await authService.resetPassword(body.token, body.password);

    if (!result) {
      const err = new ErrorResponse({
        error: "Invalid or expired reset token",
        code: "INVALID_RESET_TOKEN",
        httpStatus: UNAUTHORIZED,
        details: [],
      });
      return c.json(err.toJSON(), UNAUTHORIZED);
    }

    return c.json(
      {
        message: "Password reset successfully",
      },
      OK
    );
  } catch (error) {
    logger.error({ error }, "Reset password error");
    const err = new ErrorResponse({
      error: "Failed to reset password",
      code: "RESET_PASSWORD_FAILED",
      httpStatus: INTERNAL_SERVER_ERROR,
      details: [],
    });
    return c.json(err.toJSON(), INTERNAL_SERVER_ERROR);
  }
});

app.use(getMeRoute.path, authRequired);
app.openapi(getMeRoute, async (c: Context) => {
  try {
    const user = c.get("user");
    if (!user) {
      return c.json(AppError.USER_NOT_FOUND.toJSON(), UNAUTHORIZED);
    }
    // Get complete user data from repository
    const completeUser = await userRepository.findById(user.id);

    if (!completeUser) {
      return c.json(AppError.USER_NOT_FOUND.toJSON(), UNAUTHORIZED);
    }

    const questionnaireAnswers = completeUser.sirirajQuestionnaireAnswers;
    const sirirajQuestionnaireSubmitted =
      !!questionnaireAnswers &&
      typeof questionnaireAnswers === "object" &&
      Object.keys(questionnaireAnswers).length > 0;

    // Return user profile with explicit typing (do not expose questionnaire answers)
    const profile: UserProfileSchemaType = {
      id: completeUser.id,
      email: completeUser.email,
      firstName: completeUser.firstName,
      lastName: completeUser.lastName,
      roles: completeUser.roles,
      emailVerified: completeUser.emailVerified,
      personalInfo: completeUser.personalInfo ?? null,
      sirirajInfoSheetConsentAt:
        completeUser.sirirajInfoSheetConsentAt ?? null,
      sirirajConsentAt: completeUser.sirirajConsentAt ?? null,
      sirirajQuestionnaireSubmitted,
    };

    return c.json(profile, OK);
  } catch (error) {
    logger.error({ error }, "Get profile error");
    return c.json(AppError.GET_PROFILE_FAILED.toJSON(), INTERNAL_SERVER_ERROR);
  }
});

export default app;
