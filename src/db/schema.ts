import {
  bigint,
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  displayName: text('display_name'),
  photoUrl: text('photo_url'),
  role: text('role').notNull().default('member'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const pekdevYears = pgTable('pekdev_years', {
  id: serial('id').primaryKey(),
  label: text('label').notNull().unique(),
  title: text('title').notNull(),
  subtitle: text('subtitle').notNull().default(''),
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  theme: text('theme').notNull(),
  objectives: text('objectives').notNull().default(''),
  results: text('results').notNull().default(''),
  status: text('status').notNull().default('preparation'),
  isActive: boolean('is_active').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const departments = pgTable('departments', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  slug: text('slug').notNull().unique(),
  description: text('description').notNull().default(''),
  parentDepartmentId: integer('parent_department_id'),
  headMemberId: integer('head_member_id'),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const positions = pgTable('positions', {
  id: serial('id').primaryKey(),
  title: text('title').notNull().unique(),
  description: text('description').notNull().default(''),
  level: integer('level').notNull().default(3),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const members = pgTable('members', {
  id: serial('id').primaryKey(),
  memberCode: text('member_code').notNull().unique(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  firstName: text('first_name').notNull(),
  lastName: text('last_name').notNull(),
  displayName: text('display_name').notNull(),
  profilePhoto: text('profile_photo'),
  biography: text('biography').notNull().default(''),
  missions: text('missions').notNull().default(''),
  certifications: text('certifications').notNull().default(''),
  professionalEmail: text('professional_email'),
  professionalPhone: text('professional_phone'),
  linkedinUrl: text('linkedin_url'),
  githubUrl: text('github_url'),
  portfolioUrl: text('portfolio_url'),
  joinedAt: text('joined_at').notNull(),
  status: text('status').notNull().default('active'),
  isPublic: boolean('is_public').notNull().default(false),
  showEmailPublic: boolean('show_email_public').notNull().default(false),
  showPhonePublic: boolean('show_phone_public').notNull().default(false),
  consentAt: timestamp('consent_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const memberSkills = pgTable('member_skills', {
  id: serial('id').primaryKey(),
  memberId: integer('member_id')
    .references(() => members.id, { onDelete: 'cascade' })
    .notNull(),
  skillName: text('skill_name').notNull(),
  proficiencyLevel: integer('proficiency_level').notNull().default(80),
});

export const memberAssignments = pgTable('member_assignments', {
  id: serial('id').primaryKey(),
  memberId: integer('member_id')
    .references(() => members.id, { onDelete: 'cascade' })
    .notNull(),
  pekdevYearId: integer('pekdev_year_id')
    .references(() => pekdevYears.id, { onDelete: 'cascade' })
    .notNull(),
  departmentId: integer('department_id')
    .references(() => departments.id, { onDelete: 'restrict' })
    .notNull(),
  positionId: integer('position_id')
    .references(() => positions.id, { onDelete: 'restrict' })
    .notNull(),
  startDate: text('start_date').notNull(),
  endDate: text('end_date'),
  status: text('status').notNull().default('active'),
  isPublic: boolean('is_public').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const memberDocuments = pgTable('member_documents', {
  id: serial('id').primaryKey(),
  memberId: integer('member_id')
    .references(() => members.id, { onDelete: 'cascade' })
    .notNull(),
  documentType: text('document_type').notNull(),
  title: text('title').notNull(),
  fileUrl: text('file_url'),
  contentSummary: text('content_summary').notNull().default(''),
  visibility: text('visibility').notNull().default('private'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const projects = pgTable('projects', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  slug: text('slug').notNull().unique(),
  category: text('category').notNull(),
  description: text('description').notNull(),
  impactMetric: text('impact_metric').notNull().default(''),
  pekdevYearId: integer('pekdev_year_id').references(() => pekdevYears.id, {
    onDelete: 'set null',
  }),
  departmentId: integer('department_id').references(() => departments.id, {
    onDelete: 'set null',
  }),
  status: text('status').notNull().default('in_progress'),
  isPublic: boolean('is_public').notNull().default(true),
  imageKey: text('image_key').notNull().default('services'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const tasks = pgTable('tasks', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  memberId: integer('member_id')
    .references(() => members.id, { onDelete: 'cascade' })
    .notNull(),
  projectId: integer('project_id').references(() => projects.id, {
    onDelete: 'set null',
  }),
  status: text('status').notNull().default('todo'),
  priority: text('priority').notNull().default('medium'),
  dueDate: text('due_date'),
  progressPct: integer('progress_pct').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const applications = pgTable('applications', {
  id: serial('id').primaryKey(),
  fullName: text('full_name').notNull(),
  email: text('email').notNull(),
  phone: text('phone').notNull(),
  opportunityType: text('opportunity_type').notNull().default('recruitment'),
  departmentId: integer('department_id').references(() => departments.id, {
    onDelete: 'set null',
  }),
  skills: text('skills').notNull(),
  experienceLevel: text('experience_level').notNull().default('Intermédiaire'),
  portfolioUrl: text('portfolio_url'),
  cvSummary: text('cv_summary').notNull().default(''),
  motivation: text('motivation').notNull(),
  status: text('status').notNull().default('pending'),
  adminNotes: text('admin_notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const quoteRequests = pgTable('quote_requests', {
  id: serial('id').primaryKey(),
  fullName: text('full_name').notNull(),
  organization: text('organization').notNull().default(''),
  email: text('email').notNull(),
  phone: text('phone').notNull(),
  serviceCategory: text('service_category').notNull(),
  budgetRange: text('budget_range').notNull().default('À définir'),
  timeline: text('timeline').notNull().default('Standard'),
  description: text('description').notNull(),
  status: text('status').notNull().default('new'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const emailLogs = pgTable('email_logs', {
  id: serial('id').primaryKey(),
  recipientEmail: text('recipient_email').notNull(),
  recipientName: text('recipient_name').notNull().default(''),
  subject: text('subject').notNull(),
  emailType: text('email_type').notNull(),
  bodyPreview: text('body_preview').notNull(),
  deliveryStatus: text('delivery_status').notNull().default('queued_no_smtp'),
  sentByUserId: integer('sent_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  errorMessage: text('error_message'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  actorUserId: integer('actor_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  actorEmail: text('actor_email').notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull().default(''),
  details: text('details').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  memberId: integer('member_id').references(() => members.id, {
    onDelete: 'cascade',
  }),
  title: text('title').notNull(),
  message: text('message').notNull(),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const siteSettings = pgTable('site_settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  companyName: text('company_name').notNull().default('PEKDEV'),
  signature: text('signature').notNull().default('Digital Solutions & Innovation'),
  slogan: text('slogan').notNull().default('Votre vision, notre expertise.'),
  location: text('location').notNull().default('Bujumbura, Burundi'),
  whatsappNumber: text('whatsapp_number').notNull().default('25761000000'),
  contactEmail: text('contact_email').notNull().default(''),
  contactPhone: text('contact_phone').notNull().default(''),
  heroKicker: text('hero_kicker').notNull().default('PEKDEV · Bujumbura, Burundi'),
  heroTitle: text('hero_title').notNull().default('Créer. Innover.'),
  heroTitleAccent: text('hero_title_accent').notNull().default('Transformer.'),
  heroDescription: text('hero_description')
    .notNull()
    .default(
      'PEKDEV accompagne les particuliers, entreprises, écoles et organisations dans leur transformation numérique à travers des solutions technologiques, créatives et innovantes.',
    ),
  heroBannerSubtitle: text('hero_banner_subtitle')
    .notNull()
    .default('Ingénierie web · Réseaux · Design · Academy'),
  aboutIntro: text('about_intro')
    .notNull()
    .default(
      'Fondée au Burundi, PEKDEV est une entreprise technologique structurée autour de la création de solutions numériques durables : ingénierie web et mobile, design graphique, imprimerie, administration réseaux, production média et formation pratique via PEKDEV Academy.',
    ),
  aboutMission: text('about_mission')
    .notNull()
    .default(
      'Accompagner les particuliers, entreprises, écoles et institutions avec des outils fiables, accessibles et adaptés au contexte local.',
    ),
  aboutVision: text('about_vision')
    .notNull()
    .default(
      'Contribuer à l’émergence d’un écosystème numérique burundais innovant, compétitif et formateur pour les jeunes talents.',
    ),
  aboutValues: text('about_values')
    .notNull()
    .default(
      'Rigueur professionnelle, transparence sur les résultats, créativité, esprit d’équipe et impact social mesurable.',
    ),
  teamIntro: text('team_intro')
    .notNull()
    .default(
      'Depuis sa création, PEKDEV se développe grâce à des personnes engagées qui partagent une ambition commune : utiliser la technologie, la créativité et l’innovation pour répondre aux besoins réels de la société.',
    ),
  ctaTitle: text('cta_title').notNull().default('Un projet numérique, graphique ou de formation ?'),
  ctaDescription: text('cta_description')
    .notNull()
    .default(
      'Décrivez vos objectifs et recevez un accompagnement structuré de nos départements techniques et créatifs.',
    ),
  privacyText: text('privacy_text')
    .notNull()
    .default(
      'Les données personnelles des membres de PEKDEV sont privées par défaut. Seules les informations explicitement validées par la direction avec le consentement du membre concerné apparaissent publiquement sur le portail.',
    ),
  termsText: text('terms_text')
    .notNull()
    .default(
      'L’utilisation du portail PEKDEV implique le respect de la confidentialité des données internes. Les documents officiels, missions et journaux d’audit sont réservés aux utilisateurs autorisés.',
    ),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const internalMessages = pgTable('internal_messages', {
  id: serial('id').primaryKey(),
  senderUserId: integer('sender_user_id')
    .references(() => users.id, { onDelete: 'set null' }),
  senderMemberId: integer('sender_member_id')
    .references(() => members.id, { onDelete: 'set null' }),
  recipientMemberId: integer('recipient_member_id')
    .references(() => members.id, { onDelete: 'cascade' }),
  isAnnouncement: boolean('is_announcement').notNull().default(false),
  subject: text('subject').notNull(),
  body: text('body').notNull(),
  parentMessageId: integer('parent_message_id'),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const reports = pgTable('reports', {
  id: serial('id').primaryKey(),
  reference: text('reference').notNull().unique(),
  title: text('title').notNull(),
  reportType: text('report_type').notNull().default('activity'),
  periodLabel: text('period_label').notNull().default(''),
  summary: text('summary').notNull().default(''),
  content: text('content').notNull(),
  departmentId: integer('department_id').references(() => departments.id, {
    onDelete: 'set null',
  }),
  pekdevYearId: integer('pekdev_year_id').references(() => pekdevYears.id, {
    onDelete: 'set null',
  }),
  authorUserId: integer('author_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  authorMemberId: integer('author_member_id').references(() => members.id, {
    onDelete: 'set null',
  }),
  status: text('status').notNull().default('submitted'),
  adminFeedback: text('admin_feedback').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const financeTransactions = pgTable('finance_transactions', {
  id: serial('id').primaryKey(),
  reference: text('reference').notNull().unique(),
  entryType: text('entry_type').notNull().default('income'),
  category: text('category').notNull(),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  amount: integer('amount').notNull().default(0),
  currency: text('currency').notNull().default('BIF'),
  paymentMethod: text('payment_method').notNull().default('cash'),
  counterparty: text('counterparty').notNull().default(''),
  paymentStatus: text('payment_status').notNull().default('paid'),
  transactionDate: text('transaction_date').notNull(),
  pekdevYearId: integer('pekdev_year_id').references(() => pekdevYears.id, {
    onDelete: 'set null',
  }),
  departmentId: integer('department_id').references(() => departments.id, {
    onDelete: 'set null',
  }),
  projectId: integer('project_id').references(() => projects.id, {
    onDelete: 'set null',
  }),
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ================= PEKDEV FINANCE MANAGER (exact FBu accounting) =================

export const pfmSettings = pgTable('pfm_settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  lowBalanceThreshold: bigint('low_balance_threshold', { mode: 'number' }).notNull().default(25000),
  historicalTarget: bigint('historical_target', { mode: 'number' }).notNull().default(87500),
  defaultCalculationMode: text('default_calculation_mode').notNull().default('automatic'),
  lastBackupAt: timestamp('last_backup_at'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const pfmMembers = pgTable('pfm_members', {
  id: serial('id').primaryKey(),
  memberCode: text('member_code').notNull().unique(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  linkedMemberId: integer('linked_member_id').references(() => members.id, {
    onDelete: 'set null',
  }),
  fullName: text('full_name').notNull(),
  nickname: text('nickname').notNull().default(''),
  phone: text('phone').notNull().default(''),
  email: text('email').notNull().default(''),
  photoUrl: text('photo_url'),
  roleTitle: text('role_title').notNull().default('Membre'),
  financeRole: text('finance_role').notNull().default('member'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const pfmActivities = pgTable('pfm_activities', {
  id: serial('id').primaryKey(),
  reference: text('reference').notNull().unique(),
  activityDate: text('activity_date').notNull(),
  serviceName: text('service_name').notNull(),
  serviceCategory: text('service_category').notNull().default('Développement Web & Mobile'),
  description: text('description').notNull().default(''),
  clientName: text('client_name').notNull().default(''),
  totalRevenue: bigint('total_revenue', { mode: 'number' }).notNull().default(0),
  totalRemunerations: bigint('total_remunerations', { mode: 'number' }).notNull().default(0),
  totalCommissions: bigint('total_commissions', { mode: 'number' }).notNull().default(0),
  totalExpenses: bigint('total_expenses', { mode: 'number' }).notNull().default(0),
  cashboxAmount: bigint('cashbox_amount', { mode: 'number' }).notNull().default(0),
  contributorsCount: integer('contributors_count').notNull().default(1),
  memberContribution: bigint('member_contribution', { mode: 'number' }).notNull().default(0),
  pekdevContribution: bigint('pekdev_contribution', { mode: 'number' }).notNull().default(0),
  calculationMode: text('calculation_mode').notNull().default('automatic'),
  paymentStatus: text('payment_status').notNull().default('pending'),
  validationStatus: text('validation_status').notNull().default('pending'),
  deficitAuthorized: boolean('deficit_authorized').notNull().default(false),
  deficitAuthorizedBy: text('deficit_authorized_by').notNull().default(''),
  isPosted: boolean('is_posted').notNull().default(false),
  receiptRef: text('receipt_ref').notNull().default(''),
  receiptImageUrl: text('receipt_image_url'),
  observations: text('observations').notNull().default(''),
  validatedByUserId: integer('validated_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  validatedAt: timestamp('validated_at'),
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const pfmActivityParticipants = pgTable(
  'pfm_activity_participants',
  {
    id: serial('id').primaryKey(),
    activityId: integer('activity_id')
      .references(() => pfmActivities.id, { onDelete: 'cascade' })
      .notNull(),
    pfmMemberId: integer('pfm_member_id')
      .references(() => pfmMembers.id, { onDelete: 'restrict' })
      .notNull(),
    remuneration: bigint('remuneration', { mode: 'number' }).notNull().default(0),
    commission: bigint('commission', { mode: 'number' }).notNull().default(0),
    contribution: bigint('contribution', { mode: 'number' }).notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_pfm_activity_member').on(table.activityId, table.pfmMemberId),
  ],
);

export const pfmCashboxEntries = pgTable('pfm_cashbox_entries', {
  id: serial('id').primaryKey(),
  reference: text('reference').notNull().unique(),
  entryDate: text('entry_date').notNull(),
  direction: text('direction').notNull().default('in'),
  category: text('category').notNull().default('other_expense'),
  amount: bigint('amount', { mode: 'number' }).notNull().default(0),
  description: text('description').notNull().default(''),
  counterparty: text('counterparty').notNull().default(''),
  receiptRef: text('receipt_ref').notNull().default(''),
  receiptImageUrl: text('receipt_image_url'),
  activityId: integer('activity_id').references(() => pfmActivities.id, {
    onDelete: 'set null',
  }),
  status: text('status').notNull().default('active'),
  cancelledReason: text('cancelled_reason').notNull().default(''),
  cancelledByUserId: integer('cancelled_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const pfmAuditLogs = pgTable('pfm_audit_logs', {
  id: serial('id').primaryKey(),
  actorUserId: integer('actor_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  actorEmail: text('actor_email').notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull().default(''),
  details: text('details').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});


