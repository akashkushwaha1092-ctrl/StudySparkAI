import React, { useEffect, useRef, useState } from 'react';
import { useSettings } from '../context/SettingsContext';
import { useStudyHistory } from '../hooks/useStudyHistory';
import { ExplainResult } from '../components/ExplainPanel';
import { SummaryResult } from '../components/SummaryPanel';
import { QuizResult } from '../components/QuizPanel';
import { AdaptiveQuizSummary } from '../components/AdaptiveQuizPanel';
import { StudyPlanResult } from '../components/StudyPlanPanel';
import { HistoryStorageNotice } from '../components/StatusMessage';
import {
  History,
  BookOpen,
  FileText,
  CheckCircle2,
  Calendar,
  Trash2,
  ArrowLeft,
  Sparkles,
  ExternalLink,
  X,
  Languages,
} from 'lucide-react';

const TABS = [
  { id: 'all', labelKey: 'all' },
  { id: 'explain', labelKey: 'explainTab' },
  { id: 'summary', labelKey: 'summaryTab' },
  { id: 'quiz', labelKey: 'quizTab' },
  { id: 'adaptive', labelKey: 'adaptiveTab' },
  { id: 'plan', labelKey: 'planTab' },
];

const TYPE_CONFIG = {
  explain: {
    icon: BookOpen,
    labelKey: 'explanationType',
    color: 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-800',
  },
  summary: {
    icon: FileText,
    labelKey: 'summaryType',
    color: 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800',
  },
  quiz: {
    icon: CheckCircle2,
    labelKey: 'quizTab',
    color: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800',
  },
  adaptive: {
    icon: Sparkles,
    labelKey: 'adaptiveTab',
    color: 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200 dark:border-indigo-800',
  },
  plan: {
    icon: Calendar,
    labelKey: 'planType',
    color: 'text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/60 border-purple-200 dark:border-purple-800',
  },
};

