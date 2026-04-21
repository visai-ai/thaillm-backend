import {
  boolean,
  date,
  foreignKey,
  integer,
  jsonb,
  pgTable,
  text,
  time,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

// --- Core Better-Auth Schema ---

export const user = pgTable(
  "user",
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    name: text().notNull(),
    email: text().notNull(),
    emailVerified: boolean("email_verified").default(false).notNull(),
    image: text(),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    roles: text().array().default(["user"]).notNull(),
    verifiedAt: timestamp("verified_at", {
      withTimezone: true,
      mode: "string",
    }),
    acceptTermOfUseAt: timestamp("accept_term_of_use_at", {
      withTimezone: true,
      mode: "string",
    }),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
      .defaultNow()
      .notNull(),
    dob: timestamp("dob", { withTimezone: true, mode: "string" }),
    gender: text("gender").default(""),
    phone: text("phone").default(""),
    // Personal info (Siriraj)
    personalInfo: jsonb("personal_info").$type<{
      age?: number;
      addressLine?: string;
      street?: string;
      subdistrict?: string;
      district?: string;
      province?: string;
      postalCode?: string;
      phone?: string;
    }>(),
    // Participant Information Sheet consent timestamp
    sirirajInfoSheetConsentAt: timestamp(
      "siriraj_info_sheet_consent_at",
      {
        withTimezone: true,
        mode: "string",
      }
    ),
    // Siriraj consent (หนังสือแสดงเจตนายินยอม) — timestamp
    sirirajConsentAt: timestamp("siriraj_consent_at", {
      withTimezone: true,
      mode: "string",
    }),
    // Siriraj questionnaire answers (JSON)
    sirirajQuestionnaireAnswers: jsonb("siriraj_questionnaire_answers").$type<Record<string, any>>(),
  },
  (table) => [unique("user_email_key").on(table.email)]
);

export const session = pgTable(
  "session",
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    userId: uuid("user_id").notNull(),
    token: text().notNull(),
    expiresAt: timestamp("expires_at", {
      withTimezone: true,
      mode: "string",
    }).notNull(),
    isValid: boolean("is_valid").default(true).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    unique("session_token_key").on(table.token),
    foreignKey({
      columns: [table.userId],
      foreignColumns: [user.id],
      name: "session_user_id_fkey",
    }).onDelete("cascade"),
  ]
);

export const account = pgTable(
  "account",
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: uuid("user_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      withTimezone: true,
      mode: "string",
    }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
      withTimezone: true,
      mode: "string",
    }),
    scope: text(),
    password: text(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    foreignKey({
      columns: [table.userId],
      foreignColumns: [user.id],
      name: "account_user_id_fkey",
    }).onDelete("cascade"),
  ]
);

export const verification = pgTable("verification", {
  id: uuid().defaultRandom().primaryKey().notNull(),
  identifier: text().notNull(),
  value: text().notNull(),
  expiresAt: timestamp("expires_at", {
    withTimezone: true,
    mode: "string",
  }).notNull(),
  createdAt: timestamp("created_at", {
    withTimezone: true,
    mode: "string",
  }).defaultNow(),
  updatedAt: timestamp("updated_at", {
    withTimezone: true,
    mode: "string",
  }).defaultNow(),
});

// --- Updated Tables using "user" ---

export const chatRoom = pgTable(
  "chat_room",
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    title: text().notNull(),
    description: text(),
    userId: uuid("user_id"),
    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "string",
    }).defaultNow(),
    updatedAt: timestamp("updated_at", {
      withTimezone: true,
      mode: "string",
    }).defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true, mode: "string" }),
  },
  (table) => [
    foreignKey({
      columns: [table.userId],
      foreignColumns: [user.id],
      name: "chat_room_user_id_fkey",
    }).onDelete("set null"),
  ]
);

