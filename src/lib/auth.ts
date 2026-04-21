import { userService } from "@/service";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { account, session, user, verification } from "../../drizzle/schema";
import appConfig from "../config/appConfig";
import logger from "../config/logger";
import { db } from "../db";
import { userRepository } from "../repository/userRepository";
import mailerService from "../service/mailerService";

export const frontendHostURL = new URL(
  appConfig.frontendBaseURL
).hostname.replace(/\/$/, "");

export const basePath = new URL(appConfig.appBaseURL).pathname.replace(
  /\/$/,
  ""
);

export const expiresIn = 60 * 60 * 24 * 7; // 7 days

/**
 * Parse URL that may be absolute or relative.
 */
function parseUrlWithBase(url: string, base: string): URL {
  try {
    return new URL(url);
  } catch {
    return new URL(url, base);
  }
}

/**
 * Normalize path to include configured base path when running behind a sub-path.
 */
function normalizePathWithBasePath(pathname: string): string {
  const normalizedPath = pathname.startsWith("/") ? pathname : `/${pathname}`;
  if (!basePath) {
    return normalizedPath;
  }
  if (
    normalizedPath === basePath ||
    normalizedPath.startsWith(`${basePath}/`)
  ) {
    return normalizedPath;
  }
  return `${basePath}${normalizedPath}`;
}

/**
 * Construct verification URL for backend route from better-auth URL.
 */
function constructVerificationUrl(betterAuthUrl: string): string {
  try {
    const url = parseUrlWithBase(betterAuthUrl, appConfig.appBaseURL);
    const verificationUrl = new URL(appConfig.appBaseURL);
    verificationUrl.pathname = normalizePathWithBasePath(url.pathname);
    verificationUrl.search = url.search;
    verificationUrl.hash = "";
    return verificationUrl.toString();
  } catch (error) {
    logger.error(
      { error, url: betterAuthUrl },
      "Failed to construct verification URL, using configured app base URL"
    );
    return appConfig.appBaseURL;
  }
}

/**
 * Construct reset password URL for frontend
 * Extracts token from better-auth URL and appends it to the configured callback URL
 */
