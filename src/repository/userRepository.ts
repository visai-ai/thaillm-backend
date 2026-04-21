import { count, desc, eq, ilike, or, sql } from "drizzle-orm";
import { user } from "../../drizzle/schema";
import { db } from "../db";
import { PaginatedResult, PaginationParams } from "./base";
import logger from "../config/logger";

export interface CreateUserData {
  email: string;
  firstName: string;
  lastName: string;
  roles?: string[];
  dob?: string | null;
  gender?: string | null;
  phone?: string | null;
}

export interface UpdateUserData {
  email?: string;
  firstName?: string;
  lastName?: string;
  roles?: string[];
  emailVerified?: boolean;
  verifiedAt?: string | null;
  acceptTermOfUseAt?: string | null;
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

export interface UserEntity {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  name: string;
  roles: string[];
  emailVerified: boolean;
  verifiedAt: string | null;
  acceptTermOfUseAt: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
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

export class UserRepository {
  async findById(id: string): Promise<UserEntity | null> {
    try {
      const users = await db
        .select()
        .from(user)
        .where(eq(user.id, id))
        .limit(1);

      if (users.length === 0) {
        return null;
      }

      const userData = users[0];
      return {
        id: userData.id,
        email: userData.email,
        firstName: userData.firstName,
        lastName: userData.lastName,
        name: userData.name,
        roles: userData.roles,
        emailVerified: userData.emailVerified,
        verifiedAt: userData.verifiedAt,
        acceptTermOfUseAt: userData.acceptTermOfUseAt,
        isActive: userData.isActive,
        createdAt: userData.createdAt,
        updatedAt: userData.updatedAt,
        dob: userData.dob,
        gender: userData.gender,
        phone: userData.phone,
        personalInfo: userData.personalInfo,
        sirirajInfoSheetConsentAt:
          userData.sirirajInfoSheetConsentAt,
        sirirajConsentAt: userData.sirirajConsentAt,
        sirirajQuestionnaireAnswers: userData.sirirajQuestionnaireAnswers,
      };
    } catch (error) {
      logger.error({ error, userId: id }, "Error finding user by id");
      return null;
    }
  }

  async findByEmail(email: string): Promise<UserEntity | null> {
    try {
      const users = await db
        .select()
        .from(user)
        .where(eq(user.email, email.toLowerCase()))
        .limit(1);

      if (users.length === 0) {
        return null;
      }

      const userData = users[0];
      return {
        id: userData.id,
        email: userData.email,
        firstName: userData.firstName,
        lastName: userData.lastName,
        name: userData.name,
        roles: userData.roles,
        emailVerified: userData.emailVerified,
        verifiedAt: userData.verifiedAt,
        acceptTermOfUseAt: userData.acceptTermOfUseAt,
        isActive: userData.isActive,
        createdAt: userData.createdAt,
        updatedAt: userData.updatedAt,
        dob: userData.dob,
        gender: userData.gender,
        phone: userData.phone,
        personalInfo: userData.personalInfo,
        sirirajInfoSheetConsentAt:
          userData.sirirajInfoSheetConsentAt,
        sirirajConsentAt: userData.sirirajConsentAt,
        sirirajQuestionnaireAnswers: userData.sirirajQuestionnaireAnswers,
      };
    } catch (error) {
      logger.error({ error, email }, "Error finding user by email");
      return null;
    }
  }

  async findAll(
    pagination?: PaginationParams
  ): Promise<PaginatedResult<UserEntity>> {
    try {
      const page = pagination?.page || 1;
      const limit = pagination?.limit || 20;
      const offset = (page - 1) * limit;
      const search = (pagination?.search || "").trim();

      // Build where clause for search
      let whereClause: any = undefined;
      if (search) {
        const searchLike = `%${search}%`;
        // Match email OR firstName OR lastName OR full name
        whereClause = or(
          ilike(user.email, searchLike),
          ilike(user.firstName, searchLike),
          ilike(user.lastName, searchLike),
          // full name: firstName + space + lastName
          sql`concat(${user.firstName}, ' ', ${user.lastName}) ILIKE ${searchLike}`
        );
      }

      // Get total count
      let totalResult;
      if (whereClause) {
        totalResult = await db
          .select({ count: count() })
          .from(user)
          .where(whereClause as any);
      } else {
        totalResult = await db.select({ count: count() }).from(user);
      }

      const total = totalResult[0]?.count || 0;

      // Get paginated users
      const usersQuery = db
        .select()
        .from(user)
        .orderBy(desc(user.createdAt))
        .limit(limit)
        .offset(offset);
      const users = whereClause
        ? await usersQuery.where(whereClause as any)
        : await usersQuery;

      const userEntities: UserEntity[] = users.map((userData) => ({
        id: userData.id,
        email: userData.email,
        firstName: userData.firstName,
        lastName: userData.lastName,
        name: userData.name,
        roles: userData.roles,
        emailVerified: userData.emailVerified,
        verifiedAt: userData.verifiedAt,
        acceptTermOfUseAt: userData.acceptTermOfUseAt,
        isActive: userData.isActive,
        createdAt: userData.createdAt,
        updatedAt: userData.updatedAt,
        dob: userData.dob,
        gender: userData.gender,
        phone: userData.phone,
        personalInfo: userData.personalInfo,
        sirirajInfoSheetConsentAt:
          userData.sirirajInfoSheetConsentAt,
        sirirajConsentAt: userData.sirirajConsentAt,
        sirirajQuestionnaireAnswers: userData.sirirajQuestionnaireAnswers,
      }));

      return {
        data: userEntities,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      };
    } catch (error) {
      logger.error({ error, pagination }, "Error finding all users");
      return {
        data: [],
        pagination: {
          page: pagination?.page || 1,
          limit: pagination?.limit || 20,
          total: 0,
          totalPages: 0,
        },
      };
    }
  }