export const chatConversation = pgTable(
  "chat_conversation",
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    chatroomId: uuid("chatroom_id").notNull(),
    role: text().notNull(), // 'user', 'assistant', 'system', 'tool'
    content: text().notNull(),
    actionType: text("action_type"), // Optional: for special message types
    choices: text().array(), // Optional: for choice-based interactions
    selectedChoices: text("selected_choices").array(), // Optional: for storing selected choices in multiselect
    options: jsonb().$type<
      {
        label: string;
        value?: string;
      }[]
    >(), // Optional: for structured options
    disabled: boolean().default(false),
    title: text(), // Optional: for message titles
    hasInput: boolean("has_input").default(false),
    responseToConversationId: uuid("response_to_conversation_id"),
    category: text(),
    toolCalls: jsonb("tool_calls").$type<
      Array<{
        id: string;
        type: "function";
        function: {
          name: string;
          arguments: string;
        };
      }>
    >(),
    toolCallId: text("tool_call_id"),
    metadata: jsonb().$type<Record<string, any>>(),
    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "string",
    })
      .defaultNow()
      .notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true, mode: "string" }),
  },
  (table) => [
    foreignKey({
      columns: [table.chatroomId],
      foreignColumns: [chatRoom.id],
      name: "chat_conversation_chatroom_id_fkey",
    }).onDelete("cascade"),
  ]
);

export const arenaVote = pgTable(
  "arena_vote",
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    userId: uuid("user_id"),
    question: text().notNull(),
    modelAName: text("model_a_name").notNull(),
    modelBName: text("model_b_name").notNull(),
    answerA: text("answer_a").notNull().default(""),
    answerB: text("answer_b").notNull().default(""),
    voteKey: text("vote_key"),
    chosenModel: text("chosen_model"),
    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "string",
    }).defaultNow(),
  },
  (table) => [
    foreignKey({
      columns: [table.userId],
      foreignColumns: [user.id],
      name: "arena_vote_user_id_fkey",
    }).onDelete("set null"),
  ]
);

export const arenaModel = pgTable(
  "arena_model",
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    name: text().notNull(),
    baseUrl: text("base_url").notNull(),
    encryptedApiKey: text("encrypted_api_key").notNull(),
    model: text().notNull(),
    enabled: boolean().default(true).notNull(),
    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "string",
    })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", {
      withTimezone: true,
      mode: "string",
    })
      .defaultNow()
      .notNull(),
  },
  (table) => [unique("arena_model_name_unique").on(table.name)],
);

export const appointment = pgTable(
  "appointment",
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    userId: uuid("user_id"),
    description: text(),
    appointmentDate: timestamp("appointment_date", {
      withTimezone: true,
      mode: "string",
    }).notNull(),
    expectedTimeSlot: text("expected_time_slot").notNull(),
    reason: text("reason").notNull(),
    reasonDetail: text("reason_detail"),
    note: text("note"),
    status: text("status").notNull().default("scheduled"), // e.g., 'scheduled', 'completed', 'cancelled'
    hospitalName: text("hospital_name").notNull(), // New field for hospital name
    departmentName: text("department_name").notNull(), // New field for department name
    hospitalEmail: text("hospital_email").default(""),
    alternativeDates: jsonb("alternative_dates"),
    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "string",
    }).defaultNow(),
    updatedAt: timestamp("updated_at", {
      withTimezone: true,
      mode: "string",
    }).defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true, mode: "string" }),
  },
  (table) => [
    foreignKey({
      columns: [table.userId],
      foreignColumns: [user.id],
      name: "appointment_user_id_fkey",
    }).onDelete("set null"),
  ]
);

export type MedicalReminderRepeatType =
  | "does_not_repeat"
  | "daily"
  | "weekly"
  | "monthly";
export type DayOfWeek =
  | "sunday"
  | "monday"
  | "tuesday"
  | "wednesday"
  | "thursday"
  | "friday"
  | "saturday";
export type DayOfMonth = number; // 1-31, 0 for last day of month
export type MealPeriod = "breakfast" | "lunch" | "dinner" | "bedtime";
export type MealTiming = "before_meal" | "after_meal" | "with_meal";
export type MedicineConsumeSuggestionType = {
  key: string;
  label: string;
  hasInput?: boolean;
  inputKey?: string;
  inputValue?: string;
  unit?: string;
};
export const medicalReminderSchedule = pgTable(
  "medical_reminder_schedule",
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    userId: uuid("user_id"),
    medicalName: text("medical_name"),
    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "string",
    }).defaultNow(),
    updatedAt: timestamp("updated_at", {
      withTimezone: true,
      mode: "string",
    }).defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true, mode: "string" }),

    medicineConsumeSuggestion: jsonb("medicine_consume_suggestion")
      .$type<MedicineConsumeSuggestionType[]>()
      .default([]),
    timezone: text("timezone"), // tz example "Asia/Bangkok"

    dose: integer("dose").default(1).notNull(),
    doseUnit: text("dose_unit").default("เม็ด").notNull(),
    dateOfMonths: integer("date_of_months").array().default([]), // e.g., [1, 15, 30] for specific days of the month
    repeatType: text("repeat_type")
      .$type<MedicalReminderRepeatType>()
      .default("does_not_repeat"),
    dayOfWeeks: text("date_of_weeks").$type<DayOfWeek>().array().default([]),

    startDate: timestamp("start_date", {
      withTimezone: true,
      mode: "string",
    }).defaultNow(),
    endDate: timestamp("end_date", { withTimezone: true, mode: "string" }),

    status: text().notNull(),
  },
  (table) => [
    foreignKey({
      columns: [table.userId],
      foreignColumns: [user.id],
      name: "medical_reminder_schedule_user_id_fkey",
    }).onDelete("set null"),
  ]
);

