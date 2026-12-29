import dotenv from 'dotenv';
dotenv.config();

import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { and, desc, eq, or } from 'drizzle-orm';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { db } from './src/db/index.ts';
import {
  applications,
  auditLogs,
  departments,
  emailLogs,
  financeTransactions,
  internalMessages,
  memberAssignments,
  memberDocuments,
  members,
  memberSkills,
  notifications,
  pekdevYears,
  pfmActivities,
  pfmActivityParticipants,
  pfmAuditLogs,
  pfmCashboxEntries,
  pfmMembers,
  pfmSettings,
  positions,
  projects,
  quoteRequests,
  reports,
  siteSettings,
  tasks,
  users,
} from './src/db/schema.ts';
import { ensureSeedData } from './src/db/seed.ts';
import { requireAuth, requireRoles, type AuthRequest } from './src/middleware/auth.ts';
import { computeContributionSplit } from './src/lib/pfmMath.ts';
import {
  isSmtpConfigured,
  renderPekdevEmailHtml,
  sendPekdevEmail,
  sendRawViaGmail,
} from './src/lib/mailer.ts';
import {
  askPekdevAssistant,
  streamPekdevAssistant,
  type PublicContextForAI,
} from './src/lib/gemini.ts';

function readGmailToken(req: Request): string | null {
  const value = req.headers['x-gmail-access-token'];
  if (typeof value === 'string' && value.trim().length > 10) {
    return value.trim();
  }
  return null;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '4mb' }));

const ADMIN_ROLES = ['super_admin', 'admin', 'executive', 'department_head'];
const FINANCE_ROLES = ['super_admin', 'admin', 'executive'];
const DG_ROLES = ['super_admin', 'admin'];

function makeDocRef(prefix: string): string {
  const year = new Date().getFullYear();
  const tail = `${Date.now().toString(36).slice(-4)}${Math.random().toString(36).slice(2, 4)}`.toUpperCase();
  return `${prefix}-${year}-${tail}`;
}

function sanitizeUrl(url?: string | null): string | null {
  if (!url || !url.trim()) return null;
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/')) {
    return trimmed;
  }
  return null;
}

function sanitizeImageUrl(url?: string | null): string | null {
  if (!url || !url.trim()) return null;
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed) || /^\/assets\/[a-zA-Z0-9._/-]+$/.test(trimmed)) {
    return trimmed;
  }
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed) && trimmed.length <= 1_800_000) {
    return trimmed;
  }
  return null;
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

async function logAudit(
  req: AuthRequest,
  action: string,
  entityType: string,
  entityId: string | number,
  details: string,
) {
  try {
    await db.insert(auditLogs).values({
      actorUserId: req.dbUser?.id ?? null,
      actorEmail: req.dbUser?.email ?? 'system',
      action,
      entityType,
      entityId: String(entityId),
      details,
    });
  } catch (err) {
    console.error('Audit log error:', err);
  }
}

async function buildEnrichedMembers(onlyPublic: boolean) {
  const [allMembers, allSkills, allAssignments, allYears, allDepts, allPos] =
    await Promise.all([
      db.select().from(members).orderBy(members.memberCode),
      db.select().from(memberSkills),
      db.select().from(memberAssignments),
      db.select().from(pekdevYears).orderBy(desc(pekdevYears.label)),
      db.select().from(departments).orderBy(departments.sortOrder),
      db.select().from(positions).orderBy(positions.level),
    ]);

  const yearMap = new Map(allYears.map((y) => [y.id, y]));
  const deptMap = new Map(allDepts.map((d) => [d.id, d]));
  const posMap = new Map(allPos.map((p) => [p.id, p]));

  const filtered = onlyPublic ? allMembers.filter((m) => m.isPublic) : allMembers;

  return filtered.map((m) => {
    const skills = allSkills.filter((s) => s.memberId === m.id);
    const assignments = allAssignments
      .filter((a) => a.memberId === m.id && (!onlyPublic || a.isPublic))
      .map((a) => ({
        ...a,
        yearLabel: yearMap.get(a.pekdevYearId)?.label ?? '',
        departmentName: deptMap.get(a.departmentId)?.name ?? '',
        positionTitle: posMap.get(a.positionId)?.title ?? '',
      }));

    if (onlyPublic) {
      return {
        ...m,
        memberCode: 'PUBLIC',
        userId: null as number | null,
        professionalEmail: m.showEmailPublic ? m.professionalEmail : null,
        professionalPhone: m.showPhonePublic ? m.professionalPhone : null,
        consentAt: null as Date | null,
        skills,
        assignments,
      };
    }

    return {
      ...m,
      skills,
      assignments,
    };
  });
}

async function computePublicStats(
  yearsList: Array<typeof pekdevYears.$inferSelect>,
  deptsList: Array<typeof departments.$inferSelect>,
  projectsList: Array<typeof projects.$inferSelect>,
  onlyPublic = false,
) {
  const [allMembers, allAssignments] = await Promise.all([
    db.select().from(members),
    db.select().from(memberAssignments),
  ]);

  const scopedMembers = onlyPublic ? allMembers.filter((m) => m.isPublic) : allMembers;
  const allowedMemberIds = new Set(scopedMembers.map((m) => m.id));
  const scopedAssignments = onlyPublic
    ? allAssignments.filter((a) => a.isPublic && allowedMemberIds.has(a.memberId))
    : allAssignments;

  const activeYear = yearsList.find((y) => y.isActive) ?? yearsList[0] ?? null;
  const activeStatuses = new Set(['founder', 'partner', 'director', 'head', 'active', 'intern', 'collaborator']);

  const membersByYear = yearsList.map((y) => {
    const memberIds = new Set(
      scopedAssignments.filter((a) => a.pekdevYearId === y.id).map((a) => a.memberId),
    );
    return { year: y.label, count: memberIds.size };
  });

  const membersByDepartment = deptsList
    .map((d) => {
      const memberIds = new Set(
        scopedAssignments
          .filter(
            (a) =>
              a.departmentId === d.id &&
              (!activeYear || a.pekdevYearId === activeYear.id),
          )
          .map((a) => a.memberId),
      );
      return { department: d.name, count: memberIds.size };
    })
    .filter((entry) => entry.count > 0);

  return {
    totalMembers: scopedMembers.length,
    activeMembers: scopedMembers.filter((m) => activeStatuses.has(m.status)).length,
    departmentsCount: deptsList.length,
    yearsCount: yearsList.length,
    projectsCount: projectsList.length,
    completedProjects: projectsList.filter((p) => p.status === 'completed').length,
    membersByYear,
    membersByDepartment,
  };
}

async function getOrCreateSiteSettings() {
  const existing = await db
    .select()
    .from(siteSettings)
    .where(eq(siteSettings.key, 'default'))
    .limit(1);
  if (existing.length > 0) return existing[0];
  const [inserted] = await db
    .insert(siteSettings)
    .values({ key: 'default' })
    .onConflictDoNothing()
    .returning();
  if (inserted) return inserted;
  const [refetched] = await db
    .select()
    .from(siteSettings)
    .where(eq(siteSettings.key, 'default'))
    .limit(1);
  return refetched;
}

// ======================= PUBLIC ROUTES =======================

app.get('/api/public/overview', async (_req: Request, res: Response) => {
  try {
    await ensureSeedData();
    const [yearsList, deptsList, posList, enrichedMembers, publicProjects, settings] =
      await Promise.all([
        db.select().from(pekdevYears).orderBy(desc(pekdevYears.label)),
        db.select().from(departments).orderBy(departments.sortOrder),
        db.select().from(positions).orderBy(positions.level),
        buildEnrichedMembers(true),
        db.select().from(projects).where(eq(projects.isPublic, true)).orderBy(desc(projects.id)),
        getOrCreateSiteSettings(),
      ]);

    const activeYear = yearsList.find((y) => y.isActive) ?? yearsList[0] ?? null;
    const stats = await computePublicStats(yearsList, deptsList, publicProjects, true);

    res.json({
      accessScope: 'public',
      activeYear,
      years: yearsList,
      departments: deptsList,
      positions: posList,
      members: enrichedMembers,
      projects: publicProjects,
      stats,
      siteSettings: settings,
      aiAvailable: Boolean(process.env['GEMINI_API_KEY']),
    });
  } catch (error) {
    console.error('Public overview error:', error);
    res.status(500).json({ error: 'Impossible de charger les données publiques.' });
  }
});

const applicationSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(150),
  phone: z.string().trim().min(6).max(40),
  opportunityType: z.enum([
    'recruitment',
    'internship',
    'collaboration',
    'partnership',
    'volunteer',
    'training',
  ]),
  departmentId: z.number().int().positive().nullable().optional(),
  skills: z.string().trim().min(2).max(500),
  experienceLevel: z.string().trim().min(2).max(80),
  portfolioUrl: z.string().trim().max(300).optional().nullable(),
  cvSummary: z.string().trim().max(2000).optional().default(''),
  motivation: z.string().trim().min(10).max(3000),
});

app.post('/api/public/applications', async (req: Request, res: Response) => {
  try {
    await ensureSeedData();
    const parsed = applicationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Veuillez vérifier les champs du formulaire de candidature.' });
      return;
    }
    const data = parsed.data;
    const [created] = await db
      .insert(applications)
      .values({
        fullName: data.fullName,
        email: data.email.toLowerCase(),
        phone: data.phone,
        opportunityType: data.opportunityType,
        departmentId: data.departmentId ?? null,
        skills: data.skills,
        experienceLevel: data.experienceLevel,
        portfolioUrl: sanitizeUrl(data.portfolioUrl),
        cvSummary: data.cvSummary,
        motivation: data.motivation,
        status: 'pending',
      })
      .returning();

    await sendPekdevEmail({
      to: created.email,
      recipientName: created.fullName,
      subject: 'PEKDEV — Réception de votre candidature',
      emailType: 'application_status',
      heading: 'Candidature bien reçue',
      paragraphs: [
        "Nous confirmons la réception de votre candidature pour rejoindre l'équipe ou collaborer avec PEKDEV.",
        "Notre direction examine chaque profil avec attention et vous recontactera prochainement.",
      ],
      highlightRows: [
        { label: 'Type', value: created.opportunityType },
        { label: 'Référence', value: `CAND-${created.id}` },
        { label: 'Statut', value: 'En attente d’examen' },
      ],
    });

    res.status(201).json({ application: created });
  } catch (error) {
    console.error('Application submission error:', error);
    res.status(500).json({ error: "Erreur lors de l'envoi de la candidature." });
  }
});

const quoteSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  organization: z.string().trim().max(150).optional().default(''),
  email: z.string().trim().email().max(150),
  phone: z.string().trim().min(6).max(40),
  serviceCategory: z.string().trim().min(2).max(120),
  budgetRange: z.string().trim().max(100).optional().default('À définir'),
  timeline: z.string().trim().max(100).optional().default('Standard'),
  description: z.string().trim().min(10).max(3000),
});

app.post('/api/public/quotes', async (req: Request, res: Response) => {
  try {
    await ensureSeedData();
    const parsed = quoteSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Veuillez compléter tous les champs requis du devis.' });
      return;
    }
    const d = parsed.data;
    const [created] = await db
      .insert(quoteRequests)
      .values({
        fullName: d.fullName,
        organization: d.organization,
        email: d.email.toLowerCase(),
        phone: d.phone,
        serviceCategory: d.serviceCategory,
        budgetRange: d.budgetRange,
        timeline: d.timeline,
        description: d.description,
      })
      .returning();

    await sendPekdevEmail({
      to: created.email,
      recipientName: created.fullName,
      subject: `PEKDEV — Demande de devis #${created.id}`,
      emailType: 'quote_ack',
      heading: 'Demande de devis enregistrée',
      paragraphs: [
        'Merci de faire confiance à PEKDEV. Votre demande a bien été transmise à notre pôle commercial et technique.',
        'Un conseiller vous répondra avec une proposition structurée adaptée à votre besoin.',
      ],
      highlightRows: [
        { label: 'Service', value: created.serviceCategory },
        { label: 'Budget indicatif', value: created.budgetRange },
        { label: 'Délai souhaité', value: created.timeline },
      ],
    });

    res.status(201).json({ quote: created });
  } catch (error) {
    console.error('Quote submission error:', error);
    res.status(500).json({ error: "Erreur lors de l'enregistrement de la demande de devis." });
  }
});

const assistantSchema = z.object({
  question: z.string().trim().min(2).max(1000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string().max(1000),
      }),
    )
    .max(8)
    .optional(),
});

let aiContextCache: { expiresAt: number; data: PublicContextForAI } | null = null;

async function getPublicAiContext(): Promise<PublicContextForAI> {
  if (aiContextCache && Date.now() < aiContextCache.expiresAt) {
    return aiContextCache.data;
  }
  await ensureSeedData();
  const [yearsList, deptsList, pubMembers, pubProjects] = await Promise.all([
    db.select().from(pekdevYears).orderBy(desc(pekdevYears.label)),
    db.select().from(departments).orderBy(departments.sortOrder),
    buildEnrichedMembers(true),
    db.select().from(projects).where(eq(projects.isPublic, true)),
  ]);
  const activeYear = yearsList.find((y) => y.isActive)?.label ?? yearsList[0]?.label ?? '2026-2027';
  const data: PublicContextForAI = {
    activeYear,
    years: yearsList.map((y) => ({ label: y.label, theme: y.theme, status: y.status })),
    departments: deptsList.map((d) => ({ name: d.name, description: d.description })),
    publicMembers: pubMembers.map((m) => ({
      displayName: m.displayName,
      position: m.assignments[0]?.positionTitle || m.status,
      department: m.assignments[0]?.departmentName || 'Direction générale',
      years: m.assignments.map((a) => a.yearLabel || '').filter(Boolean),
      skills: m.skills.map((s) => s.skillName),
    })),
    projects: pubProjects.map((p) => ({
      title: p.title,
      category: p.category,
      impactMetric: p.impactMetric,
    })),
  };
  aiContextCache = { data, expiresAt: Date.now() + 60_000 };
  return data;
}

app.post('/api/assistant/chat', async (req: Request, res: Response) => {
  try {
    const parsed = assistantSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Question invalide.' });
      return;
    }

    const ctx = await getPublicAiContext();
    const result = await askPekdevAssistant(
      parsed.data.question,
      ctx,
      parsed.data.history ?? [],
    );

    res.json(result);
  } catch (error) {
    console.error('PEKDEV assistant error:', error);
    res.status(500).json({
      error: "L'assistant PEKDEV rencontre un souci temporaire. Réessayez ou contactez-nous via WhatsApp.",
    });
  }
});

