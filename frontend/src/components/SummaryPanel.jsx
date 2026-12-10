import React, { useState, useRef, useEffect } from 'react';
import { useSettings } from '../context/SettingsContext';
import { useStudyHistory } from '../hooks/useStudyHistory';
import { summarizeNotes } from '../services/api';
import StatusMessage, { HistoryStorageNotice } from './StatusMessage';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  Sparkles,
  Tags,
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

export function SummaryResult({ result, onQuizMe, language = 'en', saved = false }) {
  const { t } = useSettings();
  const [copied, setCopied] = useState(false);
  const headingRef = useRef(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, [result]);

  const handleCopy = async () => {
    try {
      const termsText = result.key_terms?.length > 0
        ? `${t('keyVocabulary')}:\n${result.key_terms.map(({ term, meaning }) => `${term}: ${meaning}`).join('\n')}`
        : '';
      const text = [
        `${t('notesSummary')}:\n${result.summary}`,
        `${t('corePoints')}:\n${result.key_points.map((point) => `- ${point}`).join('\n')}`,
        termsText,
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

  return (
    <article
      lang={language || result?.language || 'en'}
      className="ss-card min-w-0 space-y-6 p-4 sm:p-6"
      aria-labelledby="summary-result-title"
    >
      <header className="flex min-w-0 items-start justify-between gap-3 border-b border-border pb-4">
        <div className="min-w-0">
          <span className="ss-badge-primary mb-2 inline-flex items-center gap-1.5">
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            {t('summaryType')}
          </span>
          <h2
            id="summary-result-title"
            ref={headingRef}
            tabIndex={-1}
            className="break-words text-xl font-bold tracking-tight text-text outline-none sm:text-2xl"
          >
            {t('notesSummary')}
          </h2>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className="ss-btn-secondary ss-focus-ring min-w-11 flex-shrink-0 px-3 text-xs"
          aria-label={`${t('copy')} ${t('notesSummary')}`}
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

      <section className="space-y-2 rounded-xl border border-primary/20 bg-primary-soft/50 p-4" aria-labelledby="summary-result-overview">
        <h3 id="summary-result-overview" className="ss-eyebrow">{t('notesSummary')}</h3>
        <p className="text-sm leading-relaxed text-text">{result.summary}</p>
      </section>

      {result.key_points && result.key_points.length > 0 && (
        <section className="space-y-3" aria-labelledby="summary-result-points">
          <h3 id="summary-result-points" className="ss-eyebrow">
            {t('corePoints')}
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

      {result.key_terms && result.key_terms.length > 0 && (
        <section className="space-y-3" aria-labelledby="summary-result-terms">
          <h3 id="summary-result-terms" className="flex items-center gap-2 ss-eyebrow">
            <Tags className="h-4 w-4" aria-hidden="true" />
            {t('keyVocabulary')}
          </h3>
          <dl className="grid min-w-0 gap-2.5 sm:grid-cols-2">
            {result.key_terms.map(({ term, meaning }, index) => (
              <div key={`${term}-${index}`} className="min-w-0 space-y-1 rounded-xl border border-border bg-surface-2/60 p-3">
                <dt className="break-words text-sm font-semibold text-text">{term}</dt>
                <dd className="break-words text-sm leading-relaxed text-text-muted">{meaning}</dd>
              </div>
            ))}
          </dl>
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
            onClick={() => onQuizMe(result.summary)}
            className="ss-btn-ghost ss-focus-ring px-2 text-xs text-primary"
          >
            <span>{t('quizFromSummary')}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </footer>
    </article>
  );
}

export default function SummaryPanel({ onQuizMe }) {
  const { language, setLanguage, t, formatError } = useSettings();
  const { addEntry, storageWarning } = useStudyHistory();
  const [notes, setNotes] = useState('');
  const [length, setLength] = useState('short'); // short | medium
  const [status, setStatus] = useState('idle');
  const [result, setResult] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');

  const charCount = notes.length;
  const isTooShort = charCount > 0 && charCount < 50;
  const isTooLong = charCount > 8000;
  const isValid = charCount >= 50 && charCount <= 8000;

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    if (status === 'loading') return;
    if (!isValid) return;

    setStatus('loading');
    setErrorMessage('');

    try {
      const response = await summarizeNotes({
        notes: notes.trim(),
        length,
        language,
      });
      setResult(response.data);
      setStatus('success');
      addEntry({
        type: 'summary',
        language,
        title: t('notesSummary'),
        result: response.data,
      });
    } catch (err) {
      setErrorMessage(formatError(err) || t('couldNotSummarize'));
      setStatus('error');
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex items-start gap-3">
        <span className="ss-icon-well h-11 w-11 rounded-xl" aria-hidden="true">
          <FileText className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <h2 className="ss-title">{t('summary')}</h2>
          <p className="ss-subtitle mt-1">{t('summarizeDescription')}</p>
        </div>
      </header>

      <form
        onSubmit={handleSubmit}
        className="ss-panel"
      >
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="summary-notes-input" className="ss-label mb-0">
              {t('studyNotes')}
            </label>
            <span
              className={`text-xs tabular-nums ${
                isTooLong
                  ? 'font-bold text-danger'
                  : charCount > 7200
                  ? 'font-semibold text-accent'
                  : 'text-text-muted'
              }`}
            >
              {charCount} / 8000
            </span>
          </div>
          <textarea
            id="summary-notes-input"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={8}
            aria-describedby={isTooLong ? 'summary-notes-hint summary-notes-error' : 'summary-notes-hint'}
            aria-invalid={isTooShort || isTooLong}
            placeholder={t('notesPlaceholder')}
            className={`ss-input min-h-60 resize-y leading-relaxed ${
              isTooLong
                ? 'border-danger focus:border-danger focus:ring-danger'
                : ''
            }`}
            required
          />

          <p
            id="summary-notes-hint"
            className={`text-xs ${
              isTooShort
                ? 'font-semibold text-accent'
                : isTooLong
                ? 'font-semibold text-danger'
                : 'text-text-muted'
            }`}
          >
            {isTooShort ? t('needs50') : isTooLong ? t('over8000') : t('charRange')}
          </p>

          {isTooLong && (
            <p id="summary-notes-error" className="text-xs font-medium text-danger">
              {t('shortenNotes')}
            </p>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <fieldset className="min-w-0 space-y-2">
            <legend className="ss-label">{t('summaryDepth')}</legend>
            <div
              className="ss-segmented grid-cols-2"
              role="radiogroup"
              aria-label={t('summaryDepth')}
              onKeyDown={handleRadioGroupKeyDown}
            >
              {[
                { id: 'short', label: t('shortRecap') },
                { id: 'medium', label: t('mediumDetailed') },
              ].map((option) => (
                <button
                  type="button"
                  key={option.id}
                  role="radio"
                  aria-checked={length === option.id}
                  tabIndex={length === option.id ? 0 : -1}
                  onClick={() => setLength(option.id)}
                  className="ss-segmented-item ss-focus-ring px-2 text-[11px] sm:text-xs"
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
          disabled={status === 'loading' || !isValid}
          className="ss-btn-primary ss-focus-ring w-full sm:w-auto"
        >
          {status === 'loading' ? (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none" aria-hidden="true" />
          ) : (
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{status === 'loading' ? t('summarizing') : t('summarize')}</span>
        </button>
      </form>

      <section className="space-y-3" aria-label={t('notesSummary')}>
        <div className="sr-only" aria-live="polite">
          {status === 'success' && result ? t('summaryReady') : ''}
        </div>
        {status === 'loading' && <StatusMessage type="loading" message={t('synthesizing')} />}
        {status === 'error' && (
          <StatusMessage type="error" message={errorMessage} onRetry={handleSubmit} />
        )}
        {status === 'success' && result && (
          <SummaryResult
            result={result}
            onQuizMe={onQuizMe}
            language={language}
            saved={!storageWarning}
          />
        )}
        {status === 'idle' && !result && (
          <StatusMessage type="empty" message={t('pasteNotes')} />
        )}
        {status === 'success' && <HistoryStorageNotice warning={storageWarning} />}
      </section>
    </div>
  );
}
