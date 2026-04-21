import { seedAdminIfNeeded, userService } from "@/service/userService";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/config/appConfig", () => ({
  default: {},
}));

vi.mock("@/repository/userRepository", () => ({
  userRepository: {
    findAll: vi.fn(),
    findPaginated: vi.fn(),
    findById: vi.fn(),
    findByEmail: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    verifyUser: vi.fn(),
    acceptTermsOfUse: vi.fn(),
  },
}));

vi.mock("@/repository/userSettingRepository", () => ({
  userSettingRepository: {
    upsert: vi.fn(),
    findByUserId: vi.fn(),
  },
}));

vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      signUpEmail: vi.fn(),
    },
  },
}));

import { auth } from "@/lib/auth";
import { userRepository } from "@/repository/userRepository";
import { userSettingRepository } from "@/repository/userSettingRepository";

const mockUser: any = {
  id: "user-1",
  email: "test@example.com",
  firstName: "Test",
  lastName: "User",
  name: "Test User",
  roles: ["user"],
  emailVerified: true,
  verifiedAt: new Date().toISOString(),
  acceptTermOfUseAt: null,
  isActive: true,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  dob: "1990-01-01",
  gender: "male",
  phone: "+1234567890",
};

describe("UserService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("upsertUserSetting", () => {
    it("should upsert user settings", async () => {
      (
        userSettingRepository.upsert as ReturnType<typeof vi.fn>
      ).mockResolvedValue(undefined);

      await userService.upsertUserSetting("user-1", {
        enableEmailNotification: true,
      });

      expect(userSettingRepository.upsert).toHaveBeenCalledWith({
        userId: "user-1",
        enableEmailNotification: true,
      });
    });
  });

  describe("getUserSetting", () => {
    it("should return user settings when found", async () => {
      const mockSetting = {
        id: "setting-1",
        userId: "user-1",
        enableEmailNotification: true,
        updatedAt: new Date().toISOString(),
      };

      (
        userSettingRepository.findByUserId as ReturnType<typeof vi.fn>
      ).mockResolvedValue(mockSetting);

      const result = await userService.getUserSetting("user-1");

      expect(result).toEqual(mockSetting);
    });

    it("should return default settings when not found", async () => {
      (
        userSettingRepository.findByUserId as ReturnType<typeof vi.fn>
      ).mockResolvedValue(null);

      const result = await userService.getUserSetting("user-1");

      expect(result).toEqual({
        id: "",
        userId: "user-1",
        enableEmailNotification: false,
        updatedAt: "",
      });
    });
  });

  describe("getAllUsers", () => {
    it("should return all users", async () => {
      const mockResult = {
        data: [mockUser],
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
      };

      (userRepository.findAll as ReturnType<typeof vi.fn>).mockResolvedValue(
        mockResult
      );

      const result = await userService.getAllUsers();

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe("user-1");
    });
  });

  describe("getAllUsersPaginated", () => {
    it("should return paginated users", async () => {
      const mockResult = {
        data: [mockUser],
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
      };

      (
        userRepository.findPaginated as ReturnType<typeof vi.fn>
      ).mockResolvedValue(mockResult);

      const result = await userService.getAllUsersPaginated({
        page: 1,
        limit: 20,
      });

      expect(result.list).toHaveLength(1);
      expect(result.pagination.page).toBe(1);
      expect(result.pagination.hasNextPage).toBe(false);
      expect(result.pagination.hasPrevPage).toBe(false);
    });
  });

  describe("getUserById", () => {
    it("should return user by id", async () => {
      (userRepository.findById as ReturnType<typeof vi.fn>).mockResolvedValue(
        mockUser
      );

      const result = await userService.getUserById("user-1");

      expect(result).toBeTruthy();
      expect(result?.id).toBe("user-1");
    });

    it("should return null when user not found", async () => {
      (userRepository.findById as ReturnType<typeof vi.fn>).mockResolvedValue(
        null
      );

      const result = await userService.getUserById("user-1");

      expect(result).toBeNull();
    });
  });

  describe("getUserByEmail", () => {
    it("should return user by email", async () => {
      (
        userRepository.findByEmail as ReturnType<typeof vi.fn>
      ).mockResolvedValue(mockUser);

      const result = await userService.getUserByEmail("test@example.com");

      expect(result).toBeTruthy();
      expect(result?.email).toBe("test@example.com");
    });

    it("should return null when user not found", async () => {
      (
        userRepository.findByEmail as ReturnType<typeof vi.fn>
      ).mockResolvedValue(null);

      const result = await userService.getUserByEmail("test@example.com");

      expect(result).toBeNull();
    });
  });

  describe("createUser", () => {
    it("should create a new user", async () => {
      (userRepository.create as ReturnType<typeof vi.fn>).mockResolvedValue(
        mockUser
      );

      const result = await userService.createUser({
        email: "test@example.com",
        firstName: "Test",
        lastName: "User",
      });

      expect(result).toBeTruthy();
      expect(result.email).toBe("test@example.com");
      expect(userRepository.create).toHaveBeenCalled();
    });
  });

  describe("updateUser", () => {
    it("should update user when requesting user matches", async () => {
      const updatedUser = { ...mockUser, firstName: "Updated" };

      (userRepository.update as ReturnType<typeof vi.fn>).mockResolvedValue(
        updatedUser
      );

      const result = await userService.updateUser(
        "user-1",
        { firstName: "Updated" },
        "user-1"
      );

      expect(result).toBeTruthy();
      expect(result?.firstName).toBe("Updated");
    });

    it("should throw FORBIDDEN when requesting user doesn't match", async () => {
      await expect(
        userService.updateUser("user-1", { firstName: "Updated" }, "user-2")
      ).rejects.toThrow();
    });

    it("should throw INTERNAL_SERVER_ERROR when update fails", async () => {
      (userRepository.update as ReturnType<typeof vi.fn>).mockRejectedValue(
        new Error("Database error")
      );

      await expect(
        userService.updateUser("user-1", { firstName: "Updated" }, "user-1")
      ).rejects.toThrow();
    });
  });

  describe("setUserActive", () => {
    it("should set user active when user is admin", async () => {
      const updatedUser = { ...mockUser, isActive: false };

      (userRepository.update as ReturnType<typeof vi.fn>).mockResolvedValue(
        updatedUser
      );

      const result = await userService.setUserActive("user-1", false, [
        "admin",
      ]);

      expect(result).toBeTruthy();
      expect(userRepository.update).toHaveBeenCalledWith("user-1", {
        isActive: false,
      });
    });

    it("should throw FORBIDDEN when user is not admin", async () => {
      await expect(
        userService.setUserActive("user-1", false, ["user"])
      ).rejects.toThrow();
    });
  });

  describe("deleteUser", () => {
    it("should delete user when requesting user matches", async () => {
      (userRepository.findById as ReturnType<typeof vi.fn>).mockResolvedValue(
        mockUser
      );
      (userRepository.delete as ReturnType<typeof vi.fn>).mockResolvedValue(
        true
      );

      const result = await userService.deleteUser("user-1", "user-1");

      expect(result).toBeTruthy();
      expect(result?.id).toBe("user-1");
    });

    it("should throw FORBIDDEN when requesting user doesn't match", async () => {
      await expect(
        userService.deleteUser("user-1", "user-2")
      ).rejects.toThrow();
    });

    it("should return null when user not found", async () => {
      (userRepository.findById as ReturnType<typeof vi.fn>).mockResolvedValue(
        null
      );

      const result = await userService.deleteUser("user-1", "user-1");

      expect(result).toBeNull();
    });
  });

  describe("verifyUser", () => {
    it("should verify a user", async () => {
      const verifiedUser = { ...mockUser, emailVerified: true };

      (userRepository.verifyUser as ReturnType<typeof vi.fn>).mockResolvedValue(
        verifiedUser
      );

      const result = await userService.verifyUser("user-1");

      expect(result).toBeTruthy();
      expect(result?.verifiedAt).toBeTruthy();
    });

    it("should return null when user not found", async () => {
      (userRepository.verifyUser as ReturnType<typeof vi.fn>).mockResolvedValue(
        null
      );

      const result = await userService.verifyUser("user-1");

      expect(result).toBeNull();
    });
  });

  describe("acceptTermsOfUse", () => {
    it("should accept terms of use for a user", async () => {
      const userWithTerms = {
        ...mockUser,
        acceptTermOfUseAt: new Date().toISOString(),
      };

      (
        userRepository.acceptTermsOfUse as ReturnType<typeof vi.fn>
      ).mockResolvedValue(userWithTerms);

      const result = await userService.acceptTermsOfUse("user-1");

      expect(result).toBeTruthy();
      expect(result?.acceptTermOfUseAt).toBeTruthy();
    });

    it("should return null when user not found", async () => {
      (
        userRepository.acceptTermsOfUse as ReturnType<typeof vi.fn>
      ).mockResolvedValue(null);

      const result = await userService.acceptTermsOfUse("user-1");

      expect(result).toBeNull();
    });
  });

  describe("seedAdminIfNeeded", () => {
    it("should skip when env vars are not set", async () => {
      const originalEnv = process.env;
      delete process.env.SEED_ADMIN_EMAIL;
      delete process.env.SEED_ADMIN_PASSWORD;

      await seedAdminIfNeeded();

      expect(userRepository.findByEmail).not.toHaveBeenCalled();

      process.env = originalEnv;
    });

    it("should create admin when not exists", async () => {
      process.env.SEED_ADMIN_EMAIL = "admin@test.com";
      process.env.SEED_ADMIN_PASSWORD = "password123";

      (
        userRepository.findByEmail as ReturnType<typeof vi.fn>
      ).mockResolvedValue(null);
      (
        auth.api.signUpEmail as unknown as ReturnType<typeof vi.fn>
      ).mockResolvedValue({
        user: { id: "admin-1", email: "admin@test.com" },
      });
      (userRepository.findByEmail as ReturnType<typeof vi.fn>)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(mockUser);
      (userRepository.update as ReturnType<typeof vi.fn>).mockResolvedValue(
        mockUser
      );

      await seedAdminIfNeeded();

      expect(auth.api.signUpEmail).toHaveBeenCalled();
    });

    it("should update existing admin to ensure verified", async () => {
      process.env.SEED_ADMIN_EMAIL = "admin@test.com";
      process.env.SEED_ADMIN_PASSWORD = "password123";

      const existingAdmin = { ...mockUser, email: "admin@test.com" };

      (
        userRepository.findByEmail as ReturnType<typeof vi.fn>
      ).mockResolvedValue(existingAdmin);
      (userRepository.update as ReturnType<typeof vi.fn>).mockResolvedValue(
        existingAdmin
      );

      await seedAdminIfNeeded();

      expect(userRepository.update).toHaveBeenCalled();
      expect(auth.api.signUpEmail).not.toHaveBeenCalled();
    });
  });
});
