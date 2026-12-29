import type { LucideIcon } from 'lucide-react';

export interface BottomBarItem {
  id: string;
  label: string;
  icon: LucideIcon;
  active: boolean;
  badge?: number;
  onClick: () => void;
}

/**
 * Barre de navigation inférieure dédiée aux espaces tableaux de bord
 * (Espace membre, Administration, PEKDEV FINANCE MANAGER).
 * Affichée en fixe sur mobile et en barre d'accès rapide ancrée en bas sur ordinateur.
 */
export function DashboardBottomBar({
  items,
  ariaLabel = 'Navigation rapide du tableau de bord',
}: {
  items: BottomBarItem[];
  ariaLabel?: string;
}) {
  const colClass =
    items.length >= 6
      ? 'grid-cols-6'
      : items.length === 5
        ? 'grid-cols-5'
        : items.length === 4
          ? 'grid-cols-4'
          : 'grid-cols-3';

  return (
    <nav
      aria-label={ariaLabel}
      className="no-print fixed bottom-0 inset-x-0 lg:sticky lg:bottom-3 lg:inset-x-auto lg:mx-auto lg:max-w-3xl z-40 bg-white/95 dark:bg-[#06182c]/95 backdrop-blur-md border-t lg:border border-slate-200 dark:border-white/12 lg:rounded-2xl pb-[env(safe-area-inset-bottom)] lg:pb-0 shadow-[0_-4px_20px_rgba(6,43,85,0.1)] lg:shadow-xl"
    >
      <div className={`grid ${colClass} h-[60px] max-w-2xl mx-auto px-1`}>
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              aria-current={item.active ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[44px] px-1 rounded-xl transition-colors active:scale-95 ${
                item.active
                  ? 'text-[#ff7a00]'
                  : 'text-slate-500 dark:text-slate-400 hover:text-[#062b55] dark:hover:text-white'
              }`}
            >
              {item.active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-1/2 -translate-x-1/2 h-[3px] w-7 rounded-b-full bg-[#ff7a00]"
                />
              )}
              <span className="relative">
                <Icon className="h-[19px] w-[19px] shrink-0" strokeWidth={item.active ? 2.4 : 1.9} />
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#ff7a00] text-white text-[9px] font-bold flex items-center justify-center font-mono-tabular">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </span>
              <span className="text-[10px] font-semibold tracking-tight leading-none whitespace-nowrap truncate max-w-full">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
