import {
  Briefcase,
  Building2,
  ChevronRight,
  GraduationCap,
  Home,
  LayoutDashboard,
  LogIn,
  LogOut,
  Mail,
  Menu,
  MessageCircle,
  Moon,
  Network,
  Shield,
  ShoppingBag,
  Sparkles,
  Sun,
  Users,
  Wallet,
  X,
  BookOpen,
  FileText,
} from 'lucide-react';
import type { AppView, AuthMeResponse, SiteSettings } from '../types.ts';
import { DEFAULT_SITE_SETTINGS, IMAGE_MAP, ROLE_LABELS } from '../types.ts';

interface PekdevSidebarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  darkMode: boolean;
  onToggleDark: () => void;
  mobileOpen: boolean;
  onToggleMobile: () => void;
  authState: AuthMeResponse | null;
  onSignIn: () => void;
  onSignOut: () => void;
  signingIn: boolean;
  siteSettings?: SiteSettings;
}

const NAV_ITEMS: Array<{ id: AppView; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Accueil', icon: Home },
  { id: 'about', label: 'À propos & Histoire', icon: Building2 },
  { id: 'services', label: 'Services & Solutions', icon: Sparkles },
  { id: 'team', label: 'Notre équipe', icon: Users },
  { id: 'orgchart', label: 'Organigramme', icon: Network },
  { id: 'portfolio', label: 'Portfolio & Vidéos', icon: Briefcase },
  { id: 'academy', label: 'PEKDEV Academy', icon: GraduationCap },
  { id: 'shop', label: 'Boutique', icon: ShoppingBag },
  { id: 'blog', label: 'Actualités', icon: BookOpen },
  { id: 'careers', label: 'Recrutement', icon: Mail },
  { id: 'quote', label: 'Demander un devis', icon: FileText },
  { id: 'pekdev-finance', label: 'PEKDEV FINANCE MANAGER', icon: Wallet },
];