  async create(data: CreateUserData): Promise<UserEntity> {
    try {
      const insertData = {
        email: data.email,
        firstName: data.firstName,
        lastName: data.lastName,
        name: `${data.firstName} ${data.lastName}`,
        roles: data.roles || ["user"],
        dob: data.dob,
        gender: data.gender,
        phone: data.phone,
      };

      const insertedUsers = await db
        .insert(user)
        .values(insertData)
        .returning();

      const userData = insertedUsers[0];
      return {
        id: userData.id,
        email: userData.email,
        firstName: userData.firstName,
        lastName: userData.lastName,
        name: userData.name,
        roles: userData.roles,
        emailVerified: userData.emailVerified,
        verifiedAt: userData.verifiedAt,
        acceptTermOfUseAt: userData.acceptTermOfUseAt,
        isActive: userData.isActive,
        createdAt: userData.createdAt,
        updatedAt: userData.updatedAt,
        dob: userData.dob,
        gender: userData.gender,
        phone: userData.phone,
        personalInfo: userData.personalInfo,
        sirirajInfoSheetConsentAt:
          userData.sirirajInfoSheetConsentAt,
        sirirajConsentAt: userData.sirirajConsentAt,
        sirirajQuestionnaireAnswers: userData.sirirajQuestionnaireAnswers,
      };
    } catch (error) {
      logger.error(
        {
          error,
          email: data.email,
          firstName: data.firstName,
          lastName: data.lastName,
        },
        "Error creating user in repository"
      );

      throw error;
    }
  }

  async update(id: string, data: UpdateUserData): Promise<UserEntity | null> {
    try {
      const updateData: any = { ...data };

      // Update name if firstName or lastName changed
      if (data.firstName || data.lastName) {
        const currentUser = await this.findById(id);
        if (currentUser) {
          const firstName = data.firstName || currentUser.firstName;
          const lastName = data.lastName || currentUser.lastName;
          updateData.name = `${firstName} ${lastName}`;
        }
      }

      const updatedUsers = await db
        .update(user)
        .set(updateData)
        .where(eq(user.id, id))
        .returning();

      if (updatedUsers.length === 0) {
        return null;
      }

      const userData = updatedUsers[0];
      return {
        id: userData.id,
        email: userData.email,
        firstName: userData.firstName,
        lastName: userData.lastName,
        name: userData.name,
        roles: userData.roles,
        emailVerified: userData.emailVerified,
        verifiedAt: userData.verifiedAt,
        acceptTermOfUseAt: userData.acceptTermOfUseAt,
        isActive: userData.isActive,
        createdAt: userData.createdAt,
        updatedAt: userData.updatedAt,
        dob: userData.dob,
        gender: userData.gender,
        phone: userData.phone,
        personalInfo: userData.personalInfo,
        sirirajInfoSheetConsentAt:
          userData.sirirajInfoSheetConsentAt,
        sirirajConsentAt: userData.sirirajConsentAt,
        sirirajQuestionnaireAnswers: userData.sirirajQuestionnaireAnswers,
      };
    } catch (error) {
      logger.error(
        { error, userId: id, updateData: data },
        "Error updating user"
      );
      return null;
    }
  }

  async delete(id: string): Promise<boolean> {
    try {
      await db.delete(user).where(eq(user.id, id));

      return true;
    } catch (error) {
      logger.error({ error, userId: id }, "Error deleting user");
      return false;
    }
  }

  async findPaginated(
    params: PaginationParams
  ): Promise<PaginatedResult<UserEntity>> {
    return this.findAll(params);
  }

  async verifyUser(id: string): Promise<UserEntity | null> {
    return this.update(id, {
      verifiedAt: new Date().toISOString(),
    });
  }

  async acceptTermsOfUse(id: string): Promise<UserEntity | null> {
    return this.update(id, {
      acceptTermOfUseAt: new Date().toISOString(),
    });
  }
}

export const userRepository = new UserRepository();
