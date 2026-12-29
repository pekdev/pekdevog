export type UserRole =
  | 'super_admin'
  | 'admin'
  | 'executive'
  | 'department_head'
  | 'member'
  | 'visitor';

export type MemberStatus =
  | 'founder'
  | 'partner'
  | 'director'
  | 'head'
  | 'active'
  | 'intern'
  | 'collaborator'
  | 'former'
  | 'alumni';

export interface PekdevYear {
  id: number;
  label: string;
  title: string;
  subtitle: string;
  startDate: string;
  endDate: string;
  theme: string;
  objectives: string;
  results: string;
  status: string;
  isActive: boolean;
}

export interface Department {
  id: number;
  name: string;
  slug: string;
  description: string;
  parentDepartmentId: number | null;
  headMemberId: number | null;
  sortOrder: number;
}

export interface Position {
  id: number;
  title: string;
  description: string;
  level: number;
}

export interface MemberSkill {
  id: number;
  memberId: number;
  skillName: string;
  proficiencyLevel: number;
}

export interface MemberAssignment {
  id: number;
  memberId: number;
  pekdevYearId: number;
  yearLabel?: string;
  departmentId: number;
  departmentName?: string;
  positionId: number;
  positionTitle?: string;
  startDate: string;
  endDate: string | null;
  status: string;
  isPublic: boolean;
}

export interface MemberRecord {
  id: number;
  memberCode: string;
  userId: number | null;
  firstName: string;
  lastName: string;
  displayName: string;
  profilePhoto: string | null;
  biography: string;
  missions: string;
  certifications: string;
  professionalEmail?: string | null;
  professionalPhone?: string | null;
  linkedinUrl?: string | null;
  githubUrl?: string | null;
  portfolioUrl?: string | null;
  joinedAt: string;
  status: string;
  isPublic: boolean;
  showEmailPublic: boolean;
  showPhonePublic: boolean;
  skills: MemberSkill[];
  assignments: MemberAssignment[];
}

export interface ProjectRecord {
  id: number;
  title: string;
  slug: string;
  category: string;
  description: string;
  impactMetric: string;
  pekdevYearId: number | null;
  departmentId: number | null;
  status: string;
  isPublic: boolean;
  imageKey: string;
}

export interface TaskRecord {
  id: number;
  title: string;
  description: string;
  memberId: number;
  memberName?: string;
  projectId: number | null;
  projectTitle?: string | null;
  status: string;
  priority: string;
  dueDate: string | null;
  progressPct: number;
}

export interface DocumentRecord {
  id: number;
  memberId: number;
  documentType: string;
  title: string;
  fileUrl: string | null;
  contentSummary: string;
  visibility: string;
  createdAt: string;
}

export interface ApplicationRecord {
  id: number;
  fullName: string;
  email: string;
  phone: string;
  opportunityType: string;
  departmentId: number | null;
  skills: string;
  experienceLevel: string;
  portfolioUrl: string | null;
  cvSummary: string;
  motivation: string;
  status: string;
  adminNotes: string;
  createdAt: string;
}

export interface QuoteRecord {
  id: number;
  fullName: string;
  organization: string;
  email: string;
  phone: string;
  serviceCategory: string;
  budgetRange: string;
  timeline: string;
  description: string;
  status: string;
  createdAt: string;
}

export interface EmailLogRecord {
  id: number;
  recipientEmail: string;
  recipientName: string;
  subject: string;
  emailType: string;
  bodyPreview: string;
  deliveryStatus: string;
  errorMessage: string | null;
  createdAt: string;
}

export interface AuditLogRecord {
  id: number;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt: string;
}

