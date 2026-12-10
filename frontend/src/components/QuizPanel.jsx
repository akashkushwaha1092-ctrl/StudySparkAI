import React, { useState, useRef, useEffect } from 'react';
import { useSettings } from '../context/SettingsContext';
import { useStudyHistory } from '../hooks/useStudyHistory';
import { generateQuiz } from '../services/api';
import AdaptiveQuizPanel from './AdaptiveQuizPanel';
import StatusMessage, { HistoryStorageNotice } from './StatusMessage';
import {
  ArrowRight,
  CheckCircle2,
  Check,
  X,
  RotateCcw,
  Plus,
  Sparkles,
  HelpCircle,
} from 'lucide-react';

function handleRadioGroupKeyDown(event) {
  const movement = {
    ArrowDown: 1,
    ArrowRight: 1,
    ArrowUp: -1,
    ArrowLeft: -1,
  }[event.key];
  if (!movement) return;

  const radios = Array.from(event.currentTarget.querySelectorAll('[role="radio"]:not(:disabled)'));
  const currentIndex = radios.indexOf(event.target);
  if (currentIndex < 0 || radios.length === 0) return;

  event.preventDefault();
  const nextIndex = (currentIndex + movement + radios.length) % radios.length;
  radios[nextIndex].focus();
  radios[nextIndex].click();
}