export default function StudyHistory({ onNavigateToTool }) {
  const { t } = useSettings();
  const { history, removeEntry, clearHistory, stats, seedDemoData, storageWarning } = useStudyHistory();
  const [activeTab, setActiveTab] = useState('all');
  const [viewingItem, setViewingItem] = useState(null);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const clearCancelRef = useRef(null);
  const detailHeadingRef = useRef(null);

  useEffect(() => {
    if (showClearConfirm) {
      clearCancelRef.current?.focus();
    }
  }, [showClearConfirm]);

  useEffect(() => {
    if (viewingItem?.type === 'adaptive') {
      detailHeadingRef.current?.focus();
    }
  }, [viewingItem]);

  const handleTabKeyDown = (event) => {
    const movement = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!movement) return;
    const tabs = Array.from(event.currentTarget.querySelectorAll('[role="tab"]'));
    const currentIndex = tabs.indexOf(event.target);
    if (currentIndex < 0 || tabs.length === 0) return;
    event.preventDefault();
    const nextIndex = (currentIndex + movement + tabs.length) % tabs.length;
    tabs[nextIndex].focus();
    tabs[nextIndex].click();
  };

  const filteredItems =
    activeTab === 'all'
      ? history
      : history.filter((item) => item.type === activeTab);

  const formatDate = (isoString) => {
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100 flex items-center gap-2">
            <span>🕘</span>
            <span>{t('history')}</span>
          </h2>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-1">
            {t('reviewHistory')}
          </p>
          <p className="mt-2 text-[11px] text-gray-500 dark:text-gray-400">
            {t('localDataWarning')}
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {history.length === 0 && (
            <button
              type="button"
              onClick={seedDemoData}
              className="min-h-11 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800/80 bg-indigo-50/50 dark:bg-indigo-950/40 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{t('loadDemo')}</span>
            </button>
          )}

          {history.length > 0 && !showClearConfirm && (
            <button
              type="button"
              onClick={() => setShowClearConfirm(true)}
              className="min-h-11 text-xs text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 font-semibold px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900/60 transition flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#181B24]"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t('clearAll')}</span>
            </button>
          )}

          {showClearConfirm && (
            <div role="alertdialog" aria-label={t('deleteItems', { count: history.length })} className="flex flex-wrap items-center gap-2 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900/80 px-3 py-1.5 rounded-xl">
              <span className="text-xs font-semibold text-red-700 dark:text-red-300">
                {t('deleteItems', { count: history.length })}
              </span>
              <button
                type="button"
                onClick={() => {
                  clearHistory();
                  setShowClearConfirm(false);
                  setViewingItem(null);
                }}
                className="min-h-11 text-xs bg-red-600 hover:bg-red-700 text-white font-bold px-3 py-1.5 rounded-lg transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#181B24]"
              >
                {t('deleteYes')}
              </button>
              <button
                ref={clearCancelRef}
                type="button"
                onClick={() => setShowClearConfirm(false)}
                className="min-h-11 px-2 text-xs text-gray-700 dark:text-gray-300 hover:underline rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#181B24]"
              >
                {t('cancel')}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Stats strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 p-4 rounded-2xl bg-white dark:bg-[#181B24] border border-[#E5E3DA] dark:border-[#2C3140] shadow-sm text-center">
        <div>
          <span className="text-[10px] uppercase font-bold text-gray-400 block tracking-wider">
            {t('quizzesTaken')}
          </span>
          <span className="text-base sm:text-xl font-bold text-gray-900 dark:text-gray-100">
            {stats.quizzesTaken}
          </span>
        </div>
        <div>
          <span className="text-[10px] uppercase font-bold text-gray-400 block tracking-wider">
            {t('bestScore')}
          </span>
          <span className="text-base sm:text-xl font-bold text-emerald-700 dark:text-emerald-400">
            {stats.bestScore}
          </span>
        </div>
        <div>
          <span className="text-[10px] uppercase font-bold text-gray-400 block tracking-wider">
            {t('averageScore')}
          </span>
          <span className="text-base sm:text-xl font-bold text-indigo-600 dark:text-indigo-400">
            {stats.avgScore}
          </span>
        </div>
        <div>
          <span className="text-[10px] uppercase font-bold text-gray-400 block tracking-wider">
            {t('roadmaps')}
          </span>
          <span className="text-base sm:text-xl font-bold text-purple-600 dark:text-purple-400">
            {stats.savedPlans}
          </span>
        </div>
      </div>

      {/* Viewing Single Item Detail Modal / Section */}
      {viewingItem && (
        <div className="space-y-3 p-5 sm:p-6 rounded-2xl bg-white dark:bg-[#181B24] border-2 border-indigo-500/40 dark:border-indigo-500/30 shadow-lg">
          <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-800 pb-3">
            <div className="flex items-center gap-2">
              <span
                ref={detailHeadingRef}
                tabIndex={-1}
                className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 outline-none"
              >
                {t('viewingSaved', { type: t(TYPE_CONFIG[viewingItem.type]?.labelKey || 'explanationType') })}
              </span>
              <span className="text-xs text-gray-400">
                • {formatDate(viewingItem.createdAt)}
              </span>
              {viewingItem.language === 'hi' && (
                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                  हिन्दी (HI)
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setViewingItem(null)}
              className="min-h-11 min-w-11 flex items-center justify-center p-1 rounded-lg text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#181B24]"
              aria-label={t('closeView')}
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="mt-2" lang={viewingItem.language || 'en'}>
            {viewingItem.type === 'explain' && viewingItem.result && (
              <ExplainResult
                result={viewingItem.result}
                onQuizMe={(topic) => onNavigateToTool && onNavigateToTool('quiz', topic)}
                language={viewingItem.language}
              />
            )}
            {viewingItem.type === 'summary' && viewingItem.result && (
              <SummaryResult
                result={viewingItem.result}
                onQuizMe={(content) => onNavigateToTool && onNavigateToTool('quiz', content)}
                language={viewingItem.language}
              />
            )}
            {viewingItem.type === 'quiz' && viewingItem.result && (
              <QuizResult
                quiz={viewingItem.result}
                onNewQuiz={() => setViewingItem(null)}
                language={viewingItem.language}
              />
            )}
            {viewingItem.type === 'adaptive' && viewingItem.result && (
              <AdaptiveQuizSummary summary={viewingItem.result} />
            )}
            {viewingItem.type === 'plan' && viewingItem.result && (
              <StudyPlanResult plan={viewingItem.result} planId={viewingItem.id} language={viewingItem.language} />
            )}
          </div>
        </div>
      )}

      {/* Tabs */}
      <div
        role="tablist"
        aria-label={t('history')}
        onKeyDown={handleTabKeyDown}
        className="flex border-b border-[#E5E3DA] dark:border-[#2C3140] gap-1 overflow-x-auto"
      >
        {TABS.map((tab) => {
          const count =
            tab.id === 'all'
              ? history.length
              : history.filter((i) => i.type === tab.id).length;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              tabIndex={activeTab === tab.id ? 0 : -1}
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-11 px-4 py-2 text-xs font-semibold border-b-2 transition -mb-px whitespace-nowrap flex items-center gap-1.5 ${
                activeTab === tab.id
                  ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-400'
                  : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400'
              }`}
            >
              <span>{t(tab.labelKey)}</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 font-bold">
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* History Items List */}
      {filteredItems.length > 0 ? (
        <div className="space-y-3">
          {filteredItems.map((item) => {
            const config = TYPE_CONFIG[item.type] || TYPE_CONFIG.explain;
            const Icon = config.icon;
            const isViewing = viewingItem?.id === item.id;

            return (
              <div
                key={item.id}
                className={`p-4 rounded-2xl bg-white dark:bg-[#181B24] border transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm hover:shadow-md ${
                  isViewing
                    ? 'border-indigo-500 dark:border-indigo-500 ring-2 ring-indigo-500/20'
                    : 'border-[#E5E3DA] dark:border-[#2C3140]'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 border ${config.color}`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>

                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                        {t(config.labelKey)}
                      </span>
                      <span className="text-gray-300 dark:text-gray-700">•</span>
                      <span className="text-xs text-gray-400 dark:text-gray-500">
                        {formatDate(item.createdAt)}
                      </span>
                      {item.language === 'hi' && (
                        <span className="px-1.5 py-0.2 text-[9px] font-bold rounded bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                          हिन्दी
                        </span>
                      )}
                      {Number.isFinite(item.score) && Number.isFinite(item.total) && (
                        <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                          {t('historyScore', { score: item.score, total: item.total })}
                        </span>
                      )}
                    </div>

                    <p
                      className="text-sm font-semibold text-gray-900 dark:text-gray-100 line-clamp-2"
                      lang={item.language || 'en'}
                    >
                      {item.title || t('savedSession')}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-center flex-shrink-0 pt-2 sm:pt-0">
                  <button
                    type="button"
                    onClick={() => setViewingItem(isViewing ? null : item)}
                    className="min-h-11 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 text-xs font-semibold text-indigo-700 dark:text-indigo-300 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#181B24]"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{isViewing ? t('hide') : t('open')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      removeEntry(item.id);
                      if (viewingItem?.id === item.id) setViewingItem(null);
                    }}
                    className="min-h-11 min-w-11 flex items-center justify-center p-1.5 rounded-xl text-gray-500 dark:text-gray-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#181B24]"
                    title={t('deleteItem')}
                    aria-label={t('deleteItem')}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Empty State */
        <div className="p-12 text-center rounded-2xl bg-white dark:bg-[#181B24] border border-[#E5E3DA] dark:border-[#2C3140] shadow-sm space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto">
            <History className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-gray-800 dark:text-gray-200">
              {t('nothingSaved', { type: activeTab === 'all' ? t('allHistory') : t(TABS.find((tab) => tab.id === activeTab)?.labelKey || 'history') })}
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 max-w-sm mx-auto">
              {t('historyEmptyDescription')}
            </p>
          </div>
          <div className="flex items-center justify-center gap-3 pt-2">
            {onNavigateToTool && (
              <button
                type="button"
                onClick={() => onNavigateToTool('explain')}
                className="min-h-11 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#181B24]"
              >
                <span>{t('startLearning')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={seedDemoData}
              className="min-h-11 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 text-gray-700 dark:text-gray-300 text-xs font-semibold transition"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>{t('loadSampleData')}</span>
            </button>
          </div>
        </div>
      )}
      <HistoryStorageNotice warning={storageWarning} />
    </div>
  );
}