export interface NotificationRecord {
  id: number;
  memberId: number | null;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface PublicStats {
  totalMembers: number;
  activeMembers: number;
  departmentsCount: number;
  yearsCount: number;
  projectsCount: number;
  completedProjects: number;
  membersByYear: Array<{ year: string; count: number }>;
  membersByDepartment: Array<{ department: string; count: number }>;
}

export interface SiteSettings {
  companyName: string;
  signature: string;
  slogan: string;
  location: string;
  whatsappNumber: string;
  contactEmail: string;
  contactPhone: string;
  heroKicker: string;
  heroTitle: string;
  heroTitleAccent: string;
  heroDescription: string;
  heroBannerSubtitle: string;
  aboutIntro: string;
  aboutMission: string;
  aboutVision: string;
  aboutValues: string;
  teamIntro: string;
  ctaTitle: string;
  ctaDescription: string;
  privacyText: string;
  termsText: string;
}

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  companyName: 'PEKDEV',
  signature: 'Digital Solutions & Innovation',
  slogan: 'Votre vision, notre expertise.',
  location: 'Bujumbura, Burundi',
  whatsappNumber: '25761000000',
  contactEmail: '',
  contactPhone: '',
  heroKicker: 'PEKDEV · Bujumbura, Burundi',
  heroTitle: 'Créer. Innover.',
  heroTitleAccent: 'Transformer.',
  heroDescription:
    'PEKDEV accompagne les particuliers, entreprises, écoles et organisations dans leur transformation numérique à travers des solutions technologiques, créatives et innovantes.',
  heroBannerSubtitle: 'Ingénierie web · Réseaux · Design · Academy',
  aboutIntro:
    'Fondée au Burundi, PEKDEV est une entreprise technologique structurée autour de la création de solutions numériques durables : ingénierie web et mobile, design graphique, imprimerie, administration réseaux, production média et formation pratique via PEKDEV Academy.',
  aboutMission:
    'Accompagner les particuliers, entreprises, écoles et institutions avec des outils fiables, accessibles et adaptés au contexte local.',
  aboutVision:
    'Contribuer à l’émergence d’un écosystème numérique burundais innovant, compétitif et formateur pour les jeunes talents.',
  aboutValues:
    'Rigueur professionnelle, transparence sur les résultats, créativité, esprit d’équipe et impact social mesurable.',
  teamIntro:
    'Depuis sa création, PEKDEV se développe grâce à des personnes engagées qui partagent une ambition commune : utiliser la technologie, la créativité et l’innovation pour répondre aux besoins réels de la société.',
  ctaTitle: 'Un projet numérique, graphique ou de formation ?',
  ctaDescription:
    'Décrivez vos objectifs et recevez un accompagnement structuré de nos départements techniques et créatifs.',
  privacyText:
    'Les données personnelles des membres de PEKDEV sont privées par défaut. Seules les informations explicitement validées par la direction avec le consentement du membre concerné apparaissent publiquement sur le portail.',
  termsText:
    'L’utilisation du portail PEKDEV implique le respect de la confidentialité des données internes. Les documents officiels, missions et journaux d’audit sont réservés aux utilisateurs autorisés.',
};

export interface PublicOverviewResponse {
  activeYear: PekdevYear | null;
  years: PekdevYear[];
  departments: Department[];
  positions: Position[];
  members: MemberRecord[];
  projects: ProjectRecord[];
  stats: PublicStats;
  siteSettings?: SiteSettings;
  aiAvailable: boolean;
}

export interface AuthMeResponse {
  user: {
    id: number;
    email: string;
    displayName: string | null;
    photoUrl: string | null;
    role: UserRole;
    isActive: boolean;
  };
  member: MemberRecord | null;
  unreadNotifications: number;
}

export type AppView =
  | 'home'
  | 'about'
  | 'team'
  | 'orgchart'
  | 'services'
  | 'portfolio'
  | 'academy'
  | 'shop'
  | 'blog'
  | 'careers'
  | 'quote'
  | 'member-dashboard'
  | 'admin-dashboard'
  | 'pekdev-finance'
  | 'privacy'
  | 'terms';

export const STATUS_LABELS: Record<string, string> = {
  founder: 'Fondateur',
  partner: 'Associé',
  director: 'Directeur',
  head: 'Responsable',
  active: 'Membre actif',
  intern: 'Stagiaire',
  collaborator: 'Collaborateur',
  former: 'Ancien membre',
  alumni: 'Alumni PEKDEV',
};

export const ROLE_LABELS: Record<string, string> = {
  super_admin: 'Super administrateur',
  admin: 'Administrateur',
  executive: 'Direction générale',
  department_head: 'Responsable de département',
  member: 'Membre',
  visitor: 'Visiteur',
};

