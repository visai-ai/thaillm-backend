import { AppError } from "@/util/error";
import logger from "../config/logger";
import { auth } from "../lib/auth";
import { PaginationParams } from "../repository/base";
import { UserEntity, userRepository } from "../repository/userRepository";
import {
  UserSettingEntity,
  userSettingRepository,
} from "../repository/userSettingRepository";

export interface CreateUserRequest {
  email: string;
  firstName: string;
  lastName: string;
  roles?: string[];
  dob?: string | null; // Allow null values
  gender?: string | null; // Allow null values
  phone?: string | null; // Allow null values
}

export interface UpdateUserRequest {
  email?: string;
  firstName?: string;
  lastName?: string;
  roles?: string[];
  verifiedAt?: string;
  acceptTermOfUseAt?: string;
  isActive?: boolean;
  dob?: string | null;
  gender?: string | null;
  phone?: string | null;
  personalInfo?: {
    age?: number;
    addressLine?: string;
    street?: string;
    subdistrict?: string;
    district?: string;
    province?: string;
    postalCode?: string;
    phone?: string;
  } | null;
  sirirajInfoSheetConsentAt?: string | null;
  sirirajConsentAt?: string | null;
  sirirajQuestionnaireAnswers?: Record<string, any> | null;
}

export interface UserResponse {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  roles: string[];
  isActive: boolean;
  createdAt: string | null;
  updatedAt: string | null;
  verifiedAt: string | null;
  acceptTermOfUseAt: string | null;
  dob?: string | null;
  gender?: string | null;
  phone?: string | null;
  personalInfo?: {
    age?: number;
    addressLine?: string;
    street?: string;
    subdistrict?: string;
    district?: string;
    province?: string;
    postalCode?: string;
    phone?: string;
  } | null;
  sirirajInfoSheetConsentAt?: string | null;
  sirirajConsentAt?: string | null;
  sirirajQuestionnaireSubmitted?: boolean;
}

export interface PaginationInfo {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface PaginatedUsersResponse {
  list: UserResponse[];
  pagination: PaginationInfo;
}

export class UserService {
  /**
   * Upsert user settings for a user
   */
  async upsertUserSetting(
    userId: string,
    settings: {
      enableEmailNotification?: boolean;
    }
  ): Promise<void> {
    await userSettingRepository.upsert({
      userId,
      ...settings,
    });
  }

  /**
   * Get user settings for a user
   */
  async getUserSetting(userId: string): Promise<UserSettingEntity> {
    const setting = await userSettingRepository.findByUserId(userId);
    if (setting) return setting;
    return {
      id: "",
      userId,
      enableEmailNotification: false,
      updatedAt: "",
    };
  }

  async getAllUsers(): Promise<UserResponse[]> {
    const result = await userRepository.findAll();
    return result.data.map((user) => this.mapToResponse(user));
  }

  async getAllUsersPaginated(
    params: PaginationParams
  ): Promise<PaginatedUsersResponse> {
    const result = await userRepository.findPaginated(params);

    return {
      list: result.data.map((user) => this.mapToResponse(user)),
      pagination: {
        page: result.pagination.page,
        limit: result.pagination.limit,
        totalItems: result.pagination.total,
        totalPages: result.pagination.totalPages,
        hasNextPage: result.pagination.page < result.pagination.totalPages,
        hasPrevPage: result.pagination.page > 1,
      },
    };
  }

  async getUserById(id: string): Promise<UserResponse | null> {
    const user = await userRepository.findById(id);
    return user ? this.mapToResponse(user) : null;
  }

  async getUserByEmail(email: string): Promise<UserResponse | null> {
    const user = await userRepository.findByEmail(email);
    return user ? this.mapToResponse(user) : null;
  }

  async createUser(data: CreateUserRequest): Promise<UserResponse> {
    const user = await userRepository.create({
      email: data.email,
      firstName: data.firstName,
      lastName: data.lastName,
      roles: data.roles || ["user"],
    });

    return this.mapToResponse(user);
  }

  async updateUser(
    id: string,
    data: UpdateUserRequest,
    requestingUserId: string
  ): Promise<UserResponse | null> {
    if (id !== requestingUserId) {
      throw AppError.FORBIDDEN;
    }
    let user = null;
    try {
      user = await userRepository.update(id, data);
    } catch (err) {
      logger.error(err);
      throw AppError.INTERNAL_SERVER_ERROR;
    }
    return user ? this.mapToResponse(user) : null;
  }

