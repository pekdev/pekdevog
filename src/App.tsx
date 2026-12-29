import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  Bot,
  ExternalLink,
  Mail,
  MessageCircle,
  Phone,
  X,
} from 'lucide-react';
import { auth, authFetch, logOut, signInWithGoogle } from './lib/firebase.ts';
import type {
  AppView,
  AuthMeResponse,
  MemberRecord,
  PublicOverviewResponse,
} from './types.ts';
import { DEFAULT_SITE_SETTINGS, IMAGE_MAP, STATUS_LABELS } from './types.ts';
import { PekdevSidebar } from './components/PekdevSidebar.tsx';
import { AssistantPanel } from './components/AssistantPanel.tsx';
import { TeamSection } from './components/TeamSection.tsx';
import { OrgChartSection } from './components/OrgChartSection.tsx';
import { MemberDashboard } from './components/MemberDashboard.tsx';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { PekdevFinanceApp } from './components/finance/PekdevFinanceApp.tsx';
import { PekdevFinanceManager } from './components/finance/PekdevFinanceManager.tsx';
import {
  AboutView,
  AcademyView,
  BlogView,
  CareersFormView,
  HomeShowcase,
  LegalView,
  PortfolioView,
  QuoteFormView,
  ServicesView,
  ShopView,
} from './components/PublicPages.tsx';

