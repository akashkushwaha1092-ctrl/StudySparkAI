import React, { useEffect } from 'react';
import { useSettings } from '../context/SettingsContext';
import {
  LayoutDashboard,
  BookOpen,
  FileText,
  CheckCircle2,
  Sparkles,
  Calendar,
  History,
  Settings,
} from 'lucide-react';

export const NAV_ITEMS = [
  {
    id: 'dashboard',
    labelKey: 'overview',
    icon: LayoutDashboard,
    group: 'main',
  },
  {
    id: 'explain',
    labelKey: 'explainTopic',
    icon: BookOpen,
    group: 'tools',
  },
  {
    id: 'summary',
    labelKey: 'summarizeNotes',
    icon: FileText,
    group: 'tools',
  },
  {
    id: 'quiz',
    labelKey: 'quizGenerator',
    icon: CheckCircle2,
    group: 'tools',
  },
  {
    id: 'adaptive',
    labelKey: 'adaptiveQuiz',
    icon: Sparkles,
    group: 'tools',
  },
  {
    id: 'plan',
    labelKey: 'studyPlanner',
    icon: Calendar,
    group: 'tools',
  },
  {
    id: 'history',
    labelKey: 'history',
    icon: History,
    group: 'library',
  },
  {
    id: 'settings',
    labelKey: 'settings',
    icon: Settings,
    group: 'library',
  },
];

function NavButton({ item, isActive, collapsed, onSelect }) {
  const { t } = useSettings();
  const Icon = item.icon;

  return (
    <button
      type="button"
      onClick={onSelect}
      title={collapsed ? t(item.labelKey) : undefined}
      className={`ss-focus-ring group relative flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs transition duration-150 ${
        collapsed ? 'justify-center px-2' : 'justify-start'
      } ${
        isActive
          ? 'bg-primary-soft font-semibold text-primary'
          : 'text-text-muted hover:bg-surface-2 hover:text-text'
      }`}
      aria-current={isActive ? 'page' : undefined}
    >
      {isActive && (
        <span
          className="absolute left-0 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-primary"
          aria-hidden="true"
        />
      )}
      <Icon
        className={`h-4 w-4 flex-shrink-0 ${
          isActive ? 'text-primary' : 'text-text-muted group-hover:text-text'
        }`}
      />
      {!collapsed && <span className="truncate">{t(item.labelKey)}</span>}
    </button>
  );
}

export default function Sidebar({
  activeTool,
  onSelectTool,
  sidebarOpen,
  setSidebarOpen,
  collapsed = false,
}) {
  const { t } = useSettings();
  const sidebarRef = React.useRef(null);

  useEffect(() => {
    if (!sidebarOpen) return;
    sidebarRef.current?.focus();
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setSidebarOpen(false);
        document.getElementById('mobile-nav-toggle')?.focus();
        return;
      }
      if (event.key === 'Tab') {
        const focusable = Array.from(
          sidebarRef.current?.querySelectorAll('button:not(:disabled), [href], [tabindex]:not([tabindex="-1"])') || []
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [sidebarOpen, setSidebarOpen]);

  const selectTool = (id) => {
    onSelectTool(id);
    setSidebarOpen(false);
  };

  const mainItems = NAV_ITEMS.filter((item) => item.group === 'main');
  const toolItems = NAV_ITEMS.filter((item) => item.group === 'tools');
  const libraryItems = NAV_ITEMS.filter((item) => item.group === 'library');

  const widthClass = collapsed ? 'lg:w-20' : 'lg:w-60';

  return (
    <>
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm transition-opacity lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        id="primary-sidebar"
        ref={sidebarRef}
        aria-label={t('navTools')}
        tabIndex={-1}
        className={`fixed bottom-0 left-0 top-16 z-40 flex w-60 flex-col border-r border-border bg-surface transition-all duration-200 ease-out ${widthClass} ${
          sidebarOpen
            ? 'visible translate-x-0'
            : 'invisible -translate-x-full lg:visible lg:translate-x-0'
        }`}
      >
        <div className="flex-1 space-y-5 overflow-y-auto p-3">
          <div className="space-y-1">
            {mainItems.map((item) => (
              <NavButton
                key={item.id}
                item={item}
                collapsed={collapsed}
                isActive={activeTool === item.id}
                onSelect={() => selectTool(item.id)}
              />
            ))}
          </div>

          <div className="space-y-1">
            {!collapsed && (
              <div className="px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-text-muted">
                {t('studyTools')}
              </div>
            )}
            {toolItems.map((item) => (
              <NavButton
                key={item.id}
                item={item}
                collapsed={collapsed}
                isActive={activeTool === item.id}
                onSelect={() => selectTool(item.id)}
              />
            ))}
          </div>

          <div className="space-y-1">
            {!collapsed && (
              <div className="px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-text-muted">
                {t('library')}
              </div>
            )}
            {libraryItems.map((item) => (
              <NavButton
                key={item.id}
                item={item}
                collapsed={collapsed}
                isActive={activeTool === item.id}
                onSelect={() => selectTool(item.id)}
              />
            ))}
          </div>
        </div>

        {!collapsed && (
          <div className="m-3 rounded-xl border border-border bg-surface-2 p-3 text-[11px] text-text-muted space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-text">
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              <span>{t('tutorName')}</span>
            </div>
            <p className="leading-snug">{t('tutorDescription')}</p>
          </div>
        )}
      </aside>
    </>
  );
}

/**
 * Mobile Bottom Tab Bar (< 640px)
 */
export function BottomTabBar({ activeTool, onSelectTool }) {
  const { t } = useSettings();
  const bottomTools = [
    { id: 'explain', label: t('explainTopic'), icon: BookOpen },
    { id: 'summary', label: t('summarizeNotes'), icon: FileText },
    { id: 'quiz', label: t('quizGenerator'), icon: CheckCircle2 },
    { id: 'plan', label: t('studyPlanner'), icon: Calendar },
  ];

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-border bg-surface/95 px-2 py-1 shadow-card backdrop-blur sm:hidden"
      aria-label="Mobile Bottom Navigation"
      style={{ paddingBottom: 'max(0.25rem, env(safe-area-inset-bottom))' }}
    >
      {bottomTools.map((tool) => {
        const Icon = tool.icon;
        const isActive = activeTool === tool.id;

        return (
          <button
            key={tool.id}
            type="button"
            onClick={() => onSelectTool(tool.id)}
            aria-current={isActive ? 'page' : undefined}
            className={`ss-focus-ring flex min-h-11 min-w-11 flex-col items-center justify-center rounded-xl px-2 py-1.5 text-[10px] font-medium transition ${
              isActive
                ? 'text-primary'
                : 'text-text-muted hover:text-text'
            }`}
          >
            <Icon className={`mb-0.5 h-5 w-5 ${isActive ? 'scale-105' : ''}`} />
            <span className="max-w-[4.5rem] truncate">{tool.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
