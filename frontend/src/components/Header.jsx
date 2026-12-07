import React, { useState, useEffect } from 'react';
import { useSettings } from '../context/SettingsContext';
import { Moon, Sun, Menu, X, Cpu } from 'lucide-react';

export default function Header({
  sidebarOpen,
  setSidebarOpen,
  health,
  loadingHealth,
  onRefreshHealth,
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

  return (
    <header className="border-b border-[#E5E3DA] dark:border-[#2C3140] bg-white dark:bg-[#181B24] sticky top-0 z-30 transition-colors shadow-sm">
      {/* Wake-up banner */}
      {showWakeupBanner && (
        <div
          role="status"
          aria-live="polite"
          className="bg-amber-500/10 border-b border-amber-500/20 px-4 py-1.5 text-xs text-amber-800 dark:text-amber-300 text-center font-medium animate-pulse"
        >
          ⚡ {t('wakeup')}
        </div>
      )}

      <div className="max-w-7xl mx-auto px-3 sm:px-6 min-h-16 py-2 flex items-center justify-between gap-1 sm:gap-4">
        {/* Left: Mobile hamburger + Logo & Tagline */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            id="mobile-nav-toggle"
            type="button"
            onClick={() => setSidebarOpen(!sidebarOpen)}
            aria-expanded={sidebarOpen}
            aria-controls="primary-sidebar"
            className="lg:hidden h-11 w-11 flex-shrink-0 flex items-center justify-center rounded-lg text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#181B24]"
            aria-label={t('toggleNavigation')}
          >
            {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          <div className="flex items-center space-x-2.5 select-none min-w-0">
            <span className="text-2xl" aria-hidden="true">
              ⚡
            </span>
            <div className="min-w-0">
              <span className="font-bold text-base sm:text-lg leading-tight tracking-tight text-indigo-600 dark:text-indigo-400">
                StudySpark AI
              </span>
              <p className="text-xs text-gray-500 dark:text-gray-400 hidden sm:block">
                {t('assistantTagline')} <span aria-hidden="true">📚</span>
              </p>
            </div>
          </div>
        </div>

        {/* Right: Engine status + Language toggle + Theme toggle */}
        <div className="flex items-center space-x-1 sm:space-x-3">
          {/* Engine status indicator */}
          <div
            className="flex items-center gap-2 px-2.5 py-1 rounded-full text-xs font-medium border border-gray-200 dark:border-gray-800 bg-[#F1F0EA] dark:bg-[#20242F] transition-colors"
            title={
              loadingHealth
                ? 'Checking backend status...'
                : isConfigured
                ? `${t('engineReady')} (${health?.model || 'Gemma'})`
                : isHealthy
                ? t('aiKeyMissing')
                : `${t('engineOffline')} (Click to retry)`
            }
          >
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                loadingHealth
                  ? 'bg-amber-400 animate-pulse'
                  : isConfigured
                  ? 'bg-emerald-500'
                  : isHealthy
                  ? 'bg-amber-500'
                  : 'bg-red-500'
              }`}
            />
            <span className="text-gray-600 dark:text-gray-300 hidden md:inline text-[11px]">
              {loadingHealth
                ? t('checkingStatus')
                : isConfigured
                ? t('engineReady')
                : isHealthy
                ? t('aiKeyMissing')
                : t('engineOffline')}
            </span>
            {!isHealthy && onRefreshHealth && (
              <button
                type="button"
                onClick={onRefreshHealth}
                className="min-h-11 min-w-11 px-2 text-[10px] text-indigo-600 dark:text-indigo-400 underline ml-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#181B24]"
              >
                {t('retry')}
              </button>
            )}
          </div>

          {/* Language toggle: EN | हिं */}
          <button
            type="button"
            onClick={toggleLanguage}
            className="min-h-11 min-w-11 flex-shrink-0 px-2.5 py-1 text-xs font-semibold rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-[#181B24] hover:bg-gray-100 dark:hover:bg-gray-800 transition text-gray-700 dark:text-gray-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#181B24]"
            title={t('toggleLanguage')}
            aria-label={t('languageLabel', { lang: language === 'en' ? 'English' : 'हिंदी' })}
          >
            {language === 'en' ? 'EN | हिं' : 'हिं | EN'}
          </button>

          {/* Theme toggle: Light / Dark */}
          <button
            type="button"
            onClick={toggleTheme}
            className="h-11 w-11 flex-shrink-0 flex items-center justify-center rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-[#181B24] hover:bg-gray-100 dark:hover:bg-gray-800 transition text-gray-600 dark:text-gray-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#181B24]"
            aria-label={t('themeLabel')}
            title={isDark ? t('switchToLight') : t('switchToDark')}
          >
            {isDark ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-indigo-600" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
