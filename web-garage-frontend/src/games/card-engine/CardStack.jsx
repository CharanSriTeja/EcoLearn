import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MeterBar } from './MeterBar';

function countWords(text) {
  return String(text || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function resolveText(value, lang = 'en') {
  if (typeof value === 'string') return value;
  if (!value || typeof value !== 'object') return '';
  return value[lang] || value.en || '';
}

const CHOICES_GRID_CLASSES = {
  1: 'grid gap-3',
  2: 'grid gap-3 sm:grid-cols-2',
  3: 'grid gap-3 sm:grid-cols-3',
};

export function CardStack({
  cards = [],
  meters = [],
  onChoice,
  onFinish,
  currentIndex,
  lang = 'en',
  animationsEnabled = true,
  disabled = false,
}) {
  const { t } = useTranslation('games');
  const [internalIndex, setInternalIndex] = useState(0);
  const touchStartX = useRef(null);

  const activeIndex = typeof currentIndex === 'number' ? currentIndex : internalIndex;
  const currentCard = cards[activeIndex] || null;

  useEffect(() => {
    const isDev =
      (typeof import.meta !== 'undefined' && import.meta.env?.DEV) ||
      (typeof globalThis.process !== 'undefined' &&
        globalThis.process?.env?.NODE_ENV !== 'production');
    if (!isDev || !currentCard) return;

    const promptText = resolveText(currentCard.text, lang);
    if (countWords(promptText) > 25) {
      console.warn(
        `[CardStack] Card "${currentCard.id}" prompt exceeds 25 words (${countWords(promptText)} words).`
      );
    }
    for (const ch of currentCard.choices || []) {
      const choiceText = resolveText(ch.label, lang);
      if (countWords(choiceText) > 8) {
        console.warn(
          `[CardStack] Card "${currentCard.id}" choice "${ch.id}" exceeds 8 words (${countWords(choiceText)} words).`
        );
      }
    }
  }, [currentCard, lang]);

  if (!currentCard) {
    return null;
  }

  const choices = (currentCard.choices || []).slice(0, 3);
  const promptText = resolveText(currentCard.text, lang);

  const triggerChoice = async (choice) => {
    if (disabled || !choice) return;
    if (onChoice) {
      await onChoice(currentCard, choice);
    }
    if (typeof currentIndex !== 'number') {
      if (activeIndex >= cards.length - 1) {
        if (onFinish) onFinish();
      } else {
        setInternalIndex((i) => i + 1);
      }
    }
  };

  const handleTouchStart = (e) => {
    touchStartX.current = e.touches?.[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e) => {
    if (disabled || choices.length !== 2 || touchStartX.current === null) return;
    const endX = e.changedTouches?.[0]?.clientX ?? touchStartX.current;
    const deltaX = endX - touchStartX.current;
    touchStartX.current = null;

    if (deltaX <= -60) {
      triggerChoice(choices[0]);
    } else if (deltaX >= 60) {
      triggerChoice(choices[1]);
    }
  };

  const choicesGridClass = CHOICES_GRID_CLASSES[choices.length] || CHOICES_GRID_CLASSES[1];

  return (
    <div className="flex flex-col gap-4">
      {meters && meters.length > 0 && <MeterBar meters={meters} />}

      <div
        key={currentCard.id}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className={[
          'rounded-card border border-border-subtle bg-surface p-5 shadow-eco-sm space-y-4 text-center',
          animationsEnabled ? 'motion-safe:animate-slide-up' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <div className="text-4xl leading-none" aria-hidden="true">
          {currentCard.icon || '🌍'}
        </div>
        <p className="m-0 text-base sm:text-lg font-semibold text-text">{promptText}</p>
        <div className={choicesGridClass}>
          {choices.map((choice) => (
            <button
              key={choice.id}
              type="button"
              disabled={disabled}
              onClick={() => triggerChoice(choice)}
              className="min-h-11 rounded-control border-2 border-border bg-surface-muted px-4 py-3 text-sm sm:text-base font-semibold text-text transition-colors duration-150 motion-reduce:transition-none hover:border-primary hover:bg-primary-soft hover:text-on-primary-soft disabled:opacity-55 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {resolveText(choice.label, lang)}
            </button>
          ))}
        </div>
        {choices.length === 2 && (
          <p className="m-0 text-xs sm:text-sm text-text-muted">
            {t('cardEngine.swipeTip')}
          </p>
        )}
      </div>
    </div>
  );
}

export default CardStack;