app.post('/api/assistant/stream', async (req: Request, res: Response) => {
  const parsed = assistantSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Question invalide.' });
    return;
  }

  const abortController = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  });

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  const sendEvent = (payload: Record<string, unknown>) => {
    if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    }
  };

  try {
    const ctx = await getPublicAiContext();
    const { mode } = await streamPekdevAssistant(
      parsed.data.question,
      ctx,
      parsed.data.history ?? [],
      (chunk) => sendEvent({ type: 'delta', text: chunk }),
      abortController.signal,
    );
    sendEvent({ type: 'done', mode });
  } catch (error) {
    console.error('PEKDEV assistant stream error:', error);
    sendEvent({
      type: 'error',
      error: "L'assistant PEKDEV rencontre un souci temporaire. Réessayez ou contactez-nous via WhatsApp.",
    });
  } finally {
    if (!res.writableEnded) {
      res.end();
    }
  }
});

// ======================= AUTH & MEMBER ROUTES =======================

app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await ensureSeedData();
    const currentUser = req.dbUser!;
    const allEnriched = await buildEnrichedMembers(false);
    let linkedMember =
      allEnriched.find((m) => m.userId === currentUser.id) ??
      allEnriched.find(
        (m) =>
          m.professionalEmail &&
          m.professionalEmail.toLowerCase() === currentUser.email.toLowerCase(),
      ) ??
      null;

    // Auto-link member record when email matches verified Google account
    if (linkedMember && linkedMember.userId !== currentUser.id) {
      await db
        .update(members)
        .set({ userId: currentUser.id, updatedAt: new Date() })
        .where(eq(members.id, linkedMember.id));
      linkedMember = { ...linkedMember, userId: currentUser.id };
    }

    const unreadList = linkedMember
      ? await db
          .select()
          .from(notifications)
          .where(
            and(
              eq(notifications.memberId, linkedMember.id),
              eq(notifications.isRead, false),
            ),
          )
      : [];

    res.json({
      user: {
        id: currentUser.id,
        email: currentUser.email,
        displayName: currentUser.displayName,
        photoUrl: currentUser.photoUrl,
        role: currentUser.role,
        isActive: currentUser.isActive,
      },
      member: linkedMember,
      unreadNotifications: unreadList.length,
    });
  } catch (error) {
    console.error('/api/auth/me error:', error);
    res.status(500).json({ error: 'Erreur lors du chargement du profil.' });
  }
});

app.get('/api/member/dashboard', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await ensureSeedData();
    const currentUser = req.dbUser!;
    const allEnriched = await buildEnrichedMembers(false);
    const member =
      allEnriched.find((m) => m.userId === currentUser.id) ??
      allEnriched.find(
        (m) =>
          m.professionalEmail &&
          m.professionalEmail.toLowerCase() === currentUser.email.toLowerCase(),
      ) ??
      null;

    const [allProjects, allYears] = await Promise.all([
      db.select().from(projects).orderBy(desc(projects.id)),
      db.select().from(pekdevYears).orderBy(desc(pekdevYears.label)),
    ]);

    if (!member) {
      res.json({
        member: null,
        tasks: [],
        projects: allProjects.filter((p) => p.isPublic),
        documents: [],
        notifications: [],
        directory: allEnriched.filter((m) => m.isPublic),
        years: allYears,
      });
      return;
    }

    const [memberTasks, docs, notifs] = await Promise.all([
      db.select().from(tasks).where(eq(tasks.memberId, member.id)).orderBy(desc(tasks.id)),
      db.select().from(memberDocuments).where(eq(memberDocuments.memberId, member.id)).orderBy(desc(memberDocuments.id)),
      db.select().from(notifications).where(eq(notifications.memberId, member.id)).orderBy(desc(notifications.id)),
    ]);

    const projectMap = new Map(allProjects.map((p) => [p.id, p]));

    res.json({
      member,
      tasks: memberTasks.map((t) => ({
        ...t,
        projectTitle: t.projectId ? projectMap.get(t.projectId)?.title ?? null : null,
      })),
      projects: allProjects.filter((p) => p.isPublic),
      documents: docs,
      notifications: notifs,
      directory: allEnriched.filter((m) => m.isPublic),
      years: allYears,
    });
  } catch (error) {
    console.error('Member dashboard error:', error);
    res.status(500).json({ error: 'Erreur lors du chargement de votre espace membre.' });
  }
});

const memberSelfUpdateSchema = z.object({
  biography: z.string().trim().max(2000).optional(),
  professionalPhone: z.string().trim().max(40).optional().nullable(),
  linkedinUrl: z.string().trim().max(300).optional().nullable(),
  githubUrl: z.string().trim().max(300).optional().nullable(),
  portfolioUrl: z.string().trim().max(300).optional().nullable(),
  showEmailPublic: z.boolean().optional(),
  showPhonePublic: z.boolean().optional(),
});

app.patch('/api/member/profile', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = memberSelfUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Données de profil invalides.' });
      return;
    }
    const currentUser = req.dbUser!;
    const found = await db
      .select()
      .from(members)
      .where(eq(members.userId, currentUser.id))
      .limit(1);

    if (found.length === 0) {
      res.status(404).json({ error: 'Aucun profil membre associé à ce compte.' });
      return;
    }

    const d = parsed.data;
    const [updated] = await db
      .update(members)
      .set({
        ...(d.biography !== undefined ? { biography: d.biography } : {}),
        ...(d.professionalPhone !== undefined ? { professionalPhone: d.professionalPhone } : {}),
        ...(d.linkedinUrl !== undefined ? { linkedinUrl: sanitizeUrl(d.linkedinUrl) } : {}),
        ...(d.githubUrl !== undefined ? { githubUrl: sanitizeUrl(d.githubUrl) } : {}),
        ...(d.portfolioUrl !== undefined ? { portfolioUrl: sanitizeUrl(d.portfolioUrl) } : {}),
        ...(d.showEmailPublic !== undefined ? { showEmailPublic: d.showEmailPublic } : {}),
        ...(d.showPhonePublic !== undefined ? { showPhonePublic: d.showPhonePublic } : {}),
        updatedAt: new Date(),
      })
      .where(eq(members.id, found[0].id))
      .returning();

    await logAudit(req, 'MEMBER_SELF_UPDATE', 'member', updated.id, 'Mise à jour des champs autorisés du profil.');
    res.json({ member: updated });
  } catch (error) {
    console.error('Member profile update error:', error);
    res.status(500).json({ error: 'Impossible de mettre à jour le profil.' });
  }
});

const memberTaskPatchSchema = z.object({
  status: z.enum(['todo', 'in_progress', 'review', 'done']).optional(),
  progressPct: z.number().int().min(0).max(100).optional(),
});

app.patch('/api/member/tasks/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const taskId = Number(req.params.id);
    if (!Number.isInteger(taskId) || taskId <= 0) {
      res.status(400).json({ error: 'ID de tâche invalide.' });
      return;
    }
    const parsed = memberTaskPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Mise à jour invalide.' });
      return;
    }

    const memberRows = await db
      .select()
      .from(members)
      .where(eq(members.userId, req.dbUser!.id))
      .limit(1);
    const ownMemberId = memberRows[0]?.id;

    const existing = await db.select().from(tasks).where(eq(tasks.id, taskId)).limit(1);
    if (existing.length === 0) {
      res.status(404).json({ error: 'Tâche introuvable.' });
      return;
    }

    const isAdmin = ADMIN_ROLES.includes(req.dbUser!.role);
    if (!isAdmin && existing[0].memberId !== ownMemberId) {
      res.status(403).json({ error: 'Vous ne pouvez modifier que vos propres tâches.' });
      return;
    }

    const [updated] = await db
      .update(tasks)
      .set({
        ...(parsed.data.status ? { status: parsed.data.status } : {}),
        ...(parsed.data.progressPct !== undefined ? { progressPct: parsed.data.progressPct } : {}),
        updatedAt: new Date(),
      })
      .where(eq(tasks.id, taskId))
      .returning();

    res.json({ task: updated });
  } catch (error) {
    console.error('Task update error:', error);
    res.status(500).json({ error: 'Erreur lors de la mise à jour de la tâche.' });
  }
});

app.post('/api/member/request-attestation', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const memberRows = await db
      .select()
      .from(members)
      .where(eq(members.userId, req.dbUser!.id))
      .limit(1);
    if (memberRows.length === 0) {
      res.status(404).json({ error: 'Aucun profil membre lié.' });
      return;
    }
    const member = memberRows[0];
    await db.insert(notifications).values({
      memberId: member.id,
      title: 'Demande d’attestation envoyée',
      message: 'Votre demande officielle d’attestation de participation a été transmise à la direction.',
      isRead: false,
    });
    await sendPekdevEmail({
      to: req.dbUser!.email,
      recipientName: member.displayName,
      subject: 'PEKDEV — Demande d’attestation enregistrée',
      emailType: 'attestation',
      heading: 'Demande d’attestation de participation',
      paragraphs: [
        'Votre demande a bien été transmise à l’administration de PEKDEV.',
        'Dès validation, le document sera ajouté à votre espace membre.',
      ],
      gmailAccessToken: readGmailToken(req),
    });
    await logAudit(req, 'REQUEST_ATTESTATION', 'member', member.id, `Demande d'attestation pour ${member.displayName}`);
    res.status(201).json({ ok: true });
  } catch (error) {
    console.error('Attestation request error:', error);
    res.status(500).json({ error: 'Erreur lors de la demande.' });
  }
});

app.patch('/api/member/notifications/read', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const memberRows = await db
      .select()
      .from(members)
      .where(eq(members.userId, req.dbUser!.id))
      .limit(1);
    if (memberRows.length === 0) {
      res.json({ ok: true });
      return;
    }
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.memberId, memberRows[0].id), eq(notifications.isRead, false)));
    res.json({ ok: true });
  } catch (error) {
    console.error('Mark notifications read error:', error);
    res.status(500).json({ error: 'Impossible de mettre à jour les notifications.' });
  }
});

// ======================= ADMIN ROUTES =======================

app.get('/api/admin/overview', requireAuth, requireRoles(ADMIN_ROLES), async (_req: AuthRequest, res: Response) => {
  try {
    await ensureSeedData();
    const [
      yearsList,
      deptsList,
      posList,
      allMembers,
      allProjects,
      allTasks,
      allApps,
      allQuotes,
      allEmails,
      allAudits,
      allUsers,
      allDocs,
      settings,
    ] = await Promise.all([
      db.select().from(pekdevYears).orderBy(desc(pekdevYears.label)),
      db.select().from(departments).orderBy(departments.sortOrder),
      db.select().from(positions).orderBy(positions.level),
      buildEnrichedMembers(false),
      db.select().from(projects).orderBy(desc(projects.id)),
      db.select().from(tasks).orderBy(desc(tasks.id)),
      db.select().from(applications).orderBy(desc(applications.id)),
      db.select().from(quoteRequests).orderBy(desc(quoteRequests.id)),
      db.select().from(emailLogs).orderBy(desc(emailLogs.id)).limit(100),
      db.select().from(auditLogs).orderBy(desc(auditLogs.id)).limit(100),
      db.select({
        id: users.id,
        email: users.email,
        displayName: users.displayName,
        role: users.role,
        isActive: users.isActive,
        createdAt: users.createdAt,
      }).from(users),
      db.select().from(memberDocuments).orderBy(desc(memberDocuments.id)),
      getOrCreateSiteSettings(),
    ]);

    const stats = await computePublicStats(yearsList, deptsList, allProjects);
    const memberMap = new Map(allMembers.map((m) => [m.id, m]));
    const projectMap = new Map(allProjects.map((p) => [p.id, p]));

    res.json({
      years: yearsList,
      departments: deptsList,
      positions: posList,
      members: allMembers,
      projects: allProjects,
      tasks: allTasks.map((t) => ({
        ...t,
        memberName: memberMap.get(t.memberId)?.displayName ?? 'Membre',
        projectTitle: t.projectId ? projectMap.get(t.projectId)?.title ?? null : null,
      })),
      applications: allApps,
      quotes: allQuotes,
      emailLogs: allEmails,
      auditLogs: allAudits,
      users: allUsers,
      documents: allDocs,
      siteSettings: settings,
      stats,
      smtpConfigured: isSmtpConfigured(),
      aiAvailable: Boolean(process.env['GEMINI_API_KEY']),
    });
  } catch (error) {
    console.error('Admin overview error:', error);
    res.status(500).json({ error: 'Erreur lors du chargement du tableau de bord administrateur.' });
  }
});

const siteSettingsSchema = z.object({
  companyName: z.string().trim().min(1).max(80).optional(),
  signature: z.string().trim().max(120).optional(),
  slogan: z.string().trim().max(160).optional(),
  location: z.string().trim().max(120).optional(),
  whatsappNumber: z.string().trim().max(30).optional(),
  contactEmail: z.string().trim().max(120).optional(),
  contactPhone: z.string().trim().max(40).optional(),
  heroKicker: z.string().trim().max(120).optional(),
  heroTitle: z.string().trim().max(120).optional(),
  heroTitleAccent: z.string().trim().max(120).optional(),
  heroDescription: z.string().trim().max(1000).optional(),
  heroBannerSubtitle: z.string().trim().max(160).optional(),
  aboutIntro: z.string().trim().max(2000).optional(),
  aboutMission: z.string().trim().max(1000).optional(),
  aboutVision: z.string().trim().max(1000).optional(),
  aboutValues: z.string().trim().max(1000).optional(),
  teamIntro: z.string().trim().max(1200).optional(),
  ctaTitle: z.string().trim().max(200).optional(),
  ctaDescription: z.string().trim().max(800).optional(),
  privacyText: z.string().trim().max(4000).optional(),
  termsText: z.string().trim().max(4000).optional(),
});

