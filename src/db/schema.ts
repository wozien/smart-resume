import { sql } from 'drizzle-orm'
import {
  boolean,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core'
import type {
  PersistedResumeToolPart,
  ResumeJdDiagnosis,
  ResumeProposal,
  ResumeRevisionSource,
} from '@/lib/types'

export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' })
    .notNull()
    .defaultNow(),
})

export const session = pgTable('session', {
  id: text('id').primaryKey(),
  expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }).notNull(),
  token: text('token').notNull().unique(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' })
    .notNull()
    .defaultNow(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
})

export const account = pgTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: timestamp('access_token_expires_at', {
    withTimezone: true,
    mode: 'date',
  }),
  refreshTokenExpiresAt: timestamp('refresh_token_expires_at', {
    withTimezone: true,
    mode: 'date',
  }),
  scope: text('scope'),
  password: text('password'),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' })
    .notNull()
    .defaultNow(),
})

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).defaultNow(),
})

export const modelConfigs = pgTable(
  'model_configs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    label: text('label').notNull().default(''),
    apiKeyEncrypted: text('api_key_encrypted').notNull(),
    baseUrl: text('base_url'),
    modelName: text('model_name').notNull(),
    isDefault: boolean('is_default').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('model_configs_user_idx').on(table.userId),
    // 数据库层部分唯一索引：兜底保证同一用户至多只有一条默认启用的模型配置
    uniqueIndex('model_configs_user_default_uidx')
      .on(table.userId)
      .where(sql`${table.isDefault} = true`),
  ],
)

export const resumeOverviews = pgTable('resume_overviews', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  basics: jsonb('basics')
    .$type<{ name: string; phone: string; email: string; city: string }>()
    .notNull(),
  work: jsonb('work')
    .$type<
      {
        id: string
        company: string
        title: string
        startDate: string
        endDate: string
        description: string
      }[]
    >()
    .notNull(),
  projects: jsonb('projects')
    .$type<
      {
        id: string
        name: string
        role: string
        startDate: string
        endDate: string
        description: string
      }[]
    >()
    .notNull(),
  education: jsonb('education')
    .$type<
      {
        id: string
        school: string
        degree: string
        major: string
        startDate: string
        endDate: string
      }[]
    >()
    .notNull(),
  skills: jsonb('skills').$type<string[]>().notNull(),
  summary: text('summary').notNull().default(''),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' })
    .notNull()
    .defaultNow(),
})

export const resumes = pgTable('resumes', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  body: text('body').notNull().default(''),
  targetJd: text('target_jd').notNull().default(''),
  jdDiagnosis: jsonb('jd_diagnosis').$type<ResumeJdDiagnosis | null>(),
  previousBody: text('previous_body'),
  pendingProposal: jsonb('pending_proposal').$type<ResumeProposal | null>(),
  lastTemplateId: text('last_template_id').notNull().default('single'),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' })
    .notNull()
    .defaultNow(),
})

export const resumeRevisions = pgTable(
  'resume_revisions',
  {
    id: text('id').primaryKey(),
    resumeId: text('resume_id')
      .notNull()
      .references(() => resumes.id, { onDelete: 'cascade' }),
    body: text('body').notNull(),
    summary: text('summary').notNull(),
    source: text('source').$type<ResumeRevisionSource>().notNull().default('ai'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('resume_revisions_resume_created_idx').on(table.resumeId, table.createdAt),
  ],
)

export const resumeMessages = pgTable('resume_messages', {
  id: text('id').primaryKey(),
  resumeId: text('resume_id')
    .notNull()
    .references(() => resumes.id, { onDelete: 'cascade' }),
  role: text('role').notNull(),
  content: text('content').notNull(),
  parts: jsonb('parts').$type<PersistedResumeToolPart[] | null>(),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' })
    .notNull()
    .defaultNow(),
})
