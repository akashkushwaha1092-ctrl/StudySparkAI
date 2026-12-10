import React, { useState, useRef, useEffect } from 'react';
import { useSettings } from '../context/SettingsContext';
import { useStudyHistory } from '../hooks/useStudyHistory';
import { explainTopic } from '../services/api';
import StatusMessage, { HistoryStorageNotice } from './StatusMessage';
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Lightbulb,
  Sparkles,
} from 'lucide-react';

const EXAMPLE_CHIPS = ["Photosynthesis", "Newton's third law", "Ohm's law"];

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

export function ExplainResult({ result, onQuizMe, language = 'en', saved = false }) {
  const { t } = useSettings();
  const [copied, setCopied] = useState(false);
  const headingRef = useRef(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, [result]);

  const handleCopy = async () => {
    try {
      const text = [
        result.title,
        result.explanation,
        result.example && `${t('realLifeExample')}:\n${result.example}`,
        result.key_points?.length > 0 &&
          `${t('keyTakeaways')}:\n${result.key_points.map((point) => `- ${point}`).join('\n')}`,
        result.quick_recap && `${t('oneLine')}\n${result.quick_recap}`,
      ]
        .filter(Boolean)
        .join('\n\n');
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.warn('Copy failed', err);
    }
  };

  const paragraphs = result.explanation ? result.explanation.split('\n\n') : [];

  return (
    <article
      lang={language || result?.language || 'en'}
      className="ss-card min-w-0 space-y-6 p-4 sm:p-6"
      aria-labelledby="explain-result-title"
    >
      <header className="flex min-w-0 items-start justify-between gap-3 border-b border-border pb-4">
        <div className="min-w-0">
          <span className="ss-badge-primary mb-2 inline-flex items-center gap-1.5">
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            {t('explanation')}
          </span>
          <h2
            id="explain-result-title"
            ref={headingRef}
            tabIndex={-1}
            className="break-words text-xl font-bold tracking-tight text-text outline-none sm:text-2xl"
          >
            {result.title}
          </h2>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className="ss-btn-secondary ss-focus-ring min-w-11 flex-shrink-0 px-3 text-xs"
          aria-label={`${t('copy')} ${t('explanation')}`}
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" />
              <span>{t('copied')}</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t('copy')}</span>
            </>
          )}
        </button>
      </header>

      <section className="space-y-3" aria-labelledby="explain-result-body">
        <h3 id="explain-result-body" className="ss-eyebrow">{t('explanation')}</h3>
        <div className="space-y-3 text-sm leading-relaxed text-text">
          {paragraphs.map((paragraph, index) => (
            <p key={index}>{paragraph}</p>
          ))}
        </div>
      </section>

      {result.example && (
        <section
          className="space-y-2 rounded-xl border border-accent/25 bg-accent/10 p-4 text-text"
          aria-labelledby="explain-result-example"
        >
          <h3 id="explain-result-example" className="flex items-center gap-2 text-sm font-semibold">
            <Lightbulb className="h-4 w-4 flex-shrink-0 text-accent" aria-hidden="true" />
            {t('realLifeExample')}
          </h3>
          <p className="text-sm leading-relaxed">{result.example}</p>
        </section>
      )}

      {result.key_points && result.key_points.length > 0 && (
        <section className="space-y-3" aria-labelledby="explain-result-points">
          <h3 id="explain-result-points" className="ss-eyebrow">
            {t('keyTakeaways')}
          </h3>
          <ul className="grid gap-2 sm:grid-cols-2">
            {result.key_points.map((point, index) => (
              <li key={index} className="flex min-w-0 items-start gap-2.5 rounded-xl border border-border bg-surface-2/60 p-3 text-sm leading-relaxed text-text">
                <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-primary" aria-hidden="true" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {result.quick_recap && (
        <section className="rounded-xl border border-primary/20 bg-primary-soft/60 p-4" aria-labelledby="explain-result-recap">
          <h3 id="explain-result-recap" className="ss-eyebrow">{t('oneLine')}</h3>
          <p className="mt-1 text-sm font-medium leading-relaxed text-text">{result.quick_recap}</p>
        </section>
      )}

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        {saved ? (
          <span className="inline-flex min-h-11 items-center gap-2 text-xs font-medium text-success" role="status">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            {t('savedToHistory')}
          </span>
        ) : <span aria-hidden="true" />}
        {onQuizMe && (
          <button
            type="button"
            onClick={() =>
              onQuizMe(
                [
                  result.title,
                  result.explanation,
                  result.example,
                  ...(result.key_points || []),
                  result.quick_recap,
                ]
                  .filter(Boolean)
                  .join('\n\n')
                  .slice(0, 6000)
              )
            }
            className="ss-btn-ghost ss-focus-ring px-2 text-xs text-primary"
          >
            <span>{t('quizOnTopic')}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </footer>
    </article>
  );
}

export default function ExplainPanel({ onQuizMe, initialTopic = '' }) {
  const { language, setLanguage, t, formatError } = useSettings();
  const { addEntry, storageWarning } = useStudyHistory();
  const [topic, setTopic] = useState(initialTopic);
  const [level, setLevel] = useState('beginner'); // beginner | intermediate | advanced
  const [status, setStatus] = useState('idle'); // idle | loading | success | error
  const [result, setResult] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    if (status === 'loading') return;
    const cleanTopic = topic.trim();
    if (cleanTopic.length < 3) return;

    setStatus('loading');
    setErrorMessage('');

    try {
      const response = await explainTopic({
        topic: cleanTopic,
        level,
        language,
      });
      setResult(response.data);
      setStatus('success');
      addEntry({
        type: 'explain',
        language,
        result: response.data,
      });
    } catch (err) {
      setErrorMessage(formatError(err) || t('couldNotExplain'));
      setStatus('error');
    }
  };

  const handleChipClick = (sampleTopic) => {
    setTopic(sampleTopic);
  };

  return (
    <div className="space-y-6">
      <header className="flex items-start gap-3">
        <span className="ss-icon-well h-11 w-11 rounded-xl" aria-hidden="true">
          <BookOpen className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <h2 className="ss-title">{t('explain')}</h2>
          <p className="ss-subtitle mt-1">
          {t('explainDescription')}
          </p>
        </div>
      </header>

      <form
        onSubmit={handleSubmit}
        className="ss-panel"
      >
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="explain-topic-input" className="ss-label mb-0">
              {t('topicOrConcept')}
            </label>
            <span
              className={`text-xs tabular-nums ${
                topic.length > 450 ? 'font-semibold text-accent' : 'text-text-muted'
              }`}
            >
              {topic.length} / 500
            </span>
          </div>
          <textarea
            id="explain-topic-input"
            value={topic}
            onChange={(event) => setTopic(event.target.value)}
            rows={3}
            maxLength={500}
            aria-describedby="explain-topic-hint"
            aria-invalid={topic.length > 0 && topic.trim().length < 3}
            placeholder={t('topicPlaceholder')}
            className="ss-input min-h-28 resize-y leading-relaxed"
            required
          />
          <p id="explain-topic-hint" className="ss-helper">{t('minimum3')}</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <fieldset className="min-w-0 space-y-2">
            <legend className="ss-label">{t('studentLevel')}</legend>
            <div
              className="ss-segmented grid-cols-3"
              role="radiogroup"
              aria-label={t('studentLevel')}
              onKeyDown={handleRadioGroupKeyDown}
            >
              {[
                { id: 'beginner', label: t('beginner') },
                { id: 'intermediate', label: t('intermediate') },
                { id: 'advanced', label: t('advanced') },
              ].map((option) => (
                <button
                  type="button"
                  key={option.id}
                  role="radio"
                  aria-checked={level === option.id}
                  tabIndex={level === option.id ? 0 : -1}
                  onClick={() => setLevel(option.id)}
                  className="ss-segmented-item ss-focus-ring px-1 text-[11px] sm:px-2 sm:text-xs"
                >
                  {option.label}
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
          disabled={status === 'loading' || topic.trim().length < 3}
          className="ss-btn-primary ss-focus-ring w-full sm:w-auto"
        >
          {status === 'loading' ? (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none" aria-hidden="true" />
          ) : (
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{status === 'loading' ? t('explaining') : t('explainIt')}</span>
        </button>

        {status === 'idle' && !result && (
          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
            <span className="ss-helper mr-1">{t('tryExample')}</span>
            {EXAMPLE_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => handleChipClick(chip)}
                className="ss-chip ss-focus-ring min-h-10"
              >
                {chip}
              </button>
            ))}
          </div>
        )}
      </form>

      <section className="space-y-3" aria-label={t('explanation')}>
        <div className="sr-only" aria-live="polite">
          {status === 'success' && result ? `${t('explanationReady')}: ${result.title}` : ''}
        </div>
        {status === 'loading' && <StatusMessage type="loading" message={t('craftingExplanation')} />}
        {status === 'error' && (
          <StatusMessage type="error" message={errorMessage} onRetry={handleSubmit} />
        )}
        {status === 'success' && result && (
          <ExplainResult
            result={result}
            onQuizMe={onQuizMe}
            language={language}
            saved={!storageWarning}
          />
        )}
        {status === 'idle' && !result && (
          <StatusMessage type="empty" message={t('enterTopic')} />
        )}
        {status === 'success' && <HistoryStorageNotice warning={storageWarning} />}
      </section>
    </div>
  );
}
