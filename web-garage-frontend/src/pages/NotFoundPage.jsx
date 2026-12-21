import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Compass } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { EmptyState } from '../components/ui';

export default function NotFoundPage() {
  const { t } = useTranslation(['errors', 'nav']);

  return (
    <AppShell pageTitle={t('errors:notFound.pageTitle')}>
      <div className="mx-auto max-w-xl px-4 py-12 sm:px-6 sm:py-16">
        <h1 className="sr-only">{t('errors:notFound.title')}</h1>
        <EmptyState
          icon={<Compass size={28} />}
          title={t('errors:notFound.title')}
          description={t('errors:notFound.description')}
          action={
            <>
              <Link
                to="/"
                className="inline-flex min-h-11 items-center justify-center rounded-control bg-primary px-5 py-2.5 text-base font-semibold text-on-primary no-underline hover:bg-primary-hover"
              >
                {t('errors:notFound.backHome')}
              </Link>
              <Link
                to="/login"
                className="inline-flex min-h-11 items-center justify-center rounded-control border border-border bg-surface px-5 py-2.5 text-base font-semibold text-text no-underline hover:bg-surface-muted"
              >
                {t('nav:public.logIn')}
              </Link>
            </>
          }
        />
      </div>
    </AppShell>
  );
}