export function QuizResult({ quiz, onNewQuiz, language = 'en', onCompleteQuiz }) {
  const { t } = useSettings();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState(null);
  const [checked, setChecked] = useState(false);
  const [answers, setAnswers] = useState([]); // [{ questionId, selectedIndex, isCorrect }]
  const [completed, setCompleted] = useState(false);
  const headingRef = useRef(null);

  const questions = quiz.questions || [];
  const currentQ = questions[currentIndex];

  useEffect(() => {
    headingRef.current?.focus();
  }, [currentIndex, completed]);

  const handleSelectOption = (idx) => {
    if (checked) return;
    setSelectedOption(idx);
  };

  const handleCheckAnswer = () => {
    if (selectedOption === null || checked) return;
    const isCorrect = selectedOption === currentQ.correct_index;
    setAnswers((prev) => [
      ...prev,
      {
        questionId: currentQ.id,
        selectedIndex: selectedOption,
        isCorrect,
      },
    ]);
    setChecked(true);
  };

  const handleNext = () => {
    if (currentIndex < questions.length - 1) {
      setCurrentIndex((prev) => prev + 1);
      setSelectedOption(null);
      setChecked(false);
    } else {
      const finalScore = answers.filter((answer) => answer.isCorrect).length;
      setCompleted(true);
      if (onCompleteQuiz) {
        onCompleteQuiz({
          score: finalScore,
          total: questions.length,
          topic: quiz.topic,
          difficulty: quiz.difficulty,
        });
      }
    }
  };

  const handleRetake = () => {
    setCurrentIndex(0);
    setSelectedOption(null);
    setChecked(false);
    setAnswers([]);
    setCompleted(false);
  };

  const score = answers.filter((a) => a.isCorrect).length;

  if (completed) {
    return (
      <article
        lang={language || quiz?.language || 'en'}
        className="ss-card min-w-0 space-y-6 p-4 sm:p-6"
        aria-labelledby="quiz-result-summary"
      >
        <header className="space-y-3 border-b border-border py-4 text-center">
          <span className="ss-badge-primary inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            {t('quizCompleted')}
          </span>
          <h2
            id="quiz-result-summary"
            ref={headingRef}
            tabIndex={-1}
            className="text-4xl font-extrabold tracking-tight text-text outline-none sm:text-5xl"
          >
            {score} / {questions.length}
          </h2>
          <p className="mx-auto max-w-prose text-sm leading-relaxed text-text-muted">
            {score === questions.length
              ? t('outstanding')
              : score >= 3
              ? t('solidWork')
              : t('reviewAnswers')}
          </p>

          <div className="flex flex-wrap justify-center gap-3 pt-3">
            <button
              type="button"
              onClick={handleRetake}
              className="ss-btn-secondary ss-focus-ring px-4 text-xs"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              {t('retakeQuiz')}
            </button>
            {onNewQuiz && (
              <button
                type="button"
                onClick={onNewQuiz}
                className="ss-btn-primary ss-focus-ring px-4 text-xs"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                {t('newQuiz')}
              </button>
            )}
          </div>
        </header>

        <section className="space-y-4" aria-labelledby="quiz-question-review">
          <h3 id="quiz-question-review" className="ss-eyebrow">
            {t('questionReview')}
          </h3>
          <div className="space-y-3">
            {questions.map((q, idx) => {
              const record = answers[idx] || {};
              const userSelected = record.selectedIndex;
              const isCorrect = record.isCorrect;

              return (
                <div
                  key={q.id || idx}
                  className={`min-w-0 space-y-3 rounded-xl border p-4 text-sm ${
                    isCorrect
                      ? 'border-success/30 bg-success/5'
                      : 'border-danger/30 bg-danger/5'
                  }`}
                >
                  <div className="flex min-w-0 items-start gap-2.5 font-semibold text-text">
                    <span className="mt-0.5 flex-shrink-0">
                      {isCorrect ? (
                        <Check className="h-4 w-4 text-success" aria-hidden="true" />
                      ) : (
                        <X className="h-4 w-4 text-danger" aria-hidden="true" />
                      )}
                    </span>
                    <span className="min-w-0 break-words">
                      {idx + 1}. {q.question}
                    </span>
                  </div>

                  <div className="space-y-2 pl-6 text-text-muted">
                    <div>
                      <span className="font-medium text-text">{t('correctAnswer')} </span>
                      <span className="font-semibold text-success">
                        {q.options[q.correct_index]}
                      </span>
                    </div>
                    {!isCorrect && userSelected !== undefined && (
                      <div>
                        <span className="font-medium text-text">{t('yourAnswer')} </span>
                        <span className="text-danger">
                          {q.options[userSelected]}
                        </span>
                      </div>
                    )}
                    <div className="break-words pt-1 italic">
                      {t('why')} {q.explanation}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </article>
    );
  }

  // Active question card
  if (!currentQ) return null;
  const progressPercent = ((currentIndex + 1) / questions.length) * 100;
  const optionLetters = ['A', 'B', 'C', 'D'];

  return (
    <article
      lang={language || quiz?.language || 'en'}
      className="ss-card min-w-0 space-y-6 p-4 sm:p-6"
      aria-labelledby="quiz-active-question"
    >
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-muted">
          <span className="ss-badge-primary">
            {t('question')} {currentIndex + 1} {t('of')} {questions.length}
          </span>
          <span className="min-w-0 max-w-full break-words text-right font-medium text-text">
            {quiz.topic}
          </span>
        </div>
        <div
          className="h-2 w-full overflow-hidden rounded-full bg-surface-2"
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={questions.length}
          aria-valuenow={currentIndex + 1}
          aria-label={`${t('question')} ${currentIndex + 1} ${t('of')} ${questions.length}`}
        >
          <div
            className="h-full rounded-full bg-primary transition-all duration-300 ease-out motion-reduce:transition-none"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      <section className="min-w-0 rounded-2xl border border-primary/20 bg-primary-soft/40 p-4 sm:p-5">
        <div className="mb-3 inline-flex items-center gap-2 text-primary">
          <HelpCircle className="h-4 w-4" aria-hidden="true" />
          <span className="ss-eyebrow">{t('question')} {currentIndex + 1}</span>
        </div>
        <h2
          id="quiz-active-question"
          ref={headingRef}
          tabIndex={-1}
          className="break-words text-lg font-bold leading-relaxed text-text outline-none sm:text-xl"
        >
          {currentQ.question}
        </h2>
      </section>

      <div
        className="space-y-2.5"
        role="radiogroup"
        aria-labelledby="quiz-active-question"
        onKeyDown={handleRadioGroupKeyDown}
      >
        {currentQ.options.map((opt, oIdx) => {
          const isSelected = selectedOption === oIdx;
          const isCorrect = currentQ.correct_index === oIdx;

          let optionStyle =
            'border-border bg-surface-2/50 text-text hover:border-primary/60 hover:bg-primary-soft/30';

          if (checked) {
            if (isCorrect) {
              optionStyle = 'border-success bg-success/10 text-text font-semibold';
            } else if (isSelected && !isCorrect) {
              optionStyle = 'border-danger bg-danger/10 text-text font-semibold';
            } else {
              optionStyle = 'border-border bg-surface-2/40 text-text-muted';
            }
          } else if (isSelected) {
            optionStyle =
              'border-primary bg-primary-soft text-text font-medium ring-2 ring-primary/20';
          }

          return (
            <button
              key={oIdx}
              type="button"
              role="radio"
              aria-checked={isSelected}
              tabIndex={
                selectedOption === null
                  ? oIdx === 0
                    ? 0
                    : -1
                  : isSelected
                  ? 0
                  : -1
              }
              disabled={checked}
              onClick={() => handleSelectOption(oIdx)}
              className={`ss-focus-ring flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border p-3 text-left text-sm transition-colors disabled:cursor-default ${optionStyle}`}
            >
              <span className="flex min-w-0 items-center gap-3">
                <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg border border-border bg-surface font-bold text-xs text-text-muted">
                  {optionLetters[oIdx]}
                </span>
                <span className="min-w-0 break-words">{opt}</span>
              </span>

              {checked && isCorrect && (
                <span className="flex flex-shrink-0 items-center gap-1 text-success font-bold text-xs">
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>{t('correctLabel')}</span>
                </span>
              )}
              {checked && isSelected && !isCorrect && (
                <span className="flex flex-shrink-0 items-center gap-1 text-danger font-bold text-xs">
                  <X className="h-4 w-4" aria-hidden="true" />
                  <span>{t('incorrectLabel')}</span>
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Explanation Banner after Checking */}
      {checked && (
        <div
          role="status"
          aria-live="polite"
          className="space-y-2 rounded-xl border border-primary/20 bg-primary-soft/40 p-4 text-sm leading-relaxed text-text"
        >
          <span className="inline-flex items-center gap-2 font-semibold text-primary">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            {t('explanationLabel')}
          </span>
          <p className="break-words text-text-muted">{currentQ.explanation}</p>
        </div>
      )}

      <div className="flex justify-end border-t border-border pt-4">
        {!checked ? (
          <button
            type="button"
            onClick={handleCheckAnswer}
            disabled={selectedOption === null}
            className="ss-btn-primary ss-focus-ring w-full sm:w-auto"
          >
            {t('checkAnswer')}
          </button>
        ) : (
          <button
            type="button"
            onClick={handleNext}
            className="ss-btn-primary ss-focus-ring w-full sm:w-auto"
          >
            {currentIndex < questions.length - 1 ? t('nextQuestion') : t('seeResults')}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </article>
  );
}

export default function QuizPanel({ initialContent = '' }) {
  const { language, setLanguage, t, formatError } = useSettings();
  const { addEntry, saveQuizScore, updateEntryScore, storageWarning } = useStudyHistory();
  const [content, setContent] = useState(initialContent);
  const [difficulty, setDifficulty] = useState('medium'); // easy | medium | hard
  const [status, setStatus] = useState('idle');
  const [quiz, setQuiz] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [lastEntryId, setLastEntryId] = useState(null);
  const [adaptiveOpen, setAdaptiveOpen] = useState(false);

  const isValid = content.trim().length >= 3 && content.trim().length <= 6000;
  const isInvalidContent = content.length > 0 && !isValid;

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    if (status === 'loading') return;
    if (!isValid) return;

    setStatus('loading');
    setErrorMessage('');

    try {
      const response = await generateQuiz({
        content: content.trim(),
        difficulty,
        language,
      });
      setQuiz(response.data);
      setStatus('success');
      const entry = addEntry({
        type: 'quiz',
        language,
        result: response.data,
      });
      setLastEntryId(entry?.id);
    } catch (err) {
      setErrorMessage(formatError(err) || t('couldNotGenerateQuiz'));
      setStatus('error');
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="ss-icon-well h-11 w-11 rounded-xl" aria-hidden="true">
            <CheckCircle2 className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 className="ss-title">{t('quiz')}</h2>
            <p className="ss-subtitle mt-1">{t('quizDescription')}</p>
          </div>
        </div>
        <button
          type="button"
          aria-expanded={adaptiveOpen}
          aria-controls="adaptive-quiz-panel"
          onClick={() => setAdaptiveOpen((open) => !open)}
          className="ss-btn-secondary ss-focus-ring self-start px-3 text-xs"
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          {adaptiveOpen ? t('hideAdaptiveQuiz') : t('tryAdaptiveQuiz')}
        </button>
      </header>

      <form onSubmit={handleSubmit} className="ss-panel">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="quiz-content-input" className="ss-label mb-0">
              {t('topicOrMaterial')}
            </label>
            <span className={`text-xs tabular-nums ${isInvalidContent ? 'font-semibold text-danger' : 'text-text-muted'}`}>
              {content.length} / 6000
            </span>
          </div>
          <textarea
            id="quiz-content-input"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={5}
            maxLength={6000}
            aria-describedby="quiz-content-hint"
            aria-invalid={isInvalidContent}
            placeholder={t('quizPlaceholder')}
            className={`ss-input min-h-36 resize-y leading-relaxed ${
              isInvalidContent ? 'border-danger focus:border-danger focus:ring-danger' : ''
            }`}
            required
          />
          <p
            id="quiz-content-hint"
            className={`text-xs ${isInvalidContent ? 'font-semibold text-danger' : 'text-text-muted'}`}
          >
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
              onKeyDown={handleRadioGroupKeyDown}
            >
              {[
                { id: 'easy', label: t('easy') },
                { id: 'medium', label: t('medium') },
                { id: 'hard', label: t('hard') },
              ].map((diff) => (
                <button
                  type="button"
                  key={diff.id}
                  role="radio"
                  aria-checked={difficulty === diff.id}
                  tabIndex={difficulty === diff.id ? 0 : -1}
                  onClick={() => setDifficulty(diff.id)}
                  className="ss-segmented-item ss-focus-ring px-1 text-[11px] sm:px-2 sm:text-xs"
                >
                  {diff.label}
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
              onKeyDown={handleRadioGroupKeyDown}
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
                  onClick={() => setLanguage(option.id)}
                  className="ss-segmented-item ss-focus-ring"
                >
                  {option.label}
                </button>
              ))}
            </div>
          </fieldset>
        </div>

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
          <span>{status === 'loading' ? t('generatingQuiz') : t('generateQuiz')}</span>
        </button>
      </form>

      <section className="space-y-3" aria-label={t('quiz')}>
        <div className="sr-only" aria-live="polite">
          {status === 'success' && quiz ? `${t('quizReady')}: ${quiz.topic}` : ''}
        </div>
        {status === 'loading' && <StatusMessage type="loading" message={t('draftingQuestions')} />}
        {status === 'error' && (
          <StatusMessage type="error" message={errorMessage} onRetry={handleSubmit} />
        )}
        {status === 'success' && quiz && (
          <QuizResult
            quiz={quiz}
            onNewQuiz={() => {
              setStatus('idle');
              setQuiz(null);
              setLastEntryId(null);
            }}
            language={language}
            onCompleteQuiz={({ score, total }) => {
              updateEntryScore(lastEntryId, score, total);
              saveQuizScore({
                entryId: lastEntryId,
                topic: quiz.topic,
                score,
                total,
                difficulty,
              });
            }}
          />
        )}
        {status === 'idle' && !quiz && (
          <StatusMessage type="empty" message={t('launchQuiz')} />
        )}
        {status === 'success' && <HistoryStorageNotice warning={storageWarning} />}
      </section>

      <div id="adaptive-quiz-panel" className={adaptiveOpen ? '' : 'hidden'}>
        <AdaptiveQuizPanel initialContent={content} />
      </div>
    </div>
  );
}
