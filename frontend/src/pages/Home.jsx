import React, { useMemo, useState } from 'react';
import { useSettings } from '../context/SettingsContext';
import { useStudyHistory } from '../hooks/useStudyHistory';
import ExplainPanel from '../components/ExplainPanel';
import SummaryPanel from '../components/SummaryPanel';
import QuizPanel from '../components/QuizPanel';
import AdaptiveQuizPanel from '../components/AdaptiveQuizPanel';
import StudyPlanPanel from '../components/StudyPlanPanel';
import StudyHistory from './StudyHistory';
import {
  BookOpen,
  FileText,
  CheckCircle2,
  Calendar,
  Sparkles,
  ArrowRight,
  Cpu,
  History,
  Settings,
  Languages,
  Moon,
  Sun,
  Monitor,
  TrendingUp,
  Target,
} from 'lucide-react';

const TYPE_ICONS = {
  explain: BookOpen,
  summary: FileText,
  quiz: CheckCircle2,
  adaptive: Sparkles,
  plan: Calendar,
};

function relativeTime(iso, language) {
  const timestamp = Date.parse(iso);
  if (!Number.isFinite(timestamp)) return '';
  const diffMs = Date.now() - timestamp;
  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;
  const rtf = new Intl.RelativeTimeFormat(language === 'hi' ? 'hi' : 'en', { numeric: 'auto' });
  if (diffMs < hour) return rtf.format(-Math.max(1, Math.round(diffMs / minute)), 'minute');
  if (diffMs < day) return rtf.format(-Math.round(diffMs / hour), 'hour');
  return rtf.format(-Math.round(diffMs / day), 'day');
}

function handleSettingsRadioKeyDown(event) {
  const movement = {
    ArrowDown: 1,
    ArrowRight: 1,
    ArrowUp: -1,
    ArrowLeft: -1,
  }[event.key];
  if (!movement) return;
  const radios = Array.from(event.currentTarget.querySelectorAll('[role="radio"]:not(:disabled)'));
  const currentIndex = radios.indexOf(event.target);
  if (currentIndex < 0) return;
  event.preventDefault();
  const nextIndex = (currentIndex + movement + radios.length) % radios.length;
  radios[nextIndex].focus();
  radios[nextIndex].click();
}