app.patch('/api/admin/site-settings', requireAuth, requireRoles(ADMIN_ROLES), async (req: AuthRequest, res: Response) => {
  try {
    const parsed = siteSettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Données du site public invalides.' });
      return;
    }
    await getOrCreateSiteSettings();
    const cleaned = {
      ...parsed.data,
      ...(parsed.data.whatsappNumber !== undefined
        ? { whatsappNumber: parsed.data.whatsappNumber.replace(/[^\d]/g, '') || '25761000000' }
        : {}),
      updatedAt: new Date(),
    };
    const [updated] = await db
      .update(siteSettings)
      .set(cleaned)
      .where(eq(siteSettings.key, 'default'))
      .returning();
    await logAudit(req, 'UPDATE_SITE_SETTINGS', 'site_settings', 'default', 'Mise à jour du contenu public du site.');
    res.json({ siteSettings: updated });
  } catch (error) {
    console.error('Update site settings error:', error);
    res.status(500).json({ error: 'Impossible de mettre à jour le site public.' });
  }
});

const createMemberSchema = z.object({
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  displayName: z.string().trim().max(120).optional(),
  professionalEmail: z.string().trim().email().max(150),
  professionalPhone: z.string().trim().max(40).optional().nullable(),
  biography: z.string().trim().max(2000).optional().default(''),
  missions: z.string().trim().max(2000).optional().default(''),
  certifications: z.string().trim().max(1000).optional().default(''),
  linkedinUrl: z.string().trim().max(300).optional().nullable(),
  githubUrl: z.string().trim().max(300).optional().nullable(),
  portfolioUrl: z.string().trim().max(300).optional().nullable(),
  profilePhoto: z.string().trim().max(1_800_000).optional().nullable(),
  joinedAt: z.string().trim().min(4).max(20),
  status: z.enum([
    'founder',
    'partner',
    'director',
    'head',
    'active',
    'intern',
    'collaborator',
    'former',
    'alumni',
  ]).default('active'),
  isPublic: z.boolean().default(true),
  showEmailPublic: z.boolean().default(false),
  showPhonePublic: z.boolean().default(false),
  pekdevYearId: z.number().int().positive(),
  departmentId: z.number().int().positive(),
  positionId: z.number().int().positive(),
  skills: z.array(z.string().trim().min(1).max(60)).optional().default([]),
  sendWelcomeEmail: z.boolean().default(true),
});

app.post('/api/admin/members', requireAuth, requireRoles(ADMIN_ROLES), async (req: AuthRequest, res: Response) => {
  try {
    const parsed = createMemberSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Veuillez vérifier les informations du membre.' });
      return;
    }
    const d = parsed.data;
    const allMembers = await db.select().from(members);
    const nextNum = allMembers.length + 1;
    const memberCode = `PKD-${String(nextNum).padStart(3, '0')}`;
    const displayName = d.displayName?.trim() || `${d.lastName.toUpperCase()} ${d.firstName}`;

    const [created] = await db
      .insert(members)
      .values({
        memberCode,
        firstName: d.firstName,
        lastName: d.lastName,
        displayName,
        profilePhoto: sanitizeImageUrl(d.profilePhoto),
        biography: d.biography,
        missions: d.missions,
        certifications: d.certifications,
        professionalEmail: d.professionalEmail.toLowerCase(),
        professionalPhone: d.professionalPhone ?? null,
        linkedinUrl: sanitizeUrl(d.linkedinUrl),
        githubUrl: sanitizeUrl(d.githubUrl),
        portfolioUrl: sanitizeUrl(d.portfolioUrl),
        joinedAt: d.joinedAt,
        status: d.status,
        isPublic: d.isPublic,
        showEmailPublic: d.showEmailPublic,
        showPhonePublic: d.showPhonePublic,
        consentAt: d.isPublic ? new Date() : null,
      })
      .returning();

    for (const skill of d.skills) {
      await db.insert(memberSkills).values({
        memberId: created.id,
        skillName: skill,
        proficiencyLevel: 80,
      });
    }

    const [yearRow] = await db.select().from(pekdevYears).where(eq(pekdevYears.id, d.pekdevYearId)).limit(1);
    const [deptRow] = await db.select().from(departments).where(eq(departments.id, d.departmentId)).limit(1);
    const [posRow] = await db.select().from(positions).where(eq(positions.id, d.positionId)).limit(1);

    await db.insert(memberAssignments).values({
      memberId: created.id,
      pekdevYearId: d.pekdevYearId,
      departmentId: d.departmentId,
      positionId: d.positionId,
      startDate: d.joinedAt,
      status: 'active',
      isPublic: d.isPublic,
    });

    await db.insert(notifications).values({
      memberId: created.id,
      title: 'Bienvenue dans l’équipe PEKDEV',
      message: `Votre profil officiel (${memberCode}) a été créé pour l’exercice ${yearRow?.label ?? ''}.`,
    });

    let emailResult = null;
    if (d.sendWelcomeEmail) {
      const appUrl = (process.env['APP_URL'] || '').replace(/\/$/, '');
      emailResult = await sendPekdevEmail({
        to: created.professionalEmail || d.professionalEmail,
        recipientName: created.displayName,
        subject: `Bienvenue chez PEKDEV — Création de votre compte membre (${memberCode})`,
        emailType: 'account_created',
        heading: 'Votre compte membre PEKDEV est créé',
        paragraphs: [
          "L'administration de PEKDEV vous a créé un profil officiel sur la plateforme interne et institutionnelle.",
          "Vous pouvez dès maintenant accéder à votre espace personnel en vous connectant avec votre compte Google associé à cette adresse email.",
        ],
        highlightRows: [
          { label: 'Matricule', value: memberCode },
          { label: 'Exercice PEKDEV', value: yearRow?.label ?? '—' },
          { label: 'Département', value: deptRow?.name ?? '—' },
          { label: 'Fonction', value: posRow?.title ?? '—' },
        ],
        ctaLabel: 'Accéder à mon espace PEKDEV',
        ctaUrl: appUrl || undefined,
        sentByUserId: req.dbUser!.id,
        gmailAccessToken: readGmailToken(req),
      });
    }

    await logAudit(
      req,
      'CREATE_MEMBER',
      'member',
      created.id,
      `Création de ${created.displayName} (${memberCode}) — ${deptRow?.name ?? ''}`,
    );

    res.status(201).json({ member: created, email: emailResult });
  } catch (error) {
    console.error('Create member error:', error);
    res.status(500).json({ error: 'Impossible de créer le membre.' });
  }
});

app.patch('/api/admin/members/:id', requireAuth, requireRoles(ADMIN_ROLES), async (req: AuthRequest, res: Response) => {
  try {
    const memberId = Number(req.params.id);
    if (!Number.isInteger(memberId) || memberId <= 0) {
      res.status(400).json({ error: 'ID membre invalide.' });
      return;
    }

    const patchSchema = z.object({
      displayName: z.string().trim().min(2).max(120).optional(),
      biography: z.string().trim().max(2000).optional(),
      missions: z.string().trim().max(2000).optional(),
      status: z.enum(['founder', 'partner', 'director', 'head', 'active', 'intern', 'collaborator', 'former', 'alumni']).optional(),
      isPublic: z.boolean().optional(),
      showEmailPublic: z.boolean().optional(),
      showPhonePublic: z.boolean().optional(),
      professionalPhone: z.string().trim().max(40).optional().nullable(),
      profilePhoto: z.string().trim().max(1_800_000).optional().nullable(),
    });
    const parsed = patchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Modifications invalides.' });
      return;
    }

    const updatePayload: Partial<typeof members.$inferInsert> & { updatedAt: Date } = {
      ...parsed.data,
      updatedAt: new Date(),
    };
    if ('profilePhoto' in parsed.data) {
      updatePayload.profilePhoto = sanitizeImageUrl(parsed.data.profilePhoto);
    }

    const [updated] = await db
      .update(members)
      .set(updatePayload)
      .where(eq(members.id, memberId))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Membre introuvable.' });
      return;
    }

    await logAudit(req, 'UPDATE_MEMBER', 'member', memberId, `Mise à jour de ${updated.displayName}`);
    res.json({ member: updated });
  } catch (error) {
    console.error('Update member error:', error);
    res.status(500).json({ error: 'Impossible de modifier le membre.' });
  }
});

app.delete('/api/admin/members/:id', requireAuth, requireRoles(['super_admin', 'admin']), async (req: AuthRequest, res: Response) => {
  try {
    const memberId = Number(req.params.id);
    if (!Number.isInteger(memberId) || memberId <= 0) {
      res.status(400).json({ error: 'ID membre invalide.' });
      return;
    }
    const [existing] = await db.select().from(members).where(eq(members.id, memberId)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Membre introuvable.' });
      return;
    }
    if (existing.status === 'founder') {
      res.status(400).json({ error: 'Le profil du fondateur ne peut pas être supprimé.' });
      return;
    }
    await db.delete(members).where(eq(members.id, memberId));
    await logAudit(req, 'DELETE_MEMBER', 'member', memberId, `Suppression de ${existing.displayName}`);
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete member error:', error);
    res.status(500).json({ error: 'Impossible de supprimer le membre.' });
  }
});

app.post('/api/admin/members/:id/send-email', requireAuth, requireRoles(ADMIN_ROLES), async (req: AuthRequest, res: Response) => {
  try {
    const memberId = Number(req.params.id);
    const [member] = await db.select().from(members).where(eq(members.id, memberId)).limit(1);
    if (!member || !member.professionalEmail) {
      res.status(404).json({ error: 'Membre ou email professionnel introuvable.' });
      return;
    }
    const appUrl = (process.env['APP_URL'] || '').replace(/\/$/, '');
    const result = await sendPekdevEmail({
      to: member.professionalEmail,
      recipientName: member.displayName,
      subject: `Invitation — Espace membre PEKDEV (${member.memberCode})`,
      emailType: 'invitation',
      heading: 'Accès à votre espace membre PEKDEV',
      paragraphs: [
        "La direction de PEKDEV vous invite à vous connecter à votre tableau de bord personnel pour consulter vos missions, projets, documents et historique d'exercices.",
        'Utilisez la connexion Google avec votre adresse email professionnelle enregistrée.',
      ],
      highlightRows: [{ label: 'Matricule', value: member.memberCode }],
      ctaLabel: 'Ouvrir PEKDEV',
      ctaUrl: appUrl || undefined,
      sentByUserId: req.dbUser!.id,
      gmailAccessToken: readGmailToken(req),
    });
    await logAudit(req, 'SEND_MEMBER_EMAIL', 'member', member.id, `Email envoyé (${result.channel}) à ${member.professionalEmail}`);
    res.json({ email: result });
  } catch (error) {
    console.error('Resend email error:', error);
    res.status(500).json({ error: "Impossible d'envoyer l'email." });
  }
});

app.post('/api/admin/emails/test', requireAuth, requireRoles(ADMIN_ROLES), async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      to: z.string().trim().email().max(150),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Adresse email destinataire invalide.' });
      return;
    }
    const gmailToken = readGmailToken(req);
    if (!gmailToken && !isSmtpConfigured()) {
      res.status(400).json({
        error: "Veuillez d'abord reconnecter votre compte Google pour activer l'envoi Gmail.",
      });
      return;
    }
    const result = await sendPekdevEmail({
      to: parsed.data.to,
      recipientName: req.dbUser?.displayName || 'Administrateur PEKDEV',
      subject: 'PEKDEV — Test de connexion Gmail réussi',
      emailType: 'invitation',
      heading: 'L’envoi d’emails PEKDEV est opérationnel',
      paragraphs: [
        'Ceci est un email de test envoyé directement depuis votre tableau de bord administrateur PEKDEV.',
        'Les emails de création de compte, d’invitation et de mise à jour de candidature utiliseront désormais cette intégration automatiquement.',
      ],
      highlightRows: [
        { label: 'Canal', value: gmailToken ? 'Gmail API' : 'SMTP' },
        { label: 'Expéditeur', value: req.dbUser?.email || 'PEKDEV' },
      ],
      sentByUserId: req.dbUser!.id,
      gmailAccessToken: gmailToken,
    });
    await logAudit(req, 'SEND_TEST_EMAIL', 'email', result.log?.id ?? '', `Test vers ${parsed.data.to} (${result.deliveryStatus})`);
    res.json({ email: result });
  } catch (error) {
    console.error('Test email error:', error);
    res.status(500).json({ error: "Impossible d'envoyer l'email de test." });
  }
});

app.post('/api/admin/emails/:id/send-gmail', requireAuth, requireRoles(ADMIN_ROLES), async (req: AuthRequest, res: Response) => {
  try {
    const emailId = Number(req.params.id);
    if (!Number.isInteger(emailId) || emailId <= 0) {
      res.status(400).json({ error: 'Identifiant email invalide.' });
      return;
    }
    const gmailToken = readGmailToken(req);
    if (!gmailToken) {
      res.status(400).json({
        error: "Autorisation Gmail manquante. Cliquez sur « Connecter Gmail » pour réactiver l'envoi.",
      });
      return;
    }
    const [existing] = await db.select().from(emailLogs).where(eq(emailLogs.id, emailId)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Email introuvable.' });
      return;
    }
    const html = renderPekdevEmailHtml({
      to: existing.recipientEmail,
      recipientName: existing.recipientName || existing.recipientEmail,
      subject: existing.subject,
      emailType: (existing.emailType as 'invitation') || 'invitation',
      heading: existing.subject,
      paragraphs: existing.bodyPreview.split(/\n{2,}/).filter(Boolean),
    });
    const sent = await sendRawViaGmail(gmailToken, existing.recipientEmail, existing.subject, html);
    const [updated] = await db
      .update(emailLogs)
      .set({
        deliveryStatus: sent.ok ? 'sent' : 'failed',
        errorMessage: sent.ok ? null : (sent.error ?? 'Erreur Gmail'),
        sentByUserId: req.dbUser!.id,
      })
      .where(eq(emailLogs.id, emailId))
      .returning();

    if (!sent.ok) {
      res.status(502).json({ error: sent.error || 'Échec de l’envoi via Gmail.', log: updated });
      return;
    }
    await logAudit(req, 'SEND_LOGGED_EMAIL_GMAIL', 'email', emailId, `Envoyé via Gmail à ${existing.recipientEmail}`);
    res.json({ log: updated, ok: true });
  } catch (error) {
    console.error('Send logged email via Gmail error:', error);
    res.status(500).json({ error: "Erreur lors de l'envoi via Gmail." });
  }
});

