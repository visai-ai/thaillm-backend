import { relations } from "drizzle-orm/relations";
import {
  account,
  apiKeyUsage,
  appointment,
  arenaVote,
  chatConversation,
  chatRoom,
  medicalReminderInstance,
  medicalReminderSchedule,
  medicalReminderScheduleTime,
  notification,
  pendingToolCall,
  pushSubscription,
  session,
  user,
  userApiKey,
  userSetting,
} from "./schema";

export const chatRoomRelations = relations(chatRoom, ({ one, many }) => ({
  user: one(user, {
    fields: [chatRoom.userId],
    references: [user.id],
  }),
  conversations: many(chatConversation),
}));

export const userRelations = relations(user, ({ many }) => ({
  sessions: many(session),
  accounts: many(account),
  chatRooms: many(chatRoom),
  arenaVotes: many(arenaVote),
  appointments: many(appointment),
  medicalReminderSchedules: many(medicalReminderSchedule),
  notifications: many(notification),
  medicalReminderInstances: many(medicalReminderInstance),
  pendingToolCalls: many(pendingToolCall),
  userApiKeys: many(userApiKey),
  apiKeyUsages: many(apiKeyUsage),
  userSettings: many(userSetting),
  pushSubscriptions: many(pushSubscription),
}));

export const sessionRelations = relations(session, ({ one }) => ({
  user: one(user, {
    fields: [session.userId],
    references: [user.id],
  }),
}));

export const accountRelations = relations(account, ({ one }) => ({
  user: one(user, {
    fields: [account.userId],
    references: [user.id],
  }),
}));

export const arenaVoteRelations = relations(arenaVote, ({ one }) => ({
  user: one(user, {
    fields: [arenaVote.userId],
    references: [user.id],
  }),
}));

export const appointmentRelations = relations(appointment, ({ one }) => ({
  user: one(user, {
    fields: [appointment.userId],
    references: [user.id],
  }),
}));

export const medicalReminderScheduleRelations = relations(
  medicalReminderSchedule,
  ({ one, many }) => ({
    user: one(user, {
      fields: [medicalReminderSchedule.userId],
      references: [user.id],
    }),
    scheduleTimes: many(medicalReminderScheduleTime),
    notifications: many(notification),
    instances: many(medicalReminderInstance),
  })
);

export const chatConversationRelations = relations(
  chatConversation,
  ({ one }) => ({
    chatroom: one(chatRoom, {
      fields: [chatConversation.chatroomId],
      references: [chatRoom.id],
    }),
  })
);

export const chatConversationResponseRelations = relations(
  chatConversation,
  ({ one }) => ({
    responseToConversation: one(chatConversation, {
      fields: [chatConversation.responseToConversationId],
      references: [chatConversation.id],
    }),
  })
);

export const notificationRelations = relations(
  notification,
  ({ one }) => ({
    user: one(user, {
      fields: [notification.userId],
      references: [user.id],
    }),
    schedule: one(medicalReminderSchedule, {
      fields: [notification.scheduleId],
      references: [medicalReminderSchedule.id],
    }),
    scheduleTime: one(medicalReminderScheduleTime, {
      fields: [notification.scheduleTimeId],
      references: [medicalReminderScheduleTime.id],
    }),
  })
);

export const medicalReminderScheduleTimeRelations = relations(
  medicalReminderScheduleTime,
  ({ one, many }) => ({
    schedule: one(medicalReminderSchedule, {
      fields: [medicalReminderScheduleTime.schedulerId],
      references: [medicalReminderSchedule.id],
    }),
    notifications: many(notification),
    instances: many(medicalReminderInstance),
  })
);

export const medicalReminderInstanceRelations = relations(
  medicalReminderInstance,
  ({ one }) => ({
    schedule: one(medicalReminderSchedule, {
      fields: [medicalReminderInstance.scheduleId],
      references: [medicalReminderSchedule.id],
    }),
    scheduleTime: one(medicalReminderScheduleTime, {
      fields: [medicalReminderInstance.scheduleTimeId],
      references: [medicalReminderScheduleTime.id],
    }),
    user: one(user, {
      fields: [medicalReminderInstance.userId],
      references: [user.id],
    }),
  })
);

export const pendingToolCallRelations = relations(
  pendingToolCall,
  ({ one }) => ({
    user: one(user, {
      fields: [pendingToolCall.userId],
      references: [user.id],
    }),
  })
);

export const userApiKeyRelations = relations(
  userApiKey,
  ({ one, many }) => ({
    user: one(user, {
      fields: [userApiKey.userId],
      references: [user.id],
    }),
    usages: many(apiKeyUsage),
  })
);

export const apiKeyUsageRelations = relations(
  apiKeyUsage,
  ({ one }) => ({
    apiKey: one(userApiKey, {
      fields: [apiKeyUsage.apiKeyId],
      references: [userApiKey.id],
    }),
    user: one(user, {
      fields: [apiKeyUsage.userId],
      references: [user.id],
    }),
  })
);

export const userSettingRelations = relations(
  userSetting,
  ({ one }) => ({
    user: one(user, {
      fields: [userSetting.userId],
      references: [user.id],
    }),
  })
);

export const pushSubscriptionRelations = relations(
  pushSubscription,
  ({ one }) => ({
    user: one(user, {
      fields: [pushSubscription.userId],
      references: [user.id],
    }),
  })
);