  async setUserActive(
    id: string,
    isActive: boolean,
    requestingUserRoles: string[]
  ): Promise<UserResponse | null> {
    const isAdmin = (requestingUserRoles || []).includes("admin");
    if (!isAdmin) {
      throw AppError.FORBIDDEN;
    }
    const user = await userRepository.update(id, { isActive });
    return user ? this.mapToResponse(user) : null;
  }

  async setUserRoles(
    id: string,
    roles: string[],
    requestingUserRoles: string[]
  ): Promise<UserResponse | null> {
    const isAdmin = (requestingUserRoles || []).includes("admin");
    if (!isAdmin) {
      throw AppError.FORBIDDEN;
    }
    const user = await userRepository.update(id, { roles });
    return user ? this.mapToResponse(user) : null;
  }

  async deleteUser(
    id: string,
    requestingUserId: string
  ): Promise<UserResponse | null> {
    if (id !== requestingUserId) {
      throw AppError.FORBIDDEN;
    }
    const user = await userRepository.findById(id);
    if (!user) {
      return null;
    }

    const success = await userRepository.delete(id);
    return success ? this.mapToResponse(user) : null;
  }

  async verifyUser(id: string): Promise<UserResponse | null> {
    const user = await userRepository.verifyUser(id);
    return user ? this.mapToResponse(user) : null;
  }

  async acceptTermsOfUse(id: string): Promise<UserResponse | null> {
    const user = await userRepository.acceptTermsOfUse(id);
    return user ? this.mapToResponse(user) : null;
  }

  /**
   * Private helper to map repository entity to service response
   */
  private mapToResponse(user: UserEntity): UserResponse {
    const answers = user.sirirajQuestionnaireAnswers;
    const sirirajQuestionnaireSubmitted =
      !!answers &&
      typeof answers === "object" &&
      Object.keys(answers).length > 0;
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      roles: user.roles,
      isActive: user.isActive,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      verifiedAt: user.verifiedAt,
      acceptTermOfUseAt: user.acceptTermOfUseAt,
      personalInfo: user.personalInfo,
      sirirajInfoSheetConsentAt:
        user.sirirajInfoSheetConsentAt,
      sirirajConsentAt: user.sirirajConsentAt,
      sirirajQuestionnaireSubmitted,
    };
  }
}

export const userService = new UserService();

/**
 * Seed a single admin user using environment variables.
 * - SEED_ADMIN_EMAIL
 * - SEED_ADMIN_PASSWORD
 *
 * If the user already exists (by email), no action is taken.
 */
export async function seedAdminIfNeeded(): Promise<void> {
  const seedEmail = process.env.SEED_ADMIN_EMAIL;
  const seedPassword = process.env.SEED_ADMIN_PASSWORD;

  if (!seedEmail || !seedPassword) {
    logger.info(
      "Seed admin skipped: SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD not set"
    );
    return;
  }

  try {
    const emailNormalized = seedEmail.toLowerCase().trim();
    const existing = await userRepository.findByEmail(emailNormalized);
    if (existing) {
      // Ensure email is verified and terms accepted for existing seed admin
      const nowIso = new Date().toISOString();
      await userRepository.update(existing.id, {
        emailVerified: true,
        verifiedAt: existing.verifiedAt ?? nowIso,
        acceptTermOfUseAt: existing.acceptTermOfUseAt ?? nowIso,
      });
      logger.info(
        { email: seedEmail },
        "Seed admin already exists; ensured verified and terms accepted"
      );
      return;
    }

    await auth.api.signUpEmail({
      body: {
        email: emailNormalized,
        password: seedPassword,
        firstName: "Admin",
        lastName: "User",
        name: "Admin User",
      },
    });

    // Mark the newly created admin as verified, terms accepted, and admin role
    const created = await userRepository.findByEmail(emailNormalized);
    if (created) {
      const nowIso = new Date().toISOString();
      await userRepository.update(created.id, {
        emailVerified: true,
        verifiedAt: nowIso,
        acceptTermOfUseAt: nowIso,
        roles: ["admin"],
      });
    }

    logger.info(
      { email: seedEmail },
      "Seed admin created and verified successfully"
    );
  } catch (error) {
    logger.error({ error, email: seedEmail }, "Failed to create seed admin");
  }
}
