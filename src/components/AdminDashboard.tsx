import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowUpRight,
  Briefcase,
  Building2,
  CalendarDays,
  Check,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileBarChart2,
  FileText,
  FolderKanban,
  Globe,
  LayoutDashboard,
  Loader2,
  Mail,
  MessageSquare,
  Network,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  authFetch,
  hasGmailAccessToken,
  signInWithGoogle,
} from '../lib/firebase.ts';
import { exportMembersListPdf, exportOrgChartPdf } from '../lib/pdfExport.ts';
import { DashboardBottomBar } from './DashboardBottomBar.tsx';
import { FinancePanel } from './FinancePanel.tsx';
import { ImageUploader } from './ImageUploader.tsx';
import { MessagingPanel } from './MessagingPanel.tsx';
import { ReportsPanel } from './ReportsPanel.tsx';
import type {
  ApplicationRecord,
  AuditLogRecord,
  Department,
  DocumentRecord,
  EmailLogRecord,
  MemberRecord,
  PekdevYear,
  Position,
  ProjectRecord,
  PublicStats,
  QuoteRecord,
  SiteSettings,
  TaskRecord,
} from '../types.ts';
import { DEFAULT_SITE_SETTINGS, STATUS_LABELS } from '../types.ts';

interface AdminPayload {
  years: PekdevYear[];
  departments: Department[];
  positions: Position[];
  members: MemberRecord[];
  projects: ProjectRecord[];
  tasks: TaskRecord[];
  applications: ApplicationRecord[];
  quotes: QuoteRecord[];
  emailLogs: EmailLogRecord[];
  auditLogs: AuditLogRecord[];
  documents: DocumentRecord[];
  stats: PublicStats;
  siteSettings?: SiteSettings;
  smtpConfigured: boolean;
  aiAvailable: boolean;
}

type AdminTab =
  | 'overview'
  | 'site'
  | 'members'
  | 'org'
  | 'years'
  | 'messages'
  | 'reports'
  | 'finance'
  | 'inbox'
  | 'emails'
  | 'audit';

const TASK_STATUS_LABELS: Record<string, string> = {
  todo: 'À faire',
  in_progress: 'En cours',
  review: 'En revue',
  done: 'Terminée',
};

const TASK_PRIORITY_LABELS: Record<string, string> = {
  low: 'Basse',
  medium: 'Moyenne',
  high: 'Haute',
};

const DOC_TYPE_LABELS: Record<string, string> = {
  attestation: 'Attestation de participation',
  certificate: 'Certificat de reconnaissance',
  nomination: 'Lettre de nomination',
  report: 'Rapport annuel',
  contract: 'Contrat',
};

const APP_STATUS_LABELS: Record<string, string> = {
  pending: 'En attente',
  new: 'Nouvelle',
  reviewing: 'En revue',
  accepted: 'Acceptée',
  rejected: 'Refusée',
};

const QUOTE_STATUS_LABELS: Record<string, string> = {
  new: 'Nouveau',
  contacted: 'Contacté',
  quoted: 'Devis envoyé',
  closed: 'Clôturé',
};

const PROJECT_STATUS_LABELS: Record<string, string> = {
  planned: 'Planifié',
  in_progress: 'En cours',
  completed: 'Livré',
};

const PIE_COLORS = ['#94a3b8', '#0b3c73', '#ff7a00', '#16a34a'];

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function formatDateShort(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number; color?: string }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#0d1b2b] px-3 py-2 shadow-lg text-xs">
      {label && (
        <div className="font-semibold text-[#062b55] dark:text-white mb-1">
          {label}
        </div>
      )}
      {payload.map((entry, idx) => (
        <div
          key={idx}
          className="flex items-center justify-between gap-4 text-slate-600 dark:text-slate-300"
        >
          <span>{entry.name || 'Valeur'}</span>
          <span className="font-mono-tabular font-bold text-[#062b55] dark:text-white">
            {entry.value}
          </span>
        </div>
      ))}
    </div>
  );
}

