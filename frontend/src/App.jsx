import React, { useState, useEffect } from 'react';
import { SettingsProvider } from './context/SettingsContext';
import { useSettings } from './context/SettingsContext';
import Header from './components/Header';
import Sidebar, { BottomTabBar } from './components/Sidebar';
import Home from './pages/Home';
import { useStudyHistory } from './hooks/useStudyHistory';
import { checkHealth } from './services/api';
import { isDemoMode } from './services/demoData';

function AppContent() {
  const { t } = useSettings();
  const { seedDemoData } = useStudyHistory();
  const [activeTool, setActiveTool] = useState('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [health, setHealth] = useState(null);
  const [loadingHealth, setLoadingHealth] = useState(true);

  const fetchHealth = async () => {
    setLoadingHealth(true);
    try {
      const data = await checkHealth();
      setHealth(data);
    } catch (err) {
      setHealth({
        status: 'offline',
        ai_configured: false,
        model: 'unavailable',
        version: '1.0.0',
      });
    } finally {
      setLoadingHealth(false);
    }
  };

  useEffect(() => {
    fetchHealth();
  }, []);

  useEffect(() => {
    if (isDemoMode(window.location.search)) {
      seedDemoData();
    }
  }, [seedDemoData]);

  const mainPadClass = sidebarCollapsed ? 'lg:pl-20' : 'lg:pl-sidebar';

  return (
    <div className="ss-shell flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:min-h-11 focus:inline-flex focus:items-center focus:px-4 focus:py-2 focus:rounded-xl focus:bg-primary focus:text-primary-contrast focus:text-xs focus:font-semibold focus:shadow-lg"
      >
        {t('skipToContent')}
      </a>

      <Header
        sidebarOpen={sidebarOpen}
        setSidebarOpen={setSidebarOpen}
        health={health}
        loadingHealth={loadingHealth}
        onRefreshHealth={fetchHealth}
        sidebarCollapsed={sidebarCollapsed}
        onToggleSidebarCollapse={() => setSidebarCollapsed((value) => !value)}
      />

      <div className="mx-auto flex w-full max-w-shell flex-1">
        <Sidebar
          activeTool={activeTool}
          onSelectTool={setActiveTool}
          sidebarOpen={sidebarOpen}
          setSidebarOpen={setSidebarOpen}
          collapsed={sidebarCollapsed}
        />

        <main
          id="main-content"
          tabIndex={-1}
          className={`min-w-0 flex-1 pb-20 outline-none transition-[padding] duration-200 sm:pb-12 ${mainPadClass}`}
        >
          <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
            <Home
              activeTool={activeTool}
              setActiveTool={setActiveTool}
              health={health}
              loadingHealth={loadingHealth}
              onRefreshHealth={fetchHealth}
            />

            <footer className="mt-12 border-t border-border pt-6 text-center text-xs text-text-muted">
              {t('safetyFooter')}
            </footer>
          </div>
        </main>
      </div>

      <BottomTabBar activeTool={activeTool} onSelectTool={setActiveTool} />
    </div>
  );
}

export default function App() {
  return (
    <SettingsProvider>
      <AppContent />
    </SettingsProvider>
  );
}
