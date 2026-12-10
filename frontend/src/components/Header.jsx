import React, { useState, useEffect } from 'react';
import { useSettings } from '../context/SettingsContext';
import { Moon, Sun, Menu, X, Zap, RefreshCw } from 'lucide-react';

export default function Header({
  sidebarOpen,
  setSidebarOpen,
  health,
  loadingHealth,
  onRefreshHealth,
  sidebarCollapsed = false,
  onToggleSidebarCollapse,
}) {
  const { theme, language, toggleTheme, toggleLanguage, t } = useSettings();
  const [showWakeupBanner, setShowWakeupBanner] = useState(false);

  // 3-second timer for wake-up banner per 07-UI-UX-Spec §5.7 & 04-Flows §7
  useEffect(() => {
    let timer;
    if (loadingHealth && !health) {
      timer = setTimeout(() => {
        setShowWakeupBanner(true);
      }, 3000);
    } else {
      setShowWakeupBanner(false);
    }
    return () => clearTimeout(timer);
  }, [loadingHealth, health]);

  const isDark =
    theme === 'dark' ||
    (theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  const isConfigured = health?.status === 'ok' && health?.ai_configured;
  const isHealthy = health?.status === 'ok';

  const statusLabel = loadingHealth
    ? t('checkingStatus')
    : isConfigured
    ? t('engineReady')
    : isHealthy
    ? t('aiKeyMissing')
    : t('engineOffline');

  const statusTitle = loadingHealth
    ? t('checkingStatus')
    : isConfigured
    ? `${t('engineReady')} (${health?.model || 'Gemma'})`
    : isHealthy
    ? t('aiKeyMissing')
    : `${t('engineOffline')} — ${t('retry')}`;

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-surface/90 backdrop-blur-md transition-colors shadow-soft">
      {showWakeupBanner && (
        <div
          role="status"
          aria-live="polite"
          className="border-b border-accent/20 bg-accent/10 px-4 py-1.5 text-center text-xs font-medium text-text"
        >
          {t('wakeup')}
        </div>
      )}

      <div className="mx-auto flex min-h-16 max-w-shell items-center justify-between gap-2 px-3 py-2 sm:gap-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
          <button
            id="mobile-nav-toggle"
            type="button"
            onClick={() => setSidebarOpen(!sidebarOpen)}
            aria-expanded={sidebarOpen}
            aria-controls="primary-sidebar"
            className="ss-focus-ring flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl text-text-muted transition hover:bg-surface-2 hover:text-text lg:hidden"
            aria-label={t('toggleNavigation')}
          >
            {sidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>

          {typeof onToggleSidebarCollapse === 'function' && (
            <button
              type="button"
              onClick={onToggleSidebarCollapse}
              className="ss-focus-ring hidden h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl text-text-muted transition hover:bg-surface-2 hover:text-text lg:inline-flex"
              aria-label={sidebarCollapsed ? t('expandSidebar') : t('collapseSidebar')}
              aria-pressed={sidebarCollapsed}
              title={sidebarCollapsed ? t('expandSidebar') : t('collapseSidebar')}
            >
              <Menu className="h-5 w-5" />
            </button>
          )}

          <div className="flex min-w-0 select-none items-center gap-2.5">
            <span
              className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-primary text-primary-contrast shadow-sm"
              aria-hidden="true"
            >
              <Zap className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <span className="block truncate text-base font-bold leading-tight tracking-tight text-primary sm:text-lg">
                StudySpark AI
              </span>
              <p className="hidden truncate text-xs text-text-muted sm:block">
                {t('assistantTagline')}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-shrink-0 items-center gap-1 sm:gap-2">
          <div
            className="flex items-center gap-2 rounded-xl border border-border bg-surface-2 px-2 py-1 text-xs font-medium transition-colors sm:px-2.5"
            title={statusTitle}
            role="status"
            aria-label={statusTitle}
            aria-live="polite"
          >
            <span
              className={`h-2.5 w-2.5 flex-shrink-0 rounded-full ${
                loadingHealth
                  ? 'animate-pulse bg-accent'
                  : isConfigured
                  ? 'bg-success'
                  : isHealthy
                  ? 'bg-accent'
                  : 'bg-danger'
              }`}
              aria-hidden="true"
            />
            <span className="hidden text-[11px] text-text-muted md:inline">
              {statusLabel}
            </span>
            {!isHealthy && onRefreshHealth && (
              <button
                type="button"
                onClick={onRefreshHealth}
                className="ss-focus-ring inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-primary"
                aria-label={t('retry')}
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={toggleLanguage}
            className="ss-focus-ring inline-flex min-h-11 min-w-11 flex-shrink-0 items-center justify-center rounded-xl border border-border bg-surface px-2.5 text-xs font-semibold text-text transition hover:bg-surface-2"
            title={t('toggleLanguage')}
            aria-label={t('languageLabel', { lang: language === 'en' ? 'English' : 'हिंदी' })}
          >
            {language === 'en' ? 'EN | हिं' : 'हिं | EN'}
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            className="ss-focus-ring flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl border border-border bg-surface text-text-muted transition hover:bg-surface-2 hover:text-text"
            aria-label={t('themeLabel')}
            title={isDark ? t('switchToLight') : t('switchToDark')}
          >
            {isDark ? (
              <Sun className="h-4 w-4 text-accent" />
            ) : (
              <Moon className="h-4 w-4 text-primary" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