app.get('/api/admin/members/export-csv', requireAuth, requireRoles(ADMIN_ROLES), async (_req: AuthRequest, res: Response) => {
  try {
    const all = await buildEnrichedMembers(false);
    const headers = ['Matricule', 'Nom complet', 'Email', 'Téléphone', 'Statut', 'Date intégration', 'Département actif', 'Fonction', 'Exercices', 'Public'];
    const rows = all.map((m) => [
      m.memberCode,
      m.displayName,
      m.professionalEmail ?? '',
      m.professionalPhone ?? '',
      m.status,
      m.joinedAt,
      m.assignments[0]?.departmentName ?? '',
      m.assignments[0]?.positionTitle ?? '',
      m.assignments.map((a) => a.yearLabel).join(' / '),
      m.isPublic ? 'Oui' : 'Non',
    ]);
    const csv = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="pekdev-membres.csv"');
    res.send(`\uFEFF${csv}`);
  } catch (error) {
    console.error('Export CSV error:', error);
    res.status(500).json({ error: "Erreur lors de l'export CSV." });
  }
});

// Years management
const yearSchema = z.object({
  label: z.string().trim().min(4).max(20),
  title: z.string().trim().min(4).max(160),
  subtitle: z.string().trim().max(300).optional().default(''),
  startDate: z.string().trim().min(4).max(20),
  endDate: z.string().trim().min(4).max(20),
  theme: z.string().trim().min(3).max(250),
  objectives: z.string().trim().max(1000).optional().default(''),
  status: z.enum(['preparation', 'active', 'closed']).default('preparation'),
  isActive: z.boolean().default(false),
});

app.post('/api/admin/years', requireAuth, requireRoles(['super_admin', 'admin', 'executive']), async (req: AuthRequest, res: Response) => {
  try {
    const parsed = yearSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Données de l’exercice invalides.' });
      return;
    }
    const d = parsed.data;
    if (d.isActive) {
      await db.update(pekdevYears).set({ isActive: false });
    }
    const [created] = await db.insert(pekdevYears).values(d).returning();
    await logAudit(req, 'CREATE_YEAR', 'pekdev_year', created.id, `Création de l'exercice ${created.label}`);
    res.status(201).json({ year: created });
  } catch (error) {
    console.error('Create year error:', error);
    res.status(500).json({ error: "Impossible de créer l'exercice." });
  }
});

app.post('/api/admin/years/:id/rollover', requireAuth, requireRoles(['super_admin', 'admin', 'executive']), async (req: AuthRequest, res: Response) => {
  try {
    const targetYearId = Number(req.params.id);
    const sourceYearId = Number(req.body?.sourceYearId);
    if (!Number.isInteger(targetYearId) || !Number.isInteger(sourceYearId)) {
      res.status(400).json({ error: 'Exercices source et cible requis.' });
      return;
    }
    const [targetYear] = await db.select().from(pekdevYears).where(eq(pekdevYears.id, targetYearId)).limit(1);
    if (!targetYear) {
      res.status(404).json({ error: 'Exercice cible introuvable.' });
      return;
    }
    const sourceAssignments = await db
      .select()
      .from(memberAssignments)
      .where(eq(memberAssignments.pekdevYearId, sourceYearId));

    const existingTarget = await db
      .select()
      .from(memberAssignments)
      .where(eq(memberAssignments.pekdevYearId, targetYearId));
    const existingMemberIds = new Set(existingTarget.map((a) => a.memberId));

    let copied = 0;
    for (const a of sourceAssignments) {
      if (!existingMemberIds.has(a.memberId)) {
        await db.insert(memberAssignments).values({
          memberId: a.memberId,
          pekdevYearId: targetYearId,
          departmentId: a.departmentId,
          positionId: a.positionId,
          startDate: targetYear.startDate,
          status: 'active',
          isPublic: a.isPublic,
        });
        copied += 1;
      }
    }
    await logAudit(req, 'ROLLOVER_YEAR', 'pekdev_year', targetYearId, `${copied} membre(s) reconduit(s) vers ${targetYear.label}`);
    res.json({ copied });
  } catch (error) {
    console.error('Rollover error:', error);
    res.status(500).json({ error: 'Erreur lors de la reconduction.' });
  }
});

app.patch('/api/admin/years/:id/activate', requireAuth, requireRoles(['super_admin', 'admin', 'executive']), async (req: AuthRequest, res: Response) => {
  try {
    const yearId = Number(req.params.id);
    if (!Number.isInteger(yearId) || yearId <= 0) {
      res.status(400).json({ error: 'ID d’exercice invalide.' });
      return;
    }
    const [target] = await db.select().from(pekdevYears).where(eq(pekdevYears.id, yearId)).limit(1);
    if (!target) {
      res.status(404).json({ error: 'Exercice introuvable.' });
      return;
    }
    await db.update(pekdevYears).set({ isActive: false });
    const [updated] = await db
      .update(pekdevYears)
      .set({ isActive: true, status: 'active' })
      .where(eq(pekdevYears.id, yearId))
      .returning();
    await logAudit(req, 'ACTIVATE_YEAR', 'pekdev_year', yearId, `Exercice activé : ${updated.label}`);
    res.json({ year: updated });
  } catch (error) {
    console.error('Activate year error:', error);
    res.status(500).json({ error: "Impossible d'activer cet exercice." });
  }
});

app.patch('/api/admin/years/:id', requireAuth, requireRoles(['super_admin', 'admin', 'executive']), async (req: AuthRequest, res: Response) => {
  try {
    const yearId = Number(req.params.id);
    if (!Number.isInteger(yearId) || yearId <= 0) {
      res.status(400).json({ error: 'ID d’exercice invalide.' });
      return;
    }
    const patchSchema = z.object({
      title: z.string().trim().min(2).max(160).optional(),
      subtitle: z.string().trim().max(300).optional(),
      theme: z.string().trim().min(2).max(200).optional(),
      objectives: z.string().trim().max(1000).optional(),
      results: z.string().trim().max(1000).optional(),
      startDate: z.string().trim().min(4).max(20).optional(),
      endDate: z.string().trim().min(4).max(20).optional(),
      status: z.enum(['preparation', 'active', 'closed', 'archived']).optional(),
    });
    const parsed = patchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Modifications d’exercice invalides.' });
      return;
    }
    const [updated] = await db
      .update(pekdevYears)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(pekdevYears.id, yearId))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Exercice introuvable.' });
      return;
    }
    await logAudit(req, 'UPDATE_YEAR', 'pekdev_year', yearId, `Exercice modifié : ${updated.label}`);
    res.json({ year: updated });
  } catch (error) {
    console.error('Update year error:', error);
    res.status(500).json({ error: "Impossible de modifier cet exercice." });
  }
});

// Departments management
app.post('/api/admin/departments', requireAuth, requireRoles(['super_admin', 'admin', 'executive']), async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      name: z.string().trim().min(2).max(120),
      description: z.string().trim().max(400).optional().default(''),
      headMemberId: z.number().int().positive().nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Nom de département requis.' });
      return;
    }
    const slug = parsed.data.name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

    const [created] = await db
      .insert(departments)
      .values({
        name: parsed.data.name,
        slug: `${slug}-${Date.now().toString().slice(-3)}`,
        description: parsed.data.description,
        headMemberId: parsed.data.headMemberId ?? null,
      })
      .returning();

    await logAudit(req, 'CREATE_DEPARTMENT', 'department', created.id, `Département créé : ${created.name}`);
    res.status(201).json({ department: created });
  } catch (error) {
    console.error('Create dept error:', error);
    res.status(500).json({ error: 'Impossible de créer le département.' });
  }
});

app.patch('/api/admin/departments/:id', requireAuth, requireRoles(['super_admin', 'admin', 'executive']), async (req: AuthRequest, res: Response) => {
  try {
    const deptId = Number(req.params.id);
    if (!Number.isInteger(deptId) || deptId <= 0) {
      res.status(400).json({ error: 'ID de département invalide.' });
      return;
    }
    const schema = z.object({
      name: z.string().trim().min(2).max(120).optional(),
      description: z.string().trim().max(400).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Données du département invalides.' });
      return;
    }
    const [updated] = await db
      .update(departments)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(departments.id, deptId))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Département introuvable.' });
      return;
    }
    await logAudit(req, 'UPDATE_DEPARTMENT', 'department', deptId, `Département modifié : ${updated.name}`);
    res.json({ department: updated });
  } catch (error) {
    console.error('Update dept error:', error);
    res.status(500).json({ error: 'Impossible de modifier le département.' });
  }
});

app.delete('/api/admin/departments/:id', requireAuth, requireRoles(['super_admin', 'admin']), async (req: AuthRequest, res: Response) => {
  try {
    const deptId = Number(req.params.id);
    if (!Number.isInteger(deptId) || deptId <= 0) {
      res.status(400).json({ error: 'ID de département invalide.' });
      return;
    }
    const linked = await db
      .select({ id: memberAssignments.id })
      .from(memberAssignments)
      .where(eq(memberAssignments.departmentId, deptId))
      .limit(1);
    if (linked.length > 0) {
      res.status(400).json({ error: 'Impossible de supprimer : des membres sont encore affectés à ce département.' });
      return;
    }
    const [deleted] = await db.delete(departments).where(eq(departments.id, deptId)).returning();
    if (!deleted) {
      res.status(404).json({ error: 'Département introuvable.' });
      return;
    }
    await logAudit(req, 'DELETE_DEPARTMENT', 'department', deptId, `Département supprimé : ${deleted.name}`);
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete dept error:', error);
    res.status(500).json({ error: 'Impossible de supprimer le département.' });
  }
});

// Projects & Tasks
app.post('/api/admin/projects', requireAuth, requireRoles(ADMIN_ROLES), async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      title: z.string().trim().min(3).max(160),
      category: z.string().trim().min(2).max(80),
      description: z.string().trim().min(10).max(1500),
      impactMetric: z.string().trim().max(120).optional().default(''),
      pekdevYearId: z.number().int().positive().nullable().optional(),
      departmentId: z.number().int().positive().nullable().optional(),
      status: z.enum(['planned', 'in_progress', 'completed']).default('in_progress'),
      imageKey: z.enum(['hero', 'services', 'academy', 'network', 'media']).default('services'),
      isPublic: z.boolean().optional().default(true),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Données du projet invalides.' });
      return;
    }
    const slug = `${parsed.data.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString().slice(-4)}`;
    const [created] = await db
      .insert(projects)
      .values({ ...parsed.data, slug })
      .returning();
    await logAudit(req, 'CREATE_PROJECT', 'project', created.id, `Projet ajouté : ${created.title}`);
    res.status(201).json({ project: created });
  } catch (error) {
    console.error('Create project error:', error);
    res.status(500).json({ error: 'Impossible de créer le projet.' });
  }
});

app.patch('/api/admin/projects/:id', requireAuth, requireRoles(ADMIN_ROLES), async (req: AuthRequest, res: Response) => {
  try {
    const projectId = Number(req.params.id);
    if (!Number.isInteger(projectId) || projectId <= 0) {
      res.status(400).json({ error: 'ID de projet invalide.' });
      return;
    }
    const schema = z.object({
      title: z.string().trim().min(3).max(160).optional(),
      category: z.string().trim().min(2).max(80).optional(),
      description: z.string().trim().min(5).max(1500).optional(),
      impactMetric: z.string().trim().max(120).optional(),
      status: z.enum(['planned', 'in_progress', 'completed']).optional(),
      imageKey: z.enum(['hero', 'services', 'academy', 'network', 'media']).optional(),
      isPublic: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Modifications du projet invalides.' });
      return;
    }
    const [updated] = await db
      .update(projects)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(projects.id, projectId))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Projet introuvable.' });
      return;
    }
    await logAudit(req, 'UPDATE_PROJECT', 'project', projectId, `Projet modifié : ${updated.title}`);
    res.json({ project: updated });
  } catch (error) {
    console.error('Update project error:', error);
    res.status(500).json({ error: 'Impossible de modifier le projet.' });
  }
});

app.delete('/api/admin/projects/:id', requireAuth, requireRoles(['super_admin', 'admin']), async (req: AuthRequest, res: Response) => {
  try {
    const projectId = Number(req.params.id);
    if (!Number.isInteger(projectId) || projectId <= 0) {
      res.status(400).json({ error: 'ID de projet invalide.' });
      return;
    }
    const [deleted] = await db.delete(projects).where(eq(projects.id, projectId)).returning();
    if (!deleted) {
      res.status(404).json({ error: 'Projet introuvable.' });
      return;
    }
    await logAudit(req, 'DELETE_PROJECT', 'project', projectId, `Projet supprimé : ${deleted.title}`);
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete project error:', error);
    res.status(500).json({ error: 'Impossible de supprimer le projet.' });
  }
});

app.post('/api/admin/tasks', requireAuth, requireRoles(ADMIN_ROLES), async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      title: z.string().trim().min(2).max(160),
      description: z.string().trim().max(1000).optional().default(''),
      memberId: z.number().int().positive(),
      projectId: z.number().int().positive().nullable().optional(),
      priority: z.enum(['low', 'medium', 'high']).default('medium'),
      dueDate: z.string().trim().max(20).optional().nullable(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Données de la tâche invalides.' });
      return;
    }
    const [created] = await db
      .insert(tasks)
      .values({
        title: parsed.data.title,
        description: parsed.data.description,
        memberId: parsed.data.memberId,
        projectId: parsed.data.projectId ?? null,
        priority: parsed.data.priority,
        dueDate: parsed.data.dueDate ?? null,
        status: 'todo',
        progressPct: 0,
      })
      .returning();

    await db.insert(notifications).values({
      memberId: created.memberId,
      title: 'Nouvelle mission assignée',
      message: created.title,
    });
    await logAudit(req, 'CREATE_TASK', 'task', created.id, `Tâche assignée : ${created.title}`);
    res.status(201).json({ task: created });
  } catch (error) {
    console.error('Create task error:', error);
    res.status(500).json({ error: 'Impossible de créer la tâche.' });
  }
});

app.delete('/api/admin/tasks/:id', requireAuth, requireRoles(ADMIN_ROLES), async (req: AuthRequest, res: Response) => {
  try {
    const taskId = Number(req.params.id);
    if (!Number.isInteger(taskId) || taskId <= 0) {
      res.status(400).json({ error: 'ID de tâche invalide.' });
      return;
    }
    const [deleted] = await db.delete(tasks).where(eq(tasks.id, taskId)).returning();
    if (!deleted) {
      res.status(404).json({ error: 'Tâche introuvable.' });
      return;
    }
    await logAudit(req, 'DELETE_TASK', 'task', taskId, `Tâche supprimée : ${deleted.title}`);
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete task error:', error);
    res.status(500).json({ error: 'Impossible de supprimer la tâche.' });
  }
});

