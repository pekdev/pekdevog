import { useState } from 'react';
import { Building2, Download, Loader2, Printer, Users } from 'lucide-react';
import { exportOrgChartPdf } from '../lib/pdfExport.ts';
import type { Department, MemberRecord, PekdevYear } from '../types.ts';

interface OrgChartSectionProps {
  departments: Department[];
  members: MemberRecord[];
  years: PekdevYear[];
  activeYear: PekdevYear | null;
  onSelectMember: (member: MemberRecord) => void;
  onNotify?: (msg: string) => void;
}

export function OrgChartSection({
  departments,
  members,
  years,
  activeYear,
  onSelectMember,
  onNotify,
}: OrgChartSectionProps) {
  const [selectedYearId, setSelectedYearId] = useState<number>(
    activeYear?.id ?? years[0]?.id ?? 0,
  );
  const [exporting, setExporting] = useState(false);

  const selectedYear = years.find((y) => y.id === selectedYearId) ?? activeYear ?? null;
  const rootDept = departments.find((d) => d.parentDepartmentId === null) ?? departments[0];
  const childDepts = departments.filter((d) => d.id !== rootDept?.id);

  const getDeptMembers = (deptId: number) =>
    members.filter((m) =>
      m.assignments.some(
        (a) =>
          a.departmentId === deptId &&
          (selectedYearId === 0 || a.pekdevYearId === selectedYearId),
      ),
    );

  const rootMembers = rootDept ? getDeptMembers(rootDept.id) : [];

  const handleExportPdf = async () => {
    setExporting(true);
    try {
      await exportOrgChartPdf({
        departments,
        members,
        yearLabel: selectedYear?.label || '2025-2026',
        yearId: selectedYearId,
        yearTitle: selectedYear?.title,
      });
      onNotify?.('Organigramme officiel PEKDEV exporté en PDF.');
    } catch {
      onNotify?.('Impossible de générer le PDF de l’organigramme.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <section className="rounded-[24px] sm:rounded-[28px] bg-white dark:bg-[#0d1b2b] border border-slate-200/80 dark:border-white/10 p-5 sm:p-6 md:p-9">
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4 pb-6 border-b border-slate-200/80 dark:border-white/10">
        <div>
          <div className="text-xs font-semibold text-[#ff7a00]">
            Gouvernance &amp; structure
          </div>
          <h2 className="mt-1 font-display text-2xl md:text-3xl font-extrabold text-[#062b55] dark:text-white tracking-tight text-balance">
            Organigramme officiel de PEKDEV
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
            Structure hiérarchique publique par département. Seules les nominations publiques validées sont visibles sans compte ; les effectifs internes complets sont accessibles depuis l&apos;administration.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 no-print shrink-0">
          <select
            value={selectedYearId}
            onChange={(e) => setSelectedYearId(Number(e.target.value))}
            aria-label="Sélectionner l'exercice"
            className="min-h-[40px] rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-3 py-2 text-xs font-semibold text-[#062b55] dark:text-white"
          >
            {years.map((y) => (
              <option key={y.id} value={y.id}>
                Exercice {y.label} {y.isActive ? '(Actif)' : ''}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 sm:flex items-center gap-2">
            <button
              type="button"
              disabled={exporting}
              onClick={handleExportPdf}
              className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#ff7a00] hover:bg-[#ff9d2e] disabled:opacity-60 px-4 py-2 text-xs font-bold text-white transition-colors whitespace-nowrap"
            >
              {exporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span>{exporting ? 'Export…' : 'Exporter PDF'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#062b55] hover:bg-[#0b3c73] dark:bg-white/10 dark:hover:bg-white/20 px-4 py-2 text-xs font-bold text-white transition-colors whitespace-nowrap"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Imprimer</span>
            </button>
          </div>
        </div>
      </div>

      {/* Top Level: Direction générale */}
      {rootDept && (
        <div className="mt-7 sm:mt-8 flex flex-col items-center">
          <div className="w-full max-w-xl rounded-2xl bg-[#062b55] text-white p-5 sm:p-6 text-center shadow-lg">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-300">
              <Building2 className="h-3.5 w-3.5" />
              <span>Organe directeur</span>
            </div>
            <h3 className="mt-1.5 font-display text-lg sm:text-xl font-bold">{rootDept.name}</h3>
            <p className="mt-1 text-xs text-slate-300">{rootDept.description}</p>

            <div className="mt-4 pt-4 border-t border-white/15 flex flex-wrap justify-center gap-3">
              {rootMembers.length > 0 ? (
                rootMembers.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSelectMember(m)}
                    className="flex items-center gap-2.5 rounded-xl bg-white/10 hover:bg-white/20 px-3.5 py-2 text-left transition-colors"
                  >
                    {m.profilePhoto ? (
                      <img
                        src={m.profilePhoto}
                        alt={m.displayName}
                        className="h-8 w-8 rounded-full object-cover border border-orange-400"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="h-8 w-8 rounded-full bg-[#ff7a00] flex items-center justify-center text-xs font-bold">
                        {m.firstName.slice(0, 1)}
                      </div>
                    )}
                    <div>
                      <div className="text-xs font-bold">{m.displayName}</div>
                      <div className="text-[11px] text-orange-200">
                        {m.assignments.find((a) => a.pekdevYearId === selectedYearId)?.positionTitle || 'Direction'}
                      </div>
                    </div>
                  </button>
                ))
              ) : (
                <span className="text-xs text-slate-300">
                  Aucune nomination publique enregistrée pour cet exercice
                </span>
              )}
            </div>
          </div>

          {/* Vertical connector */}
          <div aria-hidden="true" className="h-6 sm:h-8 w-px bg-slate-300 dark:bg-white/20" />
          <div aria-hidden="true" className="hidden sm:block h-px w-full max-w-4xl bg-slate-300 dark:bg-white/20" />
        </div>
      )}

      {/* Departments Grid */}
      <div className="mt-4 sm:mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {childDepts.map((dept) => {
          const deptMembers = getDeptMembers(dept.id);
          return (
            <div
              key={dept.id}
              className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-[#fffaf2]/60 dark:bg-white/[0.03] p-5 flex flex-col justify-between transition-transform duration-150 hover:-translate-y-0.5"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h4 className="font-display text-sm font-bold text-[#062b55] dark:text-white leading-snug">
                    {dept.name}
                  </h4>
                  <span className="text-xs font-mono-tabular text-[#ff7a00] font-semibold shrink-0">
                    {deptMembers.length}
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {dept.description}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-200/70 dark:border-white/10">
                {deptMembers.length > 0 ? (
                  <div className="space-y-1.5">
                    {deptMembers.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onSelectMember(m)}
                        className="w-full text-left flex items-center gap-2 rounded-lg hover:bg-slate-200/50 dark:hover:bg-white/10 p-1 transition-colors"
                      >
                        <Users className="h-3.5 w-3.5 text-[#ff7a00] shrink-0" />
                        <span className="text-xs font-semibold text-[#062b55] dark:text-slate-100 truncate">
                          {m.displayName}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Postes ouverts · en attente de nomination officielle
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
