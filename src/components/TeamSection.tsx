import { useMemo, useState } from 'react';
import {
  Building2,
  Calendar,
  Download,
  Grid2X2,
  List,
  Loader2,
  LogIn,
  Search,
  UserPlus,
} from 'lucide-react';
import { exportMembersListPdf } from '../lib/pdfExport.ts';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import type {
  AppView,
  Department,
  MemberRecord,
  PekdevYear,
  PublicStats,
} from '../types.ts';
import { IMAGE_MAP, STATUS_LABELS } from '../types.ts';

interface TeamSectionProps {
  years: PekdevYear[];
  activeYear: PekdevYear | null;
  departments: Department[];
  members: MemberRecord[];
  stats: PublicStats;
  teamIntro?: string;
  onSelectMember: (member: MemberRecord) => void;
  onNavigate: (view: AppView) => void;
  onNotify?: (msg: string) => void;
  isSignedIn?: boolean;
  onSignIn?: () => void;
}

export function TeamSection({
  years,
  activeYear,
  departments,
  members,
  stats,
  teamIntro,
  onSelectMember,
  onNavigate,
  onNotify,
  isSignedIn = false,
  onSignIn,
}: TeamSectionProps) {
  const [selectedYearLabel, setSelectedYearLabel] = useState<string>(
    activeYear?.label ?? 'all',
  );
  const [query, setQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [layout, setLayout] = useState<'grid' | 'list'>('grid');
  const [exportingPdf, setExportingPdf] = useState(false);

  const selectedYearObj =
    selectedYearLabel === 'all'
      ? null
      : years.find((y) => y.label === selectedYearLabel) ?? null;

  const founder = members.find((m) => m.status === 'founder') ?? members[0] ?? null;

  const filteredMembers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return members.filter((m) => {
      if (selectedYearLabel !== 'all') {
        const hasYear = m.assignments.some((a) => a.yearLabel === selectedYearLabel);
        if (!hasYear) return false;
      }
      if (deptFilter !== 'all') {
        const inDept = m.assignments.some((a) => String(a.departmentId) === deptFilter);
        if (!inDept) return false;
      }
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (q) {
        const hay = [
          m.displayName,
          m.biography,
          ...m.skills.map((s) => s.skillName),
          ...m.assignments.map((a) => `${a.positionTitle ?? ''} ${a.departmentName ?? ''}`),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [members, selectedYearLabel, deptFilter, statusFilter, query]);

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      await exportMembersListPdf({
        members: filteredMembers,
        yearLabel: selectedYearLabel === 'all' ? 'Tous' : selectedYearLabel,
        subtitle: selectedYearObj?.title || 'Liste officielle publique des membres PEKDEV',
        includePrivateContact: false,
        totalDepartments: departments.length,
      });
      onNotify?.('Liste officielle des membres exportée en PDF.');
    } catch {
      onNotify?.('Impossible de générer le PDF des membres.');
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <div className="space-y-6 sm:space-y-7">
      {/* Intro & Founder Spotlight */}
      <section className="rounded-[24px] sm:rounded-[28px] bg-white dark:bg-[#0d1b2b] border border-slate-200/80 dark:border-white/10 p-5 sm:p-6 md:p-9">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-[#ff7a00]">
              Notre équipe officielle
            </div>
            <h1 className="mt-1 font-display text-2xl md:text-4xl font-extrabold text-[#062b55] dark:text-white tracking-tight text-balance">
              Les personnes qui construisent PEKDEV
            </h1>
            <p className="mt-3 text-sm md:text-base text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
              {teamIntro ||
                "Depuis sa création, PEKDEV se développe grâce à des personnes engagées qui partagent une ambition commune : utiliser la technologie, la créativité et l'innovation pour répondre aux besoins réels de la société."}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={exportingPdf}
              onClick={handleExportPdf}
              className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/5 hover:bg-[#062b55] hover:text-white hover:border-[#062b55] dark:hover:bg-white/15 px-4 py-2.5 text-xs sm:text-sm font-bold text-[#062b55] dark:text-white transition-colors whitespace-nowrap shrink-0"
            >
              {exportingPdf ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              <span>{exportingPdf ? 'Export PDF…' : 'Liste PDF'}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('careers')}
              className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#ff7a00] hover:bg-[#ff9d2e] px-5 py-2.5 text-xs sm:text-sm font-bold text-white transition-colors whitespace-nowrap shrink-0"
            >
              <UserPlus className="h-4 w-4" />
              <span>Rejoindre l&apos;équipe</span>
            </button>
          </div>
        </div>

        {/* Founder Word */}
        {founder && (
          <div className="mt-8 grid grid-cols-1 md:grid-cols-[240px_1fr] gap-6 items-center rounded-2xl bg-[#fffaf2] dark:bg-[#07111e] border border-slate-200/70 dark:border-white/10 p-5 md:p-7">
            <div className="aspect-square rounded-2xl overflow-hidden bg-[#062b55]">
              <img
                src={founder.profilePhoto || IMAGE_MAP.founder}
                alt={founder.displayName}
                className="h-full w-full object-cover"
                referrerPolicy="no-referrer"
              />
            </div>
            <div>
              <div className="text-xs font-semibold text-[#ff7a00]">
                Mot du fondateur · Direction générale
              </div>
              <h2 className="mt-1 font-display text-2xl font-extrabold text-[#062b55] dark:text-white">
                {founder.displayName}
              </h2>
              <div className="mt-1 text-sm font-medium text-slate-600 dark:text-slate-300">
                Fondateur &amp; CEO de PEKDEV · Digital Solutions &amp; Innovation
              </div>
              <p className="mt-4 text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {founder.biography}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                {founder.skills.slice(0, 5).map((s, idx) => (
                  <span key={s.id} className="inline-flex items-center gap-3">
                    <span>{s.skillName}</span>
                    {idx < 4 && <span aria-hidden="true">·</span>}
                  </span>
                ))}
              </div>
              <div className="mt-5">
                <button
                  type="button"
                  onClick={() => onSelectMember(founder)}
                  className="rounded-xl bg-[#062b55] hover:bg-[#0b3c73] dark:bg-white/10 dark:hover:bg-white/20 px-4 py-2 text-xs font-bold text-white transition-colors"
                >
                  Consulter la fiche complète
                </button>
              </div>
            </div>
          </div>
        )}

        {!isSignedIn && onSignIn && (
          <div className="mt-6 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <span className="text-slate-600 dark:text-slate-300">
              <strong className="text-[#062b55] dark:text-white">Affichage public :</strong> seuls les profils publics et validés sont affichés ici. Les matricules, coordonnées internes, missions et profils privés sont réservés aux comptes connectés.
            </span>
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#062b55] hover:bg-[#0b3c73] dark:bg-[#ff7a00] px-3.5 py-2 font-bold text-white whitespace-nowrap shrink-0"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Se connecter</span>
            </button>
          </div>
        )}
      </section>

      {/* Dynamic Year Navigation & Filters */}
      <section className="rounded-[28px] bg-white dark:bg-[#0d1b2b] border border-slate-200/80 dark:border-white/10 p-6 md:p-9">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl md:text-2xl font-extrabold text-[#062b55] dark:text-white">
              {selectedYearObj ? selectedYearObj.title : 'Tous les membres officiels'}
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              {selectedYearObj
                ? selectedYearObj.subtitle || selectedYearObj.theme
                : "Historique consolidé des profils officiellement validés par PEKDEV."}
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-white/8 shrink-0 overflow-x-auto max-w-full">
            <button
              type="button"
              onClick={() => setSelectedYearLabel('all')}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                selectedYearLabel === 'all'
                  ? 'bg-[#062b55] text-white dark:bg-[#ff7a00]'
                  : 'text-slate-600 dark:text-slate-300 hover:text-[#062b55] dark:hover:text-white'
              }`}
            >
              Tous
            </button>
            {years.map((y) => (
              <button
                key={y.id}
                type="button"
                onClick={() => setSelectedYearLabel(y.label)}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                  selectedYearLabel === y.label
                    ? 'bg-[#062b55] text-white dark:bg-[#ff7a00]'
                    : 'text-slate-600 dark:text-slate-300 hover:text-[#062b55] dark:hover:text-white'
                }`}
              >
                {y.label}
              </button>
            ))}
          </div>
        </div>

        {/* Search & Filters */}
        <div className="mt-6 grid grid-cols-1 md:grid-cols-[1fr_220px_190px_auto] gap-3">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher par nom, compétence ou fonction…"
              className="w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] pl-10 pr-4 py-2.5 text-sm text-[#062b55] dark:text-white focus:outline-none focus:border-[#ff7a00]"
            />
          </div>
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-3 py-2.5 text-sm text-[#062b55] dark:text-white"
          >
            <option value="all">Tous les départements</option>
            {departments.map((d) => (
              <option key={d.id} value={String(d.id)}>
                {d.name}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-3 py-2.5 text-sm text-[#062b55] dark:text-white"
          >
            <option value="all">Tous les statuts</option>
            {Object.entries(STATUS_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-white/8 shrink-0">
            <button
              type="button"
              onClick={() => setLayout('grid')}
              aria-label="Affichage en grille"
              className={`p-2 rounded-lg transition-colors ${
                layout === 'grid'
                  ? 'bg-white dark:bg-[#0d1b2b] text-[#062b55] dark:text-white shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              <Grid2X2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setLayout('list')}
              aria-label="Affichage en liste"
              className={`p-2 rounded-lg transition-colors ${
                layout === 'list'
                  ? 'bg-white dark:bg-[#0d1b2b] text-[#062b55] dark:text-white shadow-xs'
                  : 'text-slate-500'
              }`}
            >
              <List className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Members List / Grid */}
        <div className="mt-7">
          {filteredMembers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 p-10 text-center">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Aucun membre public ne correspond à ces critères pour cet exercice.
              </p>
            </div>
          ) : layout === 'grid' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredMembers.map((m) => {
                const assignment =
                  m.assignments.find((a) => a.yearLabel === selectedYearLabel) ??
                  m.assignments[0];
                return (
                  <article
                    key={m.id}
                    className="rounded-3xl border border-slate-200/80 dark:border-white/10 bg-[#fffaf2]/60 dark:bg-[#07111e]/70 p-6 flex flex-col justify-between transition-transform duration-150 hover:-translate-y-1"
                  >
                    <div>
                      <div className="flex items-center gap-4">
                        {m.profilePhoto ? (
                          <img
                            src={m.profilePhoto}
                            alt={m.displayName}
                            className="h-16 w-16 rounded-full object-cover border-2 border-[#ff7a00] shrink-0"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <div className="h-16 w-16 rounded-full bg-[#062b55] text-white flex items-center justify-center font-display text-lg font-bold shrink-0">
                            {m.firstName.slice(0, 1)}
                            {m.lastName.slice(0, 1)}
                          </div>
                        )}
                        <div className="min-w-0">
                          <h3 className="font-display text-base font-extrabold text-[#062b55] dark:text-white truncate">
                            {m.displayName}
                          </h3>
                          <div className="text-xs font-semibold text-[#ff7a00] truncate">
                            {assignment?.positionTitle || STATUS_LABELS[m.status] || m.status}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {assignment?.departmentName || 'Direction générale'}
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
                        <span>{STATUS_LABELS[m.status] || m.status}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {m.assignments.map((a) => a.yearLabel).filter(Boolean).join(', ')}
                        </span>
                      </div>

                      <p className="mt-3 text-xs text-slate-600 dark:text-slate-300 line-clamp-3 leading-relaxed">
                        {m.biography || 'Profil officiel PEKDEV.'}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectMember(m)}
                      className="mt-5 w-full rounded-xl bg-[#062b55] hover:bg-[#0b3c73] dark:bg-white/10 dark:hover:bg-[#ff7a00] px-4 py-2.5 text-xs font-bold text-white transition-colors"
                    >
                      Voir le profil
                    </button>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-white/10 text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-3 pr-4 font-semibold">Membre</th>
                    <th className="py-3 pr-4 font-semibold">Fonction</th>
                    <th className="py-3 pr-4 font-semibold">Département</th>
                    <th className="py-3 pr-4 font-semibold">Exercices</th>
                    <th className="py-3 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredMembers.map((m) => {
                    const assignment = m.assignments[0];
                    return (
                      <tr
                        key={m.id}
                        className="border-b border-slate-200/60 dark:border-white/5 text-sm hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                      >
                        <td className="py-3 pr-4 font-bold text-[#062b55] dark:text-white whitespace-nowrap">
                          {m.displayName}
                        </td>
                        <td className="py-3 pr-4 text-xs text-slate-600 dark:text-slate-300">
                          {assignment?.positionTitle || STATUS_LABELS[m.status]}
                        </td>
                        <td className="py-3 pr-4 text-xs text-slate-600 dark:text-slate-300">
                          {assignment?.departmentName || 'Direction générale'}
                        </td>
                        <td className="py-3 pr-4 text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                          {m.assignments.map((a) => a.yearLabel).join(', ')}
                        </td>
                        <td className="py-3 text-right">
                          <button
                            type="button"
                            onClick={() => onSelectMember(m)}
                            className="text-xs font-bold text-[#ff7a00] hover:underline whitespace-nowrap"
                          >
                            Voir le profil
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <p className="mt-6 text-xs text-slate-500 dark:text-slate-400">
          Les autres membres sont publiés exclusivement après validation administrative et consentement explicite.
        </p>
      </section>

      {/* Historical Timeline & Live Statistics */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-[28px] bg-white dark:bg-[#0d1b2b] border border-slate-200/80 dark:border-white/10 p-6 md:p-8">
          <div className="text-xs font-semibold text-[#ff7a00]">Archives</div>
          <h3 className="mt-1 font-display text-xl font-extrabold text-[#062b55] dark:text-white">
            Historique des exercices PEKDEV
          </h3>
          <div className="mt-6 space-y-5 relative pl-6 border-l border-slate-200 dark:border-white/15">
            {years.map((y) => (
              <div key={y.id} className="relative">
                <div className="text-xs font-mono-tabular font-bold text-[#ff7a00]">
                  {y.label} · {y.status === 'active' ? 'Actif' : y.status === 'closed' ? 'Clôturé' : 'Préparation'}
                </div>
                <h4 className="mt-1 font-display text-base font-bold text-[#062b55] dark:text-white">
                  {y.theme}
                </h4>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {y.objectives}
                </p>
                <div className="mt-1.5 flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3 w-3" />
                    {y.startDate} → {y.endDate}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="h-3 w-3" />
                    {stats.membersByYear.find((b) => b.year === y.label)?.count ?? 0} membre(s) validé(s)
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-[28px] bg-white dark:bg-[#0d1b2b] border border-slate-200/80 dark:border-white/10 p-6 md:p-8 flex flex-col">
          <div className="text-xs font-semibold text-[#ff7a00]">Données réelles</div>
          <h3 className="mt-1 font-display text-xl font-extrabold text-[#062b55] dark:text-white">
            Statistiques de l&apos;équipe
          </h3>

          <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Membres', val: stats.totalMembers },
              { label: 'Actifs', val: stats.activeMembers },
              { label: 'Départements', val: stats.departmentsCount },
              { label: 'Exercices', val: stats.yearsCount },
            ].map((k) => (
              <div
                key={k.label}
                className="rounded-2xl bg-[#062b55] text-white p-4 text-center"
              >
                <div className="font-display text-2xl font-extrabold tabular-nums">
                  {k.val}
                </div>
                <div className="mt-1 text-[11px] text-slate-300">{k.label}</div>
              </div>
            ))}
          </div>

          <div className="mt-6 h-56 flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.membersByYear}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(100,116,139,0.2)" />
                <XAxis dataKey="year" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" name="Membres validés" fill="#ff7a00" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>
    </div>
  );
}