app.post('/api/admin/documents', requireAuth, requireRoles(ADMIN_ROLES), async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      memberId: z.number().int().positive(),
      documentType: z.enum(['attestation', 'certificate', 'nomination', 'report', 'contract']),
      title: z.string().trim().min(3).max(160),
      contentSummary: z.string().trim().max(1500).optional().default(''),
      visibility: z.enum(['private', 'internal', 'public']).default('private'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Informations du document invalides.' });
      return;
    }
    const [created] = await db.insert(memberDocuments).values(parsed.data).returning();
    await db.insert(notifications).values({
      memberId: created.memberId,
      title: 'Nouveau document officiel disponible',
      message: created.title,
    });
    await logAudit(req, 'ISSUE_DOCUMENT', 'document', created.id, `Document émis : ${created.title}`);
    res.status(201).json({ document: created });
  } catch (error) {
    console.error('Issue document error:', error);
    res.status(500).json({ error: 'Impossible de créer le document.' });
  }
});

// Applications & Quotes review
app.patch('/api/admin/applications/:id', requireAuth, requireRoles(ADMIN_ROLES), async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    const schema = z.object({
      status: z.enum(['pending', 'reviewed', 'accepted', 'rejected']),
      adminNotes: z.string().trim().max(1500).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Statut invalide.' });
      return;
    }
    const [updated] = await db
      .update(applications)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(applications.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Candidature introuvable.' });
      return;
    }
    if (parsed.data.status === 'accepted' || parsed.data.status === 'rejected') {
      await sendPekdevEmail({
        to: updated.email,
        recipientName: updated.fullName,
        subject: `PEKDEV — Mise à jour de votre candidature (${parsed.data.status === 'accepted' ? 'Retenue' : 'Non retenue'})`,
        emailType: 'application_status',
        heading: parsed.data.status === 'accepted' ? 'Félicitations, votre profil est retenu !' : 'Réponse concernant votre candidature',
        paragraphs: [
          parsed.data.status === 'accepted'
            ? "La direction de PEKDEV a le plaisir de vous informer que votre candidature a été retenue. Vous recevrez prochainement vos accès officiels."
            : "Nous vous remercions pour l'intérêt porté à PEKDEV. Pour cette session, nous ne pouvons donner une suite favorable, mais nous conservons votre contact pour de futures opportunités.",
        ],
        sentByUserId: req.dbUser!.id,
        gmailAccessToken: readGmailToken(req),
      });
    }
    await logAudit(req, 'REVIEW_APPLICATION', 'application', id, `Statut -> ${parsed.data.status}`);
    res.json({ application: updated });
  } catch (error) {
    console.error('Review application error:', error);
    res.status(500).json({ error: 'Erreur lors du traitement de la candidature.' });
  }
});

app.patch('/api/admin/quotes/:id', requireAuth, requireRoles(ADMIN_ROLES), async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    const schema = z.object({
      status: z.enum(['new', 'contacted', 'quoted', 'closed']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Statut invalide.' });
      return;
    }
    const [updated] = await db
      .update(quoteRequests)
      .set({ status: parsed.data.status })
      .where(eq(quoteRequests.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Demande de devis introuvable.' });
      return;
    }
    await logAudit(req, 'UPDATE_QUOTE', 'quote', id, `Statut -> ${parsed.data.status}`);
    res.json({ quote: updated });
  } catch (error) {
    console.error('Quote update error:', error);
    res.status(500).json({ error: 'Erreur lors de la mise à jour du devis.' });
  }
});

// ======================= MESSAGERIE INTERNE =======================

async function resolveMyMember(userId: number, email: string) {
  const byUser = await db.select().from(members).where(eq(members.userId, userId)).limit(1);
  if (byUser.length > 0) return byUser[0];
  const byEmail = await db
    .select()
    .from(members)
    .where(eq(members.professionalEmail, email))
    .limit(1);
  return byEmail[0] ?? null;
}

app.get('/api/messages', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = req.dbUser!;
    const myMember = await resolveMyMember(dbUser.id, dbUser.email);
    const isAdmin = ADMIN_ROLES.includes(dbUser.role);

    const [allUsers, allMembers, allDepts, allAssignments] = await Promise.all([
      db.select({ id: users.id, email: users.email, displayName: users.displayName }).from(users),
      db.select({ id: members.id, displayName: members.displayName, memberCode: members.memberCode, status: members.status, professionalEmail: members.professionalEmail }).from(members),
      db.select({ id: departments.id, name: departments.name }).from(departments),
      db.select({ memberId: memberAssignments.memberId, departmentId: memberAssignments.departmentId }).from(memberAssignments),
    ]);

    const userMap = new Map(allUsers.map((u) => [u.id, u]));
    const memberMap = new Map(allMembers.map((m) => [m.id, m]));
    const deptMap = new Map(allDepts.map((d) => [d.id, d.name]));

    let rows: Array<typeof internalMessages.$inferSelect> = [];
    if (isAdmin) {
      rows = await db
        .select()
        .from(internalMessages)
        .orderBy(desc(internalMessages.createdAt))
        .limit(200);
    } else if (myMember) {
      rows = await db
        .select()
        .from(internalMessages)
        .where(
          or(
            eq(internalMessages.isAnnouncement, true),
            eq(internalMessages.senderUserId, dbUser.id),
            eq(internalMessages.senderMemberId, myMember.id),
            eq(internalMessages.recipientMemberId, myMember.id),
          ),
        )
        .orderBy(desc(internalMessages.createdAt))
        .limit(150);
    } else {
      rows = await db
        .select()
        .from(internalMessages)
        .where(
          or(
            eq(internalMessages.isAnnouncement, true),
            eq(internalMessages.senderUserId, dbUser.id),
          ),
        )
        .orderBy(desc(internalMessages.createdAt))
        .limit(100);
    }

    const enriched = rows.map((row) => {
      const senderMember = row.senderMemberId ? memberMap.get(row.senderMemberId) : null;
      const senderUser = row.senderUserId ? userMap.get(row.senderUserId) : null;
      const recipientMember = row.recipientMemberId ? memberMap.get(row.recipientMemberId) : null;
      return {
        id: row.id,
        senderUserId: row.senderUserId,
        senderMemberId: row.senderMemberId,
        senderName:
          senderMember?.displayName ||
          senderUser?.displayName ||
          senderUser?.email ||
          'Direction PEKDEV',
        senderEmail: senderUser?.email || senderMember?.professionalEmail || '',
        recipientMemberId: row.recipientMemberId,
        recipientName: row.isAnnouncement
          ? 'Toute l’équipe PEKDEV'
          : recipientMember?.displayName || 'Direction générale',
        isAnnouncement: row.isAnnouncement,
        subject: row.subject,
        body: row.body,
        parentMessageId: row.parentMessageId,
        isRead: row.isRead,
        createdAt: row.createdAt,
      };
    });

    const recipients = allMembers.map((m) => {
      const assign = allAssignments.find((a) => a.memberId === m.id);
      return {
        id: m.id,
        displayName: m.displayName,
        memberCode: m.memberCode,
        status: m.status,
        departmentName: assign ? deptMap.get(assign.departmentId) || 'Direction générale' : 'Direction générale',
      };
    });

    res.json({
      messages: enriched,
      recipients,
      myMemberId: myMember?.id ?? null,
      myUserId: dbUser.id,
      canAnnounce: isAdmin,
    });
  } catch (error) {
    console.error('Messages GET error:', error);
    res.status(500).json({ error: 'Impossible de charger la messagerie.' });
  }
});

app.post('/api/messages', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = req.dbUser!;
    const myMember = await resolveMyMember(dbUser.id, dbUser.email);
    const isAdmin = ADMIN_ROLES.includes(dbUser.role);

    const schema = z.object({
      recipientMemberId: z.number().int().positive().nullable().optional(),
      isAnnouncement: z.boolean().optional().default(false),
      subject: z.string().trim().min(2).max(160),
      body: z.string().trim().min(2).max(4000),
      parentMessageId: z.number().int().positive().nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Veuillez renseigner un objet et un message valides.' });
      return;
    }

    const isAnnouncement = Boolean(parsed.data.isAnnouncement);
    if (isAnnouncement && !isAdmin) {
      res.status(403).json({ error: 'Seule la direction peut publier une annonce générale.' });
      return;
    }

    let recipientMemberId = isAnnouncement ? null : parsed.data.recipientMemberId ?? null;
    if (!isAnnouncement && !recipientMemberId) {
      res.status(400).json({ error: 'Veuillez sélectionner un destinataire.' });
      return;
    }

    if (recipientMemberId) {
      const [exists] = await db
        .select({ id: members.id })
        .from(members)
        .where(eq(members.id, recipientMemberId))
        .limit(1);
      if (!exists) {
        res.status(404).json({ error: 'Destinataire introuvable.' });
        return;
      }
    }

    const [created] = await db
      .insert(internalMessages)
      .values({
        senderUserId: dbUser.id,
        senderMemberId: myMember?.id ?? null,
        recipientMemberId,
        isAnnouncement,
        subject: parsed.data.subject,
        body: parsed.data.body,
        parentMessageId: parsed.data.parentMessageId ?? null,
        isRead: false,
      })
      .returning();

    if (recipientMemberId) {
      await db.insert(notifications).values({
        memberId: recipientMemberId,
        title: `Nouveau message : ${parsed.data.subject}`,
        message: myMember?.displayName || dbUser.displayName || dbUser.email,
      });
    } else if (isAnnouncement) {
      await logAudit(req, 'POST_ANNOUNCEMENT', 'message', created.id, `Annonce : ${created.subject}`);
    }

    res.status(201).json({ message: created });
  } catch (error) {
    console.error('Messages POST error:', error);
    res.status(500).json({ error: "Impossible d'envoyer le message." });
  }
});

app.patch('/api/messages/:id/read', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID invalide.' });
      return;
    }
    const dbUser = req.dbUser!;
    const myMember = await resolveMyMember(dbUser.id, dbUser.email);
    const isAdmin = ADMIN_ROLES.includes(dbUser.role);

    const [msg] = await db.select().from(internalMessages).where(eq(internalMessages.id, id)).limit(1);
    if (!msg) {
      res.status(404).json({ error: 'Message introuvable.' });
      return;
    }
    const isRecipient = myMember && msg.recipientMemberId === myMember.id;
    if (!isRecipient && !isAdmin) {
      res.status(403).json({ error: 'Action non autorisée.' });
      return;
    }
    await db
      .update(internalMessages)
      .set({ isRead: true })
      .where(eq(internalMessages.id, id));
    res.json({ ok: true });
  } catch (error) {
    console.error('Message read error:', error);
    res.status(500).json({ error: 'Erreur lors de la mise à jour.' });
  }
});

app.delete('/api/messages/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID invalide.' });
      return;
    }
    const dbUser = req.dbUser!;
    const myMember = await resolveMyMember(dbUser.id, dbUser.email);
    const isSuperOrAdmin = ['super_admin', 'admin'].includes(dbUser.role);

    const [msg] = await db.select().from(internalMessages).where(eq(internalMessages.id, id)).limit(1);
    if (!msg) {
      res.status(404).json({ error: 'Message introuvable.' });
      return;
    }
    const isOwner =
      msg.senderUserId === dbUser.id ||
      (myMember && (msg.senderMemberId === myMember.id || msg.recipientMemberId === myMember.id));
    if (!isOwner && !isSuperOrAdmin) {
      res.status(403).json({ error: 'Suppression non autorisée.' });
      return;
    }
    await db.delete(internalMessages).where(eq(internalMessages.id, id));
    res.json({ ok: true });
  } catch (error) {
    console.error('Message DELETE error:', error);
    res.status(500).json({ error: 'Impossible de supprimer le message.' });
  }
});

// ======================= RAPPORTS OFFICIELS =======================

app.get('/api/reports', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = req.dbUser!;
    const myMember = await resolveMyMember(dbUser.id, dbUser.email);
    const isAdmin = ADMIN_ROLES.includes(dbUser.role);

    const [allDepts, allYears, allMembers, allUsers] = await Promise.all([
      db.select({ id: departments.id, name: departments.name }).from(departments).orderBy(departments.sortOrder),
      db.select({ id: pekdevYears.id, label: pekdevYears.label, isActive: pekdevYears.isActive }).from(pekdevYears).orderBy(desc(pekdevYears.label)),
      db.select({ id: members.id, displayName: members.displayName }).from(members),
      db.select({ id: users.id, displayName: users.displayName, email: users.email }).from(users),
    ]);

    const deptMap = new Map(allDepts.map((d) => [d.id, d.name]));
    const yearMap = new Map(allYears.map((y) => [y.id, y.label]));
    const memberMap = new Map(allMembers.map((m) => [m.id, m.displayName]));
    const userMap = new Map(allUsers.map((u) => [u.id, u.displayName || u.email]));

    let rows: Array<typeof reports.$inferSelect> = [];
    if (isAdmin) {
      rows = await db.select().from(reports).orderBy(desc(reports.createdAt));
    } else if (myMember) {
      rows = await db
        .select()
        .from(reports)
        .where(or(eq(reports.authorUserId, dbUser.id), eq(reports.authorMemberId, myMember.id)))
        .orderBy(desc(reports.createdAt));
    } else {
      rows = await db
        .select()
        .from(reports)
        .where(eq(reports.authorUserId, dbUser.id))
        .orderBy(desc(reports.createdAt));
    }

    const enriched = rows.map((r) => ({
      ...r,
      departmentName: r.departmentId ? deptMap.get(r.departmentId) || null : null,
      yearLabel: r.pekdevYearId ? yearMap.get(r.pekdevYearId) || null : null,
      authorName:
        (r.authorMemberId ? memberMap.get(r.authorMemberId) : null) ||
        (r.authorUserId ? userMap.get(r.authorUserId) : null) ||
        'Direction PEKDEV',
    }));

    res.json({
      reports: enriched,
      departments: allDepts,
      years: allYears,
      canReview: isAdmin,
    });
  } catch (error) {
    console.error('Reports GET error:', error);
    res.status(500).json({ error: 'Impossible de charger les rapports.' });
  }
});

