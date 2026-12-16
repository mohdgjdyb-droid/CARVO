import type { ReactNode } from 'react';
import { USER_PROFILE } from '../data/vehicles';
import type { TabId, VehicleProfile } from '../types/carvo';
import { CarvoLogo, SafeImage } from './CarvoLogo';

interface AppShellProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  vehicles: VehicleProfile[];
  activeVehicleId: string;
  onSelectVehicle: (id: string) => void;
  unreadCount: number;
  onOpenAccount: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  children: ReactNode;
}

const NAV_ITEMS: Array<{ id: TabId; label: string; icon: string }> = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'intel', label: 'Intel', icon: 'verified_user' },
  { id: 'inspect', label: 'Inspect', icon: 'photo_camera' },
  { id: 'price', label: 'Price', icon: 'analytics' },
  { id: 'report', label: 'Report', icon: 'assignment_turned_in' },
];

export function AppShell({
  activeTab,
  onSelectTab,
  unreadCount,
  onOpenAccount,
  isDark,
  onToggleTheme,
  children,
}: AppShellProps) {
  return (
    <div className="min-h-screen flex flex-col bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background pb-20 lg:pb-10">
      {/* Top App Bar — Mobile matches Stitch layout; Desktop expands into 3-zone header */}
      <header className="sticky top-0 z-20 bg-light-surface/95 dark:bg-dark-surface/95 backdrop-blur-md border-b border-light-outline-variant dark:border-dark-outline-variant">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 lg:h-16 flex items-center justify-between gap-4 lg:gap-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => onSelectTab('home')}
            className="flex items-center gap-2 shrink-0 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary rounded-lg"
          >
            <CarvoLogo className="w-8 h-8" />
            <span className="font-headline text-[18px] leading-[26px] font-semibold tracking-tight text-light-on-surface dark:text-dark-on-surface whitespace-nowrap">
              CARVO
            </span>
          </button>

          {/* Zone 2: Desktop Navigation Links */}
          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-6"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`px-3 py-2 text-sm font-medium whitespace-nowrap shrink-0 rounded-lg transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-light-primary ${
                    active
                      ? 'text-light-primary dark:text-dark-primary bg-light-primary-container/50 dark:bg-dark-primary-container/40'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Notifications, Theme Toggle & Profile */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors focus-visible:outline-2 focus-visible:outline-light-primary"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                {isDark ? 'light_mode' : 'dark_mode'}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenAccount}
              aria-label="Notifications"
              className="relative inline-flex items-center justify-center w-10 h-10 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors focus-visible:outline-2 focus-visible:outline-light-primary"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                notifications
              </span>
              {unreadCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute top-2 right-2 w-2 h-2 rounded-full bg-danger"
                />
              )}
            </button>

            <button
              type="button"
              onClick={onOpenAccount}
              aria-label="Profile and Account"
              className="inline-flex items-center gap-2 rounded-full p-0.5 focus-visible:outline-2 focus-visible:outline-light-primary"
            >
              <SafeImage
                src={USER_PROFILE.avatarUrl}
                alt={USER_PROFILE.name}
                className="w-9 h-9 rounded-full object-cover border border-light-outline-variant dark:border-dark-outline-variant"
                fallbackIcon="person"
              />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 lg:py-8">
        {children}
      </main>

      {/* Fixed Mobile Bottom Navigation (< lg) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-light-surface/95 dark:bg-dark-surface/95 backdrop-blur-md border-t border-light-outline-variant dark:border-dark-outline-variant grid grid-cols-5 h-14"
      >
        {NAV_ITEMS.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center justify-center min-h-[44px] transition-colors focus-visible:outline-2 focus-visible:outline-light-primary ${
                active
                  ? 'text-light-primary dark:text-dark-primary'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            >
              <span
                className={`material-symbols-outlined text-[22px] ${
                  active ? 'material-symbols-filled' : ''
                }`}
                aria-hidden="true"
              >
                {item.icon}
              </span>
              <span className="font-label text-[11px] leading-[14px] font-semibold mt-0.5">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