export function PekdevSidebar({
  activeView,
  onNavigate,
  darkMode,
  onToggleDark,
  mobileOpen,
  onToggleMobile,
  authState,
  onSignIn,
  onSignOut,
  signingIn,
  siteSettings,
}: PekdevSidebarProps) {
  const s = siteSettings ?? DEFAULT_SITE_SETTINGS;
  const waNumber = s.whatsappNumber.replace(/[^\d]/g, '') || '25761000000';
  const isAdmin =
    authState &&
    ['super_admin', 'admin', 'executive', 'department_head'].includes(
      authState.user.role,
    );

  const handleSelect = (view: AppView) => {
    onNavigate(view);
    if (mobileOpen) onToggleMobile();
  };

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col justify-between p-6 text-white relative overflow-hidden">
      {/* Subtle geometric accent inside sidebar */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -top-20 h-56 w-56 rounded-full bg-[#ff7a00]/20"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-20 bottom-20 h-44 w-44 rounded-full bg-white/5"
      />

      <div className="relative z-10 flex flex-col min-h-0 flex-1">
        {/* Official Brand Lockup */}
        <button
          type="button"
          onClick={() => handleSelect('home')}
          className="flex items-center gap-3.5 text-left group shrink-0"
        >
          <div className="h-12 w-12 rounded-2xl bg-white p-1.5 flex items-center justify-center shrink-0 shadow-sm">
            <img
              src={IMAGE_MAP.logo}
              alt="Logo PEKDEV"
              className="h-full w-full object-contain"
              referrerPolicy="no-referrer"
            />
          </div>
          <div className="min-w-0">
            <div className="font-display text-xl font-extrabold tracking-tight leading-none truncate">
              {s.companyName}
            </div>
            <div className="mt-1 text-[10px] font-semibold tracking-wider text-slate-300 uppercase truncate">
              {s.signature}
            </div>
          </div>
        </button>

        {/* Account block */}
        <div className="mt-5 rounded-2xl bg-white/8 border border-white/12 p-3 shrink-0">
          {authState ? (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2.5">
                {authState.user.photoUrl ? (
                  <img
                    src={authState.user.photoUrl}
                    alt={authState.user.displayName || authState.user.email}
                    className="h-9 w-9 rounded-full object-cover border border-white/25 shrink-0"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="h-9 w-9 rounded-full bg-[#ff7a00] text-white flex items-center justify-center text-sm font-bold shrink-0">
                    {(authState.user.displayName || authState.user.email).slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold truncate">
                    {authState.member?.displayName ||
                      authState.user.displayName ||
                      authState.user.email}
                  </div>
                  <div className="text-[11px] text-orange-300 truncate">
                    {ROLE_LABELS[authState.user.role] || authState.user.role}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => handleSelect('member-dashboard')}
                  className={`flex items-center justify-center gap-1 rounded-xl px-2 py-2 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    activeView === 'member-dashboard'
                      ? 'bg-[#ff7a00] text-white'
                      : 'bg-white/10 text-slate-100 hover:bg-white/20'
                  }`}
                >
                  <LayoutDashboard className="h-3.5 w-3.5 shrink-0" />
                  <span>Espace</span>
                </button>
                {isAdmin ? (
                  <button
                    type="button"
                    onClick={() => handleSelect('admin-dashboard')}
                    className={`flex items-center justify-center gap-1 rounded-xl px-2 py-2 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                      activeView === 'admin-dashboard'
                        ? 'bg-[#ff7a00] text-white'
                        : 'bg-white/10 text-slate-100 hover:bg-white/20'
                    }`}
                  >
                    <Shield className="h-3.5 w-3.5 shrink-0" />
                    <span>Admin</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="flex items-center justify-center gap-1 rounded-xl bg-white/10 px-2 py-2 text-[11px] font-semibold text-slate-100 hover:bg-white/20 transition-colors whitespace-nowrap"
                  >
                    <LogOut className="h-3.5 w-3.5 shrink-0" />
                    <span>Sortir</span>
                  </button>
                )}
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-white/5 px-2 py-1.5 text-[11px] text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <LogOut className="h-3 w-3" />
                  <span>Se déconnecter</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <div className="text-[11px] text-slate-300 leading-snug">
                Accès visiteur : données publiques uniquement.
              </div>
              <button
                type="button"
                onClick={onSignIn}
                disabled={signingIn}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#ff7a00] hover:bg-[#ff9d2e] disabled:opacity-60 px-3 py-2.5 text-xs font-bold text-white transition-colors"
              >
                <LogIn className="h-4 w-4 shrink-0" />
                <span>{signingIn ? 'Connexion…' : 'Connexion Google'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Navigation Links */}
        <nav
          aria-label="Navigation principale"
          className="mt-4 flex-1 overflow-y-auto sidebar-scroll pr-1 space-y-0.5"
        >
          <div className="px-3 pb-1 text-[10px] font-semibold tracking-wider text-slate-400">
            Site public
          </div>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`w-full flex items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-[13px] font-semibold transition-all duration-150 whitespace-nowrap ${
                  active
                    ? 'bg-white/14 text-white'
                    : 'text-slate-200/85 hover:bg-white/8 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? 'text-[#ff9d2e]' : 'text-slate-300'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {active && <ChevronRight className="h-3.5 w-3.5 text-[#ff9d2e] shrink-0" />}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Footer controls */}
      <div className="relative z-10 mt-4 pt-4 border-t border-white/12 space-y-3 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onToggleDark}
            className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-white/10 hover:bg-white/18 px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap"
          >
            {darkMode ? (
              <>
                <Sun className="h-3.5 w-3.5 text-[#ff9d2e]" />
                <span>Clair</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-slate-200" />
                <span>Sombre</span>
              </>
            )}
          </button>
          <a
            href={`https://wa.me/${waNumber}?text=${encodeURIComponent(`Bonjour ${s.companyName}, je souhaite des informations sur vos services.`)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-[#25D366]/20 hover:bg-[#25D366]/35 border border-[#25D366]/40 px-3 py-2 text-xs font-semibold text-emerald-100 transition-colors whitespace-nowrap"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            <span>WhatsApp</span>
          </a>
        </div>
        <div className="text-[11px] leading-relaxed text-slate-300/80">
          <div>{s.location}</div>
          <div>{s.slogan}</div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile Compact Header (< lg) */}
      <header className="lg:hidden sticky top-0 z-40 no-print bg-[#062b55] text-white px-4 h-12 flex items-center justify-between border-b border-white/10">
        <button
          type="button"
          onClick={() => handleSelect('home')}
          className="flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <img
            src={IMAGE_MAP.logo}
            alt="PEKDEV"
            className="h-7 w-7 rounded-lg bg-white p-0.5 object-contain"
            referrerPolicy="no-referrer"
          />
          <span className="font-display text-sm font-extrabold tracking-tight">
            {s.companyName}
          </span>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {authState ? (
            <button
              type="button"
              onClick={() => handleSelect('member-dashboard')}
              aria-label="Mon espace"
              className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 flex items-center gap-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap"
            >
              <LayoutDashboard className="h-3.5 w-3.5 text-[#ff9d2e]" />
              <span>Espace</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              disabled={signingIn}
              className="h-8 px-2.5 rounded-lg bg-[#ff7a00] hover:bg-[#ff9d2e] disabled:opacity-60 flex items-center gap-1 text-[11px] font-bold text-white transition-colors whitespace-nowrap"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Connexion</span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleDark}
            aria-label={darkMode ? 'Activer le mode clair' : 'Activer le mode sombre'}
            className="h-8 w-8 rounded-lg bg-white/10 flex items-center justify-center hover:bg-white/20 transition-colors"
          >
            {darkMode ? <Sun className="h-4 w-4 text-[#ff9d2e]" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Mobile App-Style Fixed Bottom Navigation Bar (< lg) — masquée dans les dashboards qui ont leur propre barre */}
      {!['member-dashboard', 'admin-dashboard', 'pekdev-finance'].includes(activeView) && (
      <nav
        aria-label="Navigation rapide mobile"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 no-print bg-white/95 dark:bg-[#06182c]/95 backdrop-blur-md border-t border-slate-200 dark:border-white/12 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_rgba(6,43,85,0.08)]"
      >
        <div className="grid grid-cols-5 h-[60px] max-w-lg mx-auto">
          {(
            [
              { id: 'home' as const, label: 'Accueil', icon: Home, active: activeView === 'home', action: () => handleSelect('home') },
              { id: 'services' as const, label: 'Services', icon: Sparkles, active: activeView === 'services', action: () => handleSelect('services') },
              { id: 'team' as const, label: 'Équipe', icon: Users, active: activeView === 'team' || activeView === 'orgchart', action: () => handleSelect('team') },
              isAdmin
                ? { id: 'admin' as const, label: 'Admin', icon: Shield, active: activeView === 'admin-dashboard', action: () => handleSelect('admin-dashboard') }
                : authState
                  ? { id: 'member' as const, label: 'Espace', icon: LayoutDashboard, active: activeView === 'member-dashboard', action: () => handleSelect('member-dashboard') }
                  : { id: 'quote' as const, label: 'Devis', icon: FileText, active: activeView === 'quote', action: () => handleSelect('quote') },
              { id: 'menu' as const, label: mobileOpen ? 'Fermer' : 'Menu', icon: mobileOpen ? X : Menu, active: mobileOpen, action: onToggleMobile },
            ]
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.action}
                aria-current={item.active && item.id !== 'menu' ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors active:scale-95 ${
                  item.active
                    ? 'text-[#ff7a00]'
                    : 'text-slate-500 dark:text-slate-400 hover:text-[#062b55] dark:hover:text-white'
                }`}
              >
                {item.active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 left-1/2 -translate-x-1/2 h-[3px] w-8 rounded-b-full bg-[#ff7a00]"
                  />
                )}
                <Icon className="h-5 w-5 shrink-0" strokeWidth={item.active ? 2.4 : 1.9} />
                <span className="text-[10px] font-semibold tracking-tight leading-none whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
      )}

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex no-print">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={onToggleMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[290px] max-w-[85vw] h-full bg-gradient-to-b from-[#062b55] to-[#031a34] shadow-2xl">
            <button
              type="button"
              onClick={onToggleMobile}
              aria-label="Fermer le menu"
              className="absolute right-3 top-3 z-20 h-9 w-9 rounded-lg bg-white/10 text-white flex items-center justify-center"
            >
              <X className="h-4 w-4" />
            </button>
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Desktop Sticky Sidebar (>= lg) */}
      <aside className="hidden lg:block no-print w-[290px] shrink-0 sticky top-5 h-[calc(100vh-40px)] rounded-[28px] bg-gradient-to-b from-[#062b55] via-[#073260] to-[#031a34] border border-white/10 shadow-xl overflow-hidden">
        {renderSidebarContent()}
      </aside>
    </>
  );
}