app.post('/api/reports', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = req.dbUser!;
    const myMember = await resolveMyMember(dbUser.id, dbUser.email);
    const isAdmin = ADMIN_ROLES.includes(dbUser.role);

    const schema = z.object({
      title: z.string().trim().min(3).max(160),
      reportType: z.enum(['activity', 'financial', 'department', 'project', 'annual', 'incident']).default('activity'),
      periodLabel: z.string().trim().max(80).optional().default(''),
      summary: z.string().trim().max(600).optional().default(''),
      content: z.string().trim().min(10).max(12000),
      departmentId: z.number().int().positive().nullable().optional(),
      pekdevYearId: z.number().int().positive().nullable().optional(),
      status: z.enum(['draft', 'submitted', 'approved']).optional().default('submitted'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Veuillez compléter le titre et le contenu du rapport (min. 10 caractères).' });
      return;
    }

    const finalStatus =
      parsed.data.status === 'approved' && !isAdmin ? 'submitted' : parsed.data.status;

    const [created] = await db
      .insert(reports)
      .values({
        reference: makeDocRef('RPT'),
        title: parsed.data.title,
        reportType: parsed.data.reportType,
        periodLabel: parsed.data.periodLabel,
        summary: parsed.data.summary,
        content: parsed.data.content,
        departmentId: parsed.data.departmentId ?? null,
        pekdevYearId: parsed.data.pekdevYearId ?? null,
        authorUserId: dbUser.id,
        authorMemberId: myMember?.id ?? null,
        status: finalStatus,
      })
      .returning();

    await logAudit(req, 'CREATE_REPORT', 'report', created.id, `Rapport créé : ${created.reference} — ${created.title}`);
    res.status(201).json({ report: created });
  } catch (error) {
    console.error('Reports POST error:', error);
    res.status(500).json({ error: 'Impossible de créer le rapport.' });
  }
});

app.patch('/api/reports/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID de rapport invalide.' });
      return;
    }
    const dbUser = req.dbUser!;
    const myMember = await resolveMyMember(dbUser.id, dbUser.email);
    const isAdmin = ADMIN_ROLES.includes(dbUser.role);

    const [existing] = await db.select().from(reports).where(eq(reports.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Rapport introuvable.' });
      return;
    }

    const isOwner =
      existing.authorUserId === dbUser.id ||
      (myMember && existing.authorMemberId === myMember.id);

    if (!isAdmin && !isOwner) {
      res.status(403).json({ error: 'Modification non autorisée.' });
      return;
    }

    const schema = z.object({
      title: z.string().trim().min(3).max(160).optional(),
      reportType: z.enum(['activity', 'financial', 'department', 'project', 'annual', 'incident']).optional(),
      periodLabel: z.string().trim().max(80).optional(),
      summary: z.string().trim().max(600).optional(),
      content: z.string().trim().min(10).max(12000).optional(),
      departmentId: z.number().int().positive().nullable().optional(),
      pekdevYearId: z.number().int().positive().nullable().optional(),
      status: z.enum(['draft', 'submitted', 'reviewed', 'approved', 'needs_revision']).optional(),
      adminFeedback: z.string().trim().max(1500).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Modifications du rapport invalides.' });
      return;
    }

    const patch: Partial<typeof reports.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (isAdmin) {
      if (parsed.data.title !== undefined) patch.title = parsed.data.title;
      if (parsed.data.reportType !== undefined) patch.reportType = parsed.data.reportType;
      if (parsed.data.periodLabel !== undefined) patch.periodLabel = parsed.data.periodLabel;
      if (parsed.data.summary !== undefined) patch.summary = parsed.data.summary;
      if (parsed.data.content !== undefined) patch.content = parsed.data.content;
      if (parsed.data.departmentId !== undefined) patch.departmentId = parsed.data.departmentId;
      if (parsed.data.pekdevYearId !== undefined) patch.pekdevYearId = parsed.data.pekdevYearId;
      if (parsed.data.status !== undefined) patch.status = parsed.data.status;
      if (parsed.data.adminFeedback !== undefined) patch.adminFeedback = parsed.data.adminFeedback;
    } else {
      if (!['draft', 'needs_revision'].includes(existing.status)) {
        res.status(400).json({ error: 'Ce rapport ne peut plus être modifié après soumission.' });
        return;
      }
      if (parsed.data.title !== undefined) patch.title = parsed.data.title;
      if (parsed.data.reportType !== undefined) patch.reportType = parsed.data.reportType;
      if (parsed.data.periodLabel !== undefined) patch.periodLabel = parsed.data.periodLabel;
      if (parsed.data.summary !== undefined) patch.summary = parsed.data.summary;
      if (parsed.data.content !== undefined) patch.content = parsed.data.content;
      if (parsed.data.departmentId !== undefined) patch.departmentId = parsed.data.departmentId;
      if (parsed.data.pekdevYearId !== undefined) patch.pekdevYearId = parsed.data.pekdevYearId;
      if (parsed.data.status === 'draft' || parsed.data.status === 'submitted') {
        patch.status = parsed.data.status;
      }
    }

    const [updated] = await db.update(reports).set(patch).where(eq(reports.id, id)).returning();

    if (isAdmin && existing.authorMemberId && (parsed.data.status || parsed.data.adminFeedback)) {
      await db.insert(notifications).values({
        memberId: existing.authorMemberId,
        title: `Rapport mis à jour : ${updated.reference}`,
        message: parsed.data.adminFeedback || `Nouveau statut : ${updated.status}`,
      });
    }

    await logAudit(req, 'UPDATE_REPORT', 'report', id, `Rapport mis à jour : ${updated.reference} (${updated.status})`);
    res.json({ report: updated });
  } catch (error) {
    console.error('Reports PATCH error:', error);
    res.status(500).json({ error: 'Impossible de modifier ce rapport.' });
  }
});

app.delete('/api/reports/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID invalide.' });
      return;
    }
    const dbUser = req.dbUser!;
    const isSuperOrAdmin = ['super_admin', 'admin'].includes(dbUser.role);
    const [existing] = await db.select().from(reports).where(eq(reports.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Rapport introuvable.' });
      return;
    }
    const canDeleteOwnDraft = existing.authorUserId === dbUser.id && existing.status === 'draft';
    if (!isSuperOrAdmin && !canDeleteOwnDraft) {
      res.status(403).json({ error: 'Suppression non autorisée.' });
      return;
    }
    await db.delete(reports).where(eq(reports.id, id));
    await logAudit(req, 'DELETE_REPORT', 'report', id, `Rapport supprimé : ${existing.reference}`);
    res.json({ ok: true });
  } catch (error) {
    console.error('Reports DELETE error:', error);
    res.status(500).json({ error: 'Impossible de supprimer le rapport.' });
  }
});

// ======================= GESTION & COMPTABILITÉ =======================

app.get('/api/admin/finance', requireAuth, requireRoles(FINANCE_ROLES), async (_req: AuthRequest, res: Response) => {
  try {
    const [txs, allYears, allDepts, allProjects] = await Promise.all([
      db.select().from(financeTransactions).orderBy(desc(financeTransactions.transactionDate), desc(financeTransactions.id)),
      db.select({ id: pekdevYears.id, label: pekdevYears.label, isActive: pekdevYears.isActive }).from(pekdevYears).orderBy(desc(pekdevYears.label)),
      db.select({ id: departments.id, name: departments.name }).from(departments).orderBy(departments.sortOrder),
      db.select({ id: projects.id, title: projects.title }).from(projects).orderBy(desc(projects.id)),
    ]);

    const yearMap = new Map(allYears.map((y) => [y.id, y.label]));
    const deptMap = new Map(allDepts.map((d) => [d.id, d.name]));
    const projMap = new Map(allProjects.map((p) => [p.id, p.title]));

    const enriched = txs.map((t) => ({
      ...t,
      yearLabel: t.pekdevYearId ? yearMap.get(t.pekdevYearId) || null : null,
      departmentName: t.departmentId ? deptMap.get(t.departmentId) || null : null,
      projectTitle: t.projectId ? projMap.get(t.projectId) || null : null,
    }));

    const summaryByCurrency: Record<
      string,
      { incomePaid: number; expensePaid: number; netPaid: number; incomePending: number; expensePending: number }
    > = {
      BIF: { incomePaid: 0, expensePaid: 0, netPaid: 0, incomePending: 0, expensePending: 0 },
      USD: { incomePaid: 0, expensePaid: 0, netPaid: 0, incomePending: 0, expensePending: 0 },
      EUR: { incomePaid: 0, expensePaid: 0, netPaid: 0, incomePending: 0, expensePending: 0 },
    };

    for (const t of txs) {
      if (t.paymentStatus === 'cancelled') continue;
      const bucket =
        summaryByCurrency[t.currency] ||
        (summaryByCurrency[t.currency] = {
          incomePaid: 0,
          expensePaid: 0,
          netPaid: 0,
          incomePending: 0,
          expensePending: 0,
        });
      if (t.entryType === 'income') {
        if (t.paymentStatus === 'paid') bucket.incomePaid += t.amount;
        else bucket.incomePending += t.amount;
      } else {
        if (t.paymentStatus === 'paid') bucket.expensePaid += t.amount;
        else bucket.expensePending += t.amount;
      }
      bucket.netPaid = bucket.incomePaid - bucket.expensePaid;
    }

    res.json({
      transactions: enriched,
      summaryByCurrency,
      years: allYears,
      departments: allDepts,
      projects: allProjects,
    });
  } catch (error) {
    console.error('Finance GET error:', error);
    res.status(500).json({ error: 'Impossible de charger la comptabilité.' });
  }
});

const financeSchema = z.object({
  entryType: z.enum(['income', 'expense']),
  category: z.string().trim().min(2).max(100),
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(1000).optional().default(''),
  amount: z.number().int().positive().max(2000000000),
  currency: z.enum(['BIF', 'USD', 'EUR']).default('BIF'),
  paymentMethod: z.enum(['cash', 'bank_transfer', 'mobile_money', 'card', 'other']).default('cash'),
  counterparty: z.string().trim().max(140).optional().default(''),
  paymentStatus: z.enum(['paid', 'pending', 'cancelled']).default('paid'),
  transactionDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
  pekdevYearId: z.number().int().positive().nullable().optional(),
  departmentId: z.number().int().positive().nullable().optional(),
  projectId: z.number().int().positive().nullable().optional(),
});

app.post('/api/admin/finance', requireAuth, requireRoles(FINANCE_ROLES), async (req: AuthRequest, res: Response) => {
  try {
    const parsed = financeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Écriture comptable invalide (vérifiez le montant et la date).' });
      return;
    }
    const [created] = await db
      .insert(financeTransactions)
      .values({
        reference: makeDocRef('CPT'),
        ...parsed.data,
        pekdevYearId: parsed.data.pekdevYearId ?? null,
        departmentId: parsed.data.departmentId ?? null,
        projectId: parsed.data.projectId ?? null,
        createdByUserId: req.dbUser!.id,
      })
      .returning();

    await logAudit(
      req,
      'CREATE_FINANCE_ENTRY',
      'finance',
      created.id,
      `${created.reference} · ${created.entryType === 'income' ? 'Recette' : 'Dépense'} ${created.amount} ${created.currency} — ${created.title}`,
    );
    res.status(201).json({ transaction: created });
  } catch (error) {
    console.error('Finance POST error:', error);
    res.status(500).json({ error: "Impossible d'enregistrer l'écriture comptable." });
  }
});

app.patch('/api/admin/finance/:id', requireAuth, requireRoles(FINANCE_ROLES), async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID invalide.' });
      return;
    }
    const parsed = financeSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Modifications comptables invalides.' });
      return;
    }
    const [updated] = await db
      .update(financeTransactions)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(financeTransactions.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Écriture comptable introuvable.' });
      return;
    }
    await logAudit(
      req,
      'UPDATE_FINANCE_ENTRY',
      'finance',
      id,
      `${updated.reference} modifiée (${updated.paymentStatus})`,
    );
    res.json({ transaction: updated });
  } catch (error) {
    console.error('Finance PATCH error:', error);
    res.status(500).json({ error: "Impossible de modifier l'écriture comptable." });
  }
});

app.delete('/api/admin/finance/:id', requireAuth, requireRoles(FINANCE_ROLES), async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID invalide.' });
      return;
    }
    const [deleted] = await db
      .delete(financeTransactions)
      .where(eq(financeTransactions.id, id))
      .returning();
    if (!deleted) {
      res.status(404).json({ error: 'Écriture introuvable.' });
      return;
    }
    await logAudit(req, 'DELETE_FINANCE_ENTRY', 'finance', id, `Écriture supprimée : ${deleted.reference}`);
    res.json({ ok: true });
  } catch (error) {
    console.error('Finance DELETE error:', error);
    res.status(500).json({ error: "Impossible de supprimer l'écriture." });
  }
});

app.get('/api/admin/finance/export-csv', requireAuth, requireRoles(FINANCE_ROLES), async (_req: AuthRequest, res: Response) => {
  try {
    const txs = await db
      .select()
      .from(financeTransactions)
      .orderBy(desc(financeTransactions.transactionDate), desc(financeTransactions.id));
    const header = ['Reference', 'Date', 'Type', 'Categorie', 'Libelle', 'Contrepartie', 'Montant', 'Devise', 'Paiement', 'Statut'];
    const rows = txs.map((t) =>
      [
        t.reference,
        t.transactionDate,
        t.entryType === 'income' ? 'Recette' : 'Dépense',
        t.category,
        t.title,
        t.counterparty,
        t.entryType === 'income' ? t.amount : -t.amount,
        t.currency,
        t.paymentMethod,
        t.paymentStatus,
      ]
        .map(escapeCsvCell)
        .join(','),
    );
    const csv = [header.join(','), ...rows].join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="pekdev-comptabilite.csv"');
    res.send(`\uFEFF${csv}`);
  } catch (error) {
    console.error('Finance CSV error:', error);
    res.status(500).json({ error: "Impossible d'exporter le journal comptable." });
  }
});

// ======================= PEKDEV FINANCE MANAGER (/api/pfm/*) =======================

