import React, { useEffect, useRef, useState } from 'react';
import { useSettings } from '../context/SettingsContext';
import { useStudyHistory } from '../hooks/useStudyHistory';
import { answerAdaptiveQuiz, startAdaptiveQuiz } from '../services/api';
import {
  getAdaptiveStartRequest,
  sanitizeAdaptiveSummary,
} from '../services/adaptiveQuiz';
import StatusMessage, { HistoryStorageNotice } from './StatusMessage';
import {
  ArrowRight,
  Check,
  Gauge,
  RotateCcw,
  Sparkles,
  Target,
  Trophy,
  X,
} from 'lucide-react';

const DIFFICULTIES = ['easy', 'medium', 'hard'];

function handleOptionKeyDown(event) {
  const movement = {
    ArrowDown: 1,
    ArrowRight: 1,
    ArrowUp: -1,
    ArrowLeft: -1,
  }[event.key];
  if (!movement) return;

  const options = Array.from(event.currentTarget.querySelectorAll('[role="radio"]'));
  const currentIndex = options.indexOf(event.target);
  if (currentIndex < 0 || options.length === 0) return;
  event.preventDefault();
  const nextIndex = (currentIndex + movement + options.length) % options.length;
  options[nextIndex].focus();
  options[nextIndex].click();
}

export function AdaptiveQuizSummary({ summary }) {
  const { t } = useSettings();
  const safeSummary = sanitizeAdaptiveSummary(summary);
  if (!safeSummary) return null;

  const accuracy = safeSummary.answered_count
    ? Math.round((safeSummary.score / safeSummary.answered_count) * 100)
    : 0;

  return (
    <section className="space-y-5" aria-label={t('adaptiveSummary')}>
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <div className="rounded-xl border border-border bg-primary-soft/40 p-3 text-center">
          <Trophy className="mx-auto mb-1 h-5 w-5 text-primary" aria-hidden="true" />
          <p className="text-xl font-bold text-text">{safeSummary.score}/{safeSummary.answered_count}</p>
          <p className="text-[11px] text-text-muted">{t('finalScore')}</p>
        </div>
        <div className="rounded-xl border border-border bg-surface-2 p-3 text-center">
          <Gauge className="mx-auto mb-1 h-5 w-5 text-primary" aria-hidden="true" />
          <p className="text-xl font-bold text-text">{accuracy}%</p>
          <p className="text-[11px] text-text-muted">{t('accuracy')}</p>
        </div>
        <div className="rounded-xl border border-border bg-surface-2 p-3 text-center">
          <Check className="mx-auto mb-1 h-5 w-5 text-success" aria-hidden="true" />
          <p className="text-xl font-bold text-text">{safeSummary.answered_count}</p>
          <p className="text-[11px] text-text-muted">{t('attempted')}</p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-border bg-surface p-4">
          <h3 className="flex items-center gap-2 text-sm font-bold text-text">
            <Gauge className="h-4 w-4 text-primary" aria-hidden="true" />
            {t('difficultyHistory')}
          </h3>
          <p className="mt-3 break-words text-sm text-text-muted">
            {safeSummary.difficulty_history.map((level) => t(level)).join(' → ') || t('adaptiveNoHistory')}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-4">
          <h3 className="flex items-center gap-2 text-sm font-bold text-text">
            <Target className="h-4 w-4 text-accent" aria-hidden="true" />
            {t('weakConcepts')}
          </h3>
          <p className="mt-3 break-words text-sm text-text-muted">
            {safeSummary.weak_concepts.length
              ? safeSummary.weak_concepts.join(', ')
              : t('noWeakConcepts')}
          </p>
        </div>
      </div>

      <p className="rounded-xl border border-border bg-surface-2 px-4 py-3 text-xs text-text-muted">
        {t('adaptiveCompletionReason', {
          reason: t(`adaptiveReason_${safeSummary.completion_reason}`),
        })}
      </p>
    </section>
  );
}