function SettingsPanel({ health, loadingHealth, onRefreshHealth }) {
  const { theme, language, setTheme, setLanguage, t } = useSettings();
  const isReady = health?.status === 'ok';

  const themeOptions = [
    { id: 'light', label: t('lightMode'), icon: Sun },
    { id: 'dark', label: t('darkMode'), icon: Moon },
    { id: 'system', label: t('systemMode'), icon: Monitor },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="ss-title flex items-center gap-2">
          <Settings className="h-5 w-5 text-primary" />
          <span>{t('settings')}</span>
        </h2>
        <p className="ss-subtitle mt-1">{t('settingsDescription')}</p>
      </div>

      <section className="ss-panel space-y-4">
        <h3 className="ss-eyebrow">{t('appearance')}</h3>
        <div className="ss-segmented grid-cols-3" role="radiogroup" aria-label={t('appearance')} onKeyDown={handleSettingsRadioKeyDown}>
          {themeOptions.map((option) => {
            const Icon = option.icon;
            const active = theme === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={active}
                tabIndex={active ? 0 : -1}
                data-active={active}
                onClick={() => setTheme(option.id)}
                className={`ss-segmented-item ss-focus-ring inline-flex items-center justify-center gap-1.5 ${
                  active ? 'bg-surface text-primary font-semibold shadow-sm' : ''
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{option.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="ss-panel space-y-4">
        <h3 className="ss-eyebrow">{t('outputLanguage')}</h3>
        <div className="ss-segmented grid-cols-2" role="radiogroup" aria-label={t('outputLanguage')} onKeyDown={handleSettingsRadioKeyDown}>
          {[
            { id: 'en', label: 'English' },
            { id: 'hi', label: 'हिंदी' },
          ].map((option) => {
            const active = language === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={active}
                tabIndex={active ? 0 : -1}
                data-active={active}
                onClick={() => setLanguage(option.id)}
                className={`ss-segmented-item ss-focus-ring inline-flex items-center justify-center gap-1.5 ${
                  active ? 'bg-surface text-primary font-semibold shadow-sm' : ''
                }`}
              >
                <Languages className="h-3.5 w-3.5" />
                <span>{option.label}</span>
              </button>
            );
          })}
        </div>
        <p className="ss-helper">{t('localHistoryNote')}</p>
      </section>

      <section className="ss-panel space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="ss-eyebrow flex items-center gap-1.5">
            <Cpu className="h-3.5 w-3.5" />
            {t('aiEngineStatus')}
          </h3>
          {onRefreshHealth && (
            <button
              type="button"
              onClick={onRefreshHealth}
              className="ss-btn-ghost min-h-11 px-2 text-xs text-primary"
            >
              {loadingHealth ? t('checking') : t('refresh')}
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="ss-card-muted p-3 text-xs">
            <span className="ss-helper block">{t('backendApi')}</span>
            <span className={`font-bold ${isReady ? 'text-success' : 'text-danger'}`}>
              {isReady ? t('online') : t('engineOffline')}
            </span>
          </div>
          <div className="ss-card-muted p-3 text-xs">
            <span className="ss-helper block">{t('modelTarget')}</span>
            <span className="block truncate font-bold" title={health?.model || 'Gemma 4'}>
              {health?.model || 'gemma-4-26b-a4b-it'}
            </span>
          </div>
          <div className="ss-card-muted p-3 text-xs">
            <span className="ss-helper block">{t('aiConfigured')}</span>
            <span className={`font-bold ${health?.ai_configured ? 'text-success' : 'text-accent'}`}>
              {health?.ai_configured ? t('yesKeySet') : t('noPendingKey')}
            </span>
          </div>
          <div className="ss-card-muted p-3 text-xs">
            <span className="ss-helper block">{t('specVersion')}</span>
            <span className="font-bold">{health?.version || '1.0.0'}</span>
          </div>
        </div>
      </section>
    </div>
  );
}

function Dashboard({ setActiveTool, health, loadingHealth, onRefreshHealth }) {
  const { language, t } = useSettings();
  const { history, stats, planProgress } = useStudyHistory();

  const planProgressStats = useMemo(() => {
    const latestPlan = history.find((item) => item.type === 'plan');
    if (!latestPlan?.result?.days) {
      return { label: t('progressUnavailable'), percent: null };
    }
    const sessions = latestPlan.result.days.flatMap((day) => day.sessions || []);
    if (sessions.length === 0) {
      return { label: t('progressUnavailable'), percent: null };
    }
    const completedMap = planProgress[latestPlan.id] || {};
    const done = sessions.filter((session) => session.id && completedMap[session.id] === true).length;
    const percent = Math.round((done / sessions.length) * 100);
    return {
      label: t('sessionsDone', { done, total: sessions.length, percent }),
      percent,
    };
  }, [history, planProgress, t]);

  const recentItems = history.slice(0, 5);

  const tools = [
    {
      id: 'explain',
      labelKey: 'explainTopic',
      descriptionKey: 'toolExplainDescription',
      icon: BookOpen,
    },
    {
      id: 'summary',
      labelKey: 'summarizeNotes',
      descriptionKey: 'toolSummaryDescription',
      icon: FileText,
    },
    {
      id: 'quiz',
      labelKey: 'quizGenerator',
      descriptionKey: 'toolQuizDescription',
      icon: CheckCircle2,
    },
    {
      id: 'adaptive',
      labelKey: 'adaptiveQuiz',
      descriptionKey: 'toolAdaptiveDescription',
      icon: Sparkles,
    },
    {
      id: 'plan',
      labelKey: 'studyPlanner',
      descriptionKey: 'toolPlanDescription',
      icon: Calendar,
    },
  ];

  const statCards = [
    {
      id: 'quizzes',
      label: t('quizzesTaken'),
      value: String(stats.quizzesTaken),
      icon: CheckCircle2,
    },
    {
      id: 'activity',
      label: t('studyActivity'),
      value: t('activityItems', { count: history.length }),
      icon: History,
    },
    {
      id: 'average',
      label: t('averageScore'),
      value: stats.avgScore,
      icon: TrendingUp,
    },
    {
      id: 'progress',
      label: t('studyProgress'),
      value:
        planProgressStats.percent === null
          ? '—'
          : `${planProgressStats.percent}%`,
      hint: planProgressStats.label,
      icon: Target,
    },
  ];

  return (
    <div className="space-y-8">
      <section className="ss-panel relative overflow-hidden border-primary/15 bg-gradient-to-br from-surface via-surface to-primary-soft/40">
        <div
          className="pointer-events-none absolute -right-8 -top-12 h-48 w-48 rounded-full bg-primary/5 blur-2xl sm:-right-4 sm:-top-8"
          aria-hidden="true"
        />
        <div className="relative z-10 max-w-2xl space-y-3">
          <span className="ss-badge-primary inline-flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5" />
            {t('aiPowered')}
          </span>
          <h2 className="text-2xl font-bold tracking-tight text-text sm:text-3xl">
            {t('welcomeGreeting')}
          </h2>
          <p className="ss-subtitle">{t('welcomeSubtitle')}</p>
          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              onClick={() => setActiveTool('explain')}
              className="ss-btn-primary"
            >
              <span>{t('startExplain')}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setActiveTool('plan')}
              className="ss-btn-secondary"
            >
              {t('buildPlan')}
            </button>
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="ss-eyebrow">{t('studyStats')}</h3>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {statCards.map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.id} className="ss-card min-w-0 p-4 transition-colors hover:border-primary/30 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="ss-helper min-w-0">{card.label}</p>
                  <span className="ss-icon-well-sm h-8 w-8 rounded-lg">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
                <p className="mt-2 break-words text-xl font-bold tracking-tight text-text sm:text-2xl">
                  {card.value}
                </p>
                {card.hint && (
                  <p className="mt-1 text-[11px] leading-snug text-text-muted">{card.hint}</p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="ss-eyebrow">{t('quickActions')}</h3>
          <span className="text-xs font-semibold text-primary">{t('interactiveFeatures')}</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {tools.map((tool) => {
            const Icon = tool.icon;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => setActiveTool(tool.id)}
                className="ss-card group w-full space-y-3 p-5 text-left transition duration-150 hover:-translate-y-0.5 hover:border-primary/40"
              >
                <div className="ss-icon-well">
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="flex items-center justify-between gap-2 text-base font-bold text-text transition group-hover:text-primary">
                    <span className="min-w-0 truncate">{t(tool.labelKey)}</span>
                    <ArrowRight className="h-4 w-4 flex-shrink-0 text-text-muted transition group-hover:translate-x-0.5 group-hover:text-primary" />
                  </h4>
                  <p className="mt-1 text-xs leading-relaxed text-text-muted">
                    {t(tool.descriptionKey)}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="ss-eyebrow">{t('recentActivity')}</h3>
          <button
            type="button"
            onClick={() => setActiveTool('history')}
            className="ss-btn-ghost min-h-11 px-2 text-xs text-primary"
          >
            <History className="h-3.5 w-3.5" />
            {t('viewAllHistory')}
          </button>
        </div>

        {recentItems.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-surface/50 p-8 text-center">
            <div className="ss-icon-well mx-auto mb-3">
              <History className="h-5 w-5" />
            </div>
            <p className="text-sm font-semibold text-text">{t('readyToLearn')}</p>
            <p className="ss-helper mx-auto mt-1 max-w-sm">{t('noRecentActivity')}</p>
          </div>
        ) : (
          <ul className="space-y-2">
            {recentItems.map((item) => {
              const Icon = TYPE_ICONS[item.type] || History;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => setActiveTool('history')}
                    className="ss-card flex w-full items-center gap-3 p-3 text-left transition hover:border-primary/40 sm:p-4"
                  >
                    <span className="ss-icon-well-sm">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-text">
                        {item.title}
                      </span>
                      <span className="ss-helper">
                        {t(
                          item.type === 'explain'
                            ? 'explanationType'
                            : item.type === 'summary'
                            ? 'summaryType'
                            : item.type === 'plan'
                            ? 'planType'
                            : item.type === 'adaptive'
                            ? 'adaptiveTab'
                            : 'quizTab'
                        )}
                        {' · '}
                        {relativeTime(item.createdAt, language)}
                        {Number.isFinite(item.score) && Number.isFinite(item.total)
                          ? ` · ${t('historyScore', { score: item.score, total: item.total })}`
                          : ''}
                      </span>
                    </span>
                    <ArrowRight className="h-4 w-4 flex-shrink-0 text-text-muted" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="ss-card-muted space-y-3 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3 text-xs font-bold uppercase tracking-wider text-text-muted">
          <span className="flex items-center gap-1.5">
            <Cpu className="h-4 w-4 text-primary" />
            <span>{t('aiEngineStatus')}</span>
          </span>
          {onRefreshHealth && (
            <button
              type="button"
              onClick={onRefreshHealth}
              className="ss-btn-ghost min-h-11 px-2 capitalize text-primary"
            >
              {loadingHealth ? t('checking') : t('refresh')}
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
          <div className="ss-card p-3">
            <span className="ss-helper block">{t('backendApi')}</span>
            <span className={`font-bold ${health?.status === 'ok' ? 'text-success' : 'text-danger'}`}>
              {health?.status === 'ok' ? t('online') : t('engineOffline')}
            </span>
          </div>
          <div className="ss-card p-3">
            <span className="ss-helper block">{t('modelTarget')}</span>
            <span className="block truncate font-bold" title={health?.model || 'Gemma 4'}>
              {health?.model || 'gemma-4-26b-a4b-it'}
            </span>
          </div>
          <div className="ss-card p-3">
            <span className="ss-helper block">{t('aiConfigured')}</span>
            <span className={`font-bold ${health?.ai_configured ? 'text-success' : 'text-accent'}`}>
              {health?.ai_configured ? t('yesKeySet') : t('noPendingKey')}
            </span>
          </div>
          <div className="ss-card p-3">
            <span className="ss-helper block">{t('specVersion')}</span>
            <span className="font-bold">{health?.version || '1.0.0'}</span>
          </div>
        </div>
      </section>
    </div>
  );
}

export default function Home({
  activeTool,
  setActiveTool,
  health,
  loadingHealth,
  onRefreshHealth,
}) {
  const [prefilledQuizContent, setPrefilledQuizContent] = useState('');

  const handleQuizMe = (content) => {
    setPrefilledQuizContent(content);
    setActiveTool('quiz');
  };

  const handleHistoryNavigation = (tool, content) => {
    if (tool === 'quiz' && content) {
      handleQuizMe(content);
      return;
    }
    setActiveTool(tool);
  };

  if (activeTool === 'explain') {
    return <ExplainPanel onQuizMe={handleQuizMe} />;
  }

  if (activeTool === 'summary') {
    return <SummaryPanel onQuizMe={handleQuizMe} />;
  }

  if (activeTool === 'quiz') {
    return <QuizPanel initialContent={prefilledQuizContent} />;
  }

  if (activeTool === 'adaptive') {
    return <AdaptiveQuizPanel />;
  }

  if (activeTool === 'plan') {
    return <StudyPlanPanel />;
  }

  if (activeTool === 'history') {
    return <StudyHistory onNavigateToTool={handleHistoryNavigation} />;
  }

  if (activeTool === 'settings') {
    return (
      <SettingsPanel
        health={health}
        loadingHealth={loadingHealth}
        onRefreshHealth={onRefreshHealth}
      />
    );
  }

  return (
    <Dashboard
      setActiveTool={setActiveTool}
      health={health}
      loadingHealth={loadingHealth}
      onRefreshHealth={onRefreshHealth}
    />
  );
}
