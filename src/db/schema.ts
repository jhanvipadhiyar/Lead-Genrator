import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').default(''),
  photoUrl: text('photo_url').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const searchRuns = pgTable('search_runs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  query: text('query').notNull(),
  city: text('city').notNull().default('Ahmedabad'),
  targetType: text('target_type').notNull().default('leads'),
  categories: text('categories').notNull().default(''),
  resultsFound: integer('results_found').notNull().default(0),
  savedCount: integer('saved_count').notNull().default(0),
  summary: text('summary').notNull().default(''),
  sourcesJson: text('sources_json').notNull().default('[]'),
  status: text('status').notNull().default('completed'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const leads = pgTable('leads', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  discoveredFromRunId: integer('discovered_from_run_id').references(() => searchRuns.id, {
    onDelete: 'set null',
  }),
  title: text('title').notNull(),
  companyOrProject: text('company_or_project').notNull().default(''),
  location: text('location').notNull().default(''),
  city: text('city').notNull().default('Ahmedabad'),
  category: text('category').notNull().default('Aluminium Windows'),
  requirementSummary: text('requirement_summary').notNull().default(''),
  estimatedScale: text('estimated_scale').notNull().default(''),
  estimatedValueInr: integer('estimated_value_inr').notNull().default(0),
  contactName: text('contact_name').notNull().default(''),
  contactPhone: text('contact_phone').notNull().default(''),
  contactEmail: text('contact_email').notNull().default(''),
  sourceUrl: text('source_url').notNull().default(''),
  sourceTitle: text('source_title').notNull().default(''),
  sourceType: text('source_type').notNull().default('Web Result'),
  relevanceScore: integer('relevance_score').notNull().default(0),
  scoreRationale: text('score_rationale').notNull().default(''),
  aiQualification: text('ai_qualification').notNull().default('Medium'),
  stage: text('stage').notNull().default('New'),
  nextFollowUpDate: text('next_follow_up_date').notNull().default(''),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const leadActivities = pgTable('lead_activities', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  leadId: integer('lead_id')
    .references(() => leads.id, { onDelete: 'cascade' })
    .notNull(),
  type: text('type').notNull().default('note'),
  content: text('content').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const architects = pgTable('architects', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  firmName: text('firm_name').notNull(),
  principalName: text('principal_name').notNull().default(''),
  specialty: text('specialty').notNull().default('Architecture'),
  city: text('city').notNull().default('Ahmedabad'),
  area: text('area').notNull().default(''),
  website: text('website').notNull().default(''),
  email: text('email').notNull().default(''),
  phone: text('phone').notNull().default(''),
  portfolioSummary: text('portfolio_summary').notNull().default(''),
  notableProjects: text('notable_projects').notNull().default(''),
  partnershipTier: text('partnership_tier').notNull().default('Target'),
  fitScore: integer('fit_score').notNull().default(0),
  sourceUrl: text('source_url').notNull().default(''),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const automations = pgTable('automations', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  query: text('query').notNull(),
  city: text('city').notNull().default('Ahmedabad'),
  targetType: text('target_type').notNull().default('leads'),
  categories: text('categories').notNull().default(''),
  cadence: text('cadence').notNull().default('weekly'),
  isActive: boolean('is_active').notNull().default(true),
  lastRunAt: timestamp('last_run_at'),
  nextRunAt: timestamp('next_run_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  leads: many(leads),
  architects: many(architects),
  searchRuns: many(searchRuns),
  automations: many(automations),
  activities: many(leadActivities),
}));

export const leadsRelations = relations(leads, ({ one, many }) => ({
  owner: one(users, {
    fields: [leads.userId],
    references: [users.id],
  }),
  searchRun: one(searchRuns, {
    fields: [leads.discoveredFromRunId],
    references: [searchRuns.id],
  }),
  activities: many(leadActivities),
}));

export const leadActivitiesRelations = relations(leadActivities, ({ one }) => ({
  lead: one(leads, {
    fields: [leadActivities.leadId],
    references: [leads.id],
  }),
  owner: one(users, {
    fields: [leadActivities.userId],
    references: [users.id],
  }),
}));

export const architectsRelations = relations(architects, ({ one }) => ({
  owner: one(users, {
    fields: [architects.userId],
    references: [users.id],
  }),
}));

export const searchRunsRelations = relations(searchRuns, ({ one, many }) => ({
  owner: one(users, {
    fields: [searchRuns.userId],
    references: [users.id],
  }),
  leads: many(leads),
}));

export const automationsRelations = relations(automations, ({ one }) => ({
  owner: one(users, {
    fields: [automations.userId],
    references: [users.id],
  }),
}));
