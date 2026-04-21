import { HTTP_STATUS, HttpStatusCode } from "../constants/http-status";

interface ErrorDetails {
  field?: string;
  message: string;
}

export interface ErrorResponseJSON {
  error: string;
  code: string;
  details: ErrorDetails[];
  timestamp?: string;
}

interface ErrorParams {
  error: string;
  code: string;
  httpStatus?: HttpStatusCode;
  details?: ErrorDetails[];
}
/**
 * Standard error response interface
 */
export class ErrorResponse {
  error: string;
  code: string;
  httpStatus: HttpStatusCode;
  details: ErrorDetails[];
  timestamp?: string;
  path?: string;
  constructor({
    error,
    code,
    httpStatus = HTTP_STATUS.INTERNAL_SERVER_ERROR as HttpStatusCode,
    details = [] as ErrorDetails[],
  }: ErrorParams) {
    this.error = error;
    this.code = code;
    this.httpStatus = httpStatus;
    this.details = details;
    this.timestamp = new Date().toISOString();
  }

  toJSON(): ErrorResponseJSON {
    return {
      error: this.error,
      code: this.code,
      details: this.details,
      timestamp: this.timestamp,
    };
  }
}

// Reusable Auth Error Definitions
// Each property is a getter that returns a fresh ErrorResponse instance
// to prevent cross-request state bleed when handlers mutate .details etc.
export const AppError = {
  // General Auth Errors
  get AUTH_API_ERROR() { return new ErrorResponse({
    error: "Authentication error",
    code: "AUTH_API_ERROR",
    httpStatus: HTTP_STATUS.INTERNAL_SERVER_ERROR,
  }); },

  // Login Errors
  get MISSING_CREDENTIALS() { return new ErrorResponse({
    error: "Email and password are required",
    code: "MISSING_CREDENTIALS",
    httpStatus: HTTP_STATUS.CONFLICT,
  }); },

  get INVALID_CREDENTIALS() { return new ErrorResponse({
    error: "Invalid credentials",
    code: "INVALID_CREDENTIALS",
    httpStatus: HTTP_STATUS.UNAUTHORIZED,
  }); },

  get LOGIN_FAILED() { return new ErrorResponse({
    error: "Failed to login",
    code: "LOGIN_FAILED",
    httpStatus: HTTP_STATUS.INTERNAL_SERVER_ERROR,
  }); },

  // Refresh Token Errors
  get REFRESH_TOKEN_REQUIRED() { return new ErrorResponse({
    error: "Refresh token is required",
    code: "REFRESH_TOKEN_REQUIRED",
    httpStatus: HTTP_STATUS.BAD_REQUEST,
  }); },

  get INVALID_REFRESH_TOKEN() { return new ErrorResponse({
    error: "Invalid or expired refresh token",
    code: "INVALID_REFRESH_TOKEN",
    httpStatus: HTTP_STATUS.UNAUTHORIZED,
  }); },

  get REFRESH_TOKEN_FAILED() { return new ErrorResponse({
    error: "Failed to refresh token",
    code: "REFRESH_TOKEN_FAILED",
    httpStatus: HTTP_STATUS.INTERNAL_SERVER_ERROR,
  }); },

  // Logout Errors
  get TOKEN_REQUIRED() { return new ErrorResponse({
    error: "Token required for logout (provide in Authorization header)",
    code: "TOKEN_REQUIRED",
    httpStatus: HTTP_STATUS.BAD_REQUEST,
  }); },

  get INVALID_TOKEN() { return new ErrorResponse({
    error: "Invalid or already logged out token",
    code: "INVALID_TOKEN",
    httpStatus: HTTP_STATUS.UNAUTHORIZED,
  }); },

  get LOGOUT_FAILED() { return new ErrorResponse({
    error: "Failed to logout",
    code: "LOGOUT_FAILED",
    httpStatus: HTTP_STATUS.INTERNAL_SERVER_ERROR,
  }); },

  // Profile Errors
  get AUTHORIZATION_REQUIRED() { return new ErrorResponse({
    error: "Authorization header required",
    code: "AUTHORIZATION_REQUIRED",
    httpStatus: HTTP_STATUS.UNAUTHORIZED,
  }); },

  get GET_PROFILE_FAILED() { return new ErrorResponse({
    error: "Failed to get profile",
    code: "GET_PROFILE_FAILED",
    httpStatus: HTTP_STATUS.INTERNAL_SERVER_ERROR,
  }); },

  // Registration Errors
  get MISSING_REQUIRED_FIELDS() { return new ErrorResponse({
    error: "missing required fields",
    code: "MISSING_REQUIRED_FIELDS",
    httpStatus: HTTP_STATUS.BAD_REQUEST,
  }); },

  get PASSWORD_TOO_SHORT() { return new ErrorResponse({
    error: "Password must be at least 8 characters long",
    code: "PASSWORD_TOO_SHORT",
    httpStatus: HTTP_STATUS.BAD_REQUEST,
  }); },

  get USER_ALREADY_EXISTS() { return new ErrorResponse({
    error: "User with this email already exists",
    code: "USER_ALREADY_EXISTS",
    httpStatus: HTTP_STATUS.CONFLICT,
  }); },

  get USER_DATA_RETRIEVAL_FAILED() { return new ErrorResponse({
    error: "Failed to retrieve user data",
    code: "USER_DATA_RETRIEVAL_FAILED",
    httpStatus: HTTP_STATUS.INTERNAL_SERVER_ERROR,
  }); },

  get REGISTRATION_FAILED() { return new ErrorResponse({
    error: "Failed to register user",
    code: "REGISTRATION_FAILED",
    httpStatus: HTTP_STATUS.INTERNAL_SERVER_ERROR,
  }); },

  // Sign Up/Sign In Errors (Better-auth native)
  get SIGN_UP_FAILED() { return new ErrorResponse({
    error: "Failed to create account",
    code: "SIGN_UP_FAILED",
    httpStatus: HTTP_STATUS.BAD_REQUEST,
  }); },

  get AUTHENTICATION_FAILED() { return new ErrorResponse({
    error: "Authentication failed",
    code: "AUTHENTICATION_FAILED",
    httpStatus: HTTP_STATUS.UNAUTHORIZED,
  }); },

  get SIGN_OUT_FAILED() { return new ErrorResponse({
    error: "Failed to sign out",
    code: "SIGN_OUT_FAILED",
    httpStatus: HTTP_STATUS.INTERNAL_SERVER_ERROR,
  }); },

  // Session Errors
  get NO_ACTIVE_SESSION() { return new ErrorResponse({
    error: "No active session",
    code: "NO_ACTIVE_SESSION",
    httpStatus: HTTP_STATUS.UNAUTHORIZED,
  }); },

  get GET_SESSION_FAILED() { return new ErrorResponse({
    error: "Failed to get session",
    code: "GET_SESSION_FAILED",
    httpStatus: HTTP_STATUS.INTERNAL_SERVER_ERROR,
  }); },

  get INVALID_SESSION() { return new ErrorResponse({
    error: "Invalid session",
    code: "INVALID_SESSION",
    httpStatus: HTTP_STATUS.UNAUTHORIZED,
  }); },

  // Common User Errors
  get USER_NOT_FOUND() { return new ErrorResponse({
    error: "User not found",
    code: "USER_NOT_FOUND",
    httpStatus: HTTP_STATUS.UNAUTHORIZED,
  }); },

  get NOT_FOUND() { return new ErrorResponse({
    error: "Resource not found",
    code: "NOT_FOUND",
    httpStatus: HTTP_STATUS.NOT_FOUND,
  }); },

  get INTERNAL_SERVER_ERROR() { return new ErrorResponse({
    error: "Internal server error",
    code: "INTERNAL_SERVER_ERROR",
    httpStatus: HTTP_STATUS.INTERNAL_SERVER_ERROR,
  }); },

  get BAD_REQUEST() { return new ErrorResponse({
    error: "Bad request",
    code: "BAD_REQUEST",
    httpStatus: HTTP_STATUS.BAD_REQUEST,
  }); },

  get FORBIDDEN() { return new ErrorResponse({
    error: "Forbidden",
    code: "FORBIDDEN",
    httpStatus: HTTP_STATUS.FORBIDDEN,
  }); },
};

export const SignInError = {
  get code() { return "SIGN_IN_ERROR"; },
  create() {
    return new ErrorResponse({
      error: "Sign-in failed",
      code: "SIGN_IN_ERROR",
      httpStatus: HTTP_STATUS.UNAUTHORIZED,
      details: [],
    });
  },
};