async function logPfmAudit(
  req: AuthRequest,
  action: string,
  entityType: string,
  entityId: string | number,
  details: string,
) {
  try {
    await db.insert(pfmAuditLogs).values({
      actorUserId: req.dbUser?.id ?? null,
      actorEmail: req.dbUser?.email ?? 'system',
      action,
      entityType,
      entityId: String(entityId),
      details,
    });
  } catch (err) {
    console.error('PFM Audit log error:', err);
  }
}

async function ensurePfmSettings() {
  const existing = await db
    .select()
    .from(pfmSettings)
    .where(eq(pfmSettings.key, 'default'))
    .limit(1);
  if (existing.length > 0) return existing[0];
  const [created] = await db
    .insert(pfmSettings)
    .values({
      key: 'default',
      lowBalanceThreshold: 25000,
      historicalTarget: 87500,
      defaultCalculationMode: 'automatic',
    })
    .returning();
  return created;
}

app.get('/api/pfm/overview', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const dbUser = req.dbUser!;
    const isDg = DG_ROLES.includes(dbUser.role);
    const isFinanceStaff = FINANCE_ROLES.includes(dbUser.role);
    const isManager = ADMIN_ROLES.includes(dbUser.role);

    const [settings, allPfmMembers, allActivities, allParticipants, allCashbox, allAudits, allUsers] =
      await Promise.all([
        ensurePfmSettings(),
        db.select().from(pfmMembers).orderBy(pfmMembers.fullName),
        db.select().from(pfmActivities).orderBy(desc(pfmActivities.activityDate), desc(pfmActivities.id)),
        db.select().from(pfmActivityParticipants),
        db.select().from(pfmCashboxEntries).orderBy(desc(pfmCashboxEntries.entryDate), desc(pfmCashboxEntries.id)),
        db.select().from(pfmAuditLogs).orderBy(desc(pfmAuditLogs.createdAt)).limit(200),
        db.select({ id: users.id, email: users.email, photoUrl: users.photoUrl }).from(users),
      ]);

    const userPhotoById = new Map(allUsers.map((u) => [u.id, u.photoUrl]));
    const userPhotoByEmail = new Map(allUsers.map((u) => [u.email.toLowerCase(), u.photoUrl]));

    const myPfmMember =
      allPfmMembers.find((m) => m.userId === dbUser.id) ||
      allPfmMembers.find((m) => m.email && m.email.toLowerCase() === dbUser.email.toLowerCase()) ||
      null;

    // Enrich member stats strictly from VALIDATED activities only
    const validatedActivityIds = new Set(
      allActivities.filter((a) => a.validationStatus === 'validated').map((a) => a.id),
    );
    const memberStatsMap = new Map<
      number,
      { totalContribution: number; totalRemuneration: number; totalCommission: number; activitiesCount: number }
    >();
    for (const p of allParticipants) {
      if (!validatedActivityIds.has(p.activityId)) continue;
      const cur = memberStatsMap.get(p.pfmMemberId) ?? {
        totalContribution: 0,
        totalRemuneration: 0,
        totalCommission: 0,
        activitiesCount: 0,
      };
      cur.totalContribution += Number(p.contribution);
      cur.totalRemuneration += Number(p.remuneration);
      cur.totalCommission += Number(p.commission);
      cur.activitiesCount += 1;
      memberStatsMap.set(p.pfmMemberId, cur);
    }

    const enrichedMembers = allPfmMembers.map((m) => {
      const stats = memberStatsMap.get(m.id) ?? {
        totalContribution: 0,
        totalRemuneration: 0,
        totalCommission: 0,
        activitiesCount: 0,
      };
      const emailPhoto =
        (m.userId ? userPhotoById.get(m.userId) : null) ||
        (m.email ? userPhotoByEmail.get(m.email.toLowerCase()) : null) ||
        null;
      return {
        ...m,
        photoUrl: m.photoUrl || emailPhoto,
        emailPhotoUrl: emailPhoto,
        ...stats,
      };
    });

    const memberNameMap = new Map(enrichedMembers.map((m) => [m.id, m.fullName]));

    const enrichedActivities = allActivities.map((a) => ({
      ...a,
      participants: allParticipants
        .filter((p) => p.activityId === a.id)
        .map((p) => ({
          ...p,
          memberName: memberNameMap.get(p.pfmMemberId) ?? `Membre #${p.pfmMemberId}`,
        })),
    }));

    // Un membre ordinaire ne voit que ses propres données
    if (!isManager) {
      const mine = myPfmMember ? enrichedMembers.find((m) => m.id === myPfmMember.id) ?? null : null;
      const myActs = myPfmMember
        ? enrichedActivities.filter((a) =>
            a.participants.some((p) => p.pfmMemberId === myPfmMember.id),
          )
        : [];
      res.json({
        accessLevel: 'member',
        canManageFinance: false,
        canValidate: false,
        canAuthorizeDeficit: false,
        canManageMembers: false,
        canManageSettings: false,
        myMember: mine,
        members: mine ? [mine] : [],
        activities: myActs,
        cashbox: [],
        auditLogs: [],
        settings: {
          lowBalanceThreshold: settings.lowBalanceThreshold,
          historicalTarget: settings.historicalTarget,
          defaultCalculationMode: settings.defaultCalculationMode,
          lastBackupAt: settings.lastBackupAt,
        },
        kpis: {
          totalRevenue: 0,
          totalExpenses: 0,
          totalRemunerations: mine?.totalRemuneration ?? 0,
          totalCommissions: mine?.totalCommission ?? 0,
          totalCashboxDeposited: 0,
          totalWithdrawals: 0,
          availableBalance: 0,
          pekdevContribution: 0,
          membersContribution: mine?.totalContribution ?? 0,
          activitiesCount: mine?.activitiesCount ?? 0,
          activeMembersCount: mine ? 1 : 0,
          currentMonthActivitiesCount: 0,
          reconciliationDelta: 0,
        },
        alerts: [],
      });
      return;
    }

    const validatedActs = enrichedActivities.filter((a) => a.validationStatus === 'validated');
    const currentMonth = new Date().toISOString().slice(0, 7);

    let totalRevenue = 0n;
    let totalRemunerations = 0n;
    let totalCommissions = 0n;
    let totalActivityExpenses = 0n;
    let totalCashboxDeposited = 0n;
    let pekdevContribution = 0n;
    let membersContribution = 0n;
    let sumConsistencyErrors = 0;

    for (const a of validatedActs) {
      totalRevenue += BigInt(a.totalRevenue);
      totalRemunerations += BigInt(a.totalRemunerations);
      totalCommissions += BigInt(a.totalCommissions);
      totalActivityExpenses += BigInt(a.totalExpenses);
      totalCashboxDeposited += BigInt(a.cashboxAmount);
      pekdevContribution += BigInt(a.pekdevContribution);
      const pSum = a.participants.reduce((s, p) => s + BigInt(p.contribution), 0n);
      membersContribution += pSum;
      if (pSum + BigInt(a.pekdevContribution) !== BigInt(a.cashboxAmount)) {
        sumConsistencyErrors += 1;
      }
    }

    const activeCashbox = allCashbox.filter((e) => e.status === 'active');
    let extraIn = 0n;
    let totalOut = 0n;
    for (const e of activeCashbox) {
      if (e.category === 'activity_deposit') continue; // Déjà compté dans totalCashboxDeposited
      if (e.direction === 'in') extraIn += BigInt(e.amount);
      else totalOut += BigInt(e.amount);
    }

    const availableBalanceBI = totalCashboxDeposited + extraIn - totalOut;
    const totalExpensesBI = totalActivityExpenses + totalOut;
    const historicalTargetBI = BigInt(settings.historicalTarget || 87500);
    const reconciliationDelta = Number(totalCashboxDeposited - historicalTargetBI);

    const kpis = {
      totalRevenue: Number(totalRevenue),
      totalExpenses: Number(totalExpensesBI),
      totalRemunerations: Number(totalRemunerations),
      totalCommissions: Number(totalCommissions),
      totalCashboxDeposited: Number(totalCashboxDeposited),
      totalWithdrawals: Number(totalOut),
      availableBalance: Number(availableBalanceBI),
      pekdevContribution: Number(pekdevContribution),
      membersContribution: Number(membersContribution),
      activitiesCount: validatedActs.length,
      activeMembersCount: enrichedMembers.filter((m) => m.isActive).length,
      currentMonthActivitiesCount: validatedActs.filter((a) =>
        a.activityDate.startsWith(currentMonth),
      ).length,
      reconciliationDelta,
    };

    // Smart Alerts
    const alerts: Array<{ id: string; severity: 'critical' | 'warning' | 'info'; title: string; message: string }> = [];
    if (availableBalanceBI < 0n) {
      alerts.push({
        id: 'deficit',
        severity: 'critical',
        title: 'Déficit financier détecté',
        message: `Le solde de caisse est négatif (${kpis.availableBalance.toLocaleString('fr-FR')} FBu).`,
      });
    } else if (
      settings.lowBalanceThreshold > 0 &&
      availableBalanceBI < BigInt(settings.lowBalanceThreshold)
    ) {
      alerts.push({
        id: 'low-balance',
        severity: 'warning',
        title: 'Solde de caisse faible',
        message: `Solde actuel (${kpis.availableBalance.toLocaleString('fr-FR')} FBu) inférieur au seuil (${settings.lowBalanceThreshold.toLocaleString('fr-FR')} FBu).`,
      });
    }
    const pendingValidation = enrichedActivities.filter((a) => a.validationStatus === 'pending').length;
    if (pendingValidation > 0) {
      alerts.push({
        id: 'pending-acts',
        severity: 'info',
        title: `${pendingValidation} activité(s) en attente de validation`,
        message: 'Validez les activités en attente pour actualiser automatiquement les contributions et la caisse.',
      });
    }
    const missingRevenue = enrichedActivities.filter(
      (a) => a.validationStatus !== 'cancelled' && a.totalRevenue <= 0,
    ).length;
    if (missingRevenue > 0) {
      alerts.push({
        id: 'missing-revenue',
        severity: 'warning',
        title: `${missingRevenue} activité(s) sans recette enregistrée`,
        message: 'Vérifiez le montant de recette avant validation.',
      });
    }
    const unjustifiedOut = activeCashbox.filter(
      (e) => e.direction === 'out' && !e.receiptRef.trim() && !e.receiptImageUrl,
    ).length;
    if (unjustifiedOut > 0) {
      alerts.push({
        id: 'unjustified-expense',
        severity: 'warning',
        title: `${unjustifiedOut} sortie(s) de caisse sans justificatif`,
        message: 'Ajoutez une référence ou une photo de reçu pour assurer la transparence.',
      });
    }
    if (sumConsistencyErrors > 0) {
      alerts.push({
        id: 'split-inconsistency',
        severity: 'critical',
        title: `Incohérence de répartition (${sumConsistencyErrors})`,
        message: 'La somme des contributions ne correspond pas au montant versé en caisse sur au moins une activité.',
      });
    }
    const daysSinceBackup = settings.lastBackupAt
      ? (Date.now() - new Date(settings.lastBackupAt).getTime()) / (1000 * 60 * 60 * 24)
      : 999;
    if (daysSinceBackup >= 7) {
      alerts.push({
        id: 'backup-needed',
        severity: 'info',
        title: 'Sauvegarde nécessaire',
        message: settings.lastBackupAt
          ? 'La dernière sauvegarde date de plus de 7 jours.'
          : 'Aucune sauvegarde JSON n’a encore été exportée.',
      });
    }

    res.json({
      accessLevel: isDg ? 'dg' : isFinanceStaff ? 'treasurer' : 'manager',
      canManageFinance: isFinanceStaff,
      canValidate: isFinanceStaff,
      canAuthorizeDeficit: isDg,
      canManageMembers: isDg || isFinanceStaff,
      canManageSettings: isDg,
      myMember: myPfmMember ? enrichedMembers.find((m) => m.id === myPfmMember.id) ?? null : null,
      members: enrichedMembers,
      activities: enrichedActivities,
      cashbox: allCashbox,
      auditLogs: allAudits,
      settings,
      kpis,
      alerts,
    });
  } catch (error) {
    console.error('PFM overview error:', error);
    res.status(500).json({ error: 'Impossible de charger PEKDEV FINANCE MANAGER.' });
  }
});

app.post('/api/pfm/members', requireAuth, requireRoles(FINANCE_ROLES), async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      fullName: z.string().trim().min(2).max(160),
      nickname: z.string().trim().max(80).optional().default(''),
      phone: z.string().trim().max(40).optional().default(''),
      email: z.string().trim().max(190).optional().default(''),
      photoUrl: z.string().trim().max(1_800_000).optional().nullable(),
      roleTitle: z.string().trim().min(2).max(120).default('Membre'),
      financeRole: z.enum(['dg', 'general_manager', 'treasurer', 'member']).default('member'),
      isActive: z.boolean().optional().default(true),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Informations du membre invalides.' });
      return;
    }
    const existing = await db.select({ id: pfmMembers.id }).from(pfmMembers);
    const memberCode = `PKM-${String(existing.length + 1).padStart(3, '0')}`;
    const [created] = await db
      .insert(pfmMembers)
      .values({
        memberCode,
        fullName: parsed.data.fullName,
        nickname: parsed.data.nickname,
        phone: parsed.data.phone,
        email: parsed.data.email.toLowerCase(),
        photoUrl: sanitizeImageUrl(parsed.data.photoUrl),
        roleTitle: parsed.data.roleTitle,
        financeRole: parsed.data.financeRole,
        isActive: parsed.data.isActive,
      })
      .returning();
    await logPfmAudit(req, 'CREATE_MEMBER', 'pfm_member', created.id, `Ajout membre ${created.fullName} (${created.memberCode}).`);
    res.status(201).json({ member: created });
  } catch (error) {
    console.error('PFM create member error:', error);
    res.status(500).json({ error: 'Erreur lors de la création du membre financier.' });
  }
});