export default function AdaptiveQuizPanel({ initialContent = '' }) {
  const { language, setLanguage, t, formatError } = useSettings();
  const { addEntry, storageWarning } = useStudyHistory();
  const [content, setContent] = useState(initialContent);
  const [difficulty, setDifficulty] = useState('medium');
  const [status, setStatus] = useState('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [sessionId, setSessionId] = useState('');
  const [question, setQuestion] = useState(null);
  const [nextQuestion, setNextQuestion] = useState(null);
  const [pendingAnswerId, setPendingAnswerId] = useState('');
  const [sessionExpired, setSessionExpired] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [practiceReason, setPracticeReason] = useState('');
  const [liveScore, setLiveScore] = useState(0);
  const [answeredCount, setAnsweredCount] = useState(0);
  const [weakConcepts, setWeakConcepts] = useState([]);
  const [summary, setSummary] = useState(null);
  const [summarySaved, setSummarySaved] = useState(false);
  const requestInFlight = useRef(false);
  const pendingStartRequest = useRef(null);
  const questionHeadingRef = useRef(null);
  const completionHeadingRef = useRef(null);

  const validContent = content.trim().length >= 3 && content.trim().length <= 6000;

  useEffect(() => {
    if (status === 'idle') setContent(initialContent);
  }, [initialContent, status]);

  useEffect(() => {
    if (status === 'active') questionHeadingRef.current?.focus();
    if (status === 'completed') completionHeadingRef.current?.focus();
  }, [status, question?.number]);

  const resetSession = () => {
    setStatus('idle');
    setErrorMessage('');
    setSessionId('');
    pendingStartRequest.current = null;
    setQuestion(null);
    setNextQuestion(null);
    setPendingAnswerId('');
    setSessionExpired(false);
    setSelectedIndex(null);
    setFeedback(null);
    setPracticeReason('');
    setLiveScore(0);
    setAnsweredCount(0);
    setWeakConcepts([]);
    setSummary(null);
    setSummarySaved(false);
  };

  const handleStart = async (event) => {
    event.preventDefault();
    if (!validContent || requestInFlight.current) return;
    requestInFlight.current = true;
    setStatus('starting');
    setErrorMessage('');
    try {
      const startRequest = getAdaptiveStartRequest(
        pendingStartRequest.current,
        {
          content: content.trim(),
          difficulty,
          language,
        },
        () => window.crypto?.randomUUID?.()
      );
      if (!startRequest) {
        setErrorMessage(t('secureSessionUnavailable'));
        setStatus('start-error');
        return;
      }
      pendingStartRequest.current = startRequest;
      const response = await startAdaptiveQuiz(startRequest);
      pendingStartRequest.current = null;
      setSessionId(response.data.session_id);
      setQuestion(response.data.question);
      setNextQuestion(null);
      setPendingAnswerId('');
      setSessionExpired(false);
      setSelectedIndex(null);
      setLiveScore(0);
      setAnsweredCount(0);
      setWeakConcepts([]);
      setStatus('active');
    } catch (error) {
      setErrorMessage(formatError(error) || t('couldNotGenerateQuiz'));
      setStatus('start-error');
    } finally {
      requestInFlight.current = false;
    }
  };

  const saveCompletion = (data) => {
    const safeSummary = sanitizeAdaptiveSummary({
      session_id: data.session_id,
      score: data.score,
      answered_count: data.answered_count,
      difficulty_history: data.difficulty_history,
      weak_concepts: data.weak_concepts,
      completion_reason: data.completion_reason,
    });
    if (!safeSummary) {
      setErrorMessage(t('invalidAdaptiveSummary'));
      setStatus('error');
      return;
    }
    setSummary(safeSummary);
    setStatus('completed');
    if (!summarySaved) {
      addEntry({
        type: 'adaptive',
        language,
        title: t('adaptiveQuiz'),
        result: safeSummary,
      });
      setSummarySaved(true);
    }
  };

  const submitAnswer = async ({ finish = false, finishReason = null } = {}) => {
    if (
      !question ||
      selectedIndex === null ||
      requestInFlight.current ||
      !['active', 'answer-error'].includes(status)
    ) return;

    const answerId = pendingAnswerId || window.crypto?.randomUUID?.();
    if (!answerId) {
      setErrorMessage(t('secureSessionUnavailable'));
      setStatus('answer-error');
      return;
    }
    if (!pendingAnswerId) {
      setPendingAnswerId(answerId);
    }

    requestInFlight.current = true;
    setStatus('submitting');
    setErrorMessage('');
    setSessionExpired(false);
    try {
      const response = await answerAdaptiveQuiz({
        session_id: sessionId,
        question_id: question.id,
        answer_id: answerId,
        selected_index: selectedIndex,
        finish,
        ...(finishReason ? { finish_reason: finishReason } : {}),
      });
      setPendingAnswerId('');
      setLiveScore(response.data.score);
      setAnsweredCount(response.data.answered_count);
      setWeakConcepts(response.data.weak_concepts);
      if (response.data.next_action === 'complete') {
        saveCompletion(response.data);
        return;
      }

      setFeedback({
        correct: response.data.is_correct,
        explanation: response.data.explanation,
      });
      setPracticeReason(response.data.practice_reason || '');
      setNextQuestion(response.data.question);
      setStatus('active');
    } catch (error) {
      const isExpired = error?.details?.reason === 'session_expired';
      setSessionExpired(isExpired);
      setErrorMessage(
        isExpired ? t('adaptiveSessionExpired') : (formatError(error) || t('errorGeneric'))
      );
      setStatus('answer-error');
    } finally {
      requestInFlight.current = false;
    }
  };

  const advanceToNextQuestion = () => {
    if (!nextQuestion) return;
    setQuestion(nextQuestion);
    setNextQuestion(null);
    setSelectedIndex(null);
    setFeedback(null);
    setPracticeReason('');
  };

  return (
    <section lang={language} aria-labelledby="adaptive-quiz-heading">
      {['idle', 'starting', 'start-error'].includes(status) && (
        <article className="ss-card min-w-0 space-y-5 p-4 sm:p-6">
          <header className="flex items-start gap-3">
            <span className="ss-icon-well h-11 w-11" aria-hidden="true">
              <Sparkles className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 id="adaptive-quiz-heading" className="ss-title">{t('adaptiveQuiz')}</h2>
              <p className="ss-subtitle mt-1">{t('adaptiveQuizDescription')}</p>
            </div>
          </header>

          <form onSubmit={handleStart} className="space-y-5">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <label htmlFor="adaptive-content-input" className="ss-label mb-0">
                  {t('adaptiveInputLabel')}
                </label>
                <span className={`text-xs tabular-nums ${content.length > 0 && !validContent ? 'font-semibold text-danger' : 'text-text-muted'}`}>
                  {content.length} / 6000
                </span>
              </div>
              <textarea
                id="adaptive-content-input"
                value={content}
                onChange={(event) => setContent(event.target.value)}
                rows={5}
                maxLength={6000}
                aria-describedby="adaptive-content-hint"
                aria-invalid={content.length > 0 && !validContent}
                disabled={status === 'starting'}
                className={`ss-input min-h-36 resize-y leading-relaxed ${content.length > 0 && !validContent ? 'border-danger' : ''}`}
                placeholder={t('quizPlaceholder')}
              />
              <p id="adaptive-content-hint" className={`ss-helper ${content.length > 0 && !validContent ? 'font-semibold text-danger' : ''}`}>
                {t('quizChars')}
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <fieldset className="min-w-0 space-y-2">
                <legend className="ss-label">{t('difficulty')}</legend>
                <div
                  className="ss-segmented grid-cols-3"
                  role="radiogroup"
                  aria-label={t('difficulty')}
                  onKeyDown={handleOptionKeyDown}
                >
                  {DIFFICULTIES.map((level) => (
                    <button
                      type="button"
                      key={level}
                      role="radio"
                      aria-checked={difficulty === level}
                      tabIndex={difficulty === level ? 0 : -1}
                      disabled={status === 'starting'}
                      onClick={() => setDifficulty(level)}
                      className="ss-segmented-item ss-focus-ring"
                    >
                      {t(level)}
                    </button>
                  ))}
                </div>
              </fieldset>

              <fieldset className="min-w-0 space-y-2">
                <legend className="ss-label">{t('outputLanguage')}</legend>
                <div
                  className="ss-segmented grid-cols-2"
                  role="radiogroup"
                  aria-label={t('outputLanguage')}
                  onKeyDown={handleOptionKeyDown}
                >
                  {[
                    { id: 'en', label: 'English' },
                    { id: 'hi', label: 'हिंदी' },
                  ].map((option) => (
                    <button
                      type="button"
                      key={option.id}
                      role="radio"
                      aria-checked={language === option.id}
                      tabIndex={language === option.id ? 0 : -1}
                      disabled={status === 'starting'}
                      onClick={() => setLanguage(option.id)}
                      className="ss-segmented-item ss-focus-ring"
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </fieldset>
            </div>

            <div className="flex flex-col gap-3 rounded-xl border border-primary/20 bg-primary-soft/40 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-start gap-2.5">
                <Gauge className="mt-0.5 h-4 w-4 flex-shrink-0 text-primary" aria-hidden="true" />
                <p className="text-xs leading-relaxed text-text-muted">
                  {t('adaptiveDifficultyHelp')}
                </p>
              </div>
              <span className="ss-badge-primary flex-shrink-0 self-start sm:self-center">
                {t('adaptiveQuestionLimit')}
              </span>
            </div>

            <button
              type="submit"
              disabled={!validContent || status === 'starting'}
              className="ss-btn-primary ss-focus-ring w-full sm:w-auto"
            >
              {status === 'starting' ? (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none" aria-hidden="true" />
              ) : (
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{status === 'starting' ? t('adaptiveStarting') : t('startAdaptiveQuiz')}</span>
            </button>
          </form>

          {status === 'start-error' && (
            <StatusMessage type="error" message={errorMessage} onRetry={handleStart} />
          )}
        </article>
      )}

      {['active', 'submitting', 'answer-error'].includes(status) && question && (
        <article className="ss-card min-w-0 space-y-5 p-4 sm:p-6" aria-labelledby="adaptive-current-question">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="ss-badge-primary">
                {t('adaptiveQuestionProgress', { current: question.number, total: 10 })}
              </span>
              <span className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-border bg-surface-2 px-2.5 text-xs font-semibold text-text">
                <Gauge className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                {t(question.difficulty)}
                {question.is_practice ? ` · ${t('targetedPractice')}` : ''}
              </span>
            </div>
            <div
              className="h-2 w-full overflow-hidden rounded-full bg-surface-2"
              role="progressbar"
              aria-label={t('adaptiveProgress')}
              aria-valuemin={0}
              aria-valuemax={10}
              aria-valuenow={question.number}
            >
              <div
                className="h-full rounded-full bg-primary transition-all duration-300 ease-out motion-reduce:transition-none"
                style={{ width: `${(question.number / 10) * 100}%` }}
              />
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-muted" aria-live="polite">
              <span>{t('adaptiveLiveScore', { score: liveScore, answered: answeredCount })}</span>
              <span>{t('weakConcepts')}: {weakConcepts.length ? weakConcepts.join(', ') : t('noWeakConcepts')}</span>
            </div>
          </div>

          {practiceReason && (
            <div className="flex items-start gap-2 rounded-xl border border-accent/30 bg-accent/10 p-3 text-xs text-text">
              <Target className="mt-0.5 h-4 w-4 flex-shrink-0 text-accent" aria-hidden="true" />
              <span>{t('adaptivePracticeReason', { reason: practiceReason })}</span>
            </div>
          )}

          {feedback && (
            <div
              role="status"
              aria-live="polite"
              className={`space-y-2 rounded-xl border p-4 ${
                feedback.correct
                  ? 'border-success/30 bg-success/10'
                  : 'border-danger/30 bg-danger/10'
              }`}
            >
              <p className={`flex items-center gap-2 font-bold ${feedback.correct ? 'text-success' : 'text-danger'}`}>
                {feedback.correct ? <Check className="h-4 w-4" aria-hidden="true" /> : <X className="h-4 w-4" aria-hidden="true" />}
                {feedback.correct ? t('adaptiveCorrect') : t('adaptiveIncorrect')}
              </p>
              <p className="break-words text-sm leading-relaxed text-text">{feedback.explanation}</p>
              {nextQuestion && (
                <p className="text-xs font-medium text-text-muted">
                  {t('nextDifficulty')}: {t(nextQuestion.difficulty)}
                  {nextQuestion.is_practice ? ` · ${t('targetedPractice')}` : ''}
                </p>
              )}
            </div>
          )}

          <section className="min-w-0 rounded-2xl border border-primary/20 bg-primary-soft/40 p-4 sm:p-5">
            <h3
              ref={questionHeadingRef}
              id="adaptive-current-question"
              tabIndex={-1}
              className="break-words text-lg font-bold leading-relaxed text-text outline-none sm:text-xl"
            >
              {question.question}
            </h3>
          </section>

          <fieldset
            disabled={status !== 'active' || Boolean(feedback)}
            onKeyDown={handleOptionKeyDown}
            className="space-y-2.5"
          >
            <legend className="sr-only">{t('chooseAnswer')}</legend>
            <div role="radiogroup" aria-labelledby="adaptive-current-question" className="space-y-2.5">
              {question.options.map((option, index) => {
                const isSelected = selectedIndex === index;
                let optionStyle = 'border-border bg-surface-2/50 text-text hover:border-primary/60 hover:bg-primary-soft/30';
                if (feedback) {
                  if (isSelected && feedback.correct) optionStyle = 'border-success bg-success/10 text-text font-semibold';
                  else if (isSelected) optionStyle = 'border-danger bg-danger/10 text-text font-semibold';
                  else optionStyle = 'border-border bg-surface-2/40 text-text-muted';
                } else if (isSelected) {
                  optionStyle = 'border-primary bg-primary-soft text-text font-medium ring-2 ring-primary/20';
                }

                return (
                  <button
                    key={`${question.id}-${index}`}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    tabIndex={selectedIndex === index || (selectedIndex === null && index === 0) ? 0 : -1}
                    onClick={() => setSelectedIndex(index)}
                    disabled={Boolean(feedback) || status !== 'active'}
                    className={`ss-focus-ring flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border p-3 text-left text-sm transition-colors disabled:cursor-default ${optionStyle}`}
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-xs font-bold text-text-muted">
                        {String.fromCharCode(65 + index)}
                      </span>
                      <span className="min-w-0 break-words">{option}</span>
                    </span>
                    {feedback && isSelected && (
                      feedback.correct
                        ? <span className="flex flex-shrink-0 items-center gap-1 text-xs font-bold text-success"><Check className="h-4 w-4" aria-hidden="true" />{t('correctLabel')}</span>
                        : <span className="flex flex-shrink-0 items-center gap-1 text-xs font-bold text-danger"><X className="h-4 w-4" aria-hidden="true" />{t('incorrectLabel')}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {status === 'answer-error' && (
            <div className="space-y-3" aria-live="polite">
              <StatusMessage type="error" message={errorMessage} />
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                {sessionExpired ? (
                  <button type="button" onClick={resetSession} className="ss-btn-primary ss-focus-ring w-full sm:w-auto">
                    {t('newAdaptiveSession')}
                  </button>
                ) : (
                  <>
                    <button type="button" onClick={() => submitAnswer()} className="ss-btn-primary ss-focus-ring w-full sm:w-auto">
                      {t('retryAdaptiveAnswer')}
                    </button>
                    <button
                      type="button"
                      onClick={() => submitAnswer({ finish: true, finishReason: 'provider_error' })}
                      className="ss-btn-secondary ss-focus-ring w-full sm:w-auto"
                    >
                      {t('finishAfterAdaptiveError')}
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {status === 'active' && (
            <div className="flex flex-col gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
              {feedback ? (
                <button type="button" onClick={advanceToNextQuestion} className="ss-btn-primary ss-focus-ring w-full sm:w-auto">
                  {t('nextQuestion')}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={selectedIndex === null}
                    onClick={() => submitAnswer()}
                    className="ss-btn-primary ss-focus-ring w-full sm:w-auto"
                  >
                    {t('submitAdaptiveAnswer')}
                  </button>
                  {question.number < 10 && (
                    <button
                      type="button"
                      disabled={selectedIndex === null}
                      onClick={() => submitAnswer({ finish: true, finishReason: 'user_stopped' })}
                      className="ss-btn-secondary ss-focus-ring w-full sm:w-auto"
                    >
                      {t('finishAdaptiveQuiz')}
                    </button>
                  )}
                </>
              )}
            </div>
          )}
          {status === 'submitting' && (
            <StatusMessage type="loading" message={t('adaptiveSubmitting')} />
          )}
        </article>
      )}

      {status === 'completed' && summary && (
        <article className="ss-card min-w-0 space-y-5 p-4 text-center sm:p-6" aria-live="polite">
          <header className="space-y-2">
            <span className="ss-badge-primary inline-flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              {t('quizCompleted')}
            </span>
            <h2 ref={completionHeadingRef} tabIndex={-1} className="text-2xl font-bold text-text outline-none">
              {t('adaptiveSessionComplete')}
            </h2>
          </header>
          <div className="text-left">
            <AdaptiveQuizSummary summary={summary} />
          </div>
          <HistoryStorageNotice warning={storageWarning} />
          <button type="button" onClick={resetSession} className="ss-btn-primary ss-focus-ring w-full sm:w-auto">
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            {t('newAdaptiveSession')}
          </button>
        </article>
      )}

      {status === 'error' && (
        <StatusMessage type="error" message={errorMessage} />
      )}
    </section>
  );
}
