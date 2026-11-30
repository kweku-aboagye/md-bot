import { jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import type {
  EmailHistoryKind,
  EmailHistoryModule,
  EmailHistoryPayload,
  EmailTrigger,
} from '../email/history';

export const emailHistory = pgTable('email_history', {
  id: text('id').primaryKey(),
  runId: text('run_id').notNull(),
  module: text('module').$type<EmailHistoryModule>().notNull(),
  kind: text('kind').$type<EmailHistoryKind>().notNull(),
  trigger: text('trigger').$type<EmailTrigger>().notNull(),
  recipient: text('recipient').notNull(),
  subject: text('subject').notNull(),
  targetSunday: text('target_sunday'),
  sentAt: timestamp('sent_at', { withTimezone: true }).notNull(),
  messageId: text('message_id'),
  payload: jsonb('payload').$type<EmailHistoryPayload>().notNull(),
});

export const phoneContacts = pgTable('phone_contacts', {
  id: text('id').primaryKey(),
  email: text('email').notNull().unique(),
  phone: text('phone').notNull(),
  name: text('name'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull(),
});

export const smsOptIn = pgTable('sms_opt_in', {
  id: text('id').primaryKey(),
  phone: text('phone').notNull(),
  ip: text('ip'),
  consentedAt: timestamp('consented_at', { withTimezone: true }).notNull(),
});

export const smsHistory = pgTable('sms_history', {
  id: text('id').primaryKey(),
  runId: text('run_id').notNull(),
  module: text('module').notNull(),
  trigger: text('trigger').$type<EmailTrigger>().notNull(),
  recipient: text('recipient').notNull(),
  body: text('body').notNull(),
  messageSid: text('message_sid'),
  sentAt: timestamp('sent_at', { withTimezone: true }).notNull(),
  status: text('status').notNull(),
  error: text('error'),
});

// Songs the MD has opted out of from the HGH playlist. The playlist is owned by
// someone else, so opting out here hides a song from the gap report without
// touching YouTube.
export const hghSongOptOuts = pgTable('hgh_song_opt_outs', {
  videoId: text('video_id').primaryKey(),
  title: text('title').notNull(),
  optedOutAt: timestamp('opted_out_at', { withTimezone: true }).notNull(),
});
