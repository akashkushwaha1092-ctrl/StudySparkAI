import React, { useState, useEffect } from 'react';
import { useSettings } from '../context/SettingsContext';
import { AlertCircle, AlertTriangle, Sparkles, RefreshCw } from 'lucide-react';

export default function StatusMessage({
  type = 'empty',
  message = '',
  onRetry = null,
}) {
  const { t } = useSettings();
  const rotatingTexts = [
    t('thinking'),
    t('findingWords'),
    t('organizingPoints'),
    t('almostThere'),
  ];
  const [textIndex, setTextIndex] = useState(0);

  // Rotate loading texts every 2 seconds unless user prefers reduced motion
  useEffect(() => {
    if (type !== 'loading') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    const interval = setInterval(() => {
      setTextIndex((prev) => (prev + 1) % rotatingTexts.length);
    }, 2200);
    return () => clearInterval(interval);
  }, [type]);

  if (type === 'loading') {
    return (
      <div
        className="ss-card flex flex-col items-center justify-center p-8 sm:p-12 text-center space-y-4"
        role="status"
        aria-live="polite"
      >
        <div className="relative flex items-center justify-center">
          <div className="w-12 h-12 rounded-full border-4 border-primary-soft border-t-primary animate-spin motion-reduce:animate-none" />
          <Sparkles className="w-5 h-5 text-primary absolute" />
        </div>

        <div className="space-y-1">
          <p className="text-sm font-semibold text-text">
            {message || rotatingTexts[textIndex]}
          </p>
          <p className="ss-helper">
            {t('tailoringResponse')}
          </p>
        </div>

        {/* Skeleton animation lines */}
        <div className="w-full max-w-md space-y-2 pt-2">
          <div className="h-3 bg-surface-2 rounded-full animate-pulse motion-reduce:animate-none w-3/4 mx-auto" />
          <div className="h-3 bg-surface-2 rounded-full animate-pulse motion-reduce:animate-none w-5/6 mx-auto" />
          <div className="h-3 bg-surface-2 rounded-full animate-pulse motion-reduce:animate-none w-2/3 mx-auto" />
        </div>
      </div>
    );
  }

  if (type === 'error') {
    return (
      <div
        className="p-5 rounded-2xl border border-danger/30 bg-danger/10 text-danger space-y-3 shadow-soft"
        role="alert"
        aria-live="assertive"
      >
        <div className="flex items-start space-x-3">
          <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
          <div className="flex-1 space-y-1">
            <h4 className="text-sm font-bold text-text">{t('somethingWrong')}</h4>
            <p className="text-xs leading-relaxed text-text-muted">
              {message || t('errorGeneric')}
            </p>
          </div>
        </div>

        {onRetry && (
          <div className="pt-1 flex items-center gap-2">
            <button
              type="button"
              onClick={onRetry}
              className="ss-btn-danger ss-focus-ring text-xs"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {t('tryAgain')}
            </button>
          </div>
        )}
      </div>
    );
  }

  // type === 'empty'
  return (
    <div className="flex flex-col items-center justify-center p-12 text-center text-text-muted space-y-3 rounded-2xl border border-dashed border-border bg-surface/40">
      <div className="ss-icon-well h-12 w-12 rounded-2xl">
        <Sparkles className="w-6 h-6" />
      </div>
      <div className="max-w-sm space-y-1">
        <h4 className="text-sm font-semibold text-text">
          {t('readyToLearn')}
        </h4>
        <p className="ss-helper leading-relaxed">
          {message || t('fillForm')}
        </p>
      </div>
    </div>
  );
}

export function HistoryStorageNotice({ warning }) {
  const { t } = useSettings();
  if (!warning) return null;

  return (
    <p
      role="status"
      className="mt-3 flex items-start gap-2 rounded-xl border border-accent/40 bg-accent/10 px-3 py-2 text-xs text-text"
    >
      <AlertTriangle className="w-4 h-4 flex-shrink-0" />
      <span>
        {t(
          warning === 'evicted'
            ? 'historyEvictedWarning'
            : warning === 'progressUnavailable'
            ? 'planProgressUnavailableWarning'
            : 'historyUnavailableWarning'
        )}
      </span>
    </p>
  );
}
