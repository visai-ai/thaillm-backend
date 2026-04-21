import { AppointmentEntity } from "@/repository/appointmentsRepository";
import dayjs from "dayjs";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/config/appConfig", () => ({
  appConfig: {
    adminEmails: ["admin1@example.com", "admin2@example.com"],
    rabbitMQ: {
      url: "amqp://test:test@localhost:5672",
      emailTemplateQueue: "test.queue",
      chatConversationQueue: "test.queue",
    },
  },
  default: {
    adminEmails: ["admin1@example.com", "admin2@example.com"],
    rabbitMQ: {
      url: "amqp://test:test@localhost:5672",
      emailTemplateQueue: "test.queue",
      chatConversationQueue: "test.queue",
    },
  },
}));

vi.mock("@/repository/appointmentsRepository", () => ({
  appointmentRepository: {
    findById: vi.fn(),
    findAll: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock("@/repository/userRepository", () => ({
  userRepository: {
    findById: vi.fn(),
    findAll: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock("@/repository/hospitalRepository", () => ({
  hospitalRepository: {
    listHospitals: vi.fn(),
  },
}));

vi.mock("@/mq/publisher", () => ({
  RabbitPublisher: vi.fn().mockImplementation(() => ({
    connect: vi.fn(),
    publish: vi.fn(),
    close: vi.fn(),
  })),
}));

vi.mock("@/publisher/emailTemplateSenderPublisher", () => ({
  emailTemplateSenderPublisherInstance: {
    connect: vi.fn(),
    publish: vi.fn(),
    close: vi.fn(),
  },
  EmailTemplateSenderPublisher: vi.fn().mockImplementation(() => ({
    connect: vi.fn(),
    publish: vi.fn(),
    close: vi.fn(),
  })),
}));

vi.mock("@/service/mailerService", () => ({
  mailerService: {
    sendTemplateMail: vi.fn().mockResolvedValue(true),
  },
  default: {
    sendTemplateMail: vi.fn().mockResolvedValue(true),
  },
}));

vi.mock("@/config/appConfig", () => ({
  appConfig: {
    adminEmails: ["admin1@example.com", "admin2@example.com"],
    rabbitMQ: {
      url: "amqp://test:test@localhost:5672",
      emailTemplateQueue: "test.queue",
      chatConversationQueue: "test.queue",
    },
  },
  default: {
    adminEmails: ["admin1@example.com", "admin2@example.com"],
    rabbitMQ: {
      url: "amqp://test:test@localhost:5672",
      emailTemplateQueue: "test.queue",
      chatConversationQueue: "test.queue",
    },
  },
}));

// Import after the mock
import { UserEntity, userRepository } from "@/repository";
import { appointmentRepository } from "@/repository/appointmentsRepository";
import { hospitalRepository } from "@/repository/hospitalRepository";
import {
  appointmentService,
  cancelAppointmentWithCheck,
} from "@/service/appointmentService";

const mockAppointment: AppointmentEntity = {
  id: "appt-1",
  userId: "user-1",
  description: "Test appointment",
  appointmentDate: new Date().toISOString(),
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  deletedAt: null,
  expectedTimeSlot: "10:00:00",
  reason: "Routine checkup",
  reasonDetail: null,
  note: "Bring previous reports",
  status: "scheduled",
  hospitalName: "Test Hospital",
  departmentName: "Cardiology",
  hospitalEmail: "test@test.com",
  alternativeDates: null,
};

describe("AppointmentService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("getAppointmentById", () => {
    it("should return the appointment when found", async () => {
      (
        appointmentRepository.findById as ReturnType<typeof vi.fn>
      ).mockResolvedValue(mockAppointment);

      const result = await appointmentService.getAppointmentById("appt-1", {
        userId: "user-1",
      });

      expect(result).toEqual(mockAppointment);
      expect(appointmentRepository.findById).toHaveBeenCalledWith("appt-1", {
        userId: "user-1",
      });
    });

    it("should return null when the appointment is not found", async () => {
      (
        appointmentRepository.findById as ReturnType<typeof vi.fn>
      ).mockResolvedValue(null);

      const result = await appointmentService.getAppointmentById("appt-1", {
        userId: "user-1",
      });

      expect(result).toBeNull();
      expect(appointmentRepository.findById).toHaveBeenCalledWith("appt-1", {
        userId: "user-1",
      });
    });
  });

  describe("getAppointments", () => {
    it("should return paginated appointments", async () => {
      const mockResult = {
        data: [mockAppointment],
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
      };
      (
        appointmentRepository.findAll as ReturnType<typeof vi.fn>
      ).mockResolvedValue(mockResult);

      const result = await appointmentService.getAppointments({
        userId: "user-1",
        pagination: { page: 1, limit: 20 },
      });

      expect(result).toEqual(mockResult);
      expect(appointmentRepository.findAll).toHaveBeenCalledWith({
        userId: "user-1",
        pagination: { page: 1, limit: 20 },
      });
    });
  });

  describe("deleteAppointment", () => {
    it("should delete the appointment and return true", async () => {
      (
        appointmentRepository.delete as ReturnType<typeof vi.fn>
      ).mockResolvedValue(true);

      const mockUser: UserEntity = {
        id: "user-1",
        email: "testuser@example.com",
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
      (userRepository.findById as ReturnType<typeof vi.fn>).mockResolvedValue(
        mockUser
      );
      // mock mailService.sendTemplateMail
      // mailerService.sendTemplateMail is already mocked

      const mockEntity: AppointmentEntity = {
        id: "appt-1",
        userId: "user-1",
        description: "Test appointment",
        appointmentDate: new Date().toISOString(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        deletedAt: null,
        expectedTimeSlot: "10:00:00",
        reason: "Routine checkup",
        reasonDetail: null,
        note: "Bring previous reports",
        status: "scheduled",
        hospitalName: "Test Hospital",
        departmentName: "Cardiology",
        hospitalEmail: "test@test.com",
        alternativeDates: null,
      };
      (
        appointmentRepository.findById as ReturnType<typeof vi.fn>
      ).mockResolvedValue(mockEntity);

      const result = await appointmentService.deleteAppointment("appt-1");

      expect(result).toBe(true);
      expect(appointmentRepository.delete).toHaveBeenCalledWith("appt-1");
    });

    it("should return false when the appointment to delete is not found", async () => {
      const mockUser: UserEntity = {
        id: "user-1",
        email: "testuser@example.com",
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
      (
        appointmentRepository.delete as ReturnType<typeof vi.fn>
      ).mockResolvedValue(false);
      (
        appointmentRepository.findById as ReturnType<typeof vi.fn>
      ).mockResolvedValue(null);
      (userRepository.findById as ReturnType<typeof vi.fn>).mockResolvedValue(
        mockUser
      );

      const result = await appointmentService.deleteAppointment("appt-1");

      expect(result).toBe(false);
      expect(appointmentRepository.delete).not.toHaveBeenCalled();
    });
  });

  describe("cancelAppointmentWithCheck", () => {
    const userId = "user-1";
    const appointmentId = "appt-1";

    it("should allow cancellation more than 24 hours before the appointment", async () => {
      const futureDate = dayjs().add(2, "day").toISOString();
      (
        appointmentRepository.findById as ReturnType<typeof vi.fn>
      ).mockResolvedValue({
        ...mockAppointment,
        appointmentDate: futureDate,
      });
      (
        appointmentRepository.delete as ReturnType<typeof vi.fn>
      ).mockResolvedValue(true);
      const result = await cancelAppointmentWithCheck(appointmentId, userId);

      expect(result.success).toBe(true);
    });

    it("should not allow cancellation within 24 hours of the appointment", async () => {
      const nearDate = dayjs().add(12, "hour").toISOString();
      (
        appointmentRepository.findById as ReturnType<typeof vi.fn>
      ).mockResolvedValue({
        ...mockAppointment,
        appointmentDate: nearDate,
      });

      // Do not mock delete to return true, just spy on it
      const deleteSpy = appointmentRepository.delete as ReturnType<
        typeof vi.fn
      >;
      const result = await cancelAppointmentWithCheck(appointmentId, userId);

      expect(result.success).toBe(false);
      expect(result.error).toMatch(/Cannot cancel appointment within/);
      expect(result.code).toBe("BAD_REQUEST");
      expect(deleteSpy).not.toHaveBeenCalled();
    });

    it("should not allow cancellation after the appointment time", async () => {
      const pastDate = dayjs().subtract(1, "hour").toISOString();
      (
        appointmentRepository.findById as ReturnType<typeof vi.fn>
      ).mockResolvedValue({
        ...mockAppointment,
        appointmentDate: pastDate,
      });

      const result = await cancelAppointmentWithCheck(appointmentId, userId);

      expect(result.success).toBe(false);
      expect(result.error).toMatch(/Cannot cancel appointment within/);
      expect(result.code).toBe("BAD_REQUEST");
    });

    it("should return NOT_FOUND for a missing appointment", async () => {
      (
        appointmentRepository.findById as ReturnType<typeof vi.fn>
      ).mockResolvedValue(null);

      const result = await cancelAppointmentWithCheck(appointmentId, userId);

      expect(result.success).toBe(false);
      expect(result.error).toBe("NOT_FOUND");
    });

    it("should return NOT_FOUND if deletion fails", async () => {
      const futureDate = dayjs().add(2, "day").toISOString();
      (
        appointmentRepository.findById as ReturnType<typeof vi.fn>
      ).mockResolvedValue({
        ...mockAppointment,
        appointmentDate: futureDate,
      });

      (
        appointmentRepository.delete as ReturnType<typeof vi.fn>
      ).mockResolvedValue(false);

      const result = await cancelAppointmentWithCheck(appointmentId, userId);

      expect(result.success).toBe(false);
      expect(result.error).toBe("NOT_FOUND");
    });
  });

  describe("createAppointment", () => {
    it("should create an appointment and send emails", async () => {
      const mockUser: UserEntity = {
        id: "user-1",
        email: "testuser@example.com",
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

      (userRepository.findById as ReturnType<typeof vi.fn>).mockResolvedValue(
        mockUser
      );
      (
        appointmentRepository.create as ReturnType<typeof vi.fn>
      ).mockResolvedValue(mockAppointment);

      const result = await appointmentService.createAppointment({
        userId: "user-1",
        description: "Test appointment",
        appointmentDate: new Date().toISOString(),
        expectedTimeSlot: "10:00:00",
        reason: "Routine checkup",
        note: "Bring previous reports",
        status: "scheduled",
        hospitalName: "Test Hospital",
        departmentName: "Cardiology",
        hospitalEmail: "test@test.com",
      });

      expect(result).toEqual(mockAppointment);
      expect(appointmentRepository.create).toHaveBeenCalled();
    });

    it("should throw error when user is not found", async () => {
      (userRepository.findById as ReturnType<typeof vi.fn>).mockResolvedValue(
        null
      );
      (
        appointmentRepository.create as ReturnType<typeof vi.fn>
      ).mockResolvedValue(mockAppointment);

      await expect(
        appointmentService.createAppointment({
          userId: "user-1",
          description: "Test appointment",
          appointmentDate: new Date().toISOString(),
          expectedTimeSlot: "10:00:00",
          reason: "Routine checkup",
          note: "Bring previous reports",
          status: "scheduled",
          hospitalName: "Test Hospital",
          departmentName: "Cardiology",
          hospitalEmail: "test@test.com",
        })
      ).rejects.toThrow();
    });
  });

  describe("updateAppointment", () => {
    it("should update an appointment and send emails", async () => {
      const mockUser: UserEntity = {
        id: "user-1",
        email: "testuser@example.com",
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

      (userRepository.findById as ReturnType<typeof vi.fn>).mockResolvedValue(
        mockUser
      );
      (
        appointmentRepository.update as ReturnType<typeof vi.fn>
      ).mockResolvedValue({
        ...mockAppointment,
        reason: "Updated reason",
      });

      const result = await appointmentService.updateAppointment("appt-1", {
        userId: "user-1",
        reason: "Updated reason",
        appointmentDate: new Date().toISOString(),
        expectedTimeSlot: "10:00:00",
      });

      expect(result).toBeTruthy();
      expect(appointmentRepository.update).toHaveBeenCalledWith(
        "appt-1",
        expect.objectContaining({
          userId: "user-1",
          reason: "Updated reason",
        })
      );
    });

    it("should throw error when appointment is not found", async () => {
      (
        appointmentRepository.update as ReturnType<typeof vi.fn>
      ).mockResolvedValue(null);

      await expect(
        appointmentService.updateAppointment("appt-1", {
          userId: "user-1",
          reason: "Updated reason",
          appointmentDate: new Date().toISOString(),
          expectedTimeSlot: "10:00:00",
          status: "scheduled",
          hospitalName: "Test Hospital",
          departmentName: "Cardiology",
          hospitalEmail: "test@test.com",
        })
      ).rejects.toThrow();
    });
  });

  describe("listHospitals", () => {
    it("should return list of hospitals", async () => {
      const mockHospitals = [
        {
          id: "hosp-1",
          name: "Test Hospital",
          email: "test@test.com",
        },
      ];

      (
        hospitalRepository.listHospitals as ReturnType<typeof vi.fn>
      ).mockResolvedValue(mockHospitals);

      const result = await appointmentService.listHospitals();

      expect(result).toEqual(mockHospitals);
      expect(hospitalRepository.listHospitals).toHaveBeenCalled();
    });
  });

  describe("updateAppointment error cases", () => {
    it("should throw error when user is not found during update", async () => {
      (
        appointmentRepository.update as ReturnType<typeof vi.fn>
      ).mockResolvedValue({
        ...mockAppointment,
        reason: "Updated reason",
      });
      (userRepository.findById as ReturnType<typeof vi.fn>).mockResolvedValue(
        null
      );

      await expect(
        appointmentService.updateAppointment("appt-1", {
          userId: "user-1",
          reason: "Updated reason",
          appointmentDate: new Date().toISOString(),
          expectedTimeSlot: "10:00:00",
          status: "scheduled",
          hospitalName: "Test Hospital",
          departmentName: "Cardiology",
          hospitalEmail: "test@test.com",
        })
      ).rejects.toThrow();
    });
  });

  describe("sendEmailToHospital", () => {
    it("should send email to hospital", async () => {
      const mailerService = (await import("@/service/mailerService")).default;
      vi.mocked(mailerService.sendTemplateMail).mockResolvedValue(undefined);

      await appointmentService.sendEmailToHospital({
        hospitalEmail: "hospital@example.com",
        hospitalName: "Test Hospital",
        fullName: "John Doe",
        email: "user@example.com",
        symptoms: "Headache",
        department: "Cardiology",
        preferredDates: "2024-01-01",
        timeWindow: "10:00:00",
      });

      expect(mailerService.sendTemplateMail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: "hospital@example.com",
          subject: expect.stringContaining("Test Hospital"),
        })
      );
    });
  });

  describe("getAppointments with filters", () => {
    it("should return future appointments only", async () => {
      const mockResult = {
        data: [mockAppointment],
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
      };
      (
        appointmentRepository.findAll as ReturnType<typeof vi.fn>
      ).mockResolvedValue(mockResult);

      const result = await appointmentService.getAppointments({
        userId: "user-1",
        pagination: { page: 1, limit: 20 },
        futureOnly: true,
      });

      expect(result).toEqual(mockResult);
      expect(appointmentRepository.findAll).toHaveBeenCalledWith({
        userId: "user-1",
        pagination: { page: 1, limit: 20 },
        futureOnly: true,
        historyOnly: undefined,
      });
    });

    it("should return history appointments only", async () => {
      const mockResult = {
        data: [mockAppointment],
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
      };
      (
        appointmentRepository.findAll as ReturnType<typeof vi.fn>
      ).mockResolvedValue(mockResult);

      const result = await appointmentService.getAppointments({
        userId: "user-1",
        pagination: { page: 1, limit: 20 },
        historyOnly: true,
      });

      expect(result).toEqual(mockResult);
      expect(appointmentRepository.findAll).toHaveBeenCalledWith({
        userId: "user-1",
        pagination: { page: 1, limit: 20 },
        futureOnly: undefined,
        historyOnly: true,
      });
    });

    it("should use default pagination when not provided", async () => {
      const mockResult = {
        data: [mockAppointment],
        pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
      };
      (
        appointmentRepository.findAll as ReturnType<typeof vi.fn>
      ).mockResolvedValue(mockResult);

      const result = await appointmentService.getAppointments({
        userId: "user-1",
      });

      expect(result).toEqual(mockResult);
      expect(appointmentRepository.findAll).toHaveBeenCalledWith({
        userId: "user-1",
        pagination: { page: 1, limit: 10 },
        futureOnly: undefined,
        historyOnly: undefined,
      });
    });
  });
});