export const medicalReminderScheduleTime = pgTable(
  "medical_reminder_schedule_time",
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    schedulerId: uuid("schedule_id").notNull(),
    mealTiming: text("meal_timing")
      .$type<MealTiming>()
      .default("before_meal")
      .notNull(),
    mealPeriod: text("meal_period")
      .$type<MealPeriod>()
      .notNull()
      .default("breakfast"),
    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "string",
    }).defaultNow(),
    updatedAt: timestamp("updated_at", {
      withTimezone: true,
      mode: "string",
    }).defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true, mode: "string" }),
    reminderTime: time("reminder_time"), // example 08:00:00
  },
  (table) => [
    foreignKey({
      columns: [table.schedulerId],
      foreignColumns: [medicalReminderSchedule.id],
      name: "medical_reminder_schedule_time_schedule_id_fkey",
    }).onDelete("cascade"),
  ]
);

export const notification = pgTable(
  "notification",
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    userId: uuid("user_id").notNull(),
    scheduleId: uuid("schedule_id").notNull(),
    scheduleTimeId: uuid("schedule_time_id").notNull(),
    title: text().notNull(),
    message: text(),
    triggerAt: timestamp("trigger_at", {
      withTimezone: true,
      mode: "string",
    }).notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true, mode: "string" }),
    readAt: timestamp("read_at", { withTimezone: true, mode: "string" }),
    status: text()
      .$type<"pending" | "sent" | "read" | "failed">()
      .notNull()
      .default("pending"),
    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "string",
    }).defaultNow(),
    updatedAt: timestamp("updated_at", {
      withTimezone: true,
      mode: "string",
    }).defaultNow(),
    reminderTime: time("reminder_time"),
  },
  (table) => [
    foreignKey({
      columns: [table.userId],
      foreignColumns: [user.id],
      name: "notification_user_id_fkey",
    }).onDelete("cascade"),
    foreignKey({
      columns: [table.scheduleId],
      foreignColumns: [medicalReminderSchedule.id],
      name: "notification_schedule_id_fkey",
    }).onDelete("cascade"),
    foreignKey({
      columns: [table.scheduleTimeId],
      foreignColumns: [medicalReminderScheduleTime.id],
      name: "notification_schedule_time_id_fkey",
    }).onDelete("cascade"),
  ]
);


export const hospital = pgTable(
  "hospital",
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    name: text().notNull().default(""),
    nameTh: text("name_th").notNull().default(""), // Add Thai name column
    address: text().notNull().default(""),
    phone: text().notNull().default(""),
    email: text().notNull().default(""),
    website: text().notNull().default(""),
    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "string",
    }).defaultNow(),
    updatedAt: timestamp("updated_at", {
      withTimezone: true,
      mode: "string",
    }).defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true, mode: "string" }),
  },
  (table) => [
    unique("hospital_name_key").on(table.name), // unique constraint on the 'name' column
  ]
);

export const pendingToolCall = pgTable(
  "pending_tool_call",
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    userId: uuid("user_id").notNull(),
    toolName: text("tool_name").notNull(),
    toolArgs: jsonb("tool_args").notNull(),
    chatroomId: uuid("chatroom_id"),
    responseToConversationId: uuid("response_to_conversation_id"),
    toolCallId: text("tool_call_id"), // The LLM tool call ID (e.g. "call_1768553156921_d13rddjsl")
    status: text("status").notNull().default("pending"), // 'pending', 'completed', 'cancelled'
    result: jsonb("result"),
    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "string",
    })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", {
      withTimezone: true,
      mode: "string",
    })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    foreignKey({
      columns: [table.userId],
      foreignColumns: [user.id],
      name: "pending_tool_call_user_id_fkey",
    }).onDelete("cascade"),
  ]
);

