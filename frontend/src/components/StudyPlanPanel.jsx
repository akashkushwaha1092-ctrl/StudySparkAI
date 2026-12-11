import React, { useState, useRef, useEffect } from 'react';
import { useSettings } from '../context/SettingsContext';
import { useStudyHistory } from '../hooks/useStudyHistory';
import { generateStudyPlan } from '../services/api';
import StatusMessage, { HistoryStorageNotice } from './StatusMessage';
import {
  Calendar,
  Plus,
  Trash2,
  Copy,
  Check,
  Sparkles,
  BookOpen,
  PenTool,
  RotateCcw,
  CheckCircle2,
  Clock3,
  CalendarDays,
  AlertTriangle,
  ListChecks,
  TimerReset,
} from 'lucide-react';

const ACTIVITY_ICONS = {
  learn: BookOpen,
  practice: PenTool,
  revise: RotateCcw,
  test: CheckCircle2,
};

const ACTIVITY_COLORS = {
  learn: 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20',
  practice: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20',
  revise: 'bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/20',
  test: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20',
};

function getLocalDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function StudyPlanResult({
  plan,
  planId,
  language = 'en',
  availableMinutes,
  subjects = [],
}) {
  const { t } = useSettings();
  const { planProgress, updatePlanProgress, storageWarning } = useStudyHistory();
  const [copied, setCopied] = useState(false);
  const completedSessions = planId ? (planProgress[planId] || {}) : {};
  const headingRef = useRef(null);

  const validPlan =
    plan &&
    typeof plan === 'object' &&
    Number.isFinite(plan.horizon_days) &&
    plan.horizon_days > 0 &&
    Array.isArray(plan.days) &&
    plan.days.every((day) =>
      day &&
      Number.isFinite(day.day) &&
      typeof day.date === 'string' &&
      Array.isArray(day.sessions) &&
      day.sessions.every((session) =>
        session &&
        typeof session.id === 'string' &&
        typeof session.subject === 'string' &&
        typeof session.topic === 'string' &&
        Number.isFinite(session.minutes) &&
        typeof session.activity === 'string'
      )
    );

  useEffect(() => {
    if (validPlan) headingRef.current?.focus();
  }, [plan, validPlan]);

  if (!validPlan) {
    return (
      <StatusMessage type="error" message={t('invalidPlanData')} />
    );
  }

  const toggleSession = (sessionId, completed) => {
    if (planId) updatePlanProgress(planId, sessionId, completed);
  };

  const allSessions = [];
  plan.days?.forEach((day) => {
    day.sessions?.forEach((s) => allSessions.push(s));
  });

  const totalSessionsCount = allSessions.length;
  const completedCount = allSessions.filter((session) =>
    session.id && completedSessions[session.id] === true
  ).length;
  const progressPercent = totalSessionsCount
    ? Math.round((completedCount / totalSessionsCount) * 100)
    : 0;
  const safeAvailableMinutes = Number.isFinite(Number(availableMinutes))
    ? Math.max(0, Number(availableMinutes))
    : null;
  const firstDay = plan.days?.[0];
  const firstDayScheduledMinutes = firstDay
    ? firstDay.sessions.reduce(
        (sum, session) => sum + (Number.isFinite(session.minutes) ? session.minutes : 0),
        0
      )
    : 0;
  const firstDayRemainingMinutes =
    safeAvailableMinutes !== null
      ? safeAvailableMinutes - firstDayScheduledMinutes
      : null;

  const handleCopy = async () => {
    try {
      let text = `Study Plan (${plan.horizon_days} Days)\n${plan.summary}\n\n`;
      plan.days?.forEach((d) => {
        text += `Day ${d.day} (${d.date}):\n`;
        if (!d.sessions || d.sessions.length === 0) {
          text += `  - Rest Day 🌿\n`;
        } else {
          d.sessions.forEach((s) => {
            text += `  - [${s.activity.toUpperCase()}] ${s.subject}: ${s.topic} (${s.minutes} mins)\n`;
          });
        }
        text += '\n';
      });
      if (plan.tips && plan.tips.length > 0) {
        text += `Study Tips:\n${plan.tips.map((t) => `- ${t}`).join('\n')}`;
      }
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.warn('Copy failed', err);
    }
  };

  return (
    <article
      lang={language || 'en'}
      className="ss-card min-w-0 space-y-5 p-4 sm:p-6"
      aria-labelledby="plan-result-title"
    >
      <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <span className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-primary">
            <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
            {t('personalizedRoadmap')}
          </span>
          <h2
            id="plan-result-title"
            ref={headingRef}
            tabIndex={-1}
            className="text-xl font-bold text-text outline-none sm:text-2xl"
          >
            {t('dayStudyPlan', { days: plan.horizon_days })}
          </h2>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="ss-btn-secondary ss-focus-ring w-full sm:w-auto"
          aria-label={t('copyAsText')}
        >
          {copied ? (
            <>
              <Check className="h-4 w-4 text-success" aria-hidden="true" />
              <span className="text-success">{t('copied')}</span>
            </>
          ) : (
            <>
              <Copy className="h-4 w-4" aria-hidden="true" />
              <span>{t('copyAsText')}</span>
            </>
          )}
        </button>
      </div>

      <div className="rounded-xl border border-border bg-surface-2 p-4 text-sm leading-relaxed text-text-muted">
        {plan.summary}
      </div>

      {Array.isArray(subjects) && subjects.some((subject) => subject?.deadline) && (
        <div className="rounded-xl border border-border bg-surface p-4">
          <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-text-muted">
            <CalendarDays className="h-4 w-4 text-primary" aria-hidden="true" />
            {t('upcomingDeadlines')}
          </h3>
          <div className="mt-3 flex flex-wrap gap-2">
            {subjects
              .filter((subject) => subject?.deadline)
              .sort((a, b) => a.deadline.localeCompare(b.deadline))
              .map((subject) => (
                <span key={`${subject.name}-${subject.deadline}`} className="ss-chip min-h-11">
                  <strong className="text-text">{subject.name}</strong>
                  <span aria-hidden="true">·</span>
                  <span>{subject.deadline}</span>
                </span>
              ))}
          </div>
        </div>
      )}

      {/* Truncated notice if horizon exceeded 14 days */}
      {plan.truncated && (
        <div className="flex items-start gap-2 rounded-xl border border-accent/30 bg-accent/10 p-3 text-xs text-text">
          <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0 text-accent" aria-hidden="true" />
          {t('truncatedPlan')}
        </div>
      )}

      {safeAvailableMinutes !== null && (
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-border bg-surface p-4">
            <span className="flex items-center gap-2 text-xs text-text-muted">
              <TimerReset className="h-4 w-4 text-primary" aria-hidden="true" />
              {t('availableDailyTime')}
            </span>
            <p className="mt-1 text-xl font-bold text-text">{safeAvailableMinutes} min</p>
          </div>
          <div className="rounded-xl border border-border bg-surface p-4">
            <span className="flex items-center gap-2 text-xs text-text-muted">
              <Clock3 className="h-4 w-4 text-primary" aria-hidden="true" />
              {t('scheduledTime')}
            </span>
            <p className="mt-1 text-xl font-bold text-text">{firstDayScheduledMinutes} min</p>
            <p className="mt-1 text-[11px] text-text-muted">{t('dayNumber', { day: firstDay?.day || 1 })}</p>
          </div>
          <div className="rounded-xl border border-border bg-surface p-4">
            <span className="flex items-center gap-2 text-xs text-text-muted">
              <ListChecks className="h-4 w-4 text-success" aria-hidden="true" />
              {t('remainingDailyTime')}
            </span>
            <p className={`mt-1 text-xl font-bold ${firstDayRemainingMinutes < 0 ? 'text-danger' : 'text-text'}`}>
              {firstDayRemainingMinutes < 0 ? '0 min' : `${firstDayRemainingMinutes} min`}
            </p>
            <p className="mt-1 text-[11px] text-text-muted">
              {firstDayRemainingMinutes < 0
                ? t('invalidOverBudgetDay')
                : t('dayNumber', { day: firstDay?.day || 1 })}
            </p>
          </div>
        </div>
      )}

      {totalSessionsCount > 0 && (
        <div className="space-y-2 rounded-xl border border-border bg-surface p-4">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-text">
              {t('sessionProgress')}
            </span>
            <span className="font-bold text-primary">
              {t('sessionsDone', { done: completedCount, total: totalSessionsCount, percent: progressPercent })}
            </span>
          </div>
          <div
            role="progressbar"
            aria-label={t('sessionProgress')}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progressPercent}
            className="w-full h-2 bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden"
          >
            <div
              className="h-full bg-indigo-600 dark:bg-indigo-400 transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      )}

      {/* Timeline Days */}
      <div className="space-y-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
          {t('dailySchedule')}
        </h3>

        <div className="space-y-4">
          {plan.days?.map((day) => {
            const hasSessions = day.sessions && day.sessions.length > 0;
            const totalMinutes = hasSessions
              ? day.sessions.reduce((acc, s) => acc + s.minutes, 0)
              : 0;
            const overBudget =
              safeAvailableMinutes !== null &&
              Number.isFinite(totalMinutes) &&
              totalMinutes > safeAvailableMinutes;
            const remainingMinutes =
              safeAvailableMinutes !== null
                ? safeAvailableMinutes - totalMinutes
                : null;
            const budgetPercent =
              safeAvailableMinutes !== null && safeAvailableMinutes > 0
                ? Math.min(100, Math.round((totalMinutes / safeAvailableMinutes) * 100))
                : 0;

            return (
              <div
                key={day.day}
                className="min-w-0 overflow-hidden rounded-xl border border-border bg-surface"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-2 px-4 py-3 text-xs">
                  <div className="flex min-w-0 items-center gap-2 font-bold text-text">
                    <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-primary text-primary-contrast text-[10px]">
                      {day.day}
                    </span>
                    <span>{t('dayNumber', { day: day.day })}</span>
                    <span className="break-words font-normal text-text-muted">· {day.date}</span>
                  </div>
                  <span className="font-medium text-text-muted">
                    {hasSessions ? t('totalMinutes', { minutes: totalMinutes }) : t('restDay')}
                  </span>
                </div>

                {safeAvailableMinutes !== null && (
                  <div className="border-b border-border px-4 py-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-text">
                        {t('dailyTimeBudget')}
                      </span>
                      <span className={overBudget ? 'font-bold text-danger' : 'font-bold text-primary'}>
                        {overBudget
                          ? t('overDailyBudget', { minutes: totalMinutes - safeAvailableMinutes })
                          : t('remainingMinutes', { minutes: remainingMinutes })}
                      </span>
                    </div>
                    <div
                      role="progressbar"
                      aria-label={t('dailyTimeBudget')}
                      aria-valuemin={0}
                      aria-valuemax={safeAvailableMinutes}
                      aria-valuenow={Math.min(totalMinutes, safeAvailableMinutes)}
                      className="mt-2 h-2 overflow-hidden rounded-full bg-surface-2"
                    >
                      <div
                        className={`h-full transition-all duration-300 motion-reduce:transition-none ${overBudget ? 'bg-danger' : 'bg-primary'}`}
                        style={{ width: `${budgetPercent}%` }}
                      />
                    </div>
                    {overBudget && (
                      <p className="mt-2 flex items-start gap-1.5 text-xs font-semibold text-danger">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" aria-hidden="true" />
                        {t('invalidOverBudgetDay')}
                      </p>
                    )}
                  </div>
                )}

                <div className="space-y-2 p-3">
                  {!hasSessions ? (
                    <div className="py-2 text-center text-xs text-gray-400 italic flex items-center justify-center gap-1.5">
                      <span>{t('restDayMessage')}</span>
                    </div>
                  ) : (
                    day.sessions.map((sess) => {
                      const isDone = Boolean(completedSessions[sess.id]);
                      const Icon = ACTIVITY_ICONS[sess.activity] || BookOpen;
                      const badgeColor =
                        ACTIVITY_COLORS[sess.activity] || ACTIVITY_COLORS.learn;

                      return (
                        <label
                          key={sess.id}
                          className={`flex min-h-14 cursor-pointer items-center justify-between gap-3 rounded-xl border p-3 text-sm transition ${
                            isDone
                              ? 'border-success/30 bg-success/5'
                              : 'border-border bg-surface hover:border-primary/60'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <input
                              type="checkbox"
                              checked={isDone}
                              onChange={(event) => toggleSession(sess.id, event.target.checked)}
                              aria-label={t('sessionTaskLabel', {
                                subject: sess.subject,
                                topic: sess.topic,
                              })}
                              className="h-5 w-5 flex-shrink-0 rounded border-border text-primary focus:ring-primary"
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className={`font-bold ${isDone ? 'text-text-muted line-through' : 'text-text'}`}>
                                  {sess.subject}
                                </span>
                                <span
                                  className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${badgeColor}`}
                                >
                                  {sess.activity}
                                </span>
                              </div>
                              <p className="mt-0.5 break-words text-xs text-text-muted">
                                {sess.topic}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-shrink-0 items-center gap-1 text-xs font-semibold text-text-muted">
                            <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
                            {sess.minutes} min
                          </div>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Tips */}
      {plan.tips && plan.tips.length > 0 && (
        <div className="space-y-2 rounded-xl border border-primary/20 bg-primary-soft/40 p-4">
          <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            {t('studyTips')}
          </h3>
          <ul className="space-y-2 text-sm text-text">
            {plan.tips.map((tip, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="mt-1 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-primary" aria-hidden="true" />
                <span className="break-words">{tip}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <HistoryStorageNotice warning={storageWarning} />
    </article>
  );
}

export default function StudyPlanPanel() {
  const { language, t, formatError } = useSettings();
  const { addEntry, storageWarning } = useStudyHistory();
  const [subjects, setSubjects] = useState([
    { name: 'Physics', deadline: '', topics: 'Mechanics, Electricity' },
    { name: 'Mathematics', deadline: '', topics: 'Calculus, Vectors' },
  ]);
  const [dailyHours, setDailyHours] = useState(3.0);
  const [startDate, setStartDate] = useState(() => getLocalDateString());
  const [status, setStatus] = useState('idle');
  const [plan, setPlan] = useState(null);
  const [planEntryId, setPlanEntryId] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');

  const handleAddSubject = () => {
    if (subjects.length >= 6) return;
    setSubjects((prev) => [...prev, { name: '', deadline: '', topics: '' }]);
  };

  const handleRemoveSubject = (idx) => {
    if (subjects.length <= 1) return;
    setSubjects((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubjectChange = (idx, field, value) => {
    setSubjects((prev) =>
      prev.map((sub, i) => (i === idx ? { ...sub, [field]: value } : sub))
    );
  };

  const getDeadlineError = (deadline) => {
    if (!deadline) return '';
    const baseDateStr = startDate || getLocalDateString();
    const startMs = Date.parse(`${baseDateStr}T00:00:00Z`);
    const deadlineMs = Date.parse(`${deadline}T00:00:00Z`);
    if (!Number.isFinite(startMs) || !Number.isFinite(deadlineMs)) return '';
    if (deadlineMs < startMs) return t('deadlineBeforeStart');
    if (deadlineMs > startMs + 30 * 86400000) return t('deadlineTooFar');
    return '';
  };

  const dailyHoursInvalid =
    !Number.isFinite(dailyHours) ||
    dailyHours < 0.5 ||
    dailyHours > 12.0 ||
    Math.round(dailyHours * 2) !== dailyHours * 2;

  const isValid =
    subjects.length >= 1 &&
    subjects.every((s) => s.name.trim().length >= 1 && !getDeadlineError(s.deadline)) &&
    !dailyHoursInvalid;

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    if (status === 'loading') return;
    if (!isValid) return;

    setStatus('loading');
    setErrorMessage('');

    try {
      const cleanSubjects = subjects.map((s) => ({
        name: s.name.trim(),
        deadline: s.deadline || undefined,
        topics: s.topics.trim() || undefined,
      }));

      const response = await generateStudyPlan({
        subjects: cleanSubjects,
        daily_hours: Number(dailyHours),
        start_date: startDate || undefined,
        language,
      });

      const entry = addEntry({
        type: 'plan',
        language,
        title: t('dayStudyPlan', { days: response.data.horizon_days }),
        request: {
          subjects: cleanSubjects,
          daily_hours: Number(dailyHours),
          start_date: startDate || undefined,
          language,
        },
        result: response.data,
      });
      setPlan(response.data);
      setPlanEntryId(entry?.id || null);
      setStatus('success');
    } catch (err) {
      setErrorMessage(formatError(err) || t('couldNotCreatePlan'));
      setStatus('error');
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex items-start gap-3">
        <span className="ss-icon-well h-11 w-11" aria-hidden="true">
          <CalendarDays className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <h2 className="ss-title">{t('plan')}</h2>
          <p className="ss-subtitle mt-1">{t('planDescription')}</p>
        </div>
      </header>

      <form
        onSubmit={handleSubmit}
        className="ss-panel"
      >
        {/* Subjects list */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400">
              {t('subjects')}
            </span>
            <span className="text-xs text-gray-400">{subjects.length} / 6</span>
          </div>

          <div className="space-y-3">
            {subjects.map((sub, idx) => (
              <div
                key={idx}
                className="space-y-3 rounded-xl border border-border bg-surface-2 p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="ss-badge-primary">
                    {t('subject')} #{idx + 1}
                  </span>
                  {subjects.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveSubject(idx)}
                      className="min-h-11 min-w-11 flex items-center justify-center rounded-lg text-gray-500 dark:text-gray-400 hover:text-red-600 dark:hover:text-red-400 transition p-1"
                      title={t('removeSubject')}
                      aria-label={t('removeSubject')}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor={`subject-name-${idx}`}
                      className="block text-[11px] font-semibold text-gray-500 mb-1"
                    >
                      {t('subjectName')}
                    </label>
                    <input
                      id={`subject-name-${idx}`}
                      type="text"
                      placeholder={t('subjectPlaceholder')}
                      value={sub.name}
                      maxLength={80}
                      aria-invalid={sub.name.length > 0 && sub.name.trim().length === 0}
                      onChange={(e) => handleSubjectChange(idx, 'name', e.target.value)}
                      className="ss-input"
                      required
                    />
                  </div>

                  <div>
                    <label
                      htmlFor={`subject-deadline-${idx}`}
                      className="block text-[11px] font-semibold text-gray-500 mb-1"
                    >
                      {t('targetDeadline')}
                    </label>
                    <input
                      id={`subject-deadline-${idx}`}
                      type="date"
                      value={sub.deadline}
                      aria-describedby={getDeadlineError(sub.deadline) ? `subject-deadline-err-${idx}` : undefined}
                      aria-invalid={Boolean(getDeadlineError(sub.deadline))}
                      onChange={(e) => handleSubjectChange(idx, 'deadline', e.target.value)}
                      className="ss-input"
                    />
                    {getDeadlineError(sub.deadline) && (
                      <p id={`subject-deadline-err-${idx}`} className="mt-1 text-[11px] text-red-600 dark:text-red-400 font-medium">
                        {getDeadlineError(sub.deadline)}
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor={`subject-topics-${idx}`}
                    className="block text-[11px] font-semibold text-gray-500 mb-1"
                  >
                    {t('topicsChapters')}
                  </label>
                  <input
                    id={`subject-topics-${idx}`}
                    type="text"
                    placeholder={t('topicsPlaceholder')}
                    value={sub.topics}
                    maxLength={300}
                    onChange={(e) => handleSubjectChange(idx, 'topics', e.target.value)}
                    className="ss-input"
                  />
                </div>
              </div>
            ))}
          </div>

          {subjects.length < 6 && (
            <button
              type="button"
              onClick={handleAddSubject}
              className="min-h-11 px-2 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 rounded-lg transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t('addSubject')}</span>
            </button>
          )}
        </div>

        {/* Global Controls: Hours per day & Start Date */}
        <div className="grid grid-cols-1 gap-4 border-t border-border pt-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="plan-daily-hours"
              className="block text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400 mb-1"
            >
              {t('dailyStudyHours')}
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <input
                id="plan-daily-hours"
                type="number"
                min="0.5"
                max="12.0"
                step="0.5"
                value={dailyHours}
                aria-describedby={dailyHoursInvalid ? 'plan-daily-hours-err' : undefined}
                aria-invalid={dailyHoursInvalid}
                onChange={(e) => setDailyHours(parseFloat(e.target.value) || 0.5)}
                className="ss-input w-32"
                required
              />
              <span className="text-xs text-gray-500">{t('hoursPerDay')}</span>
            </div>
            {dailyHoursInvalid && (
              <p id="plan-daily-hours-err" className="mt-1 text-[11px] text-red-600 dark:text-red-400 font-medium">
                {t('dailyHoursInvalid')}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="plan-start-date"
              className="block text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400 mb-1"
            >
              {t('startDate')}
            </label>
            <input
              id="plan-start-date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="ss-input w-full sm:w-48"
            />
          </div>
        </div>

        {/* Submit */}
        <button
          type="submit"
          disabled={status === 'loading' || !isValid}
          className="ss-btn-primary ss-focus-ring w-full sm:w-auto"
        >
          {status === 'loading' ? (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none" aria-hidden="true" />
          ) : (
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{status === 'loading' ? t('creatingPlan') : t('createPlan')}</span>
        </button>
      </form>

      {/* Results / Status Area */}
      <div className="pt-2">
        <div className="sr-only" aria-live="polite">
          {status === 'success' && plan ? t('planReady') : ''}
        </div>
        {status === 'loading' && <StatusMessage type="loading" message={t('sequencingPlan')} />}
        {status === 'error' && (
          <StatusMessage type="error" message={errorMessage} onRetry={handleSubmit} />
        )}
        {status === 'success' && plan && (
          <StudyPlanResult
            plan={plan}
            planId={planEntryId}
            language={language}
            availableMinutes={Number(dailyHours) * 60}
            subjects={subjects}
          />
        )}
        {status === 'idle' && !plan && (
          <StatusMessage
            type="empty"
            message={t('configurePlan')}
          />
        )}
        {status === 'success' && <HistoryStorageNotice warning={storageWarning} />}
      </div>
    </div>
  );
}