function constructResetPasswordUrl(betterAuthUrl: string): string {
  try {
    // Parse the better-auth URL to extract token
    const url = parseUrlWithBase(betterAuthUrl, appConfig.frontendBaseURL);

    // Extract token from query params or path
    let token = url.searchParams.get("token") || "";
    if (!token) {
      // Fallback: try to extract from path (format: /reset-password/TOKEN)
      const pathParts = url.pathname.split("/").filter(Boolean);
      const resetIndex = pathParts.indexOf("reset-password");
      if (resetIndex >= 0 && pathParts[resetIndex + 1]) {
        token = pathParts[resetIndex + 1];
      }
    }

    // Use the configured callback URL and append token
    const resetUrl = new URL(appConfig.frontendResetPasswordCallbackURL);

    // Add token if found
    if (token) {
      resetUrl.searchParams.set("token", token);
    }

    // Preserve callbackURL if present in the better-auth URL
    const callbackURL = url.searchParams.get("callbackURL");
    if (callbackURL) {
      resetUrl.searchParams.set("callbackURL", callbackURL);
    }

    return resetUrl.toString();
  } catch (error) {
    logger.error(
      { error, url: betterAuthUrl },
      "Failed to construct reset password URL, using configured callback URL"
    );
    // Fallback: use callback URL from config as-is
    return appConfig.frontendResetPasswordCallbackURL;
  }
}
export const auth = betterAuth({
  basePath: basePath + "/api/auth",
  emailVerification: {
    sendVerificationEmail: async (
      data: {
        user: {
          id: string;
          name: string;
          email: string;
          emailVerified: boolean;
          createdAt: Date;
          updatedAt: Date;
          image?: string | null | undefined;
        };
        url: string;
        token: string;
      },
      request?: Request
    ) => {
      // Send verification email to user
      const verificationUrl = constructVerificationUrl(data.url);

      logger.info(
        {
          userId: data.user.id,
          userEmail: data.user.email,
          verificationUrl: verificationUrl,
        },
        "Sending verification email"
      );

      try {
        // Construct the verification URL
        await mailerService.sendTemplateMail({
          to: data.user.email,
          subject: "กรุณายืนยันที่อยู่อีเมลของคุณ",
          templateName: "email-verification",
          templateData: {
            verificationUrl: verificationUrl,
          },
        });

        logger.info(
          { userId: data.user.id },
          "Verification email sent successfully"
        );
      } catch (error) {
        logger.error(
          { error, userId: data.user.id },
          "Failed to send verification email"
        );
        // Don't throw - we want account creation to succeed even if email fails
      }
    },
    sendOnSignUp: false,
    autoSignInAfterVerification: true,
    expiresIn: 3600, // 1 hour
  },
  socialProviders: {
    google: {
      prompt: "select_account",
      clientId: appConfig.google.clientId,
      clientSecret: appConfig.google.clientSecret,
      mapProfileToUser: (profile) => {
        return {
          email: profile.email,
          name: profile.name,
          lastName: profile.family_name,
          firstName: profile.given_name,
          image: profile.picture,
          emailVerified: true,
        };
      },
      redirectURI: `${appConfig.appBaseURL}/api/auth/callback/google`,
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => ({
          data: {
            ...user,
            firstName: user.name?.split(" ")[0] || "",
            lastName: user.name?.split(" ").slice(1).join(" ") || "",
            roles: ["user"],
          },
        }),
        after: async (createdUser) => {
          // Create default user settings for new users
          await userService.upsertUserSetting(createdUser.id, {
            enableEmailNotification: true,
          });
        },
      },
    },
  },
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user,
      session,
      account,
      verification,
    },
  }),
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false,
    sendResetPassword: async (
      data: {
        user: {
          id: string;
          email: string;
          emailVerified: boolean;
          name: string;
          createdAt: Date;
          updatedAt: Date;
          image?: string | null | undefined;
        };
        url: string;
        token: string;
      },
      request?: Request
    ) => {
      // Send reset password email
      logger.info(
        {
          userId: data.user.id,
          email: data.user.email,
          url: data.url,
          token: data.token.substring(0, 10) + "...",
        },
        "Sending password reset email"
      );

      try {
        // Get user details from database to get firstName
        const completeUser = await userRepository.findById(data.user.id);
        const firstName =
          completeUser?.firstName || data.user.name?.split(" ")[0] || "";

        // Construct the reset password URL
        // better-auth provides a URL with token, we need to extract it and construct frontend URL
        const resetPasswordUrl = constructResetPasswordUrl(data.url);

        logger.info(
          {
            userId: data.user.id,
            userEmail: data.user.email,
            resetPasswordUrl: resetPasswordUrl,
          },
          "Sending password reset email"
        );

        // Send reset password email using mailer service
        // Don't await to prevent timing attacks (as per better-auth docs)
        mailerService
          .sendTemplateMail({
            to: data.user.email,
            subject: "รีเซ็ตรหัสผ่านของคุณ",
            templateName: "password-reset",
            templateData: {
              resetPasswordUrl: resetPasswordUrl,
              firstName: firstName,
            },
          })
          .catch((error) => {
            logger.error(
              { error, email: data.user.email },
              "Failed to send reset password email"
            );
          });

        logger.info(
          { email: data.user.email },
          "Password reset email queued successfully"
        );
      } catch (error) {
        logger.error(
          { error, email: data.user.email },
          "Failed to send reset password email"
        );
        // Don't throw - we want the request to succeed even if email fails
      }
    },
  },
  session: {
    // https://www.better-auth.com/docs/concepts/session-management
    expiresIn: expiresIn, // 7 days
    updateAge: 60 * 60 * 24, // 1 day
    cookieCache: {
      enabled: true,
      maxAge: 60 * 5, // 5 minutes
    },
  },
  user: {
    additionalFields: {
      firstName: {
        type: "string",
        required: false, // Changed from true to false to avoid errors during user creation
        defaultValue: "", // Added default value to avoid null issues
      },
      lastName: {
        type: "string",
        required: false, // Changed from true to false to avoid errors during user creation
        defaultValue: "", // Added default value to avoid null issues
      },
      verifiedAt: {
        type: "date",
        required: false,
      },
      acceptTermOfUseAt: {
        type: "date",
        required: false,
      },
      dob: {
        type: "date",
        required: false,
      },
      phone: {
        type: "string",
        required: false,
      },
      gender: {
        type: "string",
        required: false,
      },
    },
  },
  advanced: {
    database: {
      generateId: () => {
        try {
          // Use your existing UUID v7 generator
          const { uuidv7 } = require("uuidv7");
          return uuidv7();
        } catch (error) {
          logger.error(
            { error },
            "Failed to generate UUID, falling back to UUID v4"
          );
          return crypto.randomUUID(); // Fallback to standard UUID v4
        }
      },
    },
    onError: (error: Error & { code?: string }, errorContext: unknown) => {
      logger.error(
        {
          error,
          context: errorContext,
          code: error.code || "unknown",
          message: error.message,
        },
        "Better-auth internal error"
      );
      // Return the error to be handled by the application
      return error;
    },
  },
  appBaseURL: appConfig.appBaseURL,
  secret: appConfig.authSecret,
  trustedOrigins: [
    "http://localhost:3000", // Your frontend URL
    "http://localhost:5173", // Vite dev server
    "https://thaillm.or.th",
    frontendHostURL, // Add configured frontend URL
    // Add your production URLs here
  ],
});

export type Session = typeof auth.$Infer.Session;
export type User = typeof auth.$Infer.Session.user;