app.patch('/api/pfm/members/:id', requireAuth, requireRoles(FINANCE_ROLES), async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID membre invalide.' });
      return;
    }
    const schema = z.object({
      fullName: z.string().trim().min(2).max(160).optional(),
      nickname: z.string().trim().max(80).optional(),
      phone: z.string().trim().max(40).optional(),
      email: z.string().trim().max(190).optional(),
      photoUrl: z.string().trim().max(1_800_000).optional().nullable(),
      roleTitle: z.string().trim().min(2).max(120).optional(),
      financeRole: z.enum(['dg', 'general_manager', 'treasurer', 'member']).optional(),
      isActive: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Modifications invalides.' });
      return;
    }
    const payload: Partial<typeof pfmMembers.$inferInsert> & { updatedAt: Date } = {
      ...parsed.data,
      updatedAt: new Date(),
    };
    if (parsed.data.email !== undefined) payload.email = parsed.data.email.toLowerCase();
    if ('photoUrl' in parsed.data) payload.photoUrl = sanitizeImageUrl(parsed.data.photoUrl);

    const [updated] = await db
      .update(pfmMembers)
      .set(payload)
      .where(eq(pfmMembers.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Membre introuvable.' });
      return;
    }
    await logPfmAudit(req, 'UPDATE_MEMBER', 'pfm_member', id, `Mise à jour membre ${updated.fullName}.`);
    res.json({ member: updated });
  } catch (error) {
    console.error('PFM update member error:', error);
    res.status(500).json({ error: 'Erreur lors de la mise à jour du membre.' });
  }
});

app.post('/api/pfm/activities', requireAuth, requireRoles(FINANCE_ROLES), async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      activityDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      serviceName: z.string().trim().min(2).max(160),
      serviceCategory: z.string().trim().min(2).max(100).default('Développement Web & Mobile'),
      description: z.string().trim().max(1500).optional().default(''),
      clientName: z.string().trim().max(160).optional().default(''),
      totalRevenue: z.number().int().min(0),
      totalExpenses: z.number().int().min(0).default(0),
      calculationMode: z.enum(['automatic', 'historical']).default('automatic'),
      historicalMemberContribution: z.number().int().optional(),
      historicalPekdevContribution: z.number().int().optional(),
      paymentStatus: z.enum(['pending', 'partial', 'paid']).default('pending'),
      validateNow: z.boolean().optional().default(false),
      deficitAuthorized: z.boolean().optional().default(false),
      receiptRef: z.string().trim().max(120).optional().default(''),
      receiptImageUrl: z.string().trim().max(1_800_000).optional().nullable(),
      observations: z.string().trim().max(1000).optional().default(''),
      participants: z.array(
        z.object({
          pfmMemberId: z.number().int().positive(),
          remuneration: z.number().int().min(0).default(0),
          commission: z.number().int().min(0).default(0),
          manualContribution: z.number().int().optional(),
        }),
      ),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Vérifiez les champs de l’activité financière.' });
      return;
    }
    const d = parsed.data;
    const isDg = DG_ROLES.includes(req.dbUser!.role);

    const split = computeContributionSplit({
      totalRevenue: d.totalRevenue,
      totalExpenses: d.totalExpenses,
      participants: d.participants,
      calculationMode: d.calculationMode,
      historicalMemberContribution: d.historicalMemberContribution,
      historicalPekdevContribution: d.historicalPekdevContribution,
    });

    if (d.validateNow && split.isDeficit && !(isDg && d.deficitAuthorized)) {
      res.status(400).json({
        error: 'Activité déficitaire bloquée : seule une autorisation explicite du Directeur général permet de la valider.',
      });
      return;
    }

    const reference = makeDocRef('ACT');
    const created = await db.transaction(async (tx) => {
      const [activity] = await tx
        .insert(pfmActivities)
        .values({
          reference,
          activityDate: d.activityDate,
          serviceName: d.serviceName,
          serviceCategory: d.serviceCategory,
          description: d.description,
          clientName: d.clientName,
          totalRevenue: split.totalRevenue,
          totalRemunerations: split.totalRemunerations,
          totalCommissions: split.totalCommissions,
          totalExpenses: split.totalExpenses,
          cashboxAmount: split.cashboxAmount,
          contributorsCount: split.contributorsCount,
          memberContribution: split.memberContribution,
          pekdevContribution: split.pekdevContribution,
          calculationMode: d.calculationMode,
          paymentStatus: d.paymentStatus,
          validationStatus: d.validateNow ? 'validated' : 'pending',
          deficitAuthorized: split.isDeficit && isDg && d.deficitAuthorized,
          deficitAuthorizedBy: split.isDeficit && isDg && d.deficitAuthorized ? req.dbUser!.email : '',
          isPosted: d.validateNow,
          receiptRef: d.receiptRef,
          receiptImageUrl: sanitizeImageUrl(d.receiptImageUrl),
          observations: d.observations,
          validatedByUserId: d.validateNow ? req.dbUser!.id : null,
          validatedAt: d.validateNow ? new Date() : null,
          createdByUserId: req.dbUser!.id,
        })
        .returning();

      for (const p of split.participants) {
        await tx.insert(pfmActivityParticipants).values({
          activityId: activity.id,
          pfmMemberId: p.pfmMemberId,
          remuneration: p.remuneration,
          commission: p.commission,
          contribution: p.contribution,
        });
      }

      if (d.validateNow) {
        await tx.insert(pfmCashboxEntries).values({
          reference: makeDocRef('CAI'),
          entryDate: d.activityDate,
          direction: split.cashboxAmount >= 0 ? 'in' : 'out',
          category: 'activity_deposit',
          amount: Math.abs(split.cashboxAmount),
          description: `Versement caisse activité ${reference} — ${d.serviceName}`,
          counterparty: d.clientName || 'PEKDEV',
          receiptRef: d.receiptRef || reference,
          activityId: activity.id,
          status: 'active',
          createdByUserId: req.dbUser!.id,
        });
      }
      return activity;
    });

    await logPfmAudit(
      req,
      d.validateNow ? 'CREATE_AND_VALIDATE_ACTIVITY' : 'CREATE_ACTIVITY',
      'pfm_activity',
      created.id,
      `${reference} (${d.serviceName}) : recette ${split.totalRevenue} FBu, caisse ${split.cashboxAmount} FBu, PEKDEV ${split.pekdevContribution} FBu.`,
    );
    res.status(201).json({ activity: created, split });
  } catch (error) {
    console.error('PFM create activity error:', error);
    res.status(500).json({ error: 'Erreur transactionnelle lors de l’enregistrement de l’activité.' });
  }
});

app.post('/api/pfm/activities/:id/validate', requireAuth, requireRoles(FINANCE_ROLES), async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    const deficitAuthorized = Boolean(req.body?.deficitAuthorized);
    const isDg = DG_ROLES.includes(req.dbUser!.role);

    const result = await db.transaction(async (tx) => {
      const [activity] = await tx
        .select()
        .from(pfmActivities)
        .where(eq(pfmActivities.id, id))
        .limit(1);
      if (!activity) return { status: 404 as const, error: 'Activité introuvable.' };
      if (activity.isPosted || activity.validationStatus === 'validated') {
        return { status: 409 as const, error: 'Double comptabilisation bloquée : cette activité est déjà validée.' };
      }
      if (activity.validationStatus === 'cancelled') {
        return { status: 400 as const, error: 'Impossible de valider une activité annulée.' };
      }
      if (activity.cashboxAmount < 0 && !(isDg && deficitAuthorized)) {
        return {
          status: 400 as const,
          error: 'Activité déficitaire : autorisation explicite du Directeur général requise.',
        };
      }

      const [updated] = await tx
        .update(pfmActivities)
        .set({
          validationStatus: 'validated',
          isPosted: true,
          deficitAuthorized: activity.cashboxAmount < 0 && isDg && deficitAuthorized,
          deficitAuthorizedBy: activity.cashboxAmount < 0 && isDg && deficitAuthorized ? req.dbUser!.email : '',
          validatedByUserId: req.dbUser!.id,
          validatedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(pfmActivities.id, id))
        .returning();

      await tx.insert(pfmCashboxEntries).values({
        reference: makeDocRef('CAI'),
        entryDate: activity.activityDate,
        direction: activity.cashboxAmount >= 0 ? 'in' : 'out',
        category: 'activity_deposit',
        amount: Math.abs(activity.cashboxAmount),
        description: `Versement caisse activité ${activity.reference} — ${activity.serviceName}`,
        counterparty: activity.clientName || 'PEKDEV',
        receiptRef: activity.receiptRef || activity.reference,
        activityId: activity.id,
        status: 'active',
        createdByUserId: req.dbUser!.id,
      });

      return { status: 200 as const, activity: updated };
    });

    if (result.status !== 200) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    await logPfmAudit(req, 'VALIDATE_ACTIVITY', 'pfm_activity', id, `Validation activité ${result.activity.reference} (${result.activity.cashboxAmount} FBu).`);
    res.json({ activity: result.activity });
  } catch (error) {
    console.error('PFM validate activity error:', error);
    res.status(500).json({ error: 'Erreur lors de la validation de l’activité.' });
  }
});

app.post('/api/pfm/activities/:id/cancel', requireAuth, requireRoles(DG_ROLES), async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    const reason = String(req.body?.reason ?? 'Annulation par la direction').trim().slice(0, 300);

    await db.transaction(async (tx) => {
      await tx
        .update(pfmActivities)
        .set({ validationStatus: 'cancelled', isPosted: false, updatedAt: new Date() })
        .where(eq(pfmActivities.id, id));
      await tx
        .update(pfmCashboxEntries)
        .set({
          status: 'cancelled',
          cancelledReason: reason,
          cancelledByUserId: req.dbUser!.id,
          updatedAt: new Date(),
        })
        .where(eq(pfmCashboxEntries.activityId, id));
    });
    await logPfmAudit(req, 'CANCEL_ACTIVITY', 'pfm_activity', id, `Annulation activité #${id} : ${reason}`);
    res.json({ ok: true });
  } catch (error) {
    console.error('PFM cancel activity error:', error);
    res.status(500).json({ error: 'Impossible d’annuler cette activité.' });
  }
});

app.post('/api/pfm/cashbox', requireAuth, requireRoles(FINANCE_ROLES), async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      entryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      direction: z.enum(['in', 'out']),
      category: z.enum([
        'material_purchase',
        'admin_expense',
        'investment',
        'transfer',
        'withdrawal',
        'other_income',
        'other_expense',
      ]),
      amount: z.number().int().positive(),
      description: z.string().trim().min(2).max(500),
      counterparty: z.string().trim().max(160).optional().default(''),
      receiptRef: z.string().trim().max(120).optional().default(''),
      receiptImageUrl: z.string().trim().max(1_800_000).optional().nullable(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Veuillez renseigner tous les champs de caisse valides.' });
      return;
    }
    const d = parsed.data;
    const reference = makeDocRef('CAI');
    const [created] = await db
      .insert(pfmCashboxEntries)
      .values({
        reference,
        entryDate: d.entryDate,
        direction: d.direction,
        category: d.category,
        amount: d.amount,
        description: d.description,
        counterparty: d.counterparty,
        receiptRef: d.receiptRef,
        receiptImageUrl: sanitizeImageUrl(d.receiptImageUrl),
        status: 'active',
        createdByUserId: req.dbUser!.id,
      })
      .returning();
    await logPfmAudit(req, 'CREATE_CASHBOX_ENTRY', 'pfm_cashbox', created.id, `${reference} (${d.direction}) : ${d.amount} FBu — ${d.description}`);
    res.status(201).json({ entry: created });
  } catch (error) {
    console.error('PFM cashbox create error:', error);
    res.status(500).json({ error: 'Erreur lors de l’écriture en caisse.' });
  }
});

app.post('/api/pfm/cashbox/:id/cancel', requireAuth, requireRoles(DG_ROLES), async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    const reason = String(req.body?.reason ?? 'Annulation comptable').trim().slice(0, 300);
    const [updated] = await db
      .update(pfmCashboxEntries)
      .set({
        status: 'cancelled',
        cancelledReason: reason,
        cancelledByUserId: req.dbUser!.id,
        updatedAt: new Date(),
      })
      .where(eq(pfmCashboxEntries.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Écriture de caisse introuvable.' });
      return;
    }
    await logPfmAudit(req, 'CANCEL_CASHBOX_ENTRY', 'pfm_cashbox', id, `Annulation ${updated.reference} : ${reason}`);
    res.json({ entry: updated });
  } catch (error) {
    console.error('PFM cashbox cancel error:', error);
    res.status(500).json({ error: 'Erreur lors de l’annulation.' });
  }
});

app.patch('/api/pfm/settings', requireAuth, requireRoles(DG_ROLES), async (req: AuthRequest, res: Response) => {
  try {
    await ensurePfmSettings();
    const schema = z.object({
      lowBalanceThreshold: z.number().int().min(0).optional(),
      historicalTarget: z.number().int().min(0).optional(),
      defaultCalculationMode: z.enum(['automatic', 'historical']).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Paramètres invalides.' });
      return;
    }
    const [updated] = await db
      .update(pfmSettings)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(pfmSettings.key, 'default'))
      .returning();
    await logPfmAudit(req, 'UPDATE_SETTINGS', 'pfm_settings', 'default', 'Mise à jour des paramètres financiers.');
    res.json({ settings: updated });
  } catch (error) {
    console.error('PFM settings error:', error);
    res.status(500).json({ error: 'Impossible de mettre à jour les paramètres.' });
  }
});

app.get('/api/pfm/backup', requireAuth, requireRoles(DG_ROLES), async (req: AuthRequest, res: Response) => {
  try {
    const [settings, mems, acts, parts, cash, logs] = await Promise.all([
      ensurePfmSettings(),
      db.select().from(pfmMembers),
      db.select().from(pfmActivities),
      db.select().from(pfmActivityParticipants),
      db.select().from(pfmCashboxEntries),
      db.select().from(pfmAuditLogs).orderBy(desc(pfmAuditLogs.createdAt)),
    ]);
    await db
      .update(pfmSettings)
      .set({ lastBackupAt: new Date(), updatedAt: new Date() })
      .where(eq(pfmSettings.key, 'default'));
    await logPfmAudit(req, 'EXPORT_BACKUP', 'pfm_backup', 'json', 'Sauvegarde complète exportée.');
    res.json({
      app: 'PEKDEV FINANCE MANAGER',
      exportedAt: new Date().toISOString(),
      settings,
      members: mems,
      activities: acts,
      participants: parts,
      cashbox: cash,
      auditLogs: logs,
    });
  } catch (error) {
    console.error('PFM backup error:', error);
    res.status(500).json({ error: 'Erreur lors de la sauvegarde.' });
  }
});

// ======================= VITE / STATIC MOUNT =======================

async function startServer() {
  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env['PORT'] || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`PEKDEV server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PEKDEV server:', err);
  process.exit(1);
});