export function AdminDashboard({
  onNotify,
  onDataChanged,
  userRole,
}: {
  onNotify: (msg: string) => void;
  onDataChanged: () => void;
  userRole?: string;
}) {
  const canAccessFinance =
    !userRole || ['super_admin', 'admin', 'executive'].includes(userRole);
  const [data, setData] = useState<AdminPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<AdminTab>('overview');

  // Modals & drawers
  const [previewEmail, setPreviewEmail] = useState<EmailLogRecord | null>(null);
  const [showMemberForm, setShowMemberForm] = useState(false);
  const [editingMember, setEditingMember] = useState<MemberRecord | null>(null);
  const [showYearForm, setShowYearForm] = useState(false);
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [showProjectForm, setShowProjectForm] = useState(false);
  const [showDeptForm, setShowDeptForm] = useState(false);
  const [showDocForm, setShowDocForm] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectRecord | null>(null);
  const [editingDept, setEditingDept] = useState<Department | null>(null);
  const [editingYear, setEditingYear] = useState<PekdevYear | null>(null);

  // Filters
  const [memberSearch, setMemberSearch] = useState('');
  const [memberDeptFilter, setMemberDeptFilter] = useState('all');
  const [memberStatusFilter, setMemberStatusFilter] = useState('all');
  const [memberVisFilter, setMemberVisFilter] = useState<'all' | 'public' | 'private'>('all');

  const [taskStatusFilter, setTaskStatusFilter] = useState('all');
  const [inboxSection, setInboxSection] = useState<'applications' | 'quotes'>('applications');
  const [inboxSearch, setInboxSearch] = useState('');
  const [appStatusFilter, setAppStatusFilter] = useState('all');
  const [quoteStatusFilter, setQuoteStatusFilter] = useState('all');
  const [emailFilter, setEmailFilter] = useState<'all' | 'sent' | 'queued' | 'failed'>('all');
  const [auditSearch, setAuditSearch] = useState('');

  // PDF export state
  const [exportingMembersPdf, setExportingMembersPdf] = useState(false);
  const [exportingOrgPdf, setExportingOrgPdf] = useState(false);

  // Inline confirmations
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [confirmDeleteTaskId, setConfirmDeleteTaskId] = useState<number | null>(null);
  const [confirmDeleteProjectId, setConfirmDeleteProjectId] = useState<number | null>(null);
  const [confirmDeleteDeptId, setConfirmDeleteDeptId] = useState<number | null>(null);
  const [rolloverSourceByYear, setRolloverSourceByYear] = useState<Record<number, string>>({});
  const [savingSite, setSavingSite] = useState(false);

  // Gmail & confirmation state
  const [gmailConnected, setGmailConnected] = useState<boolean>(hasGmailAccessToken());
  const [testEmailTo, setTestEmailTo] = useState('pequenakiduga1@gmail.com');
  const [sendingEmail, setSendingEmail] = useState(false);
  const [confirmEmailAction, setConfirmEmailAction] = useState<
    | { kind: 'member'; memberId: number; to: string; subject: string }
    | { kind: 'log'; logId: number; to: string; subject: string }
    | { kind: 'test'; to: string; subject: string }
    | null
  >(null);

  // Forms
  const [memberForm, setMemberForm] = useState({
    firstName: '',
    lastName: '',
    professionalEmail: '',
    professionalPhone: '',
    biography: '',
    joinedAt: new Date().toISOString().slice(0, 10),
    status: 'active',
    isPublic: true,
    pekdevYearId: '',
    departmentId: '',
    positionId: '',
    skillsText: '',
    sendWelcomeEmail: true,
    profilePhoto: null as string | null,
  });

  const [editMemberForm, setEditMemberForm] = useState({
    displayName: '',
    status: 'active',
    professionalPhone: '',
    biography: '',
    missions: '',
    isPublic: true,
    profilePhoto: null as string | null,
  });

  const [yearForm, setYearForm] = useState({
    label: '2027-2028',
    title: 'Équipe PEKDEV — Exercice 2027-2028',
    subtitle: 'Innovation et expansion régionale.',
    startDate: '2027-09-01',
    endDate: '2028-08-31',
    theme: 'Expansion, excellence et nouveaux partenariats',
    objectives: '',
    status: 'preparation',
    isActive: false,
  });

  const [deptName, setDeptName] = useState('');
  const [deptDesc, setDeptDesc] = useState('');
  const [taskForm, setTaskForm] = useState({
    title: '',
    description: '',
    memberId: '',
    projectId: '',
    priority: 'medium',
    dueDate: '',
  });
  const [projectForm, setProjectForm] = useState({
    title: '',
    category: 'Développement Web',
    description: '',
    impactMetric: '',
    departmentId: '',
    status: 'in_progress',
    imageKey: 'services',
    isPublic: true,
  });
  const [editProjectForm, setEditProjectForm] = useState({
    title: '',
    category: '',
    description: '',
    impactMetric: '',
    status: 'in_progress',
    imageKey: 'services',
    isPublic: true,
  });
  const [editDeptForm, setEditDeptForm] = useState({
    name: '',
    description: '',
  });
  const [editYearForm, setEditYearForm] = useState({
    title: '',
    subtitle: '',
    theme: '',
    objectives: '',
    results: '',
    startDate: '',
    endDate: '',
    status: 'preparation',
  });
  const [siteForm, setSiteForm] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [docForm, setDocForm] = useState({
    memberId: '',
    documentType: 'attestation',
    title: '',
    contentSummary: '',
  });

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/admin/overview');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Accès refusé.');
      setData(json);
      if (json.siteSettings) {
        setSiteForm({ ...DEFAULT_SITE_SETTINGS, ...json.siteSettings });
      }
      setMemberForm((prev) => ({
        ...prev,
        pekdevYearId:
          prev.pekdevYearId ||
          String(json.years.find((y: PekdevYear) => y.isActive)?.id || json.years[0]?.id || ''),
        departmentId: prev.departmentId || String(json.departments[0]?.id || ''),
        positionId: prev.positionId || String(json.positions[0]?.id || ''),
      }));
      setTaskForm((prev) => ({
        ...prev,
        memberId: prev.memberId || String(json.members[0]?.id || ''),
      }));
      setProjectForm((prev) => ({
        ...prev,
        departmentId: prev.departmentId || String(json.departments[0]?.id || ''),
      }));
      setDocForm((prev) => ({
        ...prev,
        memberId: prev.memberId || String(json.members[0]?.id || ''),
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur serveur.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    setGmailConnected(hasGmailAccessToken());
  }, [tab]);

  // Derived data
  const activeYear = useMemo(
    () => data?.years.find((y) => y.isActive) || data?.years[0] || null,
    [data],
  );

  const pendingApplications = useMemo(
    () =>
      data?.applications.filter(
        (a) => a.status === 'pending' || a.status === 'new' || a.status === 'reviewing',
      ).length || 0,
    [data],
  );

  const newQuotes = useMemo(
    () => data?.quotes.filter((q) => q.status === 'new').length || 0,
    [data],
  );

  const queuedEmails = useMemo(
    () => data?.emailLogs.filter((e) => e.deliveryStatus !== 'sent').length || 0,
    [data],
  );

  const sentEmails = useMemo(
    () => data?.emailLogs.filter((e) => e.deliveryStatus === 'sent').length || 0,
    [data],
  );

  const taskBreakdown = useMemo(() => {
    const tasks = data?.tasks || [];
    const counts = { todo: 0, in_progress: 0, review: 0, done: 0 };
    for (const t of tasks) {
      if (t.status in counts) counts[t.status as keyof typeof counts] += 1;
    }
    return [
      { name: 'À faire', value: counts.todo },
      { name: 'En cours', value: counts.in_progress },
      { name: 'En revue', value: counts.review },
      { name: 'Terminées', value: counts.done },
    ];
  }, [data]);

  const deptMemberCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of data?.members || []) {
      const seen = new Set<string>();
      for (const a of m.assignments) {
        if (a.departmentName && !seen.has(a.departmentName)) {
          seen.add(a.departmentName);
          map.set(a.departmentName, (map.get(a.departmentName) || 0) + 1);
        }
      }
    }
    return map;
  }, [data]);

  const yearMemberCounts = useMemo(() => {
    const map = new Map<number, number>();
    for (const m of data?.members || []) {
      const seen = new Set<number>();
      for (const a of m.assignments) {
        if (!seen.has(a.pekdevYearId)) {
          seen.add(a.pekdevYearId);
          map.set(a.pekdevYearId, (map.get(a.pekdevYearId) || 0) + 1);
        }
      }
    }
    return map;
  }, [data]);

  const filteredMembers = useMemo(() => {
    if (!data) return [];
    const q = memberSearch.trim().toLowerCase();
    return data.members.filter((m) => {
      if (memberStatusFilter !== 'all' && m.status !== memberStatusFilter) return false;
      if (memberVisFilter === 'public' && !m.isPublic) return false;
      if (memberVisFilter === 'private' && m.isPublic) return false;
      if (
        memberDeptFilter !== 'all' &&
        !m.assignments.some((a) => String(a.departmentId) === memberDeptFilter)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        m.displayName.toLowerCase().includes(q) ||
        m.memberCode.toLowerCase().includes(q) ||
        (m.professionalEmail || '').toLowerCase().includes(q) ||
        m.assignments.some((a) => (a.departmentName || '').toLowerCase().includes(q))
      );
    });
  }, [data, memberSearch, memberDeptFilter, memberStatusFilter, memberVisFilter]);

  const filteredTasks = useMemo(() => {
    if (!data) return [];
    return data.tasks.filter((t) =>
      taskStatusFilter === 'all' ? true : t.status === taskStatusFilter,
    );
  }, [data, taskStatusFilter]);

  const filteredApplications = useMemo(() => {
    if (!data) return [];
    const q = inboxSearch.trim().toLowerCase();
    return data.applications.filter((a) => {
      if (appStatusFilter !== 'all' && a.status !== appStatusFilter) return false;
      if (!q) return true;
      return (
        a.fullName.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q) ||
        a.opportunityType.toLowerCase().includes(q) ||
        a.skills.toLowerCase().includes(q)
      );
    });
  }, [data, inboxSearch, appStatusFilter]);

  const filteredQuotes = useMemo(() => {
    if (!data) return [];
    const q = inboxSearch.trim().toLowerCase();
    return data.quotes.filter((item) => {
      if (quoteStatusFilter !== 'all' && item.status !== quoteStatusFilter) return false;
      if (!q) return true;
      return (
        item.fullName.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q) ||
        item.organization.toLowerCase().includes(q) ||
        item.serviceCategory.toLowerCase().includes(q)
      );
    });
  }, [data, inboxSearch, quoteStatusFilter]);

  const filteredEmails = useMemo(() => {
    if (!data) return [];
    return data.emailLogs.filter((e) => {
      if (emailFilter === 'all') return true;
      if (emailFilter === 'sent') return e.deliveryStatus === 'sent';
      if (emailFilter === 'failed') return e.deliveryStatus === 'failed';
      return e.deliveryStatus !== 'sent' && e.deliveryStatus !== 'failed';
    });
  }, [data, emailFilter]);

  const filteredAudits = useMemo(() => {
    if (!data) return [];
    const q = auditSearch.trim().toLowerCase();
    if (!q) return data.auditLogs;
    return data.auditLogs.filter(
      (a) =>
        a.action.toLowerCase().includes(q) ||
        a.details.toLowerCase().includes(q) ||
        a.actorEmail.toLowerCase().includes(q) ||
        a.entityType.toLowerCase().includes(q),
    );
  }, [data, auditSearch]);

  const memberNameById = useMemo(() => {
    const map = new Map<number, string>();
    for (const m of data?.members || []) map.set(m.id, m.displayName);
    return map;
  }, [data]);

  // Handlers
  const handleCreateMember = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch('/api/admin/members', {
        method: 'POST',
        body: JSON.stringify({
          firstName: memberForm.firstName,
          lastName: memberForm.lastName,
          professionalEmail: memberForm.professionalEmail,
          professionalPhone: memberForm.professionalPhone || null,
          biography: memberForm.biography,
          joinedAt: memberForm.joinedAt,
          status: memberForm.status,
          isPublic: memberForm.isPublic,
          pekdevYearId: Number(memberForm.pekdevYearId),
          departmentId: Number(memberForm.departmentId),
          positionId: Number(memberForm.positionId),
          skills: memberForm.skillsText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          sendWelcomeEmail: memberForm.sendWelcomeEmail,
          profilePhoto: memberForm.profilePhoto,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Échec.');
      const mailNote =
        json.email?.deliveryStatus === 'sent'
          ? `Email envoyé via ${json.email?.channel === 'gmail' ? 'Gmail' : 'SMTP'}.`
          : 'Email archivé dans Emails & Docs.';
      onNotify(`Membre ${json.member.displayName} créé. ${mailNote}`);
      setMemberForm((prev) => ({
        ...prev,
        firstName: '',
        lastName: '',
        professionalEmail: '',
        professionalPhone: '',
        biography: '',
        skillsText: '',
      }));
      setShowMemberForm(false);
      load(true);
      onDataChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur.');
    }
  };

  const openEditMember = (m: MemberRecord) => {
    setEditingMember(m);
    setEditMemberForm({
      displayName: m.displayName,
      status: m.status,
      professionalPhone: m.professionalPhone || '',
      biography: m.biography || '',
      missions: m.missions || '',
      isPublic: m.isPublic,
      profilePhoto: m.profilePhoto || null,
    });
  };

  const handleSaveEditMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember) return;
    try {
      const res = await authFetch(`/api/admin/members/${editingMember.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          displayName: editMemberForm.displayName,
          status: editMemberForm.status,
          professionalPhone: editMemberForm.professionalPhone || null,
          biography: editMemberForm.biography,
          missions: editMemberForm.missions,
          isPublic: editMemberForm.isPublic,
          profilePhoto: editMemberForm.profilePhoto,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Modification refusée.');
      onNotify(`Fiche de ${editMemberForm.displayName} mise à jour.`);
      setEditingMember(null);
      load(true);
      onDataChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur.');
    }
  };

  const handleTogglePublic = async (m: MemberRecord) => {
    try {
      const res = await authFetch(`/api/admin/members/${m.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isPublic: !m.isPublic }),
      });
      if (!res.ok) throw new Error();
      onNotify(`Visibilité de ${m.displayName} mise à jour.`);
      load(true);
      onDataChanged();
    } catch {
      onNotify('Erreur lors de la modification.');
    }
  };

  const handleConnectGmail = async () => {
    try {
      await signInWithGoogle();
      const connected = hasGmailAccessToken();
      setGmailConnected(connected);
      onNotify(
        connected
          ? 'Gmail connecté : les emails partiront depuis votre compte Google.'
          : 'Connexion effectuée, mais l’autorisation Gmail n’a pas été accordée.',
      );
    } catch {
      onNotify('Connexion Gmail annulée.');
    }
  };

  const handleResendEmail = (memberId: number) => {
    const member = data?.members.find((m) => m.id === memberId);
    if (!member?.professionalEmail) {
      onNotify('Adresse email du membre introuvable.');
      return;
    }
    setConfirmEmailAction({
      kind: 'member',
      memberId,
      to: member.professionalEmail,
      subject: `Invitation — Espace membre PEKDEV (${member.memberCode})`,
    });
  };

  const executeConfirmedEmail = async () => {
    if (!confirmEmailAction) return;
    setSendingEmail(true);
    try {
      if (confirmEmailAction.kind === 'member') {
        const res = await authFetch(
          `/api/admin/members/${confirmEmailAction.memberId}/send-email`,
          { method: 'POST' },
        );
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Erreur.');
        onNotify(
          json.email?.deliveryStatus === 'sent'
            ? `Email envoyé à ${confirmEmailAction.to}.`
            : 'Email enregistré en attente dans Emails & Docs.',
        );
      } else if (confirmEmailAction.kind === 'log') {
        const res = await authFetch(
          `/api/admin/emails/${confirmEmailAction.logId}/send-gmail`,
          { method: 'POST' },
        );
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Échec Gmail.');
        onNotify(`Email envoyé via Gmail à ${confirmEmailAction.to}.`);
      } else if (confirmEmailAction.kind === 'test') {
        const res = await authFetch('/api/admin/emails/test', {
          method: 'POST',
          body: JSON.stringify({ to: confirmEmailAction.to }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Échec du test.');
        onNotify(
          json.email?.deliveryStatus === 'sent'
            ? `Email de test envoyé à ${confirmEmailAction.to}.`
            : json.email?.errorMessage || 'Échec de l’envoi du test.',
        );
      }
      load(true);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur d’envoi.');
    } finally {
      setSendingEmail(false);
      setConfirmEmailAction(null);
    }
  };

  const handleDeleteMember = async (m: MemberRecord) => {
    if (confirmDeleteId !== m.id) {
      setConfirmDeleteId(m.id);
      setTimeout(() => setConfirmDeleteId((cur) => (cur === m.id ? null : cur)), 5000);
      return;
    }
    setConfirmDeleteId(null);
    try {
      const res = await authFetch(`/api/admin/members/${m.id}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erreur.');
      onNotify(`Profil ${m.displayName} supprimé.`);
      load(true);
      onDataChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur.');
    }
  };

  const handleExportMembersPdf = async () => {
    if (!data) return;
    setExportingMembersPdf(true);
    try {
      await exportMembersListPdf({
        members: filteredMembers.length > 0 && (memberSearch || memberDeptFilter !== 'all' || memberStatusFilter !== 'all' || memberVisFilter !== 'all')
          ? filteredMembers
          : data.members,
        yearLabel: activeYear?.label || '2025-2026',
        subtitle: 'Liste officielle administrative des membres PEKDEV',
        includePrivateContact: true,
        totalDepartments: data.departments.length,
      });
      onNotify('Liste officielle des membres exportée en PDF.');
    } catch {
      onNotify('Impossible de générer le PDF des membres.');
    } finally {
      setExportingMembersPdf(false);
    }
  };

  const handleExportOrgPdf = async () => {
    if (!data) return;
    setExportingOrgPdf(true);
    try {
      await exportOrgChartPdf({
        departments: data.departments,
        members: data.members,
        yearLabel: activeYear?.label || '2025-2026',
        yearId: activeYear?.id ?? 0,
        yearTitle: activeYear?.title,
      });
      onNotify('Organigramme officiel PEKDEV exporté en PDF.');
    } catch {
      onNotify('Impossible de générer le PDF de l’organigramme.');
    } finally {
      setExportingOrgPdf(false);
    }
  };

  const handleExportCsv = async () => {
    try {
      const res = await authFetch('/api/admin/members/export-csv');
      if (!res.ok) throw new Error();
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'pekdev-membres.csv';
      a.click();
      URL.revokeObjectURL(url);
      onNotify('Export CSV téléchargé.');
    } catch {
      onNotify("Impossible d'exporter le CSV.");
    }
  };

  const handleCreateYear = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch('/api/admin/years', {
        method: 'POST',
        body: JSON.stringify(yearForm),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erreur.');
      onNotify(`Exercice ${json.year.label} créé.`);
      setShowYearForm(false);
      load(true);
      onDataChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur.');
    }
  };

  const handleActivateYear = async (y: PekdevYear) => {
    try {
      const res = await authFetch(`/api/admin/years/${y.id}/activate`, {
        method: 'PATCH',
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erreur.');
      onNotify(`Exercice ${y.label} défini comme exercice actif.`);
      load(true);
      onDataChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur.');
    }
  };

  const handleRollover = async (targetYearId: number, sourceYearId: number) => {
    try {
      const res = await authFetch(`/api/admin/years/${targetYearId}/rollover`, {
        method: 'POST',
        body: JSON.stringify({ sourceYearId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erreur.');
      onNotify(`${json.copied} membre(s) reconduit(s) avec succès.`);
      load(true);
      onDataChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur.');
    }
  };

  const handleSaveSiteSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSite(true);
    try {
      const res = await authFetch('/api/admin/site-settings', {
        method: 'PATCH',
        body: JSON.stringify(siteForm),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Enregistrement refusé.');
      if (json.siteSettings) {
        setSiteForm({ ...DEFAULT_SITE_SETTINGS, ...json.siteSettings });
      }
      onNotify('Contenu du site public mis à jour immédiatement.');
      load(true);
      onDataChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur.');
    } finally {
      setSavingSite(false);
    }
  };

  const openEditYear = (y: PekdevYear) => {
    setEditingYear(y);
    setEditYearForm({
      title: y.title,
      subtitle: y.subtitle || '',
      theme: y.theme,
      objectives: y.objectives || '',
      results: y.results || '',
      startDate: y.startDate,
      endDate: y.endDate,
      status: y.status || 'preparation',
    });
  };

  const handleSaveEditYear = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingYear) return;
    try {
      const res = await authFetch(`/api/admin/years/${editingYear.id}`, {
        method: 'PATCH',
        body: JSON.stringify(editYearForm),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Modification refusée.');
      onNotify(`Exercice ${editingYear.label} mis à jour.`);
      setEditingYear(null);
      load(true);
      onDataChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur.');
    }
  };

  const handleCreateDept = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch('/api/admin/departments', {
        method: 'POST',
        body: JSON.stringify({ name: deptName, description: deptDesc }),
      });
      if (!res.ok) throw new Error();
      setDeptName('');
      setDeptDesc('');
      setShowDeptForm(false);
      onNotify('Département ajouté.');
      load(true);
      onDataChanged();
    } catch {
      onNotify('Erreur lors de la création.');
    }
  };

  const openEditDept = (d: Department) => {
    setEditingDept(d);
    setEditDeptForm({ name: d.name, description: d.description || '' });
  };

  const handleSaveEditDept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDept) return;
    try {
      const res = await authFetch(`/api/admin/departments/${editingDept.id}`, {
        method: 'PATCH',
        body: JSON.stringify(editDeptForm),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Modification refusée.');
      onNotify(`Département « ${editDeptForm.name} » mis à jour.`);
      setEditingDept(null);
      load(true);
      onDataChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur.');
    }
  };

  const handleDeleteDept = async (d: Department) => {
    if (confirmDeleteDeptId !== d.id) {
      setConfirmDeleteDeptId(d.id);
      setTimeout(() => setConfirmDeleteDeptId((cur) => (cur === d.id ? null : cur)), 5000);
      return;
    }
    setConfirmDeleteDeptId(null);
    try {
      const res = await authFetch(`/api/admin/departments/${d.id}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Suppression impossible.');
      onNotify(`Département « ${d.name} » supprimé.`);
      load(true);
      onDataChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur.');
    }
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch('/api/admin/projects', {
        method: 'POST',
        body: JSON.stringify({
          title: projectForm.title,
          category: projectForm.category,
          description: projectForm.description,
          impactMetric: projectForm.impactMetric,
          departmentId: projectForm.departmentId ? Number(projectForm.departmentId) : null,
          pekdevYearId: activeYear?.id || null,
          status: projectForm.status,
          imageKey: projectForm.imageKey,
          isPublic: projectForm.isPublic,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erreur.');
      setProjectForm((p) => ({
        ...p,
        title: '',
        description: '',
        impactMetric: '',
        isPublic: true,
      }));
      setShowProjectForm(false);
      onNotify(`Projet « ${json.project.title} » ajouté.`);
      load(true);
      onDataChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur.');
    }
  };

  const openEditProject = (p: ProjectRecord) => {
    setEditingProject(p);
    setEditProjectForm({
      title: p.title,
      category: p.category,
      description: p.description,
      impactMetric: p.impactMetric || '',
      status: p.status,
      imageKey: p.imageKey || 'services',
      isPublic: p.isPublic,
    });
  };

  const handleSaveEditProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProject) return;
    try {
      const res = await authFetch(`/api/admin/projects/${editingProject.id}`, {
        method: 'PATCH',
        body: JSON.stringify(editProjectForm),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Modification refusée.');
      onNotify(`Projet « ${editProjectForm.title} » mis à jour.`);
      setEditingProject(null);
      load(true);
      onDataChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur.');
    }
  };

  const handleToggleProjectPublic = async (p: ProjectRecord) => {
    try {
      const res = await authFetch(`/api/admin/projects/${p.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isPublic: !p.isPublic }),
      });
      if (!res.ok) throw new Error();
      onNotify(`Visibilité de « ${p.title} » mise à jour.`);
      load(true);
      onDataChanged();
    } catch {
      onNotify('Erreur lors de la modification.');
    }
  };

  const handleDeleteProject = async (p: ProjectRecord) => {
    if (confirmDeleteProjectId !== p.id) {
      setConfirmDeleteProjectId(p.id);
      setTimeout(() => setConfirmDeleteProjectId((cur) => (cur === p.id ? null : cur)), 5000);
      return;
    }
    setConfirmDeleteProjectId(null);
    try {
      const res = await authFetch(`/api/admin/projects/${p.id}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Suppression impossible.');
      onNotify(`Projet « ${p.title} » supprimé.`);
      load(true);
      onDataChanged();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur.');
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch('/api/admin/tasks', {
        method: 'POST',
        body: JSON.stringify({
          title: taskForm.title,
          description: taskForm.description,
          memberId: Number(taskForm.memberId),
          projectId: taskForm.projectId ? Number(taskForm.projectId) : null,
          priority: taskForm.priority,
          dueDate: taskForm.dueDate || null,
        }),
      });
      if (!res.ok) throw new Error();
      setTaskForm((p) => ({ ...p, title: '', description: '', dueDate: '' }));
      setShowTaskForm(false);
      onNotify('Mission assignée et notification envoyée.');
      load(true);
    } catch {
      onNotify('Erreur lors de la création de la mission.');
    }
  };

  const handleAdminTaskStatus = async (task: TaskRecord, status: string) => {
    try {
      const res = await authFetch(`/api/member/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          progressPct: status === 'done' ? 100 : status === 'todo' ? 0 : task.progressPct,
        }),
      });
      if (!res.ok) throw new Error();
      onNotify('Statut de la mission mis à jour.');
      load(true);
    } catch {
      onNotify('Impossible de mettre à jour la mission.');
    }
  };

  const handleDeleteTask = async (taskId: number) => {
    if (confirmDeleteTaskId !== taskId) {
      setConfirmDeleteTaskId(taskId);
      setTimeout(() => setConfirmDeleteTaskId((cur) => (cur === taskId ? null : cur)), 5000);
      return;
    }
    setConfirmDeleteTaskId(null);
    try {
      const res = await authFetch(`/api/admin/tasks/${taskId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error();
      onNotify('Mission supprimée.');
      load(true);
    } catch {
      onNotify('Impossible de supprimer la mission.');
    }
  };

  const handleIssueDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch('/api/admin/documents', {
        method: 'POST',
        body: JSON.stringify({
          memberId: Number(docForm.memberId),
          documentType: docForm.documentType,
          title: docForm.title,
          contentSummary: docForm.contentSummary,
          visibility: 'private',
        }),
      });
      if (!res.ok) throw new Error();
      setDocForm((p) => ({ ...p, title: '', contentSummary: '' }));
      setShowDocForm(false);
      onNotify('Document officiel émis et ajouté à l’espace membre.');
      load(true);
    } catch {
      onNotify('Erreur lors de l’émission.');
    }
  };

  const handleApplicationStatus = async (id: number, status: string) => {
    try {
      const res = await authFetch(`/api/admin/applications/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error();
      onNotify(`Candidature mise à jour (${APP_STATUS_LABELS[status] || status}).`);
      load(true);
    } catch {
      onNotify('Erreur.');
    }
  };

  const handleQuoteStatus = async (id: number, status: string) => {
    try {
      const res = await authFetch(`/api/admin/quotes/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error();
      onNotify('Statut du devis mis à jour.');
      load(true);
    } catch {
      onNotify('Erreur.');
    }
  };

  // Loading Skeleton
  if (loading) {
    return (
      <div className="space-y-5 animate-pulse">
        <div className="h-28 rounded-2xl bg-slate-200/80 dark:bg-white/10" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-2xl bg-slate-200/70 dark:bg-white/8" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="h-72 rounded-2xl bg-slate-200/70 dark:bg-white/8" />
          <div className="h-72 rounded-2xl bg-slate-200/70 dark:bg-white/8" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-red-200 dark:border-red-900 p-8 text-sm text-red-700 dark:text-red-300 flex items-center justify-between gap-4">
        <span>{error || 'Accès administrateur indisponible.'}</span>
        <button
          type="button"
          onClick={() => load()}
          className="rounded-lg bg-red-600 hover:bg-red-700 px-4 py-2 text-xs font-bold text-white whitespace-nowrap shrink-0"
        >
          Réessayer
        </button>
      </div>
    );
  }

  const TABS: Array<{ id: AdminTab; label: string; count?: number }> = [
    { id: 'overview', label: "Vue d'ensemble" },
    { id: 'site', label: 'Site public' },
    { id: 'members', label: 'Membres', count: data.members.length },
    { id: 'org', label: 'Org. & Missions', count: data.tasks.length },
    { id: 'years', label: 'Exercices', count: data.years.length },
    { id: 'messages', label: 'Messagerie' },
    { id: 'reports', label: 'Rapports' },
    ...(canAccessFinance ? [{ id: 'finance' as AdminTab, label: 'Comptabilité' }] : []),
    { id: 'inbox', label: 'Boîte de réception', count: pendingApplications + newQuotes },
    { id: 'emails', label: 'Emails & Docs', count: data.emailLogs.length },
    { id: 'audit', label: 'Journal d’audit', count: data.auditLogs.length },
  ];

  const activeTabLabel = TABS.find((t) => t.id === tab)?.label || '';
  const inputCls =
    'w-full rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-3.5 py-2 text-sm text-[#062b55] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#ff7a00]/40 focus:border-[#ff7a00] transition-colors';
  const labelCls = 'block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5';

  return (
    <div className="space-y-5">
      {/* Executive Header */}
      <section className="rounded-2xl bg-[#062b55] text-white p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 border border-white/10">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <span className="font-semibold text-orange-300">Administration</span>
            <span aria-hidden="true">/</span>
            <span>{activeTabLabel}</span>
            {activeYear && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">Exercice {activeYear.label}</span>
              </>
            )}
          </div>
          <h1 className="mt-1 font-display text-2xl md:text-[28px] font-extrabold tracking-tight text-balance">
            Pilotage PEKDEV
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={exportingMembersPdf}
            onClick={handleExportMembersPdf}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-60 px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            {exportingMembersPdf ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileText className="h-3.5 w-3.5" />
            )}
            <span>Membres PDF</span>
          </button>
          <button
            type="button"
            disabled={exportingOrgPdf}
            onClick={handleExportOrgPdf}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-60 px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            {exportingOrgPdf ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Network className="h-3.5 w-3.5" />
            )}
            <span>Organigramme PDF</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/20 px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() => load(true)}
            disabled={refreshing}
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-[#ff7a00] hover:bg-[#ff9d2e] disabled:opacity-60 px-3.5 py-2 text-xs font-bold text-white transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? 'Mise à jour…' : 'Actualiser'}</span>
          </button>
        </div>
      </section>

      {/* Single-line scrollable tabs */}
      <nav
        aria-label="Sections d'administration"
        className="flex items-center gap-1 overflow-x-auto p-1 rounded-xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10"
      >
        {TABS.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#062b55] text-white dark:bg-[#ff7a00]'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/8 hover:text-[#062b55] dark:hover:text-white'
              }`}
            >
              <span>{t.label}</span>
              {t.count !== undefined && (
                <span
                  className={`font-mono-tabular text-[11px] ${
                    active ? 'text-white/80' : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {t.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* ================= TAB: OVERVIEW ================= */}
      {tab === 'overview' && (
        <div className="space-y-5">
          {/* Unified 4-column KPI strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 dark:divide-white/10 overflow-hidden">
            {[
              {
                label: 'Membres officiels',
                val: data.stats.totalMembers,
                sub: `${data.stats.activeMembers} actif${data.stats.activeMembers > 1 ? 's' : ''} · ${data.departments.length} départements`,
                icon: Users,
                target: 'members' as AdminTab,
              },
              {
                label: 'Missions & Projets',
                val: data.tasks.length,
                sub: `${data.projects.length} projet${data.projects.length > 1 ? 's' : ''} · ${data.tasks.filter((t) => t.status === 'done').length} terminée${data.tasks.filter((t) => t.status === 'done').length > 1 ? 's' : ''}`,
                icon: FolderKanban,
                target: 'org' as AdminTab,
              },
              {
                label: 'Candidatures & Devis',
                val: data.applications.length + data.quotes.length,
                sub: `${pendingApplications} candidature${pendingApplications > 1 ? 's' : ''} · ${newQuotes} nouveau${newQuotes > 1 ? 'x' : ''} devis`,
                icon: FileText,
                target: 'inbox' as AdminTab,
              },
              {
                label: 'Communications',
                val: data.emailLogs.length,
                sub: `${sentEmails} envoyé${sentEmails > 1 ? 's' : ''} · ${queuedEmails} en attente`,
                icon: Mail,
                target: 'emails' as AdminTab,
              },
            ].map((k) => {
              const Icon = k.icon;
              return (
                <button
                  key={k.label}
                  type="button"
                  onClick={() => setTab(k.target)}
                  className="group p-5 text-left hover:bg-slate-50/80 dark:hover:bg-white/[0.03] transition-colors flex flex-col justify-between gap-3"
                >
                  <div className="flex items-center justify-between gap-2 text-slate-500 dark:text-slate-400">
                    <span className="text-xs font-medium">{k.label}</span>
                    <Icon className="h-4 w-4 text-slate-400 group-hover:text-[#ff7a00] transition-colors" />
                  </div>
                  <div>
                    <div className="font-display text-3xl font-extrabold text-[#062b55] dark:text-white tabular-nums tracking-tight">
                      {k.val}
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="truncate">{k.sub}</span>
                      <ArrowUpRight className="h-3.5 w-3.5 opacity-0 group-hover:opacity-100 text-[#ff7a00] transition-opacity shrink-0" />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Action attention strip (only rendered when there are real pending items) */}
          {(pendingApplications > 0 || newQuotes > 0 || queuedEmails > 0) && (
            <div className="rounded-xl bg-[#fff6ea] dark:bg-[#ff7a00]/10 border border-[#ff7a00]/25 px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="text-[#062b55] dark:text-orange-100 font-medium">
                À traiter :{' '}
                {[
                  pendingApplications > 0
                    ? `${pendingApplications} candidature${pendingApplications > 1 ? 's' : ''} en attente`
                    : null,
                  newQuotes > 0 ? `${newQuotes} nouveau${newQuotes > 1 ? 'x' : ''} devis` : null,
                  queuedEmails > 0 ? `${queuedEmails} email${queuedEmails > 1 ? 's' : ''} non envoyé${queuedEmails > 1 ? 's' : ''}` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
              <div className="flex items-center gap-4 shrink-0">
                {(pendingApplications > 0 || newQuotes > 0) && (
                  <button
                    type="button"
                    onClick={() => setTab('inbox')}
                    className="font-bold text-[#ff7a00] hover:underline whitespace-nowrap"
                  >
                    Ouvrir la boîte de réception
                  </button>
                )}
                {queuedEmails > 0 && (
                  <button
                    type="button"
                    onClick={() => setTab('emails')}
                    className="font-bold text-[#062b55] dark:text-orange-300 hover:underline whitespace-nowrap"
                  >
                    Gérer les emails
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-6">
              <div className="flex items-baseline justify-between gap-2 mb-4">
                <h2 className="font-display text-sm font-bold text-[#062b55] dark:text-white">
                  Effectifs par exercice
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {data.years.length} exercice{data.years.length > 1 ? 's' : ''}
                </span>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.stats.membersByYear} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(100,116,139,0.18)" />
                    <XAxis dataKey="year" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(6,43,85,0.05)' }} />
                    <Bar dataKey="count" name="Membres" fill="#062b55" radius={[6, 6, 0, 0]} maxBarSize={56} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-6">
              <div className="flex items-baseline justify-between gap-2 mb-4">
                <h2 className="font-display text-sm font-bold text-[#062b55] dark:text-white">
                  Répartition par département
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Exercice actif
                </span>
              </div>
              {data.stats.membersByDepartment.length === 0 ? (
                <div className="h-64 flex items-center justify-center text-xs text-slate-500">
                  Aucune affectation enregistrée pour l&apos;exercice actif.
                </div>
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={data.stats.membersByDepartment}
                      layout="vertical"
                      margin={{ top: 4, right: 18, left: 10, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="rgba(100,116,139,0.18)" />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                      <YAxis
                        type="category"
                        dataKey="department"
                        width={160}
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(255,122,0,0.06)' }} />
                      <Bar dataKey="count" name="Membres" fill="#ff7a00" radius={[0, 6, 6, 0]} maxBarSize={28} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Operational summary & recent audit */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-6">
              <div className="flex items-center justify-between gap-2 mb-4">
                <h2 className="font-display text-sm font-bold text-[#062b55] dark:text-white">
                  Avancement des missions
                </h2>
                <button
                  type="button"
                  onClick={() => setTab('org')}
                  className="text-xs font-semibold text-[#ff7a00] hover:underline"
                >
                  Voir tout
                </button>
              </div>
              {data.tasks.length === 0 ? (
                <div className="py-10 text-center space-y-3">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Aucune mission assignée pour le moment.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setTab('org');
                      setShowTaskForm(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#062b55] hover:bg-[#0b3c73] px-3.5 py-2 text-xs font-bold text-white"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Assigner une mission</span>
                  </button>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row items-center gap-4">
                  <div className="h-44 w-44 shrink-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={taskBreakdown.filter((d) => d.value > 0)}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={46}
                          outerRadius={70}
                          paddingAngle={2}
                        >
                          {taskBreakdown
                            .filter((d) => d.value > 0)
                            .map((entry, idx) => {
                              const colorIdx = taskBreakdown.findIndex((b) => b.name === entry.name);
                              return <Cell key={idx} fill={PIE_COLORS[colorIdx] || '#062b55'} />;
                            })}
                        </Pie>
                        <Tooltip content={<ChartTooltip />} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="flex-1 w-full space-y-2.5 text-xs">
                    {taskBreakdown.map((item, idx) => (
                      <div key={item.name} className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                          <span
                            className="h-2.5 w-2.5 rounded-xs shrink-0"
                            style={{ backgroundColor: PIE_COLORS[idx] }}
                            aria-hidden="true"
                          />
                          <span>{item.name}</span>
                        </div>
                        <span className="font-mono-tabular font-bold text-[#062b55] dark:text-white">
                          {item.value}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-6">
              <div className="flex items-center justify-between gap-2 mb-4">
                <h2 className="font-display text-sm font-bold text-[#062b55] dark:text-white">
                  Activité récente
                </h2>
                <button
                  type="button"
                  onClick={() => setTab('audit')}
                  className="text-xs font-semibold text-[#ff7a00] hover:underline"
                >
                  Journal complet
                </button>
              </div>
              {data.auditLogs.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">
                  Aucune activité enregistrée.
                </p>
              ) : (
                <div className="divide-y divide-slate-200/70 dark:divide-white/8">
                  {data.auditLogs.slice(0, 6).map((log) => (
                    <div
                      key={log.id}
                      className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                    >
                      <div className="min-w-0 truncate">
                        <span className="font-mono-tabular font-semibold text-[#ff7a00]">
                          {log.action}
                        </span>
                        <span className="mx-1.5 text-slate-300 dark:text-slate-600">·</span>
                        <span className="text-slate-700 dark:text-slate-200">{log.details}</span>
                      </div>
                      <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 font-mono-tabular text-[11px]">
                        {formatDateTime(log.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Quick actions row */}
          <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-5 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Actions rapides de direction
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setTab('members');
                  setShowMemberForm(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#062b55] hover:bg-[#0b3c73] dark:bg-white/10 dark:hover:bg-white/20 px-3.5 py-2 text-xs font-semibold text-white transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Nouveau membre</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('org');
                  setShowTaskForm(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/15 hover:bg-slate-50 dark:hover:bg-white/8 px-3.5 py-2 text-xs font-semibold text-[#062b55] dark:text-slate-100 transition-colors"
              >
                <FolderKanban className="h-3.5 w-3.5" />
                <span>Assigner une mission</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('emails');
                  setShowDocForm(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/15 hover:bg-slate-50 dark:hover:bg-white/8 px-3.5 py-2 text-xs font-semibold text-[#062b55] dark:text-slate-100 transition-colors"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>Émettre un document</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('site')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/15 hover:bg-slate-50 dark:hover:bg-white/8 px-3.5 py-2 text-xs font-semibold text-[#062b55] dark:text-slate-100 transition-colors"
              >
                <Globe className="h-3.5 w-3.5" />
                <span>Modifier le site public</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('years');
                  setShowYearForm(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/15 hover:bg-slate-50 dark:hover:bg-white/8 px-3.5 py-2 text-xs font-semibold text-[#062b55] dark:text-slate-100 transition-colors"
              >
                <CalendarDays className="h-3.5 w-3.5" />
                <span>Nouvel exercice</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('messages')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/15 hover:bg-slate-50 dark:hover:bg-white/8 px-3.5 py-2 text-xs font-semibold text-[#062b55] dark:text-slate-100 transition-colors"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>Messagerie</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('reports')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/15 hover:bg-slate-50 dark:hover:bg-white/8 px-3.5 py-2 text-xs font-semibold text-[#062b55] dark:text-slate-100 transition-colors"
              >
                <FileBarChart2 className="h-3.5 w-3.5" />
                <span>Rapports</span>
              </button>
              {canAccessFinance && (
                <button
                  type="button"
                  onClick={() => setTab('finance')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#ff7a00] hover:bg-[#ff9d2e] px-3.5 py-2 text-xs font-semibold text-white transition-colors"
                >
                  <Wallet className="h-3.5 w-3.5" />
                  <span>Comptabilité</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB: PUBLIC SITE SETTINGS ================= */}
      {tab === 'site' && (
        <form onSubmit={handleSaveSiteSettings} className="space-y-5">
          <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-bold text-[#062b55] dark:text-white flex items-center gap-2">
                <Globe className="h-4 w-4 text-[#ff7a00]" />
                <span>Édition complète du site public</span>
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Toutes les modifications enregistrées ici s&apos;affichent immédiatement pour les visiteurs non connectés.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setSiteForm(DEFAULT_SITE_SETTINGS)}
                className="rounded-lg border border-slate-200 dark:border-white/15 hover:bg-slate-100 dark:hover:bg-white/10 px-3.5 py-2 text-xs font-semibold text-slate-600 dark:text-slate-200 whitespace-nowrap"
              >
                Valeurs par défaut
              </button>
              <button
                type="submit"
                disabled={savingSite}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#ff7a00] hover:bg-[#ff9d2e] disabled:opacity-60 px-4 py-2 text-xs font-bold text-white whitespace-nowrap"
              >
                {savingSite ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                <span>{savingSite ? 'Enregistrement…' : 'Publier les changements'}</span>
              </button>
            </div>
          </div>

          <section className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-6 space-y-4">
            <h3 className="font-display text-sm font-bold text-[#062b55] dark:text-white">
              Identité &amp; coordonnées publiques
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className={labelCls}>Nom de l&apos;entreprise</label>
                <input
                  required
                  value={siteForm.companyName}
                  onChange={(e) => setSiteForm({ ...siteForm, companyName: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Signature</label>
                <input
                  required
                  value={siteForm.signature}
                  onChange={(e) => setSiteForm({ ...siteForm, signature: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Slogan</label>
                <input
                  value={siteForm.slogan}
                  onChange={(e) => setSiteForm({ ...siteForm, slogan: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Localisation</label>
                <input
                  value={siteForm.location}
                  onChange={(e) => setSiteForm({ ...siteForm, location: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Numéro WhatsApp (format international)</label>
                <input
                  value={siteForm.whatsappNumber}
                  onChange={(e) => setSiteForm({ ...siteForm, whatsappNumber: e.target.value })}
                  placeholder="25761000000"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Email public (pied de page, optionnel)</label>
                <input
                  value={siteForm.contactEmail}
                  onChange={(e) => setSiteForm({ ...siteForm, contactEmail: e.target.value })}
                  placeholder="contact@pekdev.bi"
                  className={inputCls}
                />
              </div>
              <div className="md:col-span-2 lg:col-span-3">
                <label className={labelCls}>Téléphone public (pied de page, optionnel)</label>
                <input
                  value={siteForm.contactPhone}
                  onChange={(e) => setSiteForm({ ...siteForm, contactPhone: e.target.value })}
                  placeholder="+257 …"
                  className={inputCls}
                />
              </div>
            </div>
          </section>

          <section className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-6 space-y-4">
            <h3 className="font-display text-sm font-bold text-[#062b55] dark:text-white">
              Page d&apos;accueil (Hero &amp; Appel à l&apos;action)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className={labelCls}>Surtitre (Kicker)</label>
                <input
                  value={siteForm.heroKicker}
                  onChange={(e) => setSiteForm({ ...siteForm, heroKicker: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Sous-titre bannière photo</label>
                <input
                  value={siteForm.heroBannerSubtitle}
                  onChange={(e) => setSiteForm({ ...siteForm, heroBannerSubtitle: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Titre principal</label>
                <input
                  value={siteForm.heroTitle}
                  onChange={(e) => setSiteForm({ ...siteForm, heroTitle: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Mot mis en avant (orange)</label>
                <input
                  value={siteForm.heroTitleAccent}
                  onChange={(e) => setSiteForm({ ...siteForm, heroTitleAccent: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div className="md:col-span-2">
                <label className={labelCls}>Description principale</label>
                <textarea
                  rows={3}
                  value={siteForm.heroDescription}
                  onChange={(e) => setSiteForm({ ...siteForm, heroDescription: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Titre bannière d&apos;appel à l&apos;action</label>
                <input
                  value={siteForm.ctaTitle}
                  onChange={(e) => setSiteForm({ ...siteForm, ctaTitle: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Description appel à l&apos;action</label>
                <textarea
                  rows={2}
                  value={siteForm.ctaDescription}
                  onChange={(e) => setSiteForm({ ...siteForm, ctaDescription: e.target.value })}
                  className={inputCls}
                />
              </div>
            </div>
          </section>

          <section className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-6 space-y-4">
            <h3 className="font-display text-sm font-bold text-[#062b55] dark:text-white">
              À propos &amp; introduction de l&apos;équipe
            </h3>
            <div>
              <label className={labelCls}>Présentation de l&apos;entreprise</label>
              <textarea
                rows={3}
                value={siteForm.aboutIntro}
                onChange={(e) => setSiteForm({ ...siteForm, aboutIntro: e.target.value })}
                className={inputCls}
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className={labelCls}>Mission</label>
                <textarea
                  rows={3}
                  value={siteForm.aboutMission}
                  onChange={(e) => setSiteForm({ ...siteForm, aboutMission: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Vision</label>
                <textarea
                  rows={3}
                  value={siteForm.aboutVision}
                  onChange={(e) => setSiteForm({ ...siteForm, aboutVision: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Valeurs</label>
                <textarea
                  rows={3}
                  value={siteForm.aboutValues}
                  onChange={(e) => setSiteForm({ ...siteForm, aboutValues: e.target.value })}
                  className={inputCls}
                />
              </div>
            </div>
            <div>
              <label className={labelCls}>Texte d&apos;introduction de la page Notre équipe</label>
              <textarea
                rows={2}
                value={siteForm.teamIntro}
                onChange={(e) => setSiteForm({ ...siteForm, teamIntro: e.target.value })}
                className={inputCls}
              />
            </div>
          </section>

          <section className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-6 space-y-4">
            <h3 className="font-display text-sm font-bold text-[#062b55] dark:text-white">
              Mentions légales publiques
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className={labelCls}>Politique de confidentialité</label>
                <textarea
                  rows={4}
                  value={siteForm.privacyText}
                  onChange={(e) => setSiteForm({ ...siteForm, privacyText: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Conditions d&apos;utilisation</label>
                <textarea
                  rows={4}
                  value={siteForm.termsText}
                  onChange={(e) => setSiteForm({ ...siteForm, termsText: e.target.value })}
                  className={inputCls}
                />
              </div>
            </div>
            <div className="pt-3 border-t border-slate-200/70 dark:border-white/10 flex justify-end">
              <button
                type="submit"
                disabled={savingSite}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#ff7a00] hover:bg-[#ff9d2e] disabled:opacity-60 px-5 py-2.5 text-xs font-bold text-white"
              >
                {savingSite ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                <span>{savingSite ? 'Enregistrement…' : 'Publier les changements'}</span>
              </button>
            </div>
          </section>
        </form>
      )}

      {/* ================= TAB: MEMBERS CRUD ================= */}
      {tab === 'members' && (
        <div className="space-y-5">
          {/* Toolbar */}
          <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  placeholder="Rechercher nom, matricule, email…"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  className={`${inputCls} pl-9`}
                />
              </div>
              <select
                value={memberDeptFilter}
                onChange={(e) => setMemberDeptFilter(e.target.value)}
                aria-label="Filtrer par département"
                className="rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-3 py-2 text-xs font-medium text-[#062b55] dark:text-slate-100"
              >
                <option value="all">Tous les départements</option>
                {data.departments.map((d) => (
                  <option key={d.id} value={String(d.id)}>
                    {d.name}
                  </option>
                ))}
              </select>
              <select
                value={memberStatusFilter}
                onChange={(e) => setMemberStatusFilter(e.target.value)}
                aria-label="Filtrer par statut"
                className="rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-3 py-2 text-xs font-medium text-[#062b55] dark:text-slate-100"
              >
                <option value="all">Tous les statuts</option>
                {Object.entries(STATUS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <select
                value={memberVisFilter}
                onChange={(e) => setMemberVisFilter(e.target.value as 'all' | 'public' | 'private')}
                aria-label="Filtrer par visibilité"
                className="rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-3 py-2 text-xs font-medium text-[#062b55] dark:text-slate-100"
              >
                <option value="all">Toute visibilité</option>
                <option value="public">Publics</option>
                <option value="private">Privés</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => setShowMemberForm((v) => !v)}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#ff7a00] hover:bg-[#ff9d2e] px-4 py-2 text-xs font-bold text-white transition-colors whitespace-nowrap shrink-0"
            >
              {showMemberForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              <span>{showMemberForm ? 'Fermer le formulaire' : 'Nouveau membre'}</span>
            </button>
          </div>

          {/* Collapsible Create Member Form */}
          {showMemberForm && (
            <section className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-6">
              <div className="mb-4">
                <h2 className="font-display text-base font-bold text-[#062b55] dark:text-white">
                  Créer une fiche membre officielle
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Un email de bienvenue personnalisé aux couleurs de PEKDEV peut être préparé ou envoyé automatiquement.
                </p>
              </div>
              <form onSubmit={handleCreateMember} className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className={labelCls}>Prénom *</label>
                  <input
                    required
                    value={memberForm.firstName}
                    onChange={(e) => setMemberForm({ ...memberForm, firstName: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Nom *</label>
                  <input
                    required
                    value={memberForm.lastName}
                    onChange={(e) => setMemberForm({ ...memberForm, lastName: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Email Google / professionnel *</label>
                  <input
                    required
                    type="email"
                    value={memberForm.professionalEmail}
                    onChange={(e) =>
                      setMemberForm({ ...memberForm, professionalEmail: e.target.value })
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Exercice PEKDEV</label>
                  <select
                    value={memberForm.pekdevYearId}
                    onChange={(e) => setMemberForm({ ...memberForm, pekdevYearId: e.target.value })}
                    className={inputCls}
                  >
                    {data.years.map((y) => (
                      <option key={y.id} value={String(y.id)}>
                        {y.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Département</label>
                  <select
                    value={memberForm.departmentId}
                    onChange={(e) => setMemberForm({ ...memberForm, departmentId: e.target.value })}
                    className={inputCls}
                  >
                    {data.departments.map((d) => (
                      <option key={d.id} value={String(d.id)}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Poste officiel</label>
                  <select
                    value={memberForm.positionId}
                    onChange={(e) => setMemberForm({ ...memberForm, positionId: e.target.value })}
                    className={inputCls}
                  >
                    {data.positions.map((p) => (
                      <option key={p.id} value={String(p.id)}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Statut</label>
                  <select
                    value={memberForm.status}
                    onChange={(e) => setMemberForm({ ...memberForm, status: e.target.value })}
                    className={inputCls}
                  >
                    {Object.entries(STATUS_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Téléphone</label>
                  <input
                    value={memberForm.professionalPhone}
                    onChange={(e) =>
                      setMemberForm({ ...memberForm, professionalPhone: e.target.value })
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Date d&apos;adhésion</label>
                  <input
                    type="date"
                    value={memberForm.joinedAt}
                    onChange={(e) => setMemberForm({ ...memberForm, joinedAt: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div className="md:col-span-3">
                  <label className={labelCls}>Compétences (séparées par des virgules)</label>
                  <input
                    placeholder="ex: React, Design UI, Réseaux, Gestion de projet"
                    value={memberForm.skillsText}
                    onChange={(e) => setMemberForm({ ...memberForm, skillsText: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div className="md:col-span-3">
                  <label className={labelCls}>Biographie officielle</label>
                  <textarea
                    rows={2}
                    value={memberForm.biography}
                    onChange={(e) => setMemberForm({ ...memberForm, biography: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div className="md:col-span-3">
                  <ImageUploader
                    label="Photo du membre (optionnel — téléversement ou URL)"
                    value={memberForm.profilePhoto}
                    onChange={(val) => setMemberForm({ ...memberForm, profilePhoto: val })}
                    onError={onNotify}
                    circular
                  />
                </div>
                <div className="md:col-span-3 pt-2 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200/70 dark:border-white/10">
                  <div className="flex flex-wrap gap-5 text-xs font-medium text-slate-700 dark:text-slate-200">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={memberForm.isPublic}
                        onChange={(e) => setMemberForm({ ...memberForm, isPublic: e.target.checked })}
                        className="accent-[#ff7a00]"
                      />
                      <span>Profil public (consentement obtenu)</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={memberForm.sendWelcomeEmail}
                        onChange={(e) =>
                          setMemberForm({ ...memberForm, sendWelcomeEmail: e.target.checked })
                        }
                        className="accent-[#ff7a00]"
                      />
                      <span>Envoyer l&apos;email de création de compte</span>
                    </label>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setShowMemberForm(false)}
                      className="rounded-lg border border-slate-200 dark:border-white/15 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300"
                    >
                      Annuler
                    </button>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#ff7a00] hover:bg-[#ff9d2e] px-5 py-2 text-xs font-bold text-white"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Créer le membre</span>
                    </button>
                  </div>
                </div>
              </form>
            </section>
          )}

          {/* Directory Table */}
          <section className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-3">
              <h2 className="font-display text-sm font-bold text-[#062b55] dark:text-white">
                Répertoire administratif
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                {filteredMembers.length} / {data.members.length} affiché{filteredMembers.length > 1 ? 's' : ''}
              </span>
            </div>

            {filteredMembers.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Aucun membre ne correspond à vos filtres actuels.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setMemberSearch('');
                    setMemberDeptFilter('all');
                    setMemberStatusFilter('all');
                    setMemberVisFilter('all');
                  }}
                  className="text-xs font-bold text-[#ff7a00] hover:underline"
                >
                  Réinitialiser les filtres
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-white/[0.02]">
                      <th className="py-3 pl-6 pr-3 font-semibold">Membre</th>
                      <th className="py-3 px-3 font-semibold">Matricule</th>
                      <th className="py-3 px-3 font-semibold">Affectation</th>
                      <th className="py-3 px-3 font-semibold">Statut</th>
                      <th className="py-3 px-3 font-semibold">Visibilité</th>
                      <th className="py-3 pl-3 pr-6 text-right font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-white/8">
                    {filteredMembers.map((m) => (
                      <tr
                        key={m.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-white/[0.03] transition-colors"
                      >
                        <td className="py-3 pl-6 pr-3">
                          <div className="flex items-center gap-3 min-w-[200px]">
                            {m.profilePhoto ? (
                              <img
                                src={m.profilePhoto}
                                alt={m.displayName}
                                className="h-9 w-9 rounded-full object-cover border border-slate-200 dark:border-white/15 shrink-0"
                                referrerPolicy="no-referrer"
                              />
                            ) : (
                              <div className="h-9 w-9 rounded-full bg-[#062b55] text-white flex items-center justify-center font-display text-xs font-bold shrink-0">
                                {m.firstName.slice(0, 1)}
                                {m.lastName.slice(0, 1)}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="font-bold text-[#062b55] dark:text-white truncate">
                                {m.displayName}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {m.professionalEmail || '—'}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono-tabular text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {m.memberCode}
                        </td>
                        <td className="py-3 px-3 text-slate-600 dark:text-slate-300">
                          <div className="font-medium text-[#062b55] dark:text-slate-100">
                            {m.assignments[0]?.positionTitle || '—'}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {m.assignments[0]?.departmentName || 'Direction générale'}
                            {m.assignments[0]?.yearLabel ? ` · ${m.assignments[0].yearLabel}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {STATUS_LABELS[m.status] || m.status}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleTogglePublic(m)}
                            className={`inline-flex items-center gap-1.5 font-semibold transition-colors ${
                              m.isPublic
                                ? 'text-emerald-700 dark:text-emerald-400 hover:underline'
                                : 'text-slate-500 dark:text-slate-400 hover:text-[#ff7a00]'
                            }`}
                          >
                            {m.isPublic ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                            <span>{m.isPublic ? 'Public' : 'Privé'}</span>
                          </button>
                        </td>
                        <td className="py-3 pl-3 pr-6 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditMember(m)}
                              title="Modifier la fiche"
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-white/15 hover:bg-slate-100 dark:hover:bg-white/10 text-slate-600 dark:text-slate-200 transition-colors"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleResendEmail(m.id)}
                              title="Envoyer email d'invitation"
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-white/15 hover:bg-[#ff7a00] hover:border-[#ff7a00] hover:text-white text-slate-600 dark:text-slate-200 transition-colors"
                            >
                              <Mail className="h-3.5 w-3.5" />
                            </button>
                            {m.status !== 'founder' && (
                              <button
                                type="button"
                                onClick={() => handleDeleteMember(m)}
                                title={
                                  confirmDeleteId === m.id
                                    ? 'Cliquer à nouveau pour confirmer'
                                    : 'Supprimer'
                                }
                                className={`inline-flex items-center gap-1 p-1.5 rounded-lg transition-colors ${
                                  confirmDeleteId === m.id
                                    ? 'bg-red-600 text-white px-2.5 text-[11px] font-bold'
                                    : 'border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-600 hover:text-white'
                                }`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                {confirmDeleteId === m.id && <span>Confirmer</span>}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ================= TAB: ORG, PROJECTS & TASKS ================= */}
      {tab === 'org' && (
        <div className="space-y-5">
          {/* Tasks Section */}
          <section className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 flex-wrap">
                <h2 className="font-display text-sm font-bold text-[#062b55] dark:text-white">
                  Missions &amp; tâches
                </h2>
                <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-white/8 text-[11px]">
                  {[
                    { id: 'all', label: 'Toutes' },
                    { id: 'todo', label: 'À faire' },
                    { id: 'in_progress', label: 'En cours' },
                    { id: 'review', label: 'En revue' },
                    { id: 'done', label: 'Terminées' },
                  ].map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setTaskStatusFilter(s.id)}
                      className={`px-2.5 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
                        taskStatusFilter === s.id
                          ? 'bg-white dark:bg-[#0d1b2b] text-[#062b55] dark:text-white shadow-xs'
                          : 'text-slate-500 hover:text-[#062b55] dark:hover:text-white'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowTaskForm((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#ff7a00] hover:bg-[#ff9d2e] px-3.5 py-2 text-xs font-bold text-white whitespace-nowrap shrink-0 self-start sm:self-auto"
              >
                {showTaskForm ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                <span>{showTaskForm ? 'Fermer' : 'Assigner une mission'}</span>
              </button>
            </div>

            {showTaskForm && (
              <form
                onSubmit={handleCreateTask}
                className="px-6 py-5 bg-slate-50/70 dark:bg-white/[0.02] border-b border-slate-200/80 dark:border-white/10 grid grid-cols-1 md:grid-cols-4 gap-3.5"
              >
                <div className="md:col-span-2">
                  <label className={labelCls}>Intitulé de la mission *</label>
                  <input
                    required
                    value={taskForm.title}
                    onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Membre assigné</label>
                  <select
                    value={taskForm.memberId}
                    onChange={(e) => setTaskForm({ ...taskForm, memberId: e.target.value })}
                    className={inputCls}
                  >
                    {data.members.map((m) => (
                      <option key={m.id} value={String(m.id)}>
                        {m.displayName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Échéance</label>
                  <input
                    type="date"
                    value={taskForm.dueDate}
                    onChange={(e) => setTaskForm({ ...taskForm, dueDate: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Priorité</label>
                  <select
                    value={taskForm.priority}
                    onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value })}
                    className={inputCls}
                  >
                    <option value="low">Basse</option>
                    <option value="medium">Moyenne</option>
                    <option value="high">Haute</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Projet lié (optionnel)</label>
                  <select
                    value={taskForm.projectId}
                    onChange={(e) => setTaskForm({ ...taskForm, projectId: e.target.value })}
                    className={inputCls}
                  >
                    <option value="">Aucun projet</option>
                    {data.projects.map((p) => (
                      <option key={p.id} value={String(p.id)}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-2 flex items-end justify-end gap-2">
                  <button
                    type="submit"
                    className="rounded-lg bg-[#062b55] hover:bg-[#0b3c73] dark:bg-[#ff7a00] px-4 py-2 text-xs font-bold text-white"
                  >
                    Créer la mission
                  </button>
                </div>
              </form>
            )}

            {filteredTasks.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Aucune mission dans ce filtre.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-white/10 text-slate-500 bg-slate-50/70 dark:bg-white/[0.02]">
                      <th className="py-2.5 pl-6 pr-3 font-semibold">Mission</th>
                      <th className="py-2.5 px-3 font-semibold">Assignée à</th>
                      <th className="py-2.5 px-3 font-semibold">Priorité</th>
                      <th className="py-2.5 px-3 font-semibold">Avancement</th>
                      <th className="py-2.5 px-3 font-semibold">Statut</th>
                      <th className="py-2.5 pl-3 pr-6 text-right font-semibold">Échéance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-white/8">
                    {filteredTasks.map((t) => (
                      <tr key={t.id} className="hover:bg-slate-50/80 dark:hover:bg-white/[0.03]">
                        <td className="py-3 pl-6 pr-3">
                          <div className="font-bold text-[#062b55] dark:text-white">{t.title}</div>
                          {t.projectTitle && (
                            <div className="text-[11px] text-slate-500">{t.projectTitle}</div>
                          )}
                        </td>
                        <td className="py-3 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {t.memberName || memberNameById.get(t.memberId) || '—'}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`font-semibold ${
                              t.priority === 'high'
                                ? 'text-red-600 dark:text-red-400'
                                : t.priority === 'medium'
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-slate-500'
                            }`}
                          >
                            {TASK_PRIORITY_LABELS[t.priority] || t.priority}
                          </span>
                        </td>
                        <td className="py-3 px-3 min-w-[130px]">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#ff7a00]"
                                style={{ width: `${t.progressPct}%` }}
                              />
                            </div>
                            <span className="font-mono-tabular text-[11px] w-8 text-right">
                              {t.progressPct}%
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <select
                            value={t.status}
                            onChange={(e) => handleAdminTaskStatus(t, e.target.value)}
                            className="rounded-md border border-slate-200 dark:border-white/15 bg-white dark:bg-[#07111e] px-2 py-1 text-[11px] font-semibold"
                          >
                            {Object.entries(TASK_STATUS_LABELS).map(([k, v]) => (
                              <option key={k} value={k}>
                                {v}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-3 pl-3 pr-6 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2.5">
                            <span className="font-mono-tabular text-slate-500">
                              {formatDateShort(t.dueDate)}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleDeleteTask(t.id)}
                              title="Supprimer"
                              className={`inline-flex items-center gap-1 p-1 rounded-md transition-colors ${
                                confirmDeleteTaskId === t.id
                                  ? 'bg-red-600 text-white px-2 text-[11px] font-bold'
                                  : 'text-slate-400 hover:text-red-600'
                              }`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              {confirmDeleteTaskId === t.id && <span>Supprimer</span>}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Projects + Departments */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Projects */}
            <section className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-2">
                <h2 className="font-display text-sm font-bold text-[#062b55] dark:text-white flex items-center gap-2">
                  <Briefcase className="h-4 w-4 text-[#ff7a00]" />
                  <span>Projets ({data.projects.length})</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setShowProjectForm((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#ff7a00] hover:underline"
                >
                  {showProjectForm ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                  <span>{showProjectForm ? 'Fermer' : 'Ajouter'}</span>
                </button>
              </div>
              {showProjectForm && (
                <form
                  onSubmit={handleCreateProject}
                  className="px-6 py-4 bg-slate-50/70 dark:bg-white/[0.02] border-b border-slate-200/80 dark:border-white/10 space-y-3"
                >
                  <input
                    required
                    placeholder="Titre du projet *"
                    value={projectForm.title}
                    onChange={(e) => setProjectForm({ ...projectForm, title: e.target.value })}
                    className={inputCls}
                  />
                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      required
                      placeholder="Catégorie"
                      value={projectForm.category}
                      onChange={(e) => setProjectForm({ ...projectForm, category: e.target.value })}
                      className={inputCls}
                    />
                    <select
                      value={projectForm.status}
                      onChange={(e) => setProjectForm({ ...projectForm, status: e.target.value })}
                      className={inputCls}
                    >
                      {Object.entries(PROJECT_STATUS_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                  <input
                    placeholder="Indicateur d'impact (ex: 3 écoles équipées)"
                    value={projectForm.impactMetric}
                    onChange={(e) =>
                      setProjectForm({ ...projectForm, impactMetric: e.target.value })
                    }
                    className={inputCls}
                  />
                  <textarea
                    required
                    minLength={10}
                    rows={2}
                    placeholder="Description synthétique (min. 10 caractères)"
                    value={projectForm.description}
                    onChange={(e) =>
                      setProjectForm({ ...projectForm, description: e.target.value })
                    }
                    className={inputCls}
                  />
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={projectForm.isPublic}
                      onChange={(e) =>
                        setProjectForm({ ...projectForm, isPublic: e.target.checked })
                      }
                      className="accent-[#ff7a00]"
                    />
                    <span>Visible sur le site public</span>
                  </label>
                  <div>
                    <button
                      type="submit"
                      className="rounded-lg bg-[#062b55] hover:bg-[#0b3c73] dark:bg-[#ff7a00] px-4 py-2 text-xs font-bold text-white"
                    >
                      Publier le projet
                    </button>
                  </div>
                </form>
              )}
              <div className="divide-y divide-slate-200/70 dark:divide-white/8 max-h-96 overflow-y-auto">
                {data.projects.map((p) => (
                  <div key={p.id} className="px-6 py-3.5 text-xs flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-bold text-[#062b55] dark:text-white truncate">{p.title}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {p.category} · {PROJECT_STATUS_LABELS[p.status] || p.status}
                        {p.impactMetric ? ` · ${p.impactMetric}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleProjectPublic(p)}
                        title={p.isPublic ? 'Masquer du site public' : 'Afficher sur le site public'}
                        className={`p-1.5 rounded-lg border border-slate-200 dark:border-white/15 transition-colors ${
                          p.isPublic
                            ? 'text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                            : 'text-slate-400 hover:text-[#ff7a00]'
                        }`}
                      >
                        {p.isPublic ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditProject(p)}
                        title="Modifier le projet"
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-white/15 hover:bg-slate-100 dark:hover:bg-white/10 text-slate-600 dark:text-slate-200"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProject(p)}
                        title={confirmDeleteProjectId === p.id ? 'Confirmer la suppression' : 'Supprimer'}
                        className={`inline-flex items-center gap-1 p-1.5 rounded-lg transition-colors ${
                          confirmDeleteProjectId === p.id
                            ? 'bg-red-600 text-white px-2 text-[11px] font-bold'
                            : 'border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-600 hover:text-white'
                        }`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {confirmDeleteProjectId === p.id && <span>Supprimer</span>}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Departments */}
            <section className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-2">
                <h2 className="font-display text-sm font-bold text-[#062b55] dark:text-white flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-[#ff7a00]" />
                  <span>Départements ({data.departments.length})</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setShowDeptForm((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#ff7a00] hover:underline"
                >
                  {showDeptForm ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                  <span>{showDeptForm ? 'Fermer' : 'Ajouter'}</span>
                </button>
              </div>
              {showDeptForm && (
                <form
                  onSubmit={handleCreateDept}
                  className="px-6 py-4 bg-slate-50/70 dark:bg-white/[0.02] border-b border-slate-200/80 dark:border-white/10 space-y-3"
                >
                  <input
                    required
                    placeholder="Nom du département *"
                    value={deptName}
                    onChange={(e) => setDeptName(e.target.value)}
                    className={inputCls}
                  />
                  <textarea
                    rows={2}
                    placeholder="Description des missions"
                    value={deptDesc}
                    onChange={(e) => setDeptDesc(e.target.value)}
                    className={inputCls}
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-[#062b55] hover:bg-[#0b3c73] dark:bg-[#ff7a00] px-4 py-2 text-xs font-bold text-white"
                  >
                    Créer le département
                  </button>
                </form>
              )}
              <div className="divide-y divide-slate-200/70 dark:divide-white/8 max-h-96 overflow-y-auto">
                {data.departments.map((d) => (
                  <div key={d.id} className="px-6 py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-bold text-[#062b55] dark:text-white truncate">
                        {d.name}
                      </div>
                      {d.description && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {d.description}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono-tabular text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {deptMemberCounts.get(d.name) || 0} membre{(deptMemberCounts.get(d.name) || 0) > 1 ? 's' : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => openEditDept(d)}
                        title="Modifier le département"
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-white/15 hover:bg-slate-100 dark:hover:bg-white/10 text-slate-600 dark:text-slate-200"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteDept(d)}
                        title={confirmDeleteDeptId === d.id ? 'Confirmer la suppression' : 'Supprimer'}
                        className={`inline-flex items-center gap-1 p-1.5 rounded-lg transition-colors ${
                          confirmDeleteDeptId === d.id
                            ? 'bg-red-600 text-white px-2 text-[11px] font-bold'
                            : 'border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-600 hover:text-white'
                        }`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {confirmDeleteDeptId === d.id && <span>Supprimer</span>}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* ================= TAB: YEARS ================= */}
      {tab === 'years' && (
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Gérez les exercices annuels de PEKDEV et reconduisez les équipes d&apos;une année à l&apos;autre.
            </p>
            <button
              type="button"
              onClick={() => setShowYearForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#ff7a00] hover:bg-[#ff9d2e] px-4 py-2 text-xs font-bold text-white whitespace-nowrap shrink-0"
            >
              {showYearForm ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              <span>{showYearForm ? 'Fermer' : 'Nouvel exercice'}</span>
            </button>
          </div>

          {showYearForm && (
            <section className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-6">
              <h2 className="font-display text-sm font-bold text-[#062b55] dark:text-white mb-4">
                Ouvrir un nouvel exercice PEKDEV
              </h2>
              <form onSubmit={handleCreateYear} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>Libellé *</label>
                  <input
                    required
                    placeholder="ex: 2027-2028"
                    value={yearForm.label}
                    onChange={(e) => setYearForm({ ...yearForm, label: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Titre officiel *</label>
                  <input
                    required
                    value={yearForm.title}
                    onChange={(e) => setYearForm({ ...yearForm, title: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Date de début</label>
                  <input
                    type="date"
                    value={yearForm.startDate}
                    onChange={(e) => setYearForm({ ...yearForm, startDate: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Date de fin</label>
                  <input
                    type="date"
                    value={yearForm.endDate}
                    onChange={(e) => setYearForm({ ...yearForm, endDate: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div className="md:col-span-2">
                  <label className={labelCls}>Thème stratégique *</label>
                  <input
                    required
                    value={yearForm.theme}
                    onChange={(e) => setYearForm({ ...yearForm, theme: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/70 dark:border-white/10">
                  <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={yearForm.isActive}
                      onChange={(e) => setYearForm({ ...yearForm, isActive: e.target.checked })}
                      className="accent-[#ff7a00]"
                    />
                    <span>Définir immédiatement comme exercice actif</span>
                  </label>
                  <button
                    type="submit"
                    className="rounded-lg bg-[#062b55] hover:bg-[#0b3c73] dark:bg-[#ff7a00] px-5 py-2 text-xs font-bold text-white"
                  >
                    Créer l&apos;exercice
                  </button>
                </div>
              </form>
            </section>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {data.years.map((y) => {
              const otherYears = data.years.filter((o) => o.id !== y.id);
              const selectedSource =
                rolloverSourceByYear[y.id] || String(otherYears[0]?.id || '');
              const count = yearMemberCounts.get(y.id) || 0;
              return (
                <section
                  key={y.id}
                  className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-6 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {y.isActive ? 'Exercice actif' : y.status === 'archived' ? 'Archivé' : 'En préparation'}
                          {' · '}
                          <span className="font-mono-tabular">
                            {count} membre{count > 1 ? 's' : ''}
                          </span>
                        </div>
                        <h3 className="mt-0.5 font-display text-xl font-extrabold text-[#062b55] dark:text-white font-mono-tabular">
                          {y.label}
                        </h3>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditYear(y)}
                          title="Modifier cet exercice"
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-white/15 hover:bg-slate-100 dark:hover:bg-white/10 text-slate-600 dark:text-slate-200"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        {!y.isActive && (
                          <button
                            type="button"
                            onClick={() => handleActivateYear(y)}
                            className="rounded-lg border border-slate-200 dark:border-white/15 hover:bg-[#062b55] hover:text-white dark:hover:bg-[#ff7a00] px-3 py-1.5 text-xs font-semibold text-[#062b55] dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
                          >
                            Activer
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="mt-2 text-xs font-semibold text-[#062b55] dark:text-slate-200">
                      {y.title}
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{y.theme}</p>
                    <div className="mt-3 text-[11px] font-mono-tabular text-slate-500">
                      {formatDateShort(y.startDate)} → {formatDateShort(y.endDate)}
                    </div>
                  </div>

                  {otherYears.length > 0 && (
                    <div className="pt-4 border-t border-slate-200/70 dark:border-white/10 flex flex-col sm:flex-row sm:items-center gap-2">
                      <select
                        value={selectedSource}
                        onChange={(e) =>
                          setRolloverSourceByYear((p) => ({ ...p, [y.id]: e.target.value }))
                        }
                        aria-label="Exercice source pour la reconduction"
                        className="flex-1 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-2.5 py-1.5 text-xs"
                      >
                        {otherYears.map((src) => (
                          <option key={src.id} value={String(src.id)}>
                            Depuis {src.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          if (selectedSource) handleRollover(y.id, Number(selectedSource));
                        }}
                        className="rounded-lg bg-[#062b55] hover:bg-[#0b3c73] dark:bg-white/10 dark:hover:bg-[#ff7a00] px-3.5 py-1.5 text-xs font-bold text-white whitespace-nowrap shrink-0"
                      >
                        Reconduire l&apos;équipe
                      </button>
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </div>
      )}

      {/* ================= TAB: INBOX ================= */}
      {tab === 'inbox' && (
        <div className="space-y-5">
          <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-white/8 self-start">
              <button
                type="button"
                onClick={() => setInboxSection('applications')}
                className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  inboxSection === 'applications'
                    ? 'bg-white dark:bg-[#0d1b2b] text-[#062b55] dark:text-white shadow-xs'
                    : 'text-slate-500 hover:text-[#062b55] dark:hover:text-white'
                }`}
              >
                Candidatures ({data.applications.length})
              </button>
              <button
                type="button"
                onClick={() => setInboxSection('quotes')}
                className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  inboxSection === 'quotes'
                    ? 'bg-white dark:bg-[#0d1b2b] text-[#062b55] dark:text-white shadow-xs'
                    : 'text-slate-500 hover:text-[#062b55] dark:hover:text-white'
                }`}
              >
                Devis ({data.quotes.length})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 flex-1 md:justify-end">
              <div className="relative flex-1 min-w-[180px] max-w-xs">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  placeholder="Rechercher…"
                  value={inboxSearch}
                  onChange={(e) => setInboxSearch(e.target.value)}
                  className={`${inputCls} pl-9`}
                />
              </div>
              {inboxSection === 'applications' ? (
                <select
                  value={appStatusFilter}
                  onChange={(e) => setAppStatusFilter(e.target.value)}
                  className="rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-3 py-2 text-xs font-medium"
                >
                  <option value="all">Tous statuts</option>
                  {Object.entries(APP_STATUS_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  value={quoteStatusFilter}
                  onChange={(e) => setQuoteStatusFilter(e.target.value)}
                  className="rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-3 py-2 text-xs font-medium"
                >
                  <option value="all">Tous statuts</option>
                  {Object.entries(QUOTE_STATUS_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {inboxSection === 'applications' ? (
            <section className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 divide-y divide-slate-200/70 dark:divide-white/8 overflow-hidden">
              {filteredApplications.length === 0 ? (
                <div className="p-10 text-center text-xs text-slate-500">
                  Aucune candidature correspondante pour le moment. Les dossiers soumis via la page Recrutement apparaîtront ici.
                </div>
              ) : (
                filteredApplications.map((a) => (
                  <div
                    key={a.id}
                    className="p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-white/[0.02]"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-display text-sm font-bold text-[#062b55] dark:text-white">
                          {a.fullName}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">·</span>
                        <span className="text-slate-600 dark:text-slate-300">{a.opportunityType}</span>
                        <span aria-hidden="true" className="text-slate-300">·</span>
                        <span
                          className={`font-semibold ${
                            a.status === 'accepted'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : a.status === 'rejected'
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-[#ff7a00]'
                          }`}
                        >
                          {APP_STATUS_LABELS[a.status] || a.status}
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {a.email} · {a.phone} · Niveau : {a.experienceLevel} ·{' '}
                        <span className="font-mono-tabular">{formatDateShort(a.createdAt)}</span>
                      </div>
                      {a.skills && (
                        <div className="text-xs text-slate-600 dark:text-slate-300">
                          <span className="font-semibold">Compétences :</span> {a.skills}
                        </div>
                      )}
                      {a.motivation && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-3xl">
                          {a.motivation}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleApplicationStatus(a.id, 'accepted')}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white"
                      >
                        <Check className="h-3.5 w-3.5" /> Accepter
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApplicationStatus(a.id, 'reviewing')}
                        className="rounded-lg border border-slate-200 dark:border-white/15 hover:bg-slate-100 dark:hover:bg-white/10 px-3 py-1.5 text-xs font-semibold"
                      >
                        En revue
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApplicationStatus(a.id, 'rejected')}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 hover:bg-red-50 hover:text-red-600 px-3 py-1.5 text-xs font-semibold"
                      >
                        <X className="h-3.5 w-3.5" /> Refuser
                      </button>
                    </div>
                  </div>
                ))
              )}
            </section>
          ) : (
            <section className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 divide-y divide-slate-200/70 dark:divide-white/8 overflow-hidden">
              {filteredQuotes.length === 0 ? (
                <div className="p-10 text-center text-xs text-slate-500">
                  Aucune demande de devis correspondante. Les demandes envoyées depuis la page Devis apparaîtront ici.
                </div>
              ) : (
                filteredQuotes.map((q) => (
                  <div
                    key={q.id}
                    className="p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-white/[0.02]"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-display text-sm font-bold text-[#062b55] dark:text-white">
                          {q.fullName}
                        </span>
                        {q.organization && (
                          <>
                            <span aria-hidden="true" className="text-slate-300">·</span>
                            <span className="text-slate-600 dark:text-slate-300">{q.organization}</span>
                          </>
                        )}
                        <span aria-hidden="true" className="text-slate-300">·</span>
                        <span className="font-semibold text-[#ff7a00]">{q.serviceCategory}</span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {q.email} · {q.phone} · Budget : {q.budgetRange || 'À préciser'} · Délai :{' '}
                        {q.timeline} ·{' '}
                        <span className="font-mono-tabular">{formatDateShort(q.createdAt)}</span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-3xl">
                        {q.description}
                      </p>
                    </div>
                    <select
                      value={q.status}
                      onChange={(e) => handleQuoteStatus(q.id, e.target.value)}
                      className="rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-3 py-1.5 text-xs font-semibold shrink-0"
                    >
                      {Object.entries(QUOTE_STATUS_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                ))
              )}
            </section>
          )}
        </div>
      )}

      {/* ================= TAB: EMAILS & DOCS ================= */}
      {tab === 'emails' && (
        <div className="space-y-5">
          {/* Gmail Channel Panel */}
          <section className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-200/80 dark:border-white/10">
              <div>
                <h2 className="font-display text-sm font-bold text-[#062b55] dark:text-white">
                  Envoi automatique via Gmail
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {gmailConnected
                    ? 'Compte Gmail autorisé pour cette session : les emails partent automatiquement.'
                    : data.smtpConfigured
                      ? 'Canal SMTP serveur configuré et opérationnel.'
                      : 'Cliquez sur « Connecter Gmail » pour autoriser l’envoi réel depuis votre compte Google.'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleConnectGmail}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                  gmailConnected
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    : 'bg-[#ff7a00] hover:bg-[#ff9d2e] text-white'
                }`}
              >
                <Mail className="h-4 w-4" />
                <span>{gmailConnected ? 'Gmail connecté' : 'Connecter Gmail'}</span>
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!gmailConnected && !data.smtpConfigured) {
                  onNotify('Connectez d’abord Gmail pour envoyer un email de test.');
                  return;
                }
                setConfirmEmailAction({
                  kind: 'test',
                  to: testEmailTo.trim(),
                  subject: 'PEKDEV — Test de connexion Gmail réussi',
                });
              }}
              className="mt-4 flex flex-col sm:flex-row gap-2.5"
            >
              <input
                type="email"
                required
                value={testEmailTo}
                onChange={(e) => setTestEmailTo(e.target.value)}
                placeholder="Adresse destinataire du test"
                className={`${inputCls} flex-1`}
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#062b55] hover:bg-[#0b3c73] dark:bg-white/10 dark:hover:bg-[#ff7a00] px-4 py-2 text-xs font-bold text-white transition-colors whitespace-nowrap shrink-0"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Envoyer un test</span>
              </button>
            </form>
          </section>

          {/* Email History */}
          <section className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="font-display text-sm font-bold text-[#062b55] dark:text-white">
                Historique des emails ({filteredEmails.length})
              </h2>
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-white/8 text-[11px] self-start">
                {[
                  { id: 'all', label: 'Tous' },
                  { id: 'sent', label: 'Envoyés' },
                  { id: 'queued', label: 'En attente' },
                  { id: 'failed', label: 'Échecs' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setEmailFilter(f.id as 'all' | 'sent' | 'queued' | 'failed')}
                    className={`px-2.5 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
                      emailFilter === f.id
                        ? 'bg-white dark:bg-[#0d1b2b] text-[#062b55] dark:text-white shadow-xs'
                        : 'text-slate-500 hover:text-[#062b55] dark:hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
            {filteredEmails.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Aucun email dans cette catégorie.
              </div>
            ) : (
              <div className="divide-y divide-slate-200/70 dark:divide-white/8">
                {filteredEmails.map((log) => (
                  <div
                    key={log.id}
                    className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs hover:bg-slate-50/70 dark:hover:bg-white/[0.02]"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-[#062b55] dark:text-white truncate">
                        {log.subject}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                        À : {log.recipientEmail} ·{' '}
                        <span
                          className={`font-semibold ${
                            log.deliveryStatus === 'sent'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : log.deliveryStatus === 'failed'
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {log.deliveryStatus === 'sent'
                            ? 'Envoyé'
                            : log.deliveryStatus === 'failed'
                              ? `Échec${log.errorMessage ? ` (${log.errorMessage})` : ''}`
                              : 'En attente'}
                        </span>
                        {' · '}
                        <span className="font-mono-tabular">{formatDateTime(log.createdAt)}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      {log.deliveryStatus !== 'sent' && gmailConnected && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmEmailAction({
                              kind: 'log',
                              logId: log.id,
                              to: log.recipientEmail,
                              subject: log.subject,
                            })
                          }
                          className="rounded-lg bg-[#ff7a00] hover:bg-[#ff9d2e] px-3 py-1.5 font-bold text-white whitespace-nowrap"
                        >
                          Envoyer via Gmail
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setPreviewEmail(log)}
                        className="text-[#062b55] dark:text-orange-300 font-semibold hover:underline whitespace-nowrap"
                      >
                        Aperçu
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Official Documents Issued */}
          <section className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-bold text-[#062b55] dark:text-white flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#ff7a00]" />
                <span>Documents officiels émis ({data.documents.length})</span>
              </h2>
              <button
                type="button"
                onClick={() => setShowDocForm((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg bg-[#062b55] hover:bg-[#0b3c73] dark:bg-[#ff7a00] px-3.5 py-1.5 text-xs font-bold text-white whitespace-nowrap"
              >
                {showDocForm ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                <span>{showDocForm ? 'Fermer' : 'Émettre un document'}</span>
              </button>
            </div>
            {showDocForm && (
              <form
                onSubmit={handleIssueDoc}
                className="px-6 py-5 bg-slate-50/70 dark:bg-white/[0.02] border-b border-slate-200/80 dark:border-white/10 grid grid-cols-1 md:grid-cols-3 gap-3.5"
              >
                <div>
                  <label className={labelCls}>Membre destinataire</label>
                  <select
                    value={docForm.memberId}
                    onChange={(e) => setDocForm({ ...docForm, memberId: e.target.value })}
                    className={inputCls}
                  >
                    {data.members.map((m) => (
                      <option key={m.id} value={String(m.id)}>
                        {m.displayName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Type de document</label>
                  <select
                    value={docForm.documentType}
                    onChange={(e) => setDocForm({ ...docForm, documentType: e.target.value })}
                    className={inputCls}
                  >
                    {Object.entries(DOC_TYPE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Titre *</label>
                  <input
                    required
                    value={docForm.title}
                    onChange={(e) => setDocForm({ ...docForm, title: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div className="md:col-span-3">
                  <label className={labelCls}>Contenu ou référence officielle</label>
                  <textarea
                    rows={2}
                    value={docForm.contentSummary}
                    onChange={(e) => setDocForm({ ...docForm, contentSummary: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div className="md:col-span-3 flex justify-end">
                  <button
                    type="submit"
                    className="rounded-lg bg-[#ff7a00] hover:bg-[#ff9d2e] px-4 py-2 text-xs font-bold text-white"
                  >
                    Enregistrer et notifier le membre
                  </button>
                </div>
              </form>
            )}
            {data.documents.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Aucun document officiel émis pour le moment.
              </div>
            ) : (
              <div className="divide-y divide-slate-200/70 dark:divide-white/8">
                {data.documents.map((d) => (
                  <div
                    key={d.id}
                    className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-[#062b55] dark:text-white">{d.title}</div>
                      <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                        {DOC_TYPE_LABELS[d.documentType] || d.documentType} ·{' '}
                        {memberNameById.get(d.memberId) || `Membre #${d.memberId}`}
                        {d.contentSummary ? ` · ${d.contentSummary}` : ''}
                      </div>
                    </div>
                    <span className="font-mono-tabular text-slate-500 whitespace-nowrap shrink-0">
                      {formatDateShort(d.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ================= TAB: AUDIT ================= */}
      {tab === 'audit' && (
        <section className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="font-display text-sm font-bold text-[#062b55] dark:text-white">
              Journal d&apos;audit administratif
            </h2>
            <div className="relative w-full sm:w-72">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                placeholder="Filtrer action, auteur, détail…"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                className={`${inputCls} pl-9`}
              />
            </div>
          </div>
          {filteredAudits.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              Aucune action enregistrée pour ce filtre.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-white/10 text-slate-500 bg-slate-50/70 dark:bg-white/[0.02]">
                    <th className="py-2.5 pl-6 pr-3 font-semibold">Date</th>
                    <th className="py-2.5 px-3 font-semibold">Action</th>
                    <th className="py-2.5 px-3 font-semibold">Détail</th>
                    <th className="py-2.5 pl-3 pr-6 text-right font-semibold">Auteur</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-white/8">
                  {filteredAudits.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                      <td className="py-3 pl-6 pr-3 font-mono-tabular text-slate-500 whitespace-nowrap">
                        {formatDateTime(log.createdAt)}
                      </td>
                      <td className="py-3 px-3 font-mono-tabular font-semibold text-[#ff7a00] whitespace-nowrap">
                        {log.action}
                      </td>
                      <td className="py-3 px-3 text-slate-700 dark:text-slate-200">
                        {log.details}
                      </td>
                      <td className="py-3 pl-3 pr-6 text-right text-slate-500 whitespace-nowrap">
                        {log.actorEmail}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* ================= TAB: MESSAGERIE INTERNE ================= */}
      {tab === 'messages' && <MessagingPanel onNotify={onNotify} isAdminView />}

      {/* ================= TAB: RAPPORTS OFFICIELS ================= */}
      {tab === 'reports' && <ReportsPanel onNotify={onNotify} isAdminView />}

      {/* ================= TAB: GESTION & COMPTABILITÉ ================= */}
      {tab === 'finance' && canAccessFinance && <FinancePanel onNotify={onNotify} />}

      <DashboardBottomBar
        ariaLabel="Navigation rapide de l'administration"
        items={[
          { id: 'overview', label: 'Pilotage', icon: LayoutDashboard, active: tab === 'overview', onClick: () => setTab('overview') },
          { id: 'members', label: 'Membres', icon: Users, active: tab === 'members', badge: data.members.length, onClick: () => setTab('members') },
          { id: 'messages', label: 'Messages', icon: MessageSquare, active: tab === 'messages', onClick: () => setTab('messages') },
          { id: 'reports', label: 'Rapports', icon: FileBarChart2, active: tab === 'reports', onClick: () => setTab('reports') },
          ...(canAccessFinance
            ? [{ id: 'finance', label: 'Finances', icon: Wallet, active: tab === 'finance', onClick: () => setTab('finance') }]
            : [{ id: 'site', label: 'Site', icon: Globe, active: tab === 'site', onClick: () => setTab('site') }]),
        ]}
      />

      {/* Edit Member Modal */}
      {editingMember && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => setEditingMember(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/15 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <div className="text-xs font-semibold text-[#ff7a00] font-mono-tabular">
                  {editingMember.memberCode}
                </div>
                <h3 className="font-display text-lg font-bold text-[#062b55] dark:text-white">
                  Modifier la fiche membre
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEditMember} className="space-y-3.5">
              <ImageUploader
                label="Photo du membre (CRUD Admin)"
                value={editMemberForm.profilePhoto}
                onChange={(val) =>
                  setEditMemberForm({ ...editMemberForm, profilePhoto: val })
                }
                onError={onNotify}
                circular
              />
              <div>
                <label className={labelCls}>Nom affiché *</label>
                <input
                  required
                  value={editMemberForm.displayName}
                  onChange={(e) =>
                    setEditMemberForm({ ...editMemberForm, displayName: e.target.value })
                  }
                  className={inputCls}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Statut</label>
                  <select
                    value={editMemberForm.status}
                    onChange={(e) =>
                      setEditMemberForm({ ...editMemberForm, status: e.target.value })
                    }
                    className={inputCls}
                  >
                    {Object.entries(STATUS_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Téléphone</label>
                  <input
                    value={editMemberForm.professionalPhone}
                    onChange={(e) =>
                      setEditMemberForm({ ...editMemberForm, professionalPhone: e.target.value })
                    }
                    className={inputCls}
                  />
                </div>
              </div>
              <div>
                <label className={labelCls}>Biographie</label>
                <textarea
                  rows={3}
                  value={editMemberForm.biography}
                  onChange={(e) =>
                    setEditMemberForm({ ...editMemberForm, biography: e.target.value })
                  }
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Missions &amp; responsabilités</label>
                <textarea
                  rows={2}
                  value={editMemberForm.missions}
                  onChange={(e) =>
                    setEditMemberForm({ ...editMemberForm, missions: e.target.value })
                  }
                  className={inputCls}
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={editMemberForm.isPublic}
                  onChange={(e) =>
                    setEditMemberForm({ ...editMemberForm, isPublic: e.target.checked })
                  }
                  className="accent-[#ff7a00]"
                />
                <span>Afficher ce profil sur le site public</span>
              </label>
              <div className="pt-3 flex justify-end gap-2 border-t border-slate-200/70 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setEditingMember(null)}
                  className="rounded-lg border border-slate-200 dark:border-white/15 px-4 py-2 text-xs font-semibold"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#ff7a00] hover:bg-[#ff9d2e] px-4 py-2 text-xs font-bold text-white"
                >
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Email Preview Modal */}
      {previewEmail && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => setPreviewEmail(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/15 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-[#ff7a00]">Aperçu email PEKDEV</div>
                <h3 className="font-display text-base font-bold text-[#062b55] dark:text-white mt-0.5">
                  {previewEmail.subject}
                </h3>
                <div className="text-xs text-slate-500 mt-1">
                  Destinataire : {previewEmail.recipientEmail}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewEmail(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <pre className="mt-4 whitespace-pre-wrap rounded-xl bg-[#fffaf2] dark:bg-[#07111e] border border-slate-200/80 dark:border-white/10 p-4 text-xs text-slate-700 dark:text-slate-200 font-sans leading-relaxed max-h-80 overflow-y-auto">
              {previewEmail.bodyPreview}
            </pre>
          </div>
        </div>
      )}

      {/* Confirm Email Send Modal */}
      {confirmEmailAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/15 p-6 shadow-2xl">
            <h3 className="font-display text-base font-bold text-[#062b55] dark:text-white">
              Confirmer l&apos;envoi de l&apos;email
            </h3>
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Cet email sera envoyé{' '}
              {gmailConnected
                ? 'directement depuis votre compte Gmail connecté'
                : 'via la configuration SMTP'}{' '}
              :
            </p>
            <div className="mt-3 rounded-xl bg-[#fffaf2] dark:bg-[#07111e] border border-slate-200/80 dark:border-white/10 p-3 text-xs space-y-1">
              <div>
                <span className="font-semibold text-slate-500">À : </span>
                <span className="font-bold text-[#062b55] dark:text-white">
                  {confirmEmailAction.to}
                </span>
              </div>
              <div>
                <span className="font-semibold text-slate-500">Objet : </span>
                <span className="text-[#062b55] dark:text-slate-100">
                  {confirmEmailAction.subject}
                </span>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={sendingEmail}
                onClick={() => setConfirmEmailAction(null)}
                className="rounded-lg border border-slate-200 dark:border-white/15 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={sendingEmail}
                onClick={executeConfirmedEmail}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#ff7a00] hover:bg-[#ff9d2e] disabled:opacity-60 px-4 py-2 text-xs font-bold text-white"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{sendingEmail ? 'Envoi…' : 'Confirmer et envoyer'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Edit Project Modal */}
      {editingProject && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => setEditingProject(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/15 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <h3 className="font-display text-lg font-bold text-[#062b55] dark:text-white">
                Modifier le projet
              </h3>
              <button
                type="button"
                onClick={() => setEditingProject(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEditProject} className="space-y-3.5">
              <div>
                <label className={labelCls}>Titre *</label>
                <input
                  required
                  value={editProjectForm.title}
                  onChange={(e) => setEditProjectForm({ ...editProjectForm, title: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Catégorie</label>
                  <input
                    required
                    value={editProjectForm.category}
                    onChange={(e) =>
                      setEditProjectForm({ ...editProjectForm, category: e.target.value })
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Statut</label>
                  <select
                    value={editProjectForm.status}
                    onChange={(e) =>
                      setEditProjectForm({ ...editProjectForm, status: e.target.value })
                    }
                    className={inputCls}
                  >
                    {Object.entries(PROJECT_STATUS_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Indicateur d&apos;impact</label>
                  <input
                    value={editProjectForm.impactMetric}
                    onChange={(e) =>
                      setEditProjectForm({ ...editProjectForm, impactMetric: e.target.value })
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Illustration</label>
                  <select
                    value={editProjectForm.imageKey}
                    onChange={(e) =>
                      setEditProjectForm({ ...editProjectForm, imageKey: e.target.value })
                    }
                    className={inputCls}
                  >
                    <option value="services">Studio &amp; Dev</option>
                    <option value="hero">Équipe</option>
                    <option value="academy">Academy</option>
                    <option value="network">Réseaux</option>
                    <option value="media">Média &amp; Design</option>
                  </select>
                </div>
              </div>
              <div>
                <label className={labelCls}>Description *</label>
                <textarea
                  required
                  rows={3}
                  value={editProjectForm.description}
                  onChange={(e) =>
                    setEditProjectForm({ ...editProjectForm, description: e.target.value })
                  }
                  className={inputCls}
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={editProjectForm.isPublic}
                  onChange={(e) =>
                    setEditProjectForm({ ...editProjectForm, isPublic: e.target.checked })
                  }
                  className="accent-[#ff7a00]"
                />
                <span>Afficher ce projet sur le site public</span>
              </label>
              <div className="pt-3 flex justify-end gap-2 border-t border-slate-200/70 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setEditingProject(null)}
                  className="rounded-lg border border-slate-200 dark:border-white/15 px-4 py-2 text-xs font-semibold"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#ff7a00] hover:bg-[#ff9d2e] px-4 py-2 text-xs font-bold text-white"
                >
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Department Modal */}
      {editingDept && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => setEditingDept(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/15 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <h3 className="font-display text-lg font-bold text-[#062b55] dark:text-white">
                Modifier le département
              </h3>
              <button
                type="button"
                onClick={() => setEditingDept(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEditDept} className="space-y-3.5">
              <div>
                <label className={labelCls}>Nom du département *</label>
                <input
                  required
                  value={editDeptForm.name}
                  onChange={(e) => setEditDeptForm({ ...editDeptForm, name: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Description</label>
                <textarea
                  rows={3}
                  value={editDeptForm.description}
                  onChange={(e) =>
                    setEditDeptForm({ ...editDeptForm, description: e.target.value })
                  }
                  className={inputCls}
                />
              </div>
              <div className="pt-3 flex justify-end gap-2 border-t border-slate-200/70 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setEditingDept(null)}
                  className="rounded-lg border border-slate-200 dark:border-white/15 px-4 py-2 text-xs font-semibold"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#ff7a00] hover:bg-[#ff9d2e] px-4 py-2 text-xs font-bold text-white"
                >
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Year Modal */}
      {editingYear && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => setEditingYear(null)}
        >
          <div
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/15 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <div className="text-xs font-semibold text-[#ff7a00] font-mono-tabular">
                  {editingYear.label}
                </div>
                <h3 className="font-display text-lg font-bold text-[#062b55] dark:text-white">
                  Modifier l&apos;exercice
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingYear(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEditYear} className="space-y-3.5">
              <div>
                <label className={labelCls}>Titre officiel *</label>
                <input
                  required
                  value={editYearForm.title}
                  onChange={(e) => setEditYearForm({ ...editYearForm, title: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Sous-titre</label>
                <input
                  value={editYearForm.subtitle}
                  onChange={(e) => setEditYearForm({ ...editYearForm, subtitle: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Thème stratégique *</label>
                <input
                  required
                  value={editYearForm.theme}
                  onChange={(e) => setEditYearForm({ ...editYearForm, theme: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Date de début</label>
                  <input
                    type="date"
                    value={editYearForm.startDate}
                    onChange={(e) => setEditYearForm({ ...editYearForm, startDate: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Date de fin</label>
                  <input
                    type="date"
                    value={editYearForm.endDate}
                    onChange={(e) => setEditYearForm({ ...editYearForm, endDate: e.target.value })}
                    className={inputCls}
                  />
                </div>
              </div>
              <div>
                <label className={labelCls}>Statut</label>
                <select
                  value={editYearForm.status}
                  onChange={(e) => setEditYearForm({ ...editYearForm, status: e.target.value })}
                  className={inputCls}
                >
                  <option value="preparation">En préparation</option>
                  <option value="active">Actif</option>
                  <option value="closed">Clôturé</option>
                  <option value="archived">Archivé</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Objectifs</label>
                <textarea
                  rows={2}
                  value={editYearForm.objectives}
                  onChange={(e) => setEditYearForm({ ...editYearForm, objectives: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Résultats</label>
                <textarea
                  rows={2}
                  value={editYearForm.results}
                  onChange={(e) => setEditYearForm({ ...editYearForm, results: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div className="pt-3 flex justify-end gap-2 border-t border-slate-200/70 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setEditingYear(null)}
                  className="rounded-lg border border-slate-200 dark:border-white/15 px-4 py-2 text-xs font-semibold"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#ff7a00] hover:bg-[#ff9d2e] px-4 py-2 text-xs font-bold text-white"
                >
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