export const IMAGE_MAP: Record<string, string> = {
  hero: '/src/assets/images/pekdev_hero_team_1798445493858.jpg',
  founder: '/src/assets/images/pekdev_founder_portrait_1798445493742.jpg',
  services: '/src/assets/images/pekdev_services_studio_1798445495074.jpg',
  academy: '/src/assets/images/pekdev_academy_training_1798445494459.jpg',
  network: '/src/assets/images/pekdev_network_infra_1798445494168.jpg',
  media: '/src/assets/images/pekdev_media_design_1798445495443.jpg',
  brandArt: '/assets/aistudio/pekdev_logo_6d1b44f1.png',
  logo: '/assets/aistudio/pekdev_logo_trans_2a9c45c6.png',
};

export interface InternalMessageRecord {
  id: number;
  senderUserId: number | null;
  senderMemberId: number | null;
  senderName: string;
  senderEmail: string;
  recipientMemberId: number | null;
  recipientName: string;
  isAnnouncement: boolean;
  subject: string;
  body: string;
  parentMessageId: number | null;
  isRead: boolean;
  createdAt: string;
}

export interface ReportRecord {
  id: number;
  reference: string;
  title: string;
  reportType: 'activity' | 'financial' | 'department' | 'project' | 'annual' | 'incident' | string;
  periodLabel: string;
  summary: string;
  content: string;
  departmentId: number | null;
  departmentName?: string | null;
  pekdevYearId: number | null;
  yearLabel?: string | null;
  authorUserId: number | null;
  authorMemberId: number | null;
  authorName: string;
  status: 'draft' | 'submitted' | 'reviewed' | 'approved' | 'needs_revision' | string;
  adminFeedback: string;
  createdAt: string;
  updatedAt: string;
}

export interface FinanceTransactionRecord {
  id: number;
  reference: string;
  entryType: 'income' | 'expense' | string;
  category: string;
  title: string;
  description: string;
  amount: number;
  currency: 'BIF' | 'USD' | 'EUR' | string;
  paymentMethod: 'cash' | 'bank_transfer' | 'mobile_money' | 'card' | 'other' | string;
  counterparty: string;
  paymentStatus: 'paid' | 'pending' | 'cancelled' | string;
  transactionDate: string;
  pekdevYearId: number | null;
  yearLabel?: string | null;
  departmentId: number | null;
  departmentName?: string | null;
  projectId: number | null;
  projectTitle?: string | null;
  createdAt: string;
  updatedAt: string;
}

export const REPORT_TYPE_LABELS: Record<string, string> = {
  activity: 'Rapport d’activité',
  financial: 'Rapport financier',
  department: 'Rapport de département',
  project: 'Rapport de projet',
  annual: 'Rapport annuel',
  incident: 'Note / Incident',
};

export const REPORT_STATUS_LABELS: Record<string, string> = {
  draft: 'Brouillon',
  submitted: 'Soumis',
  reviewed: 'Examiné',
  approved: 'Approuvé',
  needs_revision: 'À réviser',
};

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: 'Espèces',
  bank_transfer: 'Virement bancaire',
  mobile_money: 'Mobile Money (Lumicash / Ecocash)',
  card: 'Carte bancaire',
  other: 'Autre',
};

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  paid: 'Payé',
  pending: 'En attente',
  cancelled: 'Annulé',
};

export const FINANCE_CATEGORIES: Record<'income' | 'expense', string[]> = {
  income: [
    'Développement Web & Mobile',
    'Design & Imprimerie',
    'Réseaux & Maintenance',
    'PEKDEV Academy / Formation',
    'Média & Studio',
    'Cotisation / Apport',
    'Subvention / Partenariat',
    'Autre recette',
  ],
  expense: [
    'Indemnités & Équipe',
    'Matériel & Équipement',
    'Hébergement & Logiciels',
    'Loyer & Charges',
    'Internet & Télécom',
    'Transport & Logistique',
    'Marketing & Communication',
    'Impôts & Frais administratifs',
    'Autre dépense',
  ],
};

