import appConfig from "@/config/appConfig";
import logger from "@/config/logger";
import { userRepository } from "@/repository";
import {
  HospitalEntity,
  hospitalRepository,
} from "@/repository/hospitalRepository";
import { AppError } from "@/util/error";
import dayjs from "dayjs";
import {
  appointmentRepository,
  type AlternativeDate,
  AppointmentRepositoryFindAllParams,
  AppointmentRepositoryFindByIdParams,
  CreateAppointmentData,
  AppointmentEntity as RepositoryAppointmentEntity,
  UpdateAppointmentData,
} from "../repository/appointmentsRepository";
import { PaginatedResult } from "../repository/base";
import mailerService from "./mailerService";

const thaiDateFormatter = new Intl.DateTimeFormat("th-TH", {
  dateStyle: "long",
});

function formatThaiDateLong(date: string | Date): string {
  return thaiDateFormatter.format(new Date(date));
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function newlinesToBr(text: string | null | undefined): string {
  return escapeHtml(text || "").replace(/\n/g, "<br />");
}

function buildPreferredDatesHtml(
  appointmentDate: string,
  expectedTimeSlot: string,
  alternativeDates: AlternativeDate[]
): string {
  const primarySlot = `${formatThaiDateLong(appointmentDate)} เวลา ${escapeHtml(expectedTimeSlot)} น.`;
  if (alternativeDates.length === 0) return primarySlot;
  const altLines = alternativeDates.map((alt, i) => {
    const label =
      alternativeDates.length === 1
        ? "เวลานัดหมายสำรอง"
        : `เวลานัดหมายสำรอง ${i + 1}`;
    return `<br />\n- ${label}: ${formatThaiDateLong(alt.date)} เวลา ${escapeHtml(alt.time)} น.`;
  });
  return `- เวลานัดหมายหลัก: ${primarySlot}${altLines.join("")}`;
}

function buildPreferredDatesText(
  appointmentDate: string,
  expectedTimeSlot: string,
  alternativeDates: AlternativeDate[]
): string {
  const primarySlot = `${formatThaiDateLong(appointmentDate)} เวลา ${expectedTimeSlot} น.`;
  if (alternativeDates.length === 0) return primarySlot;
  const altLines = alternativeDates.map((alt, i) => {
    const label =
      alternativeDates.length === 1
        ? "เวลานัดหมายสำรอง"
        : `เวลานัดหมายสำรอง ${i + 1}`;
    return `\n- ${label}: ${formatThaiDateLong(alt.date)} เวลา ${alt.time} น.`;
  });
  return `- เวลานัดหมายหลัก: ${primarySlot}${altLines.join("")}`;
}

interface ContactInfo {
  contactFullName?: string;
  contactAge?: string;
  contactEmail?: string;
  contactPhone?: string;
}

interface HospitalEmailPayload {
  hospitalEmail: string;
  hospitalName: string;
  fullName: string;
  contactAge?: string;
  email?: string;
  symptoms: string;
  reasonDetail?: string;
  department?: string;
  preferredDates: string;
  timeWindow?: string;
}

export interface AppointmentEntity {
  id: string;
  userId: string | null;
  description: string | null;
  appointmentDate: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  expectedTimeSlot: string;
  reason: string;
  note: string | null;
  status: string; // e.g., 'scheduled', 'completed', 'cancelled'
  hospitalName: string | null;
  departmentName: string | null;
}

export class AppointmentService {
  async getAppointmentById(
    id: string,
    params: AppointmentRepositoryFindByIdParams
  ): Promise<RepositoryAppointmentEntity | null> {
    return appointmentRepository.findById(id, params);
  }

  async listHospitals(): Promise<HospitalEntity[]> {
    return hospitalRepository.listHospitals();
  }

  async getAppointments({
    userId,
    pagination,
    futureOnly,
    historyOnly,
  }: AppointmentRepositoryFindAllParams): Promise<
    PaginatedResult<RepositoryAppointmentEntity>
  > {
    return appointmentRepository.findAll({
      userId: userId,
      pagination: {
        page: pagination?.page || 1,
        limit: pagination?.limit || 10,
      },
      futureOnly,
      historyOnly,
    });
  }

  async createAppointment(
    data: CreateAppointmentData & ContactInfo
  ): Promise<RepositoryAppointmentEntity> {
    try {
      const resp = await appointmentRepository.create(data);
      const user = await userRepository.findById(data.userId!);
      if (!user) {
        throw new Error("User not found");
      }
      // Persist contact age & phone to user profile
      const userUpdateData: Record<string, any> = {};
      if (data.contactPhone) {
        userUpdateData.phone = data.contactPhone;
      }
      if (data.contactAge) {
        userUpdateData.personalInfo = {
          ...(user.personalInfo || {}),
          age: Number(data.contactAge) || undefined,
          phone: data.contactPhone || user.personalInfo?.phone,
        };
      } else if (data.contactPhone) {
        userUpdateData.personalInfo = {
          ...(user.personalInfo || {}),
          phone: data.contactPhone,
        };
      }
      if (Object.keys(userUpdateData).length > 0) {
        await userRepository.update(user.id, userUpdateData);
      }

      const fullName =
        data.contactFullName ??
        `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim();
      const email = data.contactEmail ?? user.email ?? "";
      const contactPhone = data.contactPhone ?? "";
      const contactAge = data.contactAge ?? "";
      const alts = (data.alternativeDates as AlternativeDate[]) || [];
      const preferredDatesHtml = buildPreferredDatesHtml(
        data.appointmentDate,
        data.expectedTimeSlot,
        alts
      );
      const preferredDatesText = buildPreferredDatesText(
        data.appointmentDate,
        data.expectedTimeSlot,
        alts
      );
      const symptomsHtml = newlinesToBr(data.reason);
      const reasonDetailHtml = data.reasonDetail ? newlinesToBr(data.reasonDetail) : "";
      const templateData = {
        fullName,
        email,
        contactPhone,
        contactAge,
        symptoms: data.reason,
        symptomsHtml,
        reasonDetail: data.reasonDetail || "",
        reasonDetailHtml,
        department: data.departmentName,
        preferredDatesHtml,
        preferredDatesText,
      };
      // send to admin
      const admins = appConfig.adminEmails;
      for (const admin of admins) {
        await mailerService.sendTemplateMail({
          to: admin,
          subject: `คำขอนัดหมายใหม่ ${data.departmentName ? `แผนก${data.departmentName} ` : ""}จาก ${email}`,
          templateName: "hospital",
          templateData: {
            ...templateData,
            hospitalName: data.hospitalName,
          },
        });
      }

      // send to user
      await mailerService.sendTemplateMail({
        to: user.email,
        subject: `คำขอนัดหมายใหม่ ${data.departmentName ? `แผนก${data.departmentName} ` : ""}จาก ${email}`,
        templateName: "hospital",
        templateData: {
          ...templateData,
          hospitalName: data.hospitalName,
        },
      });

      // send to hospital
      // await mailerService.sendTemplateMail({
      //   to: data.hospitalEmail!,
      //  subject: `New appointment request from ${user.email}`,
      //   templateName: "hospital",
      //   templateData: {
      //     fullName: `${user.firstName} ${user.lastName}`,
      //     email: user.email,
      //     symptoms: data.reason,
      //     department: data.departmentName,
      //     preferredDates: dayjs(data.appointmentDate).format("YYYY-MM-DD"),
      //     timeWindow: data.expectedTimeSlot,
      //   },
      // });

      return resp;
    } catch (error) {
      logger.error(error, "Error creating appointment");
      throw AppError.INTERNAL_SERVER_ERROR;
    }
  }

  async updateAppointment(
    id: string,
    data: UpdateAppointmentData & ContactInfo
  ): Promise<RepositoryAppointmentEntity | null> {
    try {
      const resp = await appointmentRepository.update(id, data);
      if (!resp) {
        throw new Error("Appointment not found");
      }

      const user = await userRepository.findById(data.userId!);
      if (!user) {
        throw new Error("User not found");
      }

      // Persist contact age & phone to user profile
      const userUpdateData: Record<string, any> = {};
      if (data.contactPhone) {
        userUpdateData.phone = data.contactPhone;
      }
      if (data.contactAge) {
        userUpdateData.personalInfo = {
          ...(user.personalInfo || {}),
          age: Number(data.contactAge) || undefined,
          phone: data.contactPhone || user.personalInfo?.phone,
        };
      } else if (data.contactPhone) {
        userUpdateData.personalInfo = {
          ...(user.personalInfo || {}),
          phone: data.contactPhone,
        };
      }
      if (Object.keys(userUpdateData).length > 0) {
        await userRepository.update(user.id, userUpdateData);
      }

      const fullName =
        data.contactFullName ??
        `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim();
      const email = data.contactEmail ?? user.email ?? "";
      const contactPhone = data.contactPhone ?? user.phone ?? "";
      const contactAge = data.contactAge ?? "";

      const updateAlts = (data.alternativeDates as AlternativeDate[]) || [];
      const preferredDatesHtml = buildPreferredDatesHtml(
        data.appointmentDate,
        data.expectedTimeSlot,
        updateAlts
      );
      const preferredDatesText = buildPreferredDatesText(
        data.appointmentDate,
        data.expectedTimeSlot,
        updateAlts
      );
      const updateSymptomsHtml = newlinesToBr(data.reason);
      const updateReasonDetailHtml = data.reasonDetail ? newlinesToBr(data.reasonDetail) : "";
      const updateTemplateData = {
        fullName,
        email,
        contactPhone,
        contactAge,
        symptoms: data.reason,
        symptomsHtml: updateSymptomsHtml,
        reasonDetail: data.reasonDetail || "",
        reasonDetailHtml: updateReasonDetailHtml,
        department: data.departmentName,
        hospitalName: data.hospitalName,
        preferredDatesHtml,
        preferredDatesText,
      };

      // Notify admins about the update
      const admins = appConfig.adminEmails;
      for (const admin of admins) {
        await mailerService.sendTemplateMail({
          to: admin,
          subject: `ขอแก้ไขการนัดหมาย ${data.departmentName ? `แผนก${data.departmentName} ` : ""}จาก ${user.email}`,
          templateName: "hospital",
          templateData: updateTemplateData,
        });
      }

      // send to user
      await mailerService.sendTemplateMail({
        to: user.email,
        subject: `ขอแก้ไขการนัดหมาย ${data.departmentName ? `แผนก${data.departmentName} ` : ""}จาก ${user.email}`,
        templateName: "hospital",
        templateData: updateTemplateData,
      });

      // Commented out: Notify hospital about the update
      // await mailerService.sendTemplateMail({
      //   to: data.hospitalEmail!,
      //   subject: `Appointment updated by ${user.email}`,
      //   templateName: "hospital",
      //   templateData: {
      //     fullName: `${user.firstName} ${user.lastName}`,
      //     email: user.email,
      //     symptoms: data.reason,
      //     department: data.departmentName,
      //     preferredDates: dayjs(data.appointmentDate).format("YYYY-MM-DD"),
      //     timeWindow: data.expectedTimeSlot,
      //   },
      // });

      return resp;
    } catch (error) {
      logger.error(error, "Error updating appointment");
      throw AppError.INTERNAL_SERVER_ERROR;
    }
  }

  async sendEmailToHospital(payload: HospitalEmailPayload) {
    const symptomsHtml = newlinesToBr(payload.symptoms);
    const reasonDetailHtml = payload.reasonDetail ? newlinesToBr(payload.reasonDetail) : "";
    await mailerService.sendTemplateMail({
      to: payload.hospitalEmail,
      subject: `ขอทำการนัดหมายตรวจที่โรงพยาบาล ${payload.hospitalName}`,
      templateName: "hospital",
      templateData: {
        hospitalName: payload.hospitalName,
        fullName: payload.fullName,
        contactAge: payload.contactAge,
        email: payload.email,
        symptoms: payload.symptoms,
        symptomsHtml,
        reasonDetail: payload.reasonDetail || "",
        reasonDetailHtml,
        department: payload.department,
        preferredDatesHtml: payload.preferredDates,
        preferredDatesText: payload.preferredDates,
      },
    });
  }

  async deleteAppointment(id: string): Promise<boolean> {
    try {
      const appointment = await appointmentRepository.findById(id, {});
      if (!appointment) {
        return false;
      }

      const user = await userRepository.findById(appointment.userId!);
      if (!user) {
        return false;
      }

      const deleted = await appointmentRepository.delete(id);
      if (!deleted) {
        return false;
      }

      // Notify user about the deletion
      await mailerService.sendTemplateMail({
        to: user.email,
        subject: `Appointment Cancelled: ${appointment.hospitalName}`,
        templateName: "appointment-cancelled",
        templateData: {
          fullName: `${user.firstName} ${user.lastName}`,
          hospitalName: appointment.hospitalName,
          appointmentDate: dayjs(appointment.appointmentDate).format(
            "YYYY-MM-DD"
          ),
          appointmentTime: dayjs(appointment.appointmentDate).format("HH:mm"),
        },
      });

      // Notify admins about the deletion
      const admins = appConfig.adminEmails;
      for (const admin of admins) {
        await mailerService.sendTemplateMail({
          to: admin,
          subject: `Appointment Cancelled by ${user.firstName} ${user.lastName}`,
          templateName: "appointment-cancelled",
          templateData: {
            fullName: `${user.firstName} ${user.lastName}`,
            hospitalName: appointment.hospitalName,
            appointmentDate: dayjs(appointment.appointmentDate).format(
              "YYYY-MM-DD"
            ),
            appointmentTime: dayjs(appointment.appointmentDate).format("HH:mm"),
          },
        });
      }

      // Commented out: Notify hospital about the deletion
      // await mailerService.sendTemplateMail({
      //   to: appointment.hospitalEmail!,
      //   subject: `Appointment Cancelled: ${appointment.hospitalName}`,
      //   templateName: "appointment-cancelled",
      //   templateData: {
      //     fullName: `${user.firstName} ${user.lastName}`,
      //     hospitalName: appointment.hospitalName,
      //     appointmentDate: dayjs(appointment.appointmentDate).format("YYYY-MM-DD"),
      //     appointmentTime: dayjs(appointment.appointmentDate).format("HH:mm"),
      //   },
      // });

      return true;
    } catch (error) {
      logger.error(error, "Error deleting appointment");
      throw AppError.INTERNAL_SERVER_ERROR;
    }
  }

  async jobScheduleListAppointment(
    selectedDate: string,
    expectedTime: string
  ): Promise<void> {
    try {
      const activeAppointments =
        await appointmentRepository.findActiveAppointments(
          selectedDate,
          expectedTime
        );
      //
      for (const appointment of activeAppointments) {
        // send email
        const detailsUrl = appConfig.frontendBaseURL + "/app/medical-reminder";
        const email = appointment.userEmail!;
        await mailerService.sendTemplateMail({
          subject: "แจ้งเตือนการนัดหมาย",
          templateData: {
            hospitalName: appointment.hospitalName,
            appointmentDate: dayjs(appointment.appointmentDate).format(
              "YYYY-MM-DD"
            ),
            appointmentTime: dayjs(appointment.appointmentDate).format("HH:mm"),
            patientName: email,
            year: dayjs(appointment.appointmentDate).format("YYYY"),
            detailsUrl: detailsUrl,
          },
          templateName: "appointment-reminder",
          to: email,
        });

        // change status to 'scheduled'
        logger.info(
          `Updating appointment status to 'scheduled' for appointment ${appointment.id}`
        );
        await appointmentRepository.updateStatus(appointment.id, "scheduled");
      }
    } catch (error) {
      logger.error(error, "Error listing appointments");
    }
  }
}

export const appointmentService = new AppointmentService();

const CANCELLATION_LIMIT_HOURS = 24; // Move to config if needed

export async function cancelAppointmentWithCheck(id: string, userId: string) {
  const appointment = await appointmentService.getAppointmentById(id, {
    userId,
  });

  if (!appointment) {
    return { success: false, error: "NOT_FOUND" };
  }

  const now = dayjs();
  const appointmentDate = dayjs(appointment.appointmentDate);
  if (
    appointmentDate.diff(now, "hour", true) <= CANCELLATION_LIMIT_HOURS
  ) {
    return {
      success: false,
      error: `Cannot cancel appointment within ${CANCELLATION_LIMIT_HOURS} hours of scheduled time.`,
      code: "BAD_REQUEST",
    };
  }

  const deleted = await appointmentService.deleteAppointment(id);
  if (!deleted) {
    return { success: false, error: "NOT_FOUND" };
  }
  return { success: true };
}