export default function App() {
  const [view, setView] = useState<AppView>('home');
  const [darkMode, setDarkMode] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrollPct, setScrollPct] = useState(0);
  const [overview, setOverview] = useState<PublicOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [authState, setAuthState] = useState<AuthMeResponse | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [selectedMember, setSelectedMember] = useState<MemberRecord | null>(null);
  const [financeMode, setFinanceMode] = useState<'manager' | 'offline'>('manager');
  const [aiOpen, setAiOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 4500);
  }, []);

  const fetchOverview = useCallback(async () => {
    try {
      const res = await fetch('/api/public/overview');
      const data = await res.json();
      if (res.ok) setOverview(data);
    } catch {
      // Keep UI responsive even if retry is needed
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  useEffect(() => {
    const saved = localStorage.getItem('pekdev-theme');
    if (saved === 'dark') {
      setDarkMode(true);
      document.documentElement.classList.add('dark');
    }
  }, []);

  const toggleDark = () => {
    setDarkMode((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle('dark', next);
      localStorage.setItem('pekdev-theme', next ? 'dark' : 'light');
      return next;
    });
  };

  useEffect(() => {
    const onScroll = () => {
      const docHeight =
        document.documentElement.scrollHeight - window.innerHeight;
      const pct = docHeight > 0 ? Math.min(1, Math.max(0, window.scrollY / docHeight)) : 0;
      setScrollPct(pct);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setAuthState(null);
        return;
      }
      try {
        const res = await authFetch('/api/auth/me');
        if (res.ok) {
          const data: AuthMeResponse = await res.json();
          setAuthState(data);
        } else {
          setAuthState(null);
        }
      } catch {
        setAuthState(null);
      }
    });
    return () => unsub();
  }, []);

  const handleSignIn = async () => {
    setSigningIn(true);
    try {
      await signInWithGoogle();
      notify('Connexion Google réussie.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Connexion annulée.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await logOut();
    setAuthState(null);
    if (view === 'member-dashboard' || view === 'admin-dashboard') {
      setView('home');
    }
    notify('Vous êtes déconnecté.');
  };

  const handleNavigate = (next: AppView) => {
    setView(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (loading && !overview) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#fffaf2] dark:bg-[#07111e] text-[#062b55] dark:text-white p-6">
        <div className="h-20 w-20 rounded-2xl bg-white p-3 shadow-lg border border-slate-200 flex items-center justify-center animate-pulse">
          <img
            src={IMAGE_MAP.logo}
            alt="Chargement PEKDEV"
            className="h-full w-full object-contain"
          />
        </div>
        <div className="mt-4 font-display text-lg font-extrabold tracking-tight">
          PEKDEV
        </div>
        <div className="text-xs text-slate-500">Digital Solutions &amp; Innovation</div>
      </div>
    );
  }

  const safeOverview: PublicOverviewResponse = overview ?? {
    activeYear: null,
    years: [],
    departments: [],
    positions: [],
    members: [],
    projects: [],
    stats: {
      totalMembers: 0,
      activeMembers: 0,
      departmentsCount: 0,
      yearsCount: 0,
      projectsCount: 0,
      completedProjects: 0,
      membersByYear: [],
      membersByDepartment: [],
    },
    aiAvailable: false,
  };

  const siteSettings = safeOverview.siteSettings ?? DEFAULT_SITE_SETTINGS;
  const waNumber = siteSettings.whatsappNumber.replace(/[^\d]/g, '') || '25761000000';

  const isAdmin =
    authState &&
    ['super_admin', 'admin', 'executive', 'department_head'].includes(
      authState.user.role,
    );

  return (
    <div className="min-h-screen relative">
      {/* Top orange scroll progress bar */}
      <div
        aria-hidden="true"
        className="pek-progress w-full no-print"
        style={{ transform: `scaleX(${scrollPct})` }}
      />
      <div aria-hidden="true" className="pek-bg-blob-navy no-print" />
      <div aria-hidden="true" className="pek-bg-blob-orange no-print" />

      <div className="relative z-10 max-w-[1440px] mx-auto px-0 lg:px-5 lg:py-5 flex flex-col lg:flex-row gap-0 lg:gap-6">
        <PekdevSidebar
          activeView={view}
          onNavigate={handleNavigate}
          darkMode={darkMode}
          onToggleDark={toggleDark}
          mobileOpen={mobileOpen}
          onToggleMobile={() => setMobileOpen((p) => !p)}
          authState={authState}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          signingIn={signingIn}
          siteSettings={siteSettings}
        />

        <main className="flex-1 min-w-0 px-3.5 pt-4 pb-24 sm:px-4 lg:px-0 lg:py-0">
          {view === 'home' && (
            <HomeShowcase
              stats={safeOverview.stats}
              projects={safeOverview.projects}
              siteSettings={siteSettings}
              onNavigate={handleNavigate}
            />
          )}

          {view === 'about' && (
            <AboutView siteSettings={siteSettings} onNavigate={handleNavigate} />
          )}
          {view === 'services' && (
            <ServicesView
              departments={safeOverview.departments}
              onNavigate={handleNavigate}
            />
          )}
          {view === 'team' && (
            <TeamSection
              years={safeOverview.years}
              activeYear={safeOverview.activeYear}
              departments={safeOverview.departments}
              members={safeOverview.members}
              stats={safeOverview.stats}
              teamIntro={siteSettings.teamIntro}
              onSelectMember={setSelectedMember}
              onNavigate={handleNavigate}
              onNotify={notify}
              isSignedIn={Boolean(authState)}
              onSignIn={handleSignIn}
            />
          )}
          {view === 'orgchart' && (
            <OrgChartSection
              departments={safeOverview.departments}
              members={safeOverview.members}
              years={safeOverview.years}
              activeYear={safeOverview.activeYear}
              onSelectMember={setSelectedMember}
              onNotify={notify}
            />
          )}
          {view === 'portfolio' && (
            <PortfolioView projects={safeOverview.projects} />
          )}
          {view === 'academy' && <AcademyView onNavigate={handleNavigate} />}
          {view === 'shop' && <ShopView onNavigate={handleNavigate} />}
          {view === 'blog' && <BlogView />}
          {view === 'careers' && (
            <CareersFormView
              departments={safeOverview.departments}
              onSuccess={notify}
            />
          )}
          {view === 'quote' && <QuoteFormView onSuccess={notify} />}
          {view === 'pekdev-finance' &&
            (financeMode === 'manager' ? (
              <PekdevFinanceManager
                authState={authState}
                darkMode={darkMode}
                onSignIn={handleSignIn}
                onNotify={notify}
                onOpenOffline={() => setFinanceMode('offline')}
              />
            ) : (
              <div className="space-y-4">
                <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 px-4 py-2.5 text-xs">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                    Mode local hors ligne (IndexedDB)
                  </span>
                  <button
                    type="button"
                    onClick={() => setFinanceMode('manager')}
                    className="rounded-lg bg-[#062b55] hover:bg-[#0b3c73] px-3 py-1.5 font-bold text-white transition-colors"
                  >
                    Retour à PEKDEV FINANCE MANAGER
                  </button>
                </div>
                <PekdevFinanceApp darkMode={darkMode} onNotify={notify} />
              </div>
            ))}
          {view === 'privacy' && <LegalView type="privacy" siteSettings={siteSettings} />}
          {view === 'terms' && <LegalView type="terms" siteSettings={siteSettings} />}

          {view === 'member-dashboard' &&
            (authState ? (
              <MemberDashboard authState={authState} onNotify={notify} />
            ) : (
              <div className="rounded-[28px] bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-10 text-center">
                <h2 className="font-display text-xl font-bold text-[#062b55] dark:text-white">
                  Connexion requise
                </h2>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                  Connectez-vous avec votre compte Google pour accéder à votre espace membre PEKDEV.
                </p>
                <button
                  type="button"
                  onClick={handleSignIn}
                  className="mt-5 rounded-xl bg-[#ff7a00] hover:bg-[#ff9d2e] px-5 py-2.5 text-sm font-bold text-white"
                >
                  Se connecter avec Google
                </button>
              </div>
            ))}

          {view === 'admin-dashboard' &&
            (isAdmin ? (
              <AdminDashboard
                onNotify={notify}
                onDataChanged={fetchOverview}
                userRole={authState?.user.role}
              />
            ) : (
              <div className="rounded-[28px] bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-10 text-center text-sm text-slate-600 dark:text-slate-300">
                Accès réservé à la direction et aux administrateurs autorisés de PEKDEV.
              </div>
            ))}

          {/* Footer */}
          <footer className="mt-10 pt-6 pb-8 border-t border-slate-200/80 dark:border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400 no-print">
            <div className="text-center sm:text-left">
              © {new Date().getFullYear()}{' '}
              <strong className="text-[#062b55] dark:text-white">{siteSettings.companyName}</strong> —{' '}
              {siteSettings.signature} · {siteSettings.location}
              {(siteSettings.contactEmail || siteSettings.contactPhone) && (
                <span className="block sm:inline sm:ml-2 text-slate-400 dark:text-slate-500">
                  {[siteSettings.contactEmail, siteSettings.contactPhone].filter(Boolean).join(' · ')}
                </span>
              )}
            </div>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => handleNavigate('privacy')}
                className="hover:text-[#ff7a00]"
              >
                Confidentialité
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('terms')}
                className="hover:text-[#ff7a00]"
              >
                Conditions
              </button>
            </div>
          </footer>
        </main>
      </div>

      {/* Member Detail Modal */}
      {selectedMember && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs"
          onClick={() => setSelectedMember(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-[28px] bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/15 p-6 md:p-8 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-4">
                {selectedMember.profilePhoto ? (
                  <img
                    src={selectedMember.profilePhoto}
                    alt={selectedMember.displayName}
                    className="h-20 w-20 rounded-2xl object-cover border-2 border-[#ff7a00] shrink-0"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="h-20 w-20 rounded-2xl bg-[#062b55] text-white flex items-center justify-center font-display text-2xl font-bold shrink-0">
                    {selectedMember.firstName.slice(0, 1)}
                    {selectedMember.lastName.slice(0, 1)}
                  </div>
                )}
                <div>
                  <div className="text-xs font-semibold text-[#ff7a00]">
                    {selectedMember.memberCode !== 'PUBLIC'
                      ? `${selectedMember.memberCode} · `
                      : ''}
                    {STATUS_LABELS[selectedMember.status] || selectedMember.status}
                  </div>
                  <h2 className="font-display text-2xl font-extrabold text-[#062b55] dark:text-white">
                    {selectedMember.displayName}
                  </h2>
                  <div className="text-sm text-slate-600 dark:text-slate-300">
                    {selectedMember.assignments[0]?.positionTitle} · {selectedMember.assignments[0]?.departmentName}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMember(null)}
                aria-label="Fermer"
                className="p-2 rounded-xl bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {selectedMember.biography && (
              <div className="mt-6">
                <h3 className="font-display text-sm font-bold text-[#062b55] dark:text-white">
                  Présentation
                </h3>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {selectedMember.biography}
                </p>
              </div>
            )}

            {selectedMember.missions && (
              <div className="mt-5">
                <h3 className="font-display text-sm font-bold text-[#062b55] dark:text-white">
                  Missions et responsabilités
                </h3>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {selectedMember.missions}
                </p>
              </div>
            )}

            {selectedMember.skills.length > 0 && (
              <div className="mt-5">
                <h3 className="font-display text-sm font-bold text-[#062b55] dark:text-white">
                  Compétences principales
                </h3>
                <div className="mt-2.5 space-y-2">
                  {selectedMember.skills.map((s) => (
                    <div key={s.id} className="space-y-1">
                      <div className="flex justify-between text-xs font-semibold">
                        <span>{s.skillName}</span>
                        <span className="text-[#ff7a00] tabular-nums">{s.proficiencyLevel}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#062b55] to-[#ff7a00]"
                          style={{ width: `${s.proficiencyLevel}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-6 pt-4 border-t border-slate-200/80 dark:border-white/10 flex flex-wrap gap-4 text-xs">
              {selectedMember.professionalEmail && (
                <a
                  href={`mailto:${selectedMember.professionalEmail}`}
                  className="inline-flex items-center gap-1.5 font-semibold text-[#062b55] dark:text-slate-200 hover:text-[#ff7a00]"
                >
                  <Mail className="h-3.5 w-3.5" />
                  <span>{selectedMember.professionalEmail}</span>
                </a>
              )}
              {selectedMember.professionalPhone && (
                <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <Phone className="h-3.5 w-3.5" />
                  <span>{selectedMember.professionalPhone}</span>
                </span>
              )}
              {selectedMember.linkedinUrl && (
                <a
                  href={selectedMember.linkedinUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#ff7a00] hover:underline"
                >
                  <span>LinkedIn</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
              {selectedMember.githubUrl && (
                <a
                  href={selectedMember.githubUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#ff7a00] hover:underline"
                >
                  <span>GitHub</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Floating PEKDEV AI Chat Dialog */}
      {aiOpen && (
        <AssistantPanel
          aiAvailable={safeOverview.aiAvailable}
          onNavigate={handleNavigate}
          onClose={() => setAiOpen(false)}
          waNumber={waNumber}
        />
      )}

      {/* Floating Action Buttons: PEKDEV AI + WhatsApp */}
      <div className="no-print fixed bottom-[76px] right-4 lg:bottom-5 lg:right-5 z-30 flex flex-col items-center gap-2.5">
        <button
          type="button"
          onClick={() => setAiOpen((prev) => !prev)}
          aria-label={aiOpen ? 'Fermer PEKDEV AI' : 'Ouvrir PEKDEV AI'}
          title="PEKDEV AI Assistant"
          className="h-12 w-12 lg:h-14 lg:w-14 rounded-full bg-[#062b55] hover:bg-[#0b3c73] text-white border-2 border-[#ff7a00] flex items-center justify-center shadow-lg transition-transform duration-150 hover:scale-105"
        >
          {aiOpen ? (
            <X className="h-6 w-6 lg:h-7 lg:w-7 text-[#ff9d2e]" />
          ) : (
            <Bot className="h-6 w-6 lg:h-7 lg:w-7 text-[#ff9d2e]" />
          )}
        </button>

        <a
          href={`https://wa.me/${waNumber}?text=${encodeURIComponent(`Bonjour ${siteSettings.companyName}, je souhaite entrer en contact avec votre équipe.`)}`}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Contacter ${siteSettings.companyName} sur WhatsApp`}
          title="WhatsApp"
          className="h-12 w-12 lg:h-14 lg:w-14 rounded-full bg-[#25D366] hover:bg-[#1ebe5a] text-white flex items-center justify-center shadow-lg transition-transform duration-150 hover:scale-105"
        >
          <MessageCircle className="h-6 w-6 lg:h-7 lg:w-7" />
        </a>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className="no-print fixed bottom-[192px] right-4 left-4 sm:left-auto sm:max-w-sm lg:bottom-36 lg:right-5 z-50 rounded-2xl bg-[#062b55] text-white border border-[#ff7a00]/50 px-4 py-3 text-xs font-semibold shadow-xl"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
