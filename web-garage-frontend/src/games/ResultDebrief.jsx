import React from 'react';
import { useTranslation } from 'react-i18next';

export function ResultDebrief({ debrief = [] }) {
  const { t } = useTranslation('common');

  if (!Array.isArray(debrief) || debrief.length === 0) {
    return null;
  }

  return (
    <section aria-label={t('debriefTitle')} className="mt-4 flex flex-col gap-2.5">
      <h3 className="m-0 text-base font-bold text-text">{t('debriefTitle')}</h3>
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
        {debrief.map((item, idx) => (
          <li
            key={idx}
            className="rounded-control border border-border-subtle bg-surface-muted px-4 py-3"
          >
            {item.title && (
              <div className="mb-1 text-sm sm:text-base font-semibold text-primary">
                {item.title}
              </div>
            )}
            <p className="m-0 text-sm leading-relaxed text-text-muted">{item.text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default ResultDebrief;