export const userApiKey = pgTable(
  "user_api_key",
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    userId: uuid("user_id").notNull(),
    name: text("name").notNull(),
    apiKey: text("api_key").notNull(),
    isActivated: boolean("is_activated").default(true).notNull(),
    usageLimit: integer("usage_limit"),
    limitPeriod: text("limit_period").$type<"day" | "month">(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    unique("user_api_key_api_key_key").on(table.apiKey),
    foreignKey({
      columns: [table.userId],
      foreignColumns: [user.id],
      name: "user_api_key_user_id_fkey",
    }).onDelete("cascade"),
  ]
);

export type MedicalReminderInstanceStatus =
  | "pending"
  | "accepted"
  | "skipped";

export const medicalReminderInstance = pgTable(
  "medical_reminder_instance",
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    scheduleId: uuid("schedule_id").notNull(),
    scheduleTimeId: uuid("schedule_time_id").notNull(),
    userId: uuid("user_id").notNull(),
    reminderDate: date("reminder_date").notNull(),
    reminderTime: time("reminder_time").notNull(),
    medicalName: text("medical_name").notNull(),
    dose: integer("dose").default(1).notNull(),
    doseUnit: text("dose_unit").default("เม็ด").notNull(),
    mealTiming: text("meal_timing").$type<MealTiming>().notNull(),
    mealPeriod: text("meal_period").$type<MealPeriod>().notNull(),
    status: text("status")
      .$type<MedicalReminderInstanceStatus>()
      .default("pending")
      .notNull(),
    respondedAt: timestamp("responded_at", {
      withTimezone: true,
      mode: "string",
    }),
    notifiedAt: timestamp("notified_at", {
      withTimezone: true,
      mode: "string",
    }),
    createdAt: timestamp("created_at", {
      withTimezone: true,
      mode: "string",
    }).defaultNow(),
    updatedAt: timestamp("updated_at", {
      withTimezone: true,
      mode: "string",
    }).defaultNow(),
  },
  (table) => [
    foreignKey({
      columns: [table.scheduleId],
      foreignColumns: [medicalReminderSchedule.id],
      name: "medical_reminder_instance_schedule_id_fkey",
    }).onDelete("cascade"),
    foreignKey({
      columns: [table.scheduleTimeId],
      foreignColumns: [medicalReminderScheduleTime.id],
      name: "medical_reminder_instance_schedule_time_id_fkey",
    }).onDelete("cascade"),
    foreignKey({
      columns: [table.userId],
      foreignColumns: [user.id],
      name: "medical_reminder_instance_user_id_fkey",
    }).onDelete("cascade"),
    unique("medical_reminder_instance_schedule_time_date_key").on(
      table.scheduleTimeId,
      table.reminderDate
    ),
  ]
);
export const apiKeyUsage = pgTable(
  "api_key_usage",
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    apiKeyId: uuid("api_key_id").notNull(),
    userId: uuid("user_id").notNull(),
    usedAt: timestamp("used_at", { withTimezone: true, mode: "string" })
      .defaultNow()
      .notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    foreignKey({
      columns: [table.apiKeyId],
      foreignColumns: [userApiKey.id],
      name: "api_key_usage_api_key_id_fkey",
    }).onDelete("cascade"),

    foreignKey({
      columns: [table.userId],
      foreignColumns: [user.id],
      name: "api_key_usage_user_id_fkey",
    }).onDelete("cascade"),
  ]
);

export const userSetting = pgTable(
  "user_setting",
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    userId: uuid("user_id").notNull().unique(),
    enableEmailNotification: boolean("enable_email_notification").default(true),
    updatedAt: timestamp("updated_at", {
      withTimezone: true,
      mode: "string",
    }).defaultNow(),
  },
  (table) => [
    foreignKey({
      columns: [table.userId],
      foreignColumns: [user.id],
      name: "user_setting_user_id_fkey",
    }).onDelete("cascade"),
  ]
);

export const pushSubscription = pgTable(
  "push_subscription",
  {
    id: uuid().defaultRandom().primaryKey().notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    endpoint: text().notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text().notNull(),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "string" })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })
      .defaultNow()
      .notNull(),
  },
  (table) => [unique("push_subscription_endpoint_key").on(table.endpoint)]
);
