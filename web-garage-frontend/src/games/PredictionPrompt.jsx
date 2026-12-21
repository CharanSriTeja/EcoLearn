import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/ui';

/**
 * Reusable prediction prompt supporting either multiple-choice options or a numeric slider.
 * Calls onPredict(value) when submitted.
 */
export function PredictionPrompt({
  question,
  mode = 'options',
  options = [],
  min = 0,
  max = 100,
  step = 1,
  unit = '',
  defaultValue,
  onPredict,
}) {
  const { t } = useTranslation('common');
  const initialSlider =
    defaultValue !== undefined ? defaultValue : Math.round((min + max) / 2);
  const [selectedOption, setSelectedOption] = useState(
    defaultValue !== undefined ? defaultValue : null
  );
  const [sliderValue, setSliderValue] = useState(initialSlider);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!onPredict) return;
    if (mode === 'slider') {
      onPredict(Number(sliderValue));
    } else if (selectedOption !== null) {
      onPredict(selectedOption);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-3.5 rounded-card border border-border-subtle bg-surface-muted p-4"
    >
      <p className="m-0 text-base font-semibold text-text">{question}</p>

      {mode === 'slider' ? (
        <div className="flex flex-col gap-2">
          <input
            type="range"
            min={min}
            max={max}
            step={step}
            value={sliderValue}
            onChange={(e) => setSliderValue(Number(e.target.value))}
            aria-label={question}
            className="min-h-11 w-full accent-primary"
          />
          <div className="flex justify-between text-sm text-text-muted">
            <span>
              {min}
              {unit}
            </span>
            <strong className="text-primary">
              {sliderValue}
              {unit}
            </strong>
            <span>
              {max}
              {unit}
            </span>
          </div>
        </div>
      ) : (
        <div className="grid gap-2" role="radiogroup" aria-label={question}>
          {options.map((opt) => {
            const value = typeof opt === 'object' ? opt.value : opt;
            const label = typeof opt === 'object' ? opt.label : opt;
            const isSelected = selectedOption === value;
            return (
              <button
                key={String(value)}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => setSelectedOption(value)}
                className={[
                  'min-h-11 rounded-control border-2 px-3.5 py-2.5 text-left text-sm sm:text-base transition-colors duration-150 motion-reduce:transition-none',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  isSelected
                    ? 'border-primary bg-primary-soft font-semibold text-on-primary-soft'
                    : 'border-border-subtle bg-surface font-medium text-text hover:border-primary/60',
                ].join(' ')}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}

      <div className="pt-1">
        <Button
          type="submit"
          variant="primary"
          disabled={mode !== 'slider' && selectedOption === null}
        >
          {t('predictionSubmit')}
        </Button>
      </div>
    </form>
  );
}

export default PredictionPrompt;
